import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  Hand,
  Pause,
  Play,
  Rotate3d,
  RotateCcw,
  Ruler,
  Scan,
  Sun,
  ZoomIn,
} from 'lucide-react';
import type {
  Garment,
  GarmentCategory,
  LightingMoodId,
  OutfitSelection,
  VirtualSelfProfile,
} from '../types/wardrobe';
import {
  CATEGORY_LABELS,
  computeBodyRigScales,
  FABRIC_LABELS,
  LIGHTING_META,
  MIRROR_LOOK_ASSETS,
  resolveMirrorLook,
} from '../utils/wardrobeLogic';
import {
  applyDragGesture,
  applyWheelZoom,
  computeAutoTurnYaw,
  computeTurntableWeights,
  INITIAL_MIRROR_VIEW,
  isMirrorViewModified,
  resolveTurntableSample,
  settleTurntableYaw,
  stepMomentum,
  type MirrorInteractMode,
  type MirrorVelocity,
  type MirrorViewState,
} from '../utils/mirrorInteraction';

export interface SpatialMirrorHandle {
  captureSnapshot: () => string | null;
}

interface SpatialMirrorStageProps {
  profile: VirtualSelfProfile;
  wardrobe: Garment[];
  outfit: OutfitSelection;
  wornList: Garment[];
  focusCategory?: GarmentCategory | null;
  lightingMood: LightingMoodId;
  onLightingChange: (mood: LightingMoodId) => void;
  onCaptureLook: () => void;
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Real-Time 2.5D/3D Photorealistic Spatial Mirror Shader:
 * - Multi-angle photographic turntable blending (-45 deg left <-> 0 deg front <-> +60 deg right-rear)
 *   with opposing depth-advected parallax flow so dragging feels fluid and volumetric
 * - Free drag-to-move panning (uPan) & continuous scroll-wheel zoom (0.88x..3.2x)
 * - Per-pixel Sobel surface-normal reconstruction + cylindrical body normals for true
 *   real-time Blinn-Phong specular & fabric micro-relief relighting driven by draggable key light (uLightPos)
 * - Leica micro-clarity unsharp enhancement on foreground garments
 * - Chromatic-locked, edge-sharp custom scanned garment & swatch transfer (zero bleed to skin/skirt)
 * - 4 studio lighting rigs + true in-shader 2.4x optical fabric macro loupe + before/after split divider
 */
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexCurr;
  uniform sampler2D uTexAdj;
  uniform sampler2D uTexPrev;
  uniform sampler2D uSwatchTex;
  uniform sampler2D uSwatchTex2;
  uniform float uHasAngles;
  uniform float uHasSwatch;
  uniform float uHasSwatch2;

  uniform vec2 uResolution;
  uniform float uImageAspect;

  // Interactive camera / figure manipulation & silky 5-angle optical-flow handoff
  uniform float uYaw;          // -1 (left 3/4) .. 0 (front) .. +1 (right/rear 3/4)
  uniform float uLocalYaw;     // -1 .. +1 continuous local 2.5D yaw inside active studio frame
  uniform float uHandoffMix;   // 0 when stationary; brief 0..0.48 ONLY during active turning across ~22° seam
  uniform float uHandoffDir;   // -1 or +1 turn direction for depth-advected alignment
  uniform float uAngularVel;   // smoothed angular speed for subtle motion-glide polish
  uniform float uPitch;        // -1 .. +1 vertical viewing tilt
  uniform vec2 uHoverTilt;     // subtle passive hover parallax
  uniform vec2 uPan;           // free drag pan offset
  uniform float uZoom;         // 0.88 .. 3.2
  uniform float uTime;

  // Interactive studio key light (screen/photo space 0..1)
  uniform vec2 uLightPos;
  uniform float uLightMode;    // 0 daylight, 1 golden, 2 runway-dark, 3 tokyo-night

  // Optical dressing curtain & before/after split
  uniform float uScanProgress;
  uniform float uSplitMode;
  uniform float uSplitX;

  // Parametric anthropometric body calibration & live virtual-self appearance
  uniform float uHeightScale;
  uniform float uShoulderScale;
  uniform float uWaistScale;
  uniform float uHipScale;
  uniform vec3 uSkinTone;      // target sRGB skin tone (baseline #E5C7B2)
  uniform vec3 uHairColor;     // target sRGB hair color (baseline #231F20)

  // Dual-zone chromatic-locked custom garment transfer
  uniform float uTintZone;     // 0 none, 1 outerwear, 2 top, 3 bottom, 4 dress
  uniform vec3 uTintColor;
  uniform vec3 uSourceColor;
  uniform float uTintZone2;
  uniform vec3 uTintColor2;
  uniform vec3 uSourceColor2;
  uniform float uOuterBottomY; // 0.425 for blazer/jacket hem, 0.255 for long coat hem
  uniform float uFabricSheen;  // specular multiplier by fabric (wool/knit/silk/leather)
  uniform float uFabricType;   // 0 wool, 1 knit, 2 denim, 3 silk, 4 cotton, 5 leather

  // True in-shader optical 2.4x fabric loupe
  uniform vec3 uLoupe;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  // Smooth anatomical 3D body volume depth field (0 = room wall, 1 = foreground figure)
  float bodyDepthField(vec2 p) {
    vec2 dh = (p - vec2(0.5, 0.81)) / vec2(0.088, 0.098);
    float head = exp(-dot(dh, dh) * 1.4);

    vec2 dt = (p - vec2(0.5, 0.61)) / vec2(0.165, 0.175);
    float torso = exp(-dot(dt, dt) * 1.2);

    vec2 dl = (p - vec2(0.5, 0.37)) / vec2(0.16, 0.24);
    float lower = exp(-dot(dl, dl) * 1.15);

    vec2 dp = (p - vec2(0.5, 0.10)) / vec2(0.25, 0.088);
    float plinth = exp(-dot(dp, dp) * 1.55) * 0.68;

    return clamp(max(max(head, torso), max(lower, plinth)), 0.0, 1.0);
  }

  // Gentle Gaussian-windowed anthropometric proportion warp strictly inside body envelope
  vec2 applyBodyCalibration(vec2 uv) {
    vec2 c = uv - vec2(0.5, 0.5);
    float centerMask = exp(-pow(c.x / 0.25, 2.0));

    float hDelta = (uHeightScale - 1.0) * 0.38;
    float yShift = (uv.y - 0.52) * (-hDelta) * centerMask * smoothstep(0.06, 0.22, uv.y) * smoothstep(0.96, 0.84, uv.y);

    float shoulderBand = exp(-pow((uv.y - 0.67) / 0.11, 2.0));
    float waistBand    = exp(-pow((uv.y - 0.54) / 0.08, 2.0));
    float hipBand      = exp(-pow((uv.y - 0.43) / 0.11, 2.0));

    float widthFactor = 1.0
      + (uShoulderScale - 1.0) * 0.44 * shoulderBand
      + (uWaistScale    - 1.0) * 0.46 * waistBand
      + (uHipScale      - 1.0) * 0.44 * hipBand;

    float xNew = 0.5 + mix(c.x, c.x / max(0.74, widthFactor), centerMask * 0.86);
    return vec2(xNew, clamp(uv.y + yShift, 0.002, 0.998));
  }

  // Sample dense 5-angle studio turntable with continuous 2.5D cylindrical perspective
  // and velocity-gated depth-advected motion compensation:
  // - Stationary at ANY angle -> uHandoffMix == 0.0 -> 100% single sharp photo, ZERO ghosting!
  // - Actively turning across a ~22° frame seam -> brief depth-aligned flow for liquid-smooth turns!
  vec3 sampleTurntable(vec2 uv, float depth) {
    float localY = uHasAngles < 0.5 ? uYaw : uLocalYaw;
    float c = uv.x - 0.5;
    // Continuous 3D cylindrical foreshortening + slight vertical horizon curve on foreground figure
    float squeeze = 1.0 + abs(localY) * 0.052 * depth;
    vec2 perspUv = vec2(
      clamp(0.5 + c * squeeze - localY * 0.015 * depth, 0.002, 0.998),
      clamp(uv.y + abs(c) * localY * 0.016 * depth, 0.002, 0.998)
    );

    if (uHasAngles < 0.5 || uHandoffMix <= 0.002) {
      return texture2D(uTexCurr, perspUv).rgb;
    }

    // Active-motion optical-flow depth advection aligns adjacent ~22° studio frames smoothly
    float shift = 0.024 * depth;
    vec2 uvA = clamp(perspUv + vec2(uHandoffDir * uHandoffMix * shift, 0.0), vec2(0.002), vec2(0.998));
    vec2 uvB = clamp(perspUv - vec2(uHandoffDir * (1.0 - uHandoffMix) * shift, 0.0), vec2(0.002), vec2(0.998));
    vec3 colA = texture2D(uTexCurr, uvA).rgb;
    vec3 colB = texture2D(uTexAdj, uvB).rgb;
    return mix(colA, colB, uHandoffMix);
  }

  // Chromatic-locked edge-sharp segmentation for custom scanned & mix-and-match garments
  float garmentZoneMaskFor(vec2 p, vec3 rgb, float zone, vec3 srcCol) {
    if (zone < 0.5) return 0.0;

    // Exclude plaster wall tones
    float wallDist = length(rgb - vec3(0.83, 0.79, 0.72));
    float notWall = smoothstep(0.11, 0.23, wallDist);

    // Exclude human skin tones (hands / neck / face)
    float skinScore = smoothstep(0.06, 0.16, rgb.r - rgb.b) * smoothstep(0.50, 0.72, rgb.r) * (1.0 - smoothstep(0.15, 0.34, abs(rgb.r - rgb.g - 0.10)));
    float notSkin = 1.0 - skinScore * 0.88;
    float faceY = smoothstep(0.77, 0.725, p.y);

    // Lighting-invariant chromaticity lock with wide shadow crease tolerance
    vec3 nRgb = normalize(rgb + vec3(0.08));
    vec3 nSrc = normalize(srcCol + vec3(0.08));
    float dirDist = length(nRgb - nSrc);
    float lumDiff = abs(luma(rgb) - luma(srcCol));
    float chromaRaw =
      (1.0 - smoothstep(0.15, 0.35, dirDist)) *
      (1.0 - smoothstep(0.28, 0.55, lumDiff));
    float chromaMatch = smoothstep(0.08, 0.45, chromaRaw);

    float dx = abs(p.x - 0.5);
    float bodyX = 1.0 - smoothstep(0.16, 0.27, dx);
    float zoneY = 0.0;

    if (zone < 1.5) {
      // Outerwear (silhouette-aware hem cutoff: blazer/vest/jacket hem vs long coat/trench hem)
      zoneY = smoothstep(uOuterBottomY - 0.018, uOuterBottomY + 0.025, p.y) * smoothstep(0.76, 0.69, p.y);
      return clamp(zoneY * bodyX * faceY * notWall * notSkin * chromaMatch, 0.0, 1.0);
    } else if (zone < 2.5) {
      // Top
      zoneY = smoothstep(0.47, 0.535, p.y) * smoothstep(0.76, 0.70, p.y);
      float coreX = 1.0 - smoothstep(0.12, 0.21, dx);
      return clamp(zoneY * coreX * faceY * notWall * notSkin * chromaMatch, 0.0, 1.0);
    } else if (zone < 3.5) {
      // Bottom — covers full high-waisted trousers & midi skirts while keeping shoes cleanly untouched
      zoneY = smoothstep(0.135, 0.175, p.y) * smoothstep(0.605, 0.555, p.y);
      float legX = 1.0 - smoothstep(0.115, 0.20, dx);
      return clamp(zoneY * legX * notWall * notSkin * chromaMatch, 0.0, 1.0);
    } else {
      // Dress
      zoneY = smoothstep(0.145, 0.21, p.y) * smoothstep(0.76, 0.70, p.y);
      float dressX = 1.0 - smoothstep(0.13, 0.22, dx);
      return clamp(zoneY * dressX * faceY * notWall * notSkin * chromaMatch, 0.0, 1.0);
    }
  }

  // Real-time photorealistic virtual-self skin tone & hair hue grading
  vec3 applyVirtualSelfGrading(vec3 rgb, vec2 p) {
    vec3 outCol = rgb;

    // 1. Natural skin tone shift (face, neck, hands, ankles) relative to baseline #E5C7B2
    vec3 baseSkin = vec3(0.898, 0.780, 0.698);
    float skinDelta = length(uSkinTone - baseSkin);
    if (skinDelta > 0.02) {
      float bodyEnv = exp(-pow((p.x - 0.5) / 0.17, 2.0)) * smoothstep(0.08, 0.16, p.y) * smoothstep(0.92, 0.85, p.y);
      float wallDist = length(rgb - vec3(0.83, 0.79, 0.72));
      float isSkin =
        smoothstep(0.05, 0.14, rgb.r - rgb.b) *
        smoothstep(0.42, 0.66, rgb.r) *
        (1.0 - smoothstep(0.12, 0.28, abs(rgb.r - rgb.g - 0.10))) *
        smoothstep(0.07, 0.17, wallDist) *
        bodyEnv;
      if (isSkin > 0.01) {
        vec3 ratio = clamp(uSkinTone / max(baseSkin, vec3(0.15)), vec3(0.52), vec3(1.16));
        outCol = mix(outCol, clamp(outCol * ratio, 0.0, 1.0), isSkin * 0.72);
      }
    }

    // 2. Subtle hair tone & sheen shift inside upper-head silhouette relative to baseline #231F20
    vec3 baseHair = vec3(0.137, 0.122, 0.125);
    float hairDelta = length(uHairColor - baseHair);
    if (hairDelta > 0.03) {
      vec2 hd = (p - vec2(0.5, 0.815)) / vec2(0.11, 0.115);
      float headRegion = exp(-dot(hd, hd) * 1.35) * smoothstep(0.69, 0.74, p.y);
      float isDarkHair = (1.0 - smoothstep(0.16, 0.34, luma(rgb))) * headRegion;
      if (isDarkHair > 0.01) {
        float lum = luma(rgb);
        vec3 gradedHair = mix(rgb, uHairColor * (0.55 + lum * 2.6), 0.62);
        outCol = mix(outCol, clamp(gradedHair, 0.0, 1.0), isDarkHair * 0.78);
      }
    }

    return outCol;
  }

  // Smooth Leica filmic highlight shoulder so ivory silk & sunlit wool never clip to harsh white
  vec3 filmicRollOff(vec3 c) {
    vec3 excess = max(c - vec3(0.86), vec3(0.0));
    return min(c, vec3(0.86)) + excess / (vec3(1.0) + excess * 2.25);
  }

  // Real-time Sobel micro-normal reconstruction + Blinn-Phong studio relighting + Leica optical polish
  vec3 applyMicroReliefRelighting(vec3 col, vec2 p, float depth, vec2 texel) {
    // 4-tap luminance gradient for authentic fabric weave & fold micro-normals
    vec3 cL = sampleTurntable(clamp(p - vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)), depth);
    vec3 cR = sampleTurntable(clamp(p + vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)), depth);
    vec3 cD = sampleTurntable(clamp(p - vec2(0.0, texel.y), vec2(0.002), vec2(0.998)), depth);
    vec3 cU = sampleTurntable(clamp(p + vec2(0.0, texel.y), vec2(0.002), vec2(0.998)), depth);

    float gx = luma(cR) - luma(cL);
    float gy = luma(cU) - luma(cD);

    // Optical Leica 50mm f/2.8 separation: crisp micro-clarity on foreground textiles + gentle studio wall softness
    vec3 blur4 = (cL + cR + cD + cU) * 0.25;
    float bgSoftMask = (1.0 - smoothstep(0.05, 0.28, depth)) * 0.26;
    col = mix(col, blur4, bgSoftMask);
    col = clamp(col + (col - blur4) * 0.25 * depth, 0.0, 1.0);

    // Procedural high-frequency fabric micro-weave & anisotropic sheen (crisp on zoom & 2.4x loupe)
    float detailGain = clamp((uZoom - 0.85) * 0.58 + (uLoupe.z > 0.5 ? 0.58 : 0.26), 0.20, 1.0);
    float garmentBody = smoothstep(0.36, 0.78, depth) * smoothstep(0.14, 0.22, p.y) * smoothstep(0.74, 0.66, p.y);
    float weaveSignal = 0.0;
    if (uFabricType < 0.5) {
      // 0: Worsted Wool — diagonal fine twill
      weaveSignal = sin((p.x * 520.0 + p.y * 520.0)) * 0.55 + sin((p.x * 260.0 - p.y * 260.0)) * 0.25;
    } else if (uFabricType < 1.5) {
      // 1: Merino Knit — fine vertical rib
      weaveSignal = sin(p.x * 420.0) * 0.75 + sin(p.y * 620.0) * 0.2;
    } else if (uFabricType < 2.5) {
      // 2: Selvedge Denim — crisp 45° twill
      weaveSignal = sin((p.x * 480.0 - p.y * 480.0)) * 0.8;
    } else if (uFabricType < 3.5) {
      // 3: Heavy Silk / Brocade / Velvet — ultra-fine sheen weft
      weaveSignal = sin(p.y * 740.0) * 0.38 + sin((p.x * 360.0 + p.y * 360.0)) * 0.22;
    } else if (uFabricType < 4.5) {
      // 4: Crisp Poplin Cotton — balanced micro cross-weave
      weaveSignal = sin(p.x * 560.0) * sin(p.y * 560.0) * 0.65;
    } else {
      // 5: Calfskin Leather — soft pebble micro-grain
      weaveSignal = sin(p.x * 390.0 + sin(p.y * 310.0) * 1.4) * 0.55;
    }
    col = clamp(col * (1.0 + weaveSignal * 0.019 * garmentBody * detailGain), 0.0, 1.0);

    // Cylindrical body macro-normal blended with Sobel fabric fold micro-normal
    vec3 bodyNormal = normalize(vec3((p.x - 0.5) * 1.9 + uYaw * 0.45, (p.y - 0.55) * 0.5, 1.0));
    vec3 microNormal = normalize(vec3(-gx * 4.0, -gy * 4.0, 1.0));
    vec3 N = normalize(mix(bodyNormal, microNormal, 0.60 * depth));

    // Interactive key-light vector driven by uLightPos (draggable in Move-Light mode)
    vec3 L = normalize(vec3((uLightPos.x - p.x) * 1.65, (uLightPos.y - p.y) * 1.35, 0.62));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    float ndotl = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), mix(18.0, 46.0, uFabricSheen)) * (0.08 + uFabricSheen * 0.16) * depth;
    // Soft Fresnel grazing catch-light along fabric folds & silhouette edge (elevates silk, velvet & jacquard)
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3) * (0.04 + uFabricSheen * 0.075) * garmentBody;
    float contourRim = smoothstep(0.24, 0.66, depth) * (1.0 - smoothstep(0.68, 0.96, depth)) * smoothstep(0.12, 0.25, p.y);
    float plinthBounce = smoothstep(0.32, 0.08, p.y) * depth;
    float lum = luma(col);

    // Subtle interactive key-light directional shading lift
    float lightFalloff = exp(-distance(p, uLightPos) * 1.35);
    float keyLift = mix(0.92, 1.11, ndotl * 0.65 + lightFalloff * 0.35);

    if (uLightMode < 0.5) {
      // 0: Daylight Salon — crisp balanced natural light + tactile fabric specular glints & studio rim separation
      vec3 lit = col * mix(1.0, keyLift, 0.46 * depth);
      lit += vec3(1.0, 0.99, 0.96) * (spec * 0.74 + fresnel * 0.90 + contourRim * 0.032);
      lit += vec3(0.98, 0.95, 0.89) * plinthBounce * 0.025;
      return filmicRollOff(lit);
    } else if (uLightMode < 1.5) {
      // 1: Golden Hour — 3600K sun + diagonal architectural Venetian window-blind sunbeams + warm stone bounce
      float diag = (p.x * 0.85 + p.y * 0.62) * 9.5 + (uLightPos.x - 0.5) * 2.4 + uYaw * 0.7;
      float blinds = smoothstep(0.15, 0.85, sin(diag) * 0.5 + 0.5);
      float sunBeam = mix(0.84, 1.19, blinds * smoothstep(0.05, 0.95, p.x + 0.25));
      vec3 warm = col * vec3(1.09, 0.99, 0.86) * sunBeam * mix(0.95, keyLift, 0.5);
      warm += vec3(1.0, 0.82, 0.54) * (spec * 1.15 + fresnel * 0.65);
      float rim = smoothstep(0.32, 0.85, depth) * exp(-pow((p.x - 0.36) / 0.14, 2.0)) * 0.10;
      warm += vec3(1.0, 0.76, 0.44) * (rim + contourRim * 0.05 + plinthBounce * 0.045);
      return filmicRollOff(warm);
    } else if (uLightMode < 2.5) {
      // 2: Runway Dark — sculpted gallery spotlight anchored to interactive key light + crisp contour separation
      float spotDist = length((p - vec2(mix(0.5, uLightPos.x, 0.55), mix(0.56, uLightPos.y, 0.35))) * vec2(1.42, 0.92));
      float spot = smoothstep(0.88, 0.14, spotDist);
      float figureLift = mix(0.20, 1.10, clamp(spot * 0.88 + depth * 0.32, 0.0, 1.0));
      vec3 moody = col * figureLift * mix(0.94, keyLift, 0.55);
      moody = mix(vec3(0.032, 0.036, 0.046), moody, 0.94);
      moody += vec3(0.88, 0.92, 1.0) * (spec * 1.38 + fresnel * 0.95 + contourRim * 0.065 + smoothstep(0.45, 0.92, depth) * smoothstep(0.30, 0.85, lum) * 0.055);
      moody += vec3(0.78, 0.74, 0.66) * plinthBounce * 0.035;
      return filmicRollOff(moody);
    } else {
      // 3: Tokyo Rainy Night — deep indigo ambiance + dual amber/cyan directional rim & normal specular
      vec3 nightBase = col * vec3(0.56, 0.64, 0.84) * mix(0.44, 1.06, depth) * mix(0.95, keyLift, 0.5);
      float leftRim = smoothstep(0.35, 0.88, depth) * smoothstep(0.60, 0.34, p.x);
      float rightRim = smoothstep(0.35, 0.88, depth) * smoothstep(0.40, 0.66, p.x);
      nightBase += vec3(1.0, 0.62, 0.34) * (leftRim * (0.11 + lum * 0.10) + contourRim * smoothstep(0.55, 0.35, p.x) * 0.07);
      nightBase += vec3(0.28, 0.74, 1.0) * (rightRim * (0.11 + lum * 0.09) + contourRim * smoothstep(0.45, 0.65, p.x) * 0.07);
      nightBase += vec3(0.65, 0.82, 1.0) * (spec * 1.25 + fresnel * 0.75);
      float bgOnly = 1.0 - smoothstep(0.15, 0.5, depth);
      float bokeh = smoothstep(0.86, 0.98, sin(p.x * 19.0 + uTime * 0.35) * cos(p.y * 14.0 - uTime * 0.25));
      nightBase += vec3(0.85, 0.68, 0.52) * bokeh * bgOnly * 0.13;
      return filmicRollOff(nightBase);
    }
  }

  vec3 renderMirrorAt(vec2 screenUv, float viewAspect, bool highDetail) {
    vec2 centered = screenUv - 0.5;
    if (viewAspect > uImageAspect) {
      centered.x *= viewAspect / uImageAspect;
    } else {
      centered.y *= uImageAspect / viewAspect;
    }

    // Apply free drag-to-move panning & continuous zoom
    float effectiveZoom = uZoom * 1.03;
    vec2 baseUv = (centered - uPan) / effectiveZoom + vec2(0.5, 0.5);

    if (baseUv.x < 0.0 || baseUv.x > 1.0 || baseUv.y < 0.0 || baseUv.y > 1.0) {
      vec3 frameBg = uLightMode > 1.5 ? vec3(0.08, 0.085, 0.10) : vec3(0.89, 0.88, 0.85);
      float edgeDist = max(max(-baseUv.x, baseUv.x - 1.0), max(-baseUv.y, baseUv.y - 1.0));
      float shadow = exp(-edgeDist * 45.0) * 0.15;
      return frameBg - shadow;
    }

    // 1. Body proportion calibration warp
    vec2 calUv = applyBodyCalibration(baseUv);

    // 2. Real-time volumetric 2.5D/3D depth parallax (per-frame continuous local yaw + pitch + hover + breathing)
    float depth = bodyDepthField(calUv);
    float localY = uHasAngles < 0.5 ? uYaw : uLocalYaw;
    float parallaxGain = uHasAngles < 0.5 ? 0.044 : 0.036;
    vec2 dragParallax = vec2(localY * parallaxGain, uPitch * 0.024) * (depth - 0.32);
    vec2 hoverParallax = uHoverTilt * (depth - 0.35) * vec2(0.014, 0.009);
    // Subtle natural breathing micro-cadence on upper torso
    float breath = sin(uTime * 1.35) * 0.0018 * exp(-pow((calUv.y - 0.63) / 0.14, 2.0)) * depth;

    vec2 sampleUv = clamp(calUv + dragParallax + hoverParallax + vec2(0.0, breath), vec2(0.002), vec2(0.998));

    vec3 colCurr = sampleTurntable(sampleUv, depth);
    vec3 colPrev = texture2D(uTexPrev, sampleUv).rgb;

    // 3. Dual-zone chromatic-locked custom scanned & mix-and-match fabric transfer
    vec3 origCurr = colCurr;
    if (uTintZone > 0.5) {
      float zMask = garmentZoneMaskFor(sampleUv, origCurr, uTintZone, uSourceColor);
      if (zMask > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.14, luma(uSourceColor));
        float foldDelta = clamp((lum - srcLum) / max(0.16, srcLum), -0.55, 0.65);

        vec3 targetFabric = uTintColor;
        if (uHasSwatch > 0.5) {
          vec2 tileUv = fract(sampleUv * vec2(7.0, 9.0));
          vec3 swatchSample = texture2D(uSwatchTex, tileUv).rgb;
          targetFabric = mix(uTintColor, swatchSample, 0.74);
        }
        vec3 draped = targetFabric * clamp(0.89 + foldDelta * 0.30, 0.50, 1.18);
        colCurr = mix(colCurr, draped, zMask * 0.94);
      }
    }
    if (uTintZone2 > 0.5) {
      float zMask2 = garmentZoneMaskFor(sampleUv, origCurr, uTintZone2, uSourceColor2);
      if (zMask2 > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.14, luma(uSourceColor2));
        float foldDelta = clamp((lum - srcLum) / max(0.16, srcLum), -0.55, 0.65);

        vec3 targetFabric2 = uTintColor2;
        if (uHasSwatch2 > 0.5) {
          vec2 tileUv = fract(sampleUv * vec2(7.0, 9.0));
          vec3 swatchSample2 = texture2D(uSwatchTex2, tileUv).rgb;
          targetFabric2 = mix(uTintColor2, swatchSample2, 0.74);
        }
        vec3 draped2 = targetFabric2 * clamp(0.89 + foldDelta * 0.30, 0.50, 1.18);
        colCurr = mix(colCurr, draped2, zMask2 * 0.92);
      }
    }

    // 3.5 Live virtual-self skin tone & hair hue grading
    colCurr = applyVirtualSelfGrading(colCurr, sampleUv);

    // 4. Optical dressing scan-curtain wipe OR Before/After Split Comparison
    vec3 finalCol = colCurr;
    if (uSplitMode > 0.5) {
      finalCol = screenUv.x < uSplitX ? colPrev : colCurr;
      float lineDist = abs(screenUv.x - uSplitX);
      if (lineDist < 0.0022) {
        finalCol = mix(finalCol, vec3(0.96, 0.94, 0.89), 0.92);
      }
    } else if (uScanProgress < 0.999) {
      // Silky editorial crossfade blended with a soft vertical champagne-gold light veil
      float ease = uScanProgress * uScanProgress * (3.0 - 2.0 * uScanProgress);
      float beamY = 1.08 - ease * 1.16;
      float veil = smoothstep(beamY - 0.22, beamY + 0.22, sampleUv.y);
      float blendFactor = clamp(mix(ease, veil, 0.58), 0.0, 1.0);
      finalCol = mix(colPrev, colCurr, blendFactor);
      float hairline = exp(-abs(sampleUv.y - beamY) * 58.0) * sin(uScanProgress * 3.14159);
      finalCol += vec3(0.88, 0.80, 0.62) * hairline * 0.28;
    }

    // 5. Real-time Sobel Normal-Map Relighting & Studio Atmosphere
    vec2 texel = highDetail ? vec2(0.0011, 0.0014) : vec2(0.0018, 0.0022);
    return applyMicroReliefRelighting(finalCol, sampleUv, depth, texel);
  }

  void main() {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    vec3 finalCol = renderMirrorAt(vUv, viewAspect, true);

    // Subtle photographic corner vignette for Leica lens polish
    float vig = 1.0 - smoothstep(0.65, 1.28, length((vUv - 0.5) * 1.32)) * 0.12;
    finalCol *= vig;

    // 6. True Optical 2.4x Fabric Macro Loupe rendered directly in WebGL
    if (uLoupe.z > 0.5) {
      vec2 delta = (vUv - uLoupe.xy) * vec2(viewAspect, 1.0);
      float dist = length(delta);
      float radius = 0.105;

      if (dist < radius) {
        vec2 magUv = uLoupe.xy + (vUv - uLoupe.xy) / 2.45;
        vec3 magCol = renderMirrorAt(magUv, viewAspect, true);
        float rimGlass = smoothstep(radius * 0.72, radius, dist);
        magCol = mix(magCol, magCol * 1.06 + vec3(0.02), rimGlass * 0.5);
        finalCol = magCol;
      } else if (dist < radius + 0.0032) {
        finalCol = vec3(0.96, 0.95, 0.92);
      } else if (dist < radius + 0.015) {
        float sh = 1.0 - smoothstep(radius + 0.0032, radius + 0.015, dist);
        finalCol *= (1.0 - sh * 0.32);
      }
    }

    gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
  }
`;

export const SpatialMirrorStage = forwardRef<
  SpatialMirrorHandle,
  SpatialMirrorStageProps
>(function SpatialMirrorStage(
  {
    profile,
    wardrobe,
    outfit,
    wornList,
    focusCategory = null,
    lightingMood,
    onLightingChange,
    onCaptureLook,
  },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageBoxRef = useRef<HTMLDivElement | null>(null);

  const [interactMode, setInteractMode] = useState<MirrorInteractMode>('turn');
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [splitMode, setSplitMode] = useState(false);
  const [splitX, setSplitX] = useState(0.5);
  const [showCallouts, setShowCallouts] = useState(true);
  const [showRuler, setShowRuler] = useState(false);
  const [rulerFlash, setRulerFlash] = useState(false);
  const [autoTurn, setAutoTurn] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglFallback, setWebglFallback] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Throttled HUD readout synced from live camera refs (never updated at 60Hz!)
  const [hudView, setHudView] = useState<MirrorViewState>(INITIAL_MIRROR_VIEW);

  const [loupePos, setLoupePos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0.5,
    y: 0.5,
    visible: false,
  });

  const resolvedLook = useMemo(
    () => resolveMirrorLook(outfit, wardrobe, focusCategory),
    [outfit, wardrobe, focusCategory],
  );
  const activeTurntableUrls = useMemo(() => {
    const { asset } = resolvedLook;
    if (asset.turntableUrls && asset.turntableUrls.length >= 3) {
      return asset.turntableUrls;
    }
    if (asset.leftImageUrl && asset.rightImageUrl) {
      return [asset.leftImageUrl, asset.imageUrl, asset.rightImageUrl];
    }
    return [asset.imageUrl];
  }, [resolvedLook]);
  const hasMultiAngle = activeTurntableUrls.length > 1;

  // Persistent Three.js WebGL & physics refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const uniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const textureLoaderRef = useRef<THREE.TextureLoader | null>(null);
  const textureCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const pendingLoadsRef = useRef<Map<string, Array<(tex: THREE.Texture) => void>>>(new Map());
  const turntableFramesRef = useRef<THREE.Texture[]>([]);
  const angularSpeedRef = useRef(0);
  const currentUrlRef = useRef<string>('');
  const requestRenderRef = useRef<() => void>(() => {});
  const isSoftwareGlRef = useRef(false);

  // Physics state refs for silky zero-GC damping, flick momentum & showroom auto-turn
  const targetViewRef = useRef<MirrorViewState>({ ...INITIAL_MIRROR_VIEW });
  const currentViewRef = useRef<MirrorViewState>({ ...INITIAL_MIRROR_VIEW });
  const targetHoverRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const currentHoverRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const autoTurnRef = useRef(false);
  const autoTurnTimeRef = useRef(0);
  const velocityRef = useRef<MirrorVelocity>({ yaw: 0, panX: 0, panY: 0 });
  const momentumActiveRef = useRef(false);
  const hasMountedMeasurementsRef = useRef(false);
  const scanAnimRef = useRef<{ active: boolean; progress: number }>({
    active: false,
    progress: 1.0,
  });

  // Pointer drag tracking refs
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
    lastY: number;
    lastTimeMs: number;
    forcePan: boolean;
  }>({ active: false, pointerId: null, lastX: 0, lastY: 0, lastTimeMs: 0, forcePan: false });
  const lastHudSyncRef = useRef(0);

  const syncHudThrottled = (force = false) => {
    const now = performance.now();
    if (!force && now - lastHudSyncRef.current < 85) return;
    lastHudSyncRef.current = now;
    setHudView({ ...targetViewRef.current });
  };

  useImperativeHandle(ref, () => ({
    captureSnapshot: () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return null;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
  }));

  // Deduplicated texture loader with GPU cache so rapid outfit clicks never duplicate or stall
  const loadMirrorTexture = (url: string, onLoaded?: (tex: THREE.Texture) => void) => {
    const cached = textureCacheRef.current.get(url);
    if (cached) {
      onLoaded?.(cached);
      return;
    }
    const existingPending = pendingLoadsRef.current.get(url);
    if (existingPending) {
      if (onLoaded) existingPending.push(onLoaded);
      return;
    }
    const callbacks: Array<(tex: THREE.Texture) => void> = onLoaded ? [onLoaded] : [];
    pendingLoadsRef.current.set(url, callbacks);

    if (!textureLoaderRef.current) {
      textureLoaderRef.current = new THREE.TextureLoader();
    }
    textureLoaderRef.current.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        const renderer = rendererRef.current;
        if (renderer) {
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        }
        textureCacheRef.current.set(url, tex);
        const queued = pendingLoadsRef.current.get(url) ?? [];
        pendingLoadsRef.current.delete(url);
        for (const cb of queued) {
          cb(tex);
        }
      },
      undefined,
      () => {
        pendingLoadsRef.current.delete(url);
      },
    );
  };

  // 1. Mount Three.js WebGL 2.5D/3D Mirror Pipeline ONCE + Preload all studio assets
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));

    const initW = Math.max(container.clientWidth, 320);
    const initH = Math.max(container.clientHeight, 360);
    renderer.setSize(initW, initH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFallback(true);
    };
    const onContextRestored = () => {
      setWebglFallback(false);
      requestRenderRef.current();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    cameraRef.current = camera;

    const placeholderData = new Uint8Array([229, 227, 221, 255]);
    const placeholderTex = new THREE.DataTexture(placeholderData, 1, 1);
    placeholderTex.colorSpace = THREE.NoColorSpace;
    placeholderTex.needsUpdate = true;

    const uniforms: Record<string, THREE.IUniform> = {
      uTexCurr: { value: placeholderTex },
      uTexAdj: { value: placeholderTex },
      uTexPrev: { value: placeholderTex },
      uSwatchTex: { value: placeholderTex },
      uSwatchTex2: { value: placeholderTex },
      uHasAngles: { value: 0.0 },
      uHasSwatch: { value: 0.0 },
      uHasSwatch2: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(initW, initH) },
      uImageAspect: { value: 0.75 },
      uYaw: { value: 0.0 },
      uLocalYaw: { value: 0.0 },
      uHandoffMix: { value: 0.0 },
      uHandoffDir: { value: 1.0 },
      uAngularVel: { value: 0.0 },
      uPitch: { value: 0.0 },
      uHoverTilt: { value: new THREE.Vector2(0, 0) },
      uPan: { value: new THREE.Vector2(0, 0) },
      uZoom: { value: 1.0 },
      uTime: { value: 0.0 },
      uLightPos: { value: new THREE.Vector2(INITIAL_MIRROR_VIEW.lightX, INITIAL_MIRROR_VIEW.lightY) },
      uLightMode: { value: 0.0 },
      uScanProgress: { value: 1.0 },
      uSplitMode: { value: 0.0 },
      uSplitX: { value: 0.5 },
      uHeightScale: { value: 1.0 },
      uShoulderScale: { value: 1.0 },
      uWaistScale: { value: 1.0 },
      uHipScale: { value: 1.0 },
      uSkinTone: { value: new THREE.Color('#E5C7B2').convertLinearToSRGB() },
      uHairColor: { value: new THREE.Color('#231F20').convertLinearToSRGB() },
      uTintZone: { value: 0.0 },
      uTintColor: { value: new THREE.Color('#5B252C') },
      uSourceColor: { value: new THREE.Color('#36383B') },
      uTintZone2: { value: 0.0 },
      uTintColor2: { value: new THREE.Color('#B8B2A6') },
      uSourceColor2: { value: new THREE.Color('#243146') },
      uOuterBottomY: { value: 0.425 },
      uFabricSheen: { value: 0.35 },
      uFabricType: { value: 0.0 },
      uLoupe: { value: new THREE.Vector3(0.5, 0.5, 0.0) },
    };
    uniformsRef.current = uniforms;

    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(geo, mat);
    scene.add(quad);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Gentle low-priority preloader for front look photos ONLY so user clicks ALWAYS
    // get 100% network + JPEG decode priority without queueing behind background loads.
    let preloadTimer = 0;
    const frontUrls = MIRROR_LOOK_ASSETS.map((a) => a.imageUrl);
    let preloadIdx = 0;
    const preloadNextBatch = () => {
      if (unmounted || preloadIdx >= frontUrls.length) return;
      const nextPreload = frontUrls[preloadIdx++];
      if (nextPreload) loadMirrorTexture(nextPreload);
      if (preloadIdx < frontUrls.length) {
        preloadTimer = window.setTimeout(preloadNextBatch, 380);
      }
    };
    preloadTimer = window.setTimeout(preloadNextBatch, 1000);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let unmounted = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 24);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (unmounted) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 4);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 24);
        }
      };
      frameId = window.setTimeout(poll, 4);
    }

    const requestRender = () => {
      if (unmounted) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (unmounted) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        let needsMore = false;
        uniforms.uTime.value = (uniforms.uTime.value as number) + dt;

        // Showroom auto-turn gentle pendulum showcase (auto-yields when user grabs/drags)
        if (autoTurnRef.current && !dragStateRef.current.active) {
          autoTurnTimeRef.current += dt;
          targetViewRef.current = {
            ...targetViewRef.current,
            yaw: computeAutoTurnYaw(autoTurnTimeRef.current),
          };
          needsMore = true;
          syncHudThrottled(false);
        }

        // Physical flick drag momentum glide after releasing pointer
        if (momentumActiveRef.current && !dragStateRef.current.active) {
          const res = stepMomentum(targetViewRef.current, velocityRef.current, dt);
          targetViewRef.current = res.state;
          velocityRef.current = res.vel;
          momentumActiveRef.current = res.active;
          if (res.active) {
            needsMore = true;
            syncHudThrottled(false);
          } else {
            // Settle cleanly off exact frame-switch seam when glide stops
            const frames = turntableFramesRef.current;
            const settledYaw = settleTurntableYaw(
              targetViewRef.current.yaw,
              frames.length > 1,
              Math.max(1, frames.length),
            );
            if (settledYaw !== targetViewRef.current.yaw) {
              targetViewRef.current = { ...targetViewRef.current, yaw: settledYaw };
              needsMore = true;
            }
            syncHudThrottled(true);
          }
        }

        // Silky critically-damped spring interpolation (snappy on software GL)
        const alpha = isSoftwareGl ? 0.62 : 1 - Math.exp(-11.5 * dt);
        const cur = currentViewRef.current;
        const tgt = targetViewRef.current;
        const prevYaw = cur.yaw;

        const dampProp = (key: keyof MirrorViewState) => {
          const next = cur[key] + (tgt[key] - cur[key]) * alpha;
          cur[key] = next;
          if (Math.abs(tgt[key] - next) > 0.002) {
            needsMore = true;
          } else {
            cur[key] = tgt[key];
          }
        };

        dampProp('yaw');
        dampProp('pitch');
        dampProp('panX');
        dampProp('panY');
        dampProp('zoom');
        dampProp('lightX');
        dampProp('lightY');

        // Smooth instantaneous angular speed; decays cleanly to 0 at rest so handoffMix -> 0 (zero ghosting!)
        const instAngularSpeed = Math.abs(cur.yaw - prevYaw) / dt;
        const velDecay = isSoftwareGl ? 0.35 : Math.exp(-14 * dt);
        angularSpeedRef.current =
          angularSpeedRef.current * velDecay + instAngularSpeed * (1 - velDecay);
        if (angularSpeedRef.current > 0.03) {
          needsMore = true;
        } else {
          angularSpeedRef.current = 0;
        }

        // Resolve active studio frame + optional velocity-gated optical-flow handoff
        const frames = turntableFramesRef.current;
        const sample = resolveTurntableSample(
          cur.yaw,
          frames.length,
          angularSpeedRef.current,
        );
        if (frames.length > 1) {
          uniforms.uTexCurr.value = frames[sample.primaryIndex];
          uniforms.uTexAdj.value = frames[sample.adjacentIndex];
        }
        uniforms.uYaw.value = cur.yaw;
        uniforms.uLocalYaw.value = sample.localYaw;
        uniforms.uHandoffMix.value = sample.handoffMix;
        uniforms.uHandoffDir.value = sample.handoffDir;
        uniforms.uAngularVel.value = angularSpeedRef.current;
        uniforms.uPitch.value = cur.pitch;
        (uniforms.uPan.value as THREE.Vector2).set(cur.panX, cur.panY);
        uniforms.uZoom.value = cur.zoom;
        (uniforms.uLightPos.value as THREE.Vector2).set(cur.lightX, cur.lightY);

        // Passive hover tilt damping
        const hAlpha = isSoftwareGl ? 0.55 : 1 - Math.exp(-10 * dt);
        currentHoverRef.current.x +=
          (targetHoverRef.current.x - currentHoverRef.current.x) * hAlpha;
        currentHoverRef.current.y +=
          (targetHoverRef.current.y - currentHoverRef.current.y) * hAlpha;
        (uniforms.uHoverTilt.value as THREE.Vector2).set(
          currentHoverRef.current.x,
          currentHoverRef.current.y,
        );
        if (
          Math.abs(targetHoverRef.current.x - currentHoverRef.current.x) > 0.005 ||
          Math.abs(targetHoverRef.current.y - currentHoverRef.current.y) > 0.005
        ) {
          needsMore = true;
        }

        // Snappy optical scan-curtain transition (~210ms on real GPU; instant on software GL)
        if (scanAnimRef.current.active) {
          scanAnimRef.current.progress = isSoftwareGl
            ? 1.0
            : Math.min(1.0, scanAnimRef.current.progress + dt * 4.8);
          uniforms.uScanProgress.value = scanAnimRef.current.progress;
          if (scanAnimRef.current.progress >= 1.0) {
            scanAnimRef.current.active = false;
          } else {
            needsMore = true;
          }
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (!unmounted && (renderDirty || needsMore)) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(280, Math.floor(entry.contentRect.height));
      renderer.setSize(w, h);
      (uniforms.uResolution.value as THREE.Vector2).set(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      unmounted = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearTimeout(preloadTimer);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      for (const tex of textureCacheRef.current.values()) {
        tex.dispose();
      }
      textureCacheRef.current.clear();
      pendingLoadsRef.current.clear();
      placeholderTex.dispose();
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync Front + Multi-Angle Turntable Textures + Chromatic Fabric Transfer
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;

    let cancelled = false;
    const nextUrl = resolvedLook.asset.imageUrl;
    const hasPreviousLook = currentUrlRef.current.length > 0;
    const isNewLook = hasPreviousLook && nextUrl !== currentUrlRef.current;

    // Immediately clear stale turntable frames when switching to a different look
    if (isNewLook || activeTurntableUrls.length <= 1) {
      turntableFramesRef.current = [];
      uniforms.uHasAngles.value = 0.0;
    }
    if (isNewLook && activeTurntableUrls.length <= 1 && Math.abs(targetViewRef.current.yaw) > 0.04) {
      targetViewRef.current = { ...targetViewRef.current, yaw: 0 };
      syncHudThrottled(true);
    }

    loadMirrorTexture(nextUrl, (tex) => {
      if (cancelled) return;
      const u = uniformsRef.current;
      if (!u) return;

      if (isNewLook && u.uTexCurr.value !== tex) {
        u.uTexPrev.value = u.uTexCurr.value;
        u.uTexCurr.value = tex;
        u.uTexAdj.value = tex;
        currentUrlRef.current = nextUrl;
        if (isSoftwareGlRef.current) {
          scanAnimRef.current = { active: false, progress: 1.0 };
          u.uScanProgress.value = 1.0;
        } else {
          scanAnimRef.current = { active: true, progress: 0.0 };
          u.uScanProgress.value = 0.0;
        }
      } else {
        u.uTexCurr.value = tex;
        u.uTexAdj.value = tex;
        if (!hasPreviousLook || !u.uTexPrev.value || u.uTexPrev.value === u.uSwatchTex.value) {
          u.uTexPrev.value = tex;
        }
        currentUrlRef.current = nextUrl;
      }
      requestRenderRef.current();
    });

    // Bind dense 5-angle (or 3-angle) studio turntable textures for this look
    if (activeTurntableUrls.length > 1) {
      const loadedSlots: Array<THREE.Texture | null> = new Array(
        activeTurntableUrls.length,
      ).fill(null);
      let loadedCount = 0;

      activeTurntableUrls.forEach((url, idx) => {
        loadMirrorTexture(url, (tex) => {
          if (cancelled) return;
          if (!loadedSlots[idx]) {
            loadedSlots[idx] = tex;
            loadedCount += 1;
          }
          if (loadedCount === activeTurntableUrls.length) {
            const ready = loadedSlots as THREE.Texture[];
            turntableFramesRef.current = ready;
            const u = uniformsRef.current;
            if (u) {
              u.uHasAngles.value = 1.0;
              requestRenderRef.current();
            }
          }
        });
      });
    } else {
      turntableFramesRef.current = [];
      uniforms.uHasAngles.value = 0.0;
    }

    // Dual-zone chromatic-locked custom fabric transfer uniforms
    const zoneToIndex = (z: string) =>
      z === 'outerwear' ? 1 : z === 'top' ? 2 : z === 'bottom' ? 3 : z === 'dress' ? 4 : 0;

    uniforms.uTintZone.value = zoneToIndex(resolvedLook.tintZone);
    if (resolvedLook.tintColor) {
      (uniforms.uTintColor.value as THREE.Color)
        .set(resolvedLook.tintColor)
        .convertLinearToSRGB();
    }
    if (resolvedLook.sourceColor) {
      (uniforms.uSourceColor.value as THREE.Color)
        .set(resolvedLook.sourceColor)
        .convertLinearToSRGB();
    }

    uniforms.uTintZone2.value = zoneToIndex(resolvedLook.secondaryTintZone);
    if (resolvedLook.secondaryTintColor) {
      (uniforms.uTintColor2.value as THREE.Color)
        .set(resolvedLook.secondaryTintColor)
        .convertLinearToSRGB();
    }
    if (resolvedLook.secondarySourceColor) {
      (uniforms.uSourceColor2.value as THREE.Color)
        .set(resolvedLook.secondarySourceColor)
        .convertLinearToSRGB();
    }

    const outerId = resolvedLook.asset.outerwearId;
    uniforms.uOuterBottomY.value =
      outerId === 'camel-wool-coat' || outerId === 'sage-storm-trench'
        ? 0.22
        : outerId === 'charcoal-arch-blazer'
          ? 0.42
          : 0.48;

    // Specular sheen factor based on active fabric (silk & leather catch sharper highlights)
    const sheenByFabric: Record<Garment['fabric'], number> = {
      silk: 0.85,
      leather: 0.78,
      denim: 0.34,
      cotton: 0.38,
      wool: 0.28,
      knit: 0.24,
    };
    const typeByFabric: Record<Garment['fabric'], number> = {
      wool: 0,
      knit: 1,
      denim: 2,
      silk: 3,
      cotton: 4,
      leather: 5,
    };
    const dominantFabric =
      resolvedLook.tintFabric ??
      wornList.find((g) => g.fabric === 'silk' || g.fabric === 'leather')?.fabric ??
      wornList[0]?.fabric ??
      'wool';
    uniforms.uFabricSheen.value = sheenByFabric[dominantFabric] ?? 0.35;
    uniforms.uFabricType.value = typeByFabric[dominantFabric] ?? 0;

    if (resolvedLook.swatchDataUrl) {
      loadMirrorTexture(resolvedLook.swatchDataUrl, (swatchTex) => {
        const u = uniformsRef.current;
        if (!u) return;
        swatchTex.wrapS = THREE.RepeatWrapping;
        swatchTex.wrapT = THREE.RepeatWrapping;
        u.uSwatchTex.value = swatchTex;
        u.uHasSwatch.value = 1.0;
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasSwatch.value = 0.0;
    }

    if (resolvedLook.secondarySwatchDataUrl) {
      loadMirrorTexture(resolvedLook.secondarySwatchDataUrl, (swatchTex2) => {
        const u = uniformsRef.current;
        if (!u) return;
        swatchTex2.wrapS = THREE.RepeatWrapping;
        swatchTex2.wrapT = THREE.RepeatWrapping;
        u.uSwatchTex2.value = swatchTex2;
        u.uHasSwatch2.value = 1.0;
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasSwatch2.value = 0.0;
    }

    requestRenderRef.current();
    return () => {
      cancelled = true;
    };
  }, [resolvedLook, activeTurntableUrls, wornList]);

  // 3. Sync Body Calibration Sliders, Skin/Hair Tone, Lighting Mood & Split Divider
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;

    const scales = computeBodyRigScales(profile);
    uniforms.uHeightScale.value = scales.heightScale;
    uniforms.uShoulderScale.value = scales.shoulderScale;
    uniforms.uWaistScale.value = scales.waistScale;
    uniforms.uHipScale.value = scales.hipScale;

    (uniforms.uSkinTone.value as THREE.Color)
      .set(profile.skinToneHex)
      .convertLinearToSRGB();
    (uniforms.uHairColor.value as THREE.Color)
      .set(profile.hairColorHex)
      .convertLinearToSRGB();

    uniforms.uLightMode.value =
      lightingMood === 'daylight'
        ? 0
        : lightingMood === 'golden'
          ? 1
          : lightingMood === 'runway-dark'
            ? 2
            : 3;

    uniforms.uSplitMode.value = splitMode ? 1.0 : 0.0;
    uniforms.uSplitX.value = splitX;

    requestRenderRef.current();
  }, [
    profile.heightCm,
    profile.shoulderCm,
    profile.waistCm,
    profile.hipCm,
    profile.skinToneHex,
    profile.hairColorHex,
    lightingMood,
    splitMode,
    splitX,
  ]);

  // Auto-illuminate subtle tailoring calibration ruler briefly whenever body measurements change
  useEffect(() => {
    if (!hasMountedMeasurementsRef.current) {
      hasMountedMeasurementsRef.current = true;
      return;
    }
    setRulerFlash(true);
    const timer = window.setTimeout(() => setRulerFlash(false), 2400);
    return () => window.clearTimeout(timer);
  }, [profile.heightCm, profile.shoulderCm, profile.waistCm, profile.hipCm]);

  // 4. Sync Optical Loupe Uniform
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;
    const active = loupeEnabled && loupePos.visible ? 1.0 : 0.0;
    (uniforms.uLoupe.value as THREE.Vector3).set(
      loupePos.x,
      1.0 - loupePos.y,
      active,
    );
    requestRenderRef.current();
  }, [loupeEnabled, loupePos]);

  // 5. Native Wheel Zoom & Keyboard Turntable Controls
  useEffect(() => {
    const el = stageBoxRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetViewRef.current = applyWheelZoom(targetViewRef.current, e.deltaY);
      requestRenderRef.current();
      syncHudThrottled(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        autoTurnRef.current = false;
        setAutoTurn(false);
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        targetViewRef.current = {
          ...targetViewRef.current,
          yaw: Math.max(-1, targetViewRef.current.yaw - 0.25),
        };
        requestRenderRef.current();
        syncHudThrottled(true);
      } else if (e.key === 'ArrowRight') {
        autoTurnRef.current = false;
        setAutoTurn(false);
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        targetViewRef.current = {
          ...targetViewRef.current,
          yaw: Math.min(1, targetViewRef.current.yaw + 0.25),
        };
        requestRenderRef.current();
        syncHudThrottled(true);
      } else if (e.key === 'r' || e.key === 'R') {
        autoTurnRef.current = false;
        setAutoTurn(false);
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        targetViewRef.current = { ...INITIAL_MIRROR_VIEW };
        requestRenderRef.current();
        syncHudThrottled(true);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const stopMotion = () => {
    if (autoTurnRef.current) {
      autoTurnRef.current = false;
      setAutoTurn(false);
    }
    momentumActiveRef.current = false;
    velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
  };

  const handleToggleAutoTurn = () => {
    const next = !autoTurnRef.current;
    autoTurnRef.current = next;
    setAutoTurn(next);
    momentumActiveRef.current = false;
    velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
    if (next) {
      const clamped = Math.max(-1, Math.min(1, targetViewRef.current.yaw / 0.96));
      autoTurnTimeRef.current = Math.asin(clamped) / 0.62;
      requestRenderRef.current();
    } else {
      syncHudThrottled(true);
    }
  };

  const handleResetView = () => {
    stopMotion();
    targetViewRef.current = { ...INITIAL_MIRROR_VIEW };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handleZoomPreset = (zoom: number, panY: number) => {
    targetViewRef.current = {
      ...targetViewRef.current,
      zoom,
      panX: 0,
      panY,
    };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handleAngleScrub = (nextYaw: number) => {
    stopMotion();
    targetViewRef.current = {
      ...targetViewRef.current,
      yaw: nextYaw,
    };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on buttons/inputs inside the dock or overlays
    if ((e.target as HTMLElement).closest('button, input')) return;

    const rect = stageBoxRef.current?.getBoundingClientRect();
    if (!rect) return;

    stopMotion();

    if (splitMode) {
      const nx = (e.clientX - rect.left) / rect.width;
      setSplitX(Math.min(0.85, Math.max(0.15, nx)));
    }

    const forcePan = e.button === 2 || e.shiftKey;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTimeMs: performance.now(),
      forcePan,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;

    if (dragStateRef.current.active) {
      const now = performance.now();
      const dtSec = Math.max(0.008, Math.min(0.08, (now - dragStateRef.current.lastTimeMs) / 1000));
      const dxNorm = (e.clientX - dragStateRef.current.lastX) / rect.width;
      const dyNorm = (e.clientY - dragStateRef.current.lastY) / rect.height;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.lastY = e.clientY;
      dragStateRef.current.lastTimeMs = now;

      if (splitMode) {
        setSplitX(Math.min(0.85, Math.max(0.15, nx)));
      } else {
        const prev = targetViewRef.current;
        const next = applyDragGesture(
          prev,
          dxNorm,
          dyNorm,
          interactMode,
          dragStateRef.current.forcePan,
        );
        targetViewRef.current = next;

        // Smooth instantaneous drag velocity for natural flick momentum on release
        const instYaw = (next.yaw - prev.yaw) / dtSec;
        const instPanX = (next.panX - prev.panX) / dtSec;
        const instPanY = (next.panY - prev.panY) / dtSec;
        velocityRef.current = {
          yaw: Math.max(-3.6, Math.min(3.6, velocityRef.current.yaw * 0.45 + instYaw * 0.55)),
          panX: Math.max(-2.2, Math.min(2.2, velocityRef.current.panX * 0.45 + instPanX * 0.55)),
          panY: Math.max(-2.2, Math.min(2.2, velocityRef.current.panY * 0.45 + instPanY * 0.55)),
        };

        requestRenderRef.current();
        syncHudThrottled(false);
      }
    } else {
      // Subtle passive hover parallax when not actively dragging
      targetHoverRef.current = {
        x: (nx - 0.5) * 2,
        y: (ny - 0.5) * 2,
      };
      requestRenderRef.current();
    }

    if (loupeEnabled) {
      setLoupePos({ x: nx, y: ny, visible: true });
    }
  };

  const endPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active) {
      const idleMs = performance.now() - dragStateRef.current.lastTimeMs;
      dragStateRef.current.active = false;
      setIsDragging(false);

      // Only launch flick glide if user was moving just before release
      const v = velocityRef.current;
      const speed = Math.abs(v.yaw) + Math.abs(v.panX) + Math.abs(v.panY);
      if (!splitMode && idleMs < 95 && speed > 0.22 && interactMode !== 'light') {
        momentumActiveRef.current = true;
        requestRenderRef.current();
      } else {
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        momentumActiveRef.current = false;
        const settledYaw = settleTurntableYaw(
          targetViewRef.current.yaw,
          hasMultiAngle,
          activeTurntableUrls.length,
        );
        if (settledYaw !== targetViewRef.current.yaw) {
          targetViewRef.current = { ...targetViewRef.current, yaw: settledYaw };
          requestRenderRef.current();
        }
      }

      syncHudThrottled(true);
      if (dragStateRef.current.pointerId !== null) {
        try {
          e.currentTarget.releasePointerCapture(dragStateRef.current.pointerId);
        } catch {
          // Ignore if already released
        }
        dragStateRef.current.pointerId = null;
      }
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    endPointerDrag(e);
    targetHoverRef.current = { x: 0, y: 0 };
    requestRenderRef.current();
    setLoupePos((prev) => ({ ...prev, visible: false }));
  };

  const isDarkStage = LIGHTING_META[lightingMood].isDarkStage;
  const turntable = computeTurntableWeights(
    hudView.yaw,
    hasMultiAngle,
    activeTurntableUrls.length,
  );
  const viewModified = isMirrorViewModified(hudView);

  const calloutAnchors = useMemo(() => {
    const slots: Array<{ garment: Garment; topPct: string; side: 'left' | 'right' }> = [];
    const outer = wornList.find((g) => g.category === 'outerwear');
    const top = wornList.find((g) => g.category === 'top');
    const dress = wornList.find((g) => g.category === 'dress');
    const bottom = wornList.find((g) => g.category === 'bottom');
    const shoes = wornList.find((g) => g.category === 'shoes');

    if (outer) slots.push({ garment: outer, topPct: '29%', side: 'left' });
    if (top) slots.push({ garment: top, topPct: '26%', side: 'right' });
    if (dress) slots.push({ garment: dress, topPct: '46%', side: 'right' });
    if (bottom) slots.push({ garment: bottom, topPct: '58%', side: 'left' });
    if (shoes) slots.push({ garment: shoes, topPct: '74%', side: 'right' });
    return slots;
  }, [wornList]);

  const cursorClass = loupeEnabled
    ? 'cursor-crosshair'
    : interactMode === 'move'
      ? isDragging
        ? 'cursor-grabbing'
        : 'cursor-move'
      : isDragging
        ? 'cursor-grabbing'
        : 'cursor-grab';

  return (
    <div
      ref={stageBoxRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointerDrag}
      onPointerCancel={endPointerDrag}
      onPointerLeave={handlePointerLeave}
      onDoubleClick={handleResetView}
      onContextMenu={(e) => e.preventDefault()}
      className={`relative w-full h-full min-h-[480px] overflow-hidden select-none touch-none ${
        isDarkStage ? 'bg-[#141519]' : 'bg-[#E5E3DD]'
      }`}
      data-testid="spatial-mirror-stage"
      data-lighting={lightingMood}
      data-look={resolvedLook.asset.id}
      data-mode={interactMode}
      data-yaw={hudView.yaw.toFixed(2)}
      data-pan-x={hudView.panX.toFixed(2)}
      data-pan-y={hudView.panY.toFixed(2)}
      data-zoom={hudView.zoom.toFixed(2)}
      data-worn-count={wornList.length}
      data-auto-turn={autoTurn ? 'true' : 'false'}
      data-ruler={showRuler || rulerFlash ? 'true' : 'false'}
      data-dual-tint={resolvedLook.secondaryGarmentName ? 'true' : 'false'}
    >
      {/* Dedicated isolated WebGL 2.5D/3D Spatial Mirror Mount */}
      <div ref={mountRef} className={`absolute inset-0 w-full h-full ${cursorClass}`} />

      {/* Resilient High-Res Fallback if WebGL unavailable */}
      {webglFallback && (
        <img
          src={resolvedLook.asset.imageUrl}
          alt={resolvedLook.asset.label}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-contain"
        />
      )}

      {/* Top-Left Virtual Self, Live Angle & Zoom Readout */}
      <div
        className={`absolute top-4 left-4 z-10 flex items-center gap-3 px-3.5 py-2.5 rounded-lg border ${
          isDarkStage
            ? 'bg-[#17181E]/92 border-white/14 text-[#F4F4F2]'
            : 'bg-[#FAF9F6]/94 border-[#DDDAD2] text-[#161618]'
        }`}
      >
        {profile.portraitDataUrl && (
          <img
            src={profile.portraitDataUrl}
            alt={profile.displayName}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-black/15 shrink-0"
          />
        )}
        <div>
          <p className="text-xs font-medium tracking-wide">
            {profile.displayName}
            <span className="mx-1.5 opacity-40">·</span>
            <span className="opacity-80">{turntable.angleLabel}</span>
            {hasMultiAngle && (
              <>
                <span className="mx-1.5 opacity-40">·</span>
                <span className="text-[#8E6F3E] font-medium">
                  {activeTurntableUrls.length} 视角
                </span>
              </>
            )}
            <span className="mx-1.5 opacity-40">·</span>
            <span className="font-mono-num opacity-75">
              {Math.round(hudView.zoom * 100)}%
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-mono-num opacity-70">
            {profile.heightCm} cm / 肩 {profile.shoulderCm} / 腰 {profile.waistCm} / 臀{' '}
            {profile.hipCm}
          </p>
        </div>

        {viewModified && (
          <button
            type="button"
            onClick={handleResetView}
            title="复位视角与位置 (快捷键 R)"
            aria-label="复位视角与位置"
            className={`ml-1 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              isDarkStage
                ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                : 'bg-[#ECEAE3] border-[#D4D0C6] text-[#161618] hover:bg-[#E2DFD6]'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            <span>复位</span>
          </button>
        )}
      </div>

      {/* Top-Right Active Custom Scanned Fabric Transfer Indicator (supports simultaneous dual zones) */}
      {(resolvedLook.tintGarmentName || resolvedLook.secondaryGarmentName) && (
        <div
          className={`pointer-events-none absolute top-4 right-4 z-10 flex items-center gap-2.5 px-3 py-2 rounded-lg border ${
            isDarkStage
              ? 'bg-[#17181E]/92 border-white/14 text-[#F4F4F2]'
              : 'bg-[#FAF9F6]/94 border-[#DDDAD2] text-[#161618]'
          }`}
        >
          <div className="flex items-center -space-x-1.5 shrink-0">
            {resolvedLook.tintGarmentName && (
              <span
                className="w-4 h-4 rounded-full border border-black/25 shadow-xs"
                style={{ backgroundColor: resolvedLook.tintColor ?? '#5B252C' }}
              />
            )}
            {resolvedLook.secondaryGarmentName && (
              <span
                className="w-4 h-4 rounded-full border border-black/25 shadow-xs"
                style={{ backgroundColor: resolvedLook.secondaryTintColor ?? '#C6BDAE' }}
              />
            )}
          </div>
          <div className="text-left">
            <p className="text-[11px] font-medium">
              {resolvedLook.tintGarmentName && resolvedLook.secondaryGarmentName
                ? '双区实时织物贴合'
                : '实时织物贴合'}
            </p>
            <p className="text-[11px] opacity-75 max-w-[190px] truncate">
              {[resolvedLook.tintGarmentName, resolvedLook.secondaryGarmentName]
                .filter(Boolean)
                .join(' + ')}
            </p>
          </div>
        </div>
      )}

      {/* Architectural Tailoring Calibration Ruler Overlay (toggleable or auto-flashes on body slider changes) */}
      {(showRuler || rulerFlash) && !splitMode && hudView.zoom <= 1.2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
        >
          {/* Left-inner architectural vertical height rule */}
          <div
            className={`absolute left-8 top-[14%] bottom-[13%] w-px ${
              isDarkStage ? 'bg-[#E5C996]/35' : 'bg-[#8D7448]/35'
            }`}
          >
            <span
              className={`absolute -top-0.5 -left-1.5 w-3 h-px ${
                isDarkStage ? 'bg-[#E5C996]/65' : 'bg-[#8D7448]/65'
              }`}
            />
            <span
              className={`absolute -bottom-0.5 -left-1.5 w-3 h-px ${
                isDarkStage ? 'bg-[#E5C996]/65' : 'bg-[#8D7448]/65'
              }`}
            />
            <span
              className={`absolute top-1/2 -translate-y-1/2 left-2.5 px-1.5 py-0.5 rounded text-[10px] font-mono-num whitespace-nowrap border ${
                isDarkStage
                  ? 'bg-[#17181E]/90 border-[#E5C996]/35 text-[#EED9AE]'
                  : 'bg-[#FAF9F6]/92 border-[#C7B48E]/60 text-[#5D4B2B]'
              }`}
            >
              身高 {profile.heightCm} cm
            </span>
          </div>

          {/* Horizontal shoulder / waist / hip tailoring calibration ticks on margins */}
          {(
            [
              { label: '肩宽', value: profile.shoulderCm, top: '31%' },
              { label: '腰围', value: profile.waistCm, top: '45%' },
              { label: '臀围', value: profile.hipCm, top: '56%' },
            ] as const
          ).map((metric) => (
            <div
              key={metric.label}
              style={{ top: metric.top }}
              className="absolute left-[18%] right-[16%] flex items-center"
            >
              <span
                className={`w-10 border-t border-dashed ${
                  isDarkStage ? 'border-[#E5C996]/50' : 'border-[#8D7448]/45'
                }`}
              />
              <span className="flex-1" />
              <span
                className={`w-12 border-t border-dashed ${
                  isDarkStage ? 'border-[#E5C996]/50' : 'border-[#8D7448]/45'
                }`}
              />
              <span
                className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-mono-num whitespace-nowrap border ${
                  isDarkStage
                    ? 'bg-[#17181E]/92 border-[#E5C996]/35 text-[#EED9AE]'
                    : 'bg-[#FAF9F6]/94 border-[#C7B48E]/60 text-[#5D4B2B]'
                }`}
              >
                {metric.label} {metric.value} cm
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Studio Light Puck (visible only in '移光' mode) */}
      {interactMode === 'light' && (
        <div
          aria-hidden="true"
          style={{
            left: `${hudView.lightX * 100}%`,
            top: `${(1 - hudView.lightY) * 100}%`,
          }}
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
        >
          <div className="w-9 h-9 rounded-full border-2 border-[#E5C996] bg-[#FFF5DF]/25 flex items-center justify-center shadow-lg">
            <Sun className="w-4 h-4 text-[#F3D79B]" />
          </div>
          <span className="px-2 py-0.5 rounded bg-[#18181B]/90 text-[#F4F4F2] text-[10px] whitespace-nowrap">
            拖动调节棚拍主光源
          </span>
        </div>
      )}

      {/* Subtle Editorial Garment Callout Pins on Left/Right Gallery Margins (yields to ruler, zoom, or pan) */}
      {showCallouts && !showRuler && !rulerFlash && !splitMode && hudView.zoom <= 1.12 && Math.abs(hudView.panX) < 0.08 && (
        <div className="hidden xl:block pointer-events-none absolute inset-0 z-10">
          {calloutAnchors.map(({ garment, topPct, side }) => (
            <div
              key={garment.id}
              style={{ top: topPct }}
              className={`absolute flex items-center gap-2 ${
                side === 'left' ? 'left-5' : 'right-5 flex-row-reverse text-right'
              }`}
            >
              <div
                className={`px-3 py-1.5 rounded-md border ${
                  isDarkStage
                    ? 'bg-[#17181E]/90 border-white/12 text-[#F4F4F2]'
                    : 'bg-[#FAF9F6]/92 border-[#DFDCD4] text-[#161618]'
                }`}
              >
                <p className="text-[11px] font-medium max-w-[144px] truncate">
                  {garment.name}
                </p>
                <p className="text-[10px] opacity-65">
                  {CATEGORY_LABELS[garment.category]} · {FABRIC_LABELS[garment.fabric]}
                </p>
              </div>
              <span
                aria-hidden="true"
                className={`w-8 h-px ${isDarkStage ? 'bg-white/25' : 'bg-[#18181B]/25'}`}
              />
            </div>
          ))}
        </div>
      )}

      {/* Interactive Split-Mirror Drag Handle */}
      {splitMode && (
        <div
          style={{ left: `${splitX * 100}%` }}
          className="absolute top-0 bottom-0 z-20 -translate-x-1/2 flex items-center pointer-events-auto"
        >
          <input
            type="range"
            min={15}
            max={85}
            value={Math.round(splitX * 100)}
            onChange={(e) => setSplitX(Number(e.target.value) / 100)}
            aria-label="拖动对比前后穿搭"
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => setSplitX((prev) => (prev > 0.5 ? 0.35 : 0.65))}
            aria-label="左右拖动对比上一套与当前穿搭"
            className="px-2.5 py-1.5 rounded-full bg-[#18181B] text-[#F4F4F2] text-[11px] font-medium border border-white/30 shadow-md cursor-ew-resize whitespace-nowrap"
          >
            上一套 ⇄ 当前
          </button>
        </div>
      )}

      {/* Optical 2.4x Fabric Macro Loupe Caption (actual 2.4x optical zoom is rendered in WebGL) */}
      {loupeEnabled && loupePos.visible && (
        <div
          aria-hidden="true"
          style={{
            left: `${loupePos.x * 100}%`,
            top: `calc(${loupePos.y * 100}% + 10.5% + 14px)`,
          }}
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded bg-[#18181B]/92 text-[#F4F4F2] text-[10px] font-mono-num whitespace-nowrap border border-white/15"
        >
          2.4× 实时织物检视
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero viewport occlusion, NO backdrop-filter over WebGL) */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96%]">
        {/* Slim Interactive Multi-Angle Turntable Scrubber */}
        {!dockCollapsed && (
          <div
            className={`mb-1.5 flex items-center gap-2 px-3 py-1 rounded-lg border text-[11px] ${
              isDarkStage
                ? 'bg-[#17181E]/95 border-white/14 text-[#E4E3DE]'
                : 'bg-[#FAF9F6]/95 border-[#DDDAD2] text-[#3F3E3B]'
            }`}
          >
            <button
              type="button"
              onClick={handleToggleAutoTurn}
              aria-pressed={autoTurn}
              title={autoTurn ? '暂停展厅巡航转身' : '开启展厅自动巡航转身'}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                autoTurn
                  ? 'bg-[#A68B5B] text-white'
                  : isDarkStage
                    ? 'opacity-85 hover:opacity-100 hover:bg-white/10'
                    : 'opacity-85 hover:opacity-100 hover:bg-black/5'
              }`}
            >
              {autoTurn ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>巡航</span>
            </button>
            <span className="opacity-25">|</span>
            <button
              type="button"
              onClick={() => handleAngleScrub(-1)}
              className="opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
            >
              左侧 -45°
            </button>
            <input
              type="range"
              min={-100}
              max={100}
              value={Math.round(hudView.yaw * 100)}
              onChange={(e) => handleAngleScrub(Number(e.target.value) / 100)}
              onPointerUp={() =>
                handleAngleScrub(
                  settleTurntableYaw(
                    targetViewRef.current.yaw,
                    hasMultiAngle,
                    activeTurntableUrls.length,
                  ),
                )
              }
              aria-label="拖动旋转人物角度"
              className="w-24 sm:w-36 accent-[#A68B5B] h-1 cursor-ew-resize"
            />
            <button
              type="button"
              onClick={() => handleAngleScrub(0)}
              className="opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
            >
              正面
            </button>
            {activeTurntableUrls.length >= 5 && (
              <button
                type="button"
                onClick={() => handleAngleScrub(0.5)}
                className="opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
              >
                右侧 +32°
              </button>
            )}
            <button
              type="button"
              onClick={() => handleAngleScrub(1)}
              className="opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
            >
              {activeTurntableUrls.length >= 5
                ? '后侧 +60°'
                : activeTurntableUrls.length >= 3
                  ? '右侧 +45°'
                  : '右侧 +45°'}
            </button>
            <span className="opacity-25">|</span>
            <button
              type="button"
              onClick={() => setShowRuler((v) => !v)}
              aria-pressed={showRuler}
              title="显示或隐藏量体裁缝标尺线"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                showRuler
                  ? isDarkStage
                    ? 'bg-white/15 text-white'
                    : 'bg-[#18181B] text-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Ruler className="w-3 h-3" />
              <span>标尺</span>
            </button>
            <span className="opacity-25">|</span>
            <button
              type="button"
              onClick={() => setDockCollapsed(true)}
              aria-expanded={true}
              aria-label="收起试衣镜控制栏"
              className="inline-flex items-center gap-0.5 opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>收起</span>
            </button>
          </div>
        )}

        {dockCollapsed && (
          <button
            type="button"
            onClick={() => setDockCollapsed(false)}
            aria-expanded={false}
            aria-label="展开试衣镜控制栏"
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isDarkStage
                ? 'bg-[#1A1B22]/96 border-white/15 text-[#E5E4DF] hover:bg-[#262832]'
                : 'bg-[#FAF9F6]/96 border-[#DDDAD2] text-[#3F3E3B] hover:bg-white'
            }`}
          >
            <ChevronUp className="w-3.5 h-3.5" />
            <span>展开试衣镜控制栏</span>
          </button>
        )}

        {!dockCollapsed && (
          <div
            className={`flex flex-wrap lg:flex-nowrap items-center justify-center gap-x-1.5 gap-y-1.5 px-2 py-1.5 rounded-xl border shadow-sm ${
              isDarkStage
                ? 'bg-[#17181E]/96 border-white/15 text-[#F4F4F2]'
                : 'bg-[#FAF9F6]/96 border-[#DDDAD2] text-[#161618]'
            }`}
          >
            {/* Direct Manipulation Modes: Turn / Move / Light */}
            <div className="flex items-center gap-0.5" role="group" aria-label="人物拖拽交互模式">
              {(
                [
                  { id: 'turn', label: '旋转', icon: Rotate3d },
                  { id: 'move', label: '拖移', icon: Hand },
                  { id: 'light', label: '移光', icon: Sun },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = interactMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInteractMode(id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? isDarkStage
                          ? 'bg-[#F4F4F2] text-[#161618]'
                          : 'bg-[#18181B] text-[#F4F4F2]'
                        : isDarkStage
                          ? 'text-[#B8B7B2] hover:text-white hover:bg-white/10'
                          : 'text-[#5A5955] hover:text-[#161618] hover:bg-black/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block w-px h-5 ${
                isDarkStage ? 'bg-white/15' : 'bg-black/10'
              }`}
            />

            {/* Quick Framing Zooms */}
            <div className="flex items-center gap-0.5" role="group" aria-label="试衣镜景别">
              <button
                type="button"
                onClick={() => handleZoomPreset(1.0, 0.0)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hudView.zoom < 1.25
                    ? isDarkStage
                      ? 'bg-white/16 text-white'
                      : 'bg-[#E7E4DC] text-[#161618]'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white'
                      : 'text-[#5A5955] hover:text-[#161618]'
                }`}
              >
                全身
              </button>
              <button
                type="button"
                onClick={() => handleZoomPreset(1.6, -0.24)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  hudView.zoom >= 1.25
                    ? isDarkStage
                      ? 'bg-white/16 text-white'
                      : 'bg-[#E7E4DC] text-[#161618]'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white'
                      : 'text-[#5A5955] hover:text-[#161618]'
                }`}
              >
                特写
              </button>
            </div>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block w-px h-5 ${
                isDarkStage ? 'bg-white/15' : 'bg-black/10'
              }`}
            />

            {/* 4 Live Relighting Moods */}
            <div className="flex items-center gap-1.5" role="group" aria-label="实时场景光影">
              {(Object.keys(LIGHTING_META) as LightingMoodId[]).map((moodId) => {
                const meta = LIGHTING_META[moodId];
                const active = lightingMood === moodId;
                return (
                  <button
                    key={moodId}
                    type="button"
                    onClick={() => onLightingChange(moodId)}
                    title={meta.label}
                    aria-label={`切换光影：${meta.label}`}
                    aria-pressed={active}
                    className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                      active
                        ? 'ring-2 ring-[#A68B5B] ring-offset-1 scale-105'
                        : 'border-black/20 hover:scale-105'
                    }`}
                    style={{ backgroundColor: meta.swatch }}
                  />
                );
              })}
            </div>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block w-px h-5 ${
                isDarkStage ? 'bg-white/15' : 'bg-black/10'
              }`}
            />

            {/* Inspection Tools: Loupe, Split Compare, Callouts, Snapshot */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLoupeEnabled((v) => !v)}
                aria-pressed={loupeEnabled}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  loupeEnabled
                    ? 'bg-[#A68B5B] text-white'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white hover:bg-white/10'
                      : 'text-[#5A5955] hover:text-[#161618] hover:bg-black/5'
                }`}
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>放大镜</span>
              </button>

              <button
                type="button"
                onClick={() => setSplitMode((v) => !v)}
                aria-pressed={splitMode}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  splitMode
                    ? 'bg-[#A68B5B] text-white'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white hover:bg-white/10'
                      : 'text-[#5A5955] hover:text-[#161618] hover:bg-black/5'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>对比</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCallouts((v) => !v)}
                aria-pressed={showCallouts}
                aria-label={showCallouts ? '隐藏单品标注' : '显示单品标注'}
                className={`hidden xl:inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showCallouts
                    ? isDarkStage
                      ? 'bg-white/16 text-white'
                      : 'bg-[#E7E4DC] text-[#161618]'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white'
                      : 'text-[#5A5955] hover:text-[#161618]'
                }`}
              >
                {showCallouts ? <Eye className="w-3.5 h-3.5" /> : <Scan className="w-3.5 h-3.5" />}
                <span>标注</span>
              </button>

              <button
                type="button"
                onClick={onCaptureLook}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDarkStage
                    ? 'bg-[#F4F4F2] text-[#161618] hover:bg-white'
                    : 'bg-[#18181B] text-[#F4F4F2] hover:bg-[#2E2E33]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>定格</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
