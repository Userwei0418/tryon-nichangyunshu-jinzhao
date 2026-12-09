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
  computePerspectiveHomography3x3,
  computeTurntableWeights,
  INITIAL_MIRROR_VIEW,
  isMirrorViewModified,
  moodIndexFromId,
  resolveTurntableSample,
  settleTurntableYaw,
  stepLightingMoodWeights,
  stepMomentum,
  type LightingMoodWeights,
  type MirrorInteractMode,
  type MirrorVelocity,
  type MirrorViewState,
} from '../utils/mirrorInteraction';
import { extractMatteFromImage } from '../utils/studioMatting';

// Precomputed neural-matted RGBA studio cutouts (pixel-accurate hair & garment edges,
// zero room/furniture bleed, normalized foot placement on permanent travertine plinth).
const CUTOUT_MODULES = import.meta.glob('../assets/images/cutouts/*.webp', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const CUTOUT_BY_BASENAME = new Map<string, string>(
  Object.entries(CUTOUT_MODULES).map(([filePath, resolvedUrl]) => {
    const file = filePath.split('/').pop() ?? '';
    return [file.replace(/\.webp$/i, ''), resolvedUrl];
  }),
);

function resolveMirrorCutoutUrl(originalUrl: string): {
  url: string;
  hasNativeAlpha: boolean;
} {
  const clean = originalUrl.split('?')[0].split('#')[0];
  const filename = clean.split('/').pop() ?? '';
  const stripped = filename
    .replace(/-[A-Za-z0-9_-]{6,16}\.(jpe?g|png|webp)$/i, '')
    .replace(/\.(jpe?g|png|webp)$/i, '');

  const direct = CUTOUT_BY_BASENAME.get(stripped);
  if (direct) return { url: direct, hasNativeAlpha: true };

  // Fallback prefix match for any custom asset bundler hash formats
  for (const [base, cutoutUrl] of CUTOUT_BY_BASENAME.entries()) {
    if (filename.startsWith(base)) {
      return { url: cutoutUrl, hasNativeAlpha: true };
    }
  }
  return { url: originalUrl, hasNativeAlpha: false };
}

interface CachedMirrorAsset {
  tex: THREE.Texture;
  maskTex: THREE.DataTexture | null;
  hasNativeAlpha: boolean;
}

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
  onSwitchTo3D?: () => void;
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * Real-Time 2.5D Photorealistic Spatial Mirror Shader (Projective Perspective + Optical DoF Edition):
 * - True collinearity-preserving 3x3 projective homography matrices (uFgPerspMat, uMidPerspMat, uFarPerspMat)
 *   providing genuine 3-plane 2.5D depth parallax with ZERO facial or garment rubber-sheet warping
 * - Smooth 4-channel uMoodWeights interpolation for continuous real-time lightingMood atmosphere,
 *   f/1.8 shallow depth-of-field studio bokeh, architectural light gradients, and garment relighting
 * - Neural-matted RGBA foreground subject grounded on a focal-plane round travertine plinth with
 *   real-time silhouette-projected shoe contact shadows + 2.4x optical fabric loupe + split comparison
 */
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uTexCurr;
  uniform sampler2D uMaskCurr;
  uniform sampler2D uTexAdj;
  uniform sampler2D uMaskAdj;
  uniform sampler2D uTexFadeFrom;
  uniform sampler2D uMaskFadeFrom;
  uniform sampler2D uTexPrev;
  uniform sampler2D uMaskPrev;
  uniform sampler2D uSwatchTex;
  uniform sampler2D uSwatchTex2;
  uniform float uUseNativeAlpha;
  uniform float uUseNativeAlphaPrev;
  uniform float uHasAngles;
  uniform float uHasSwatch;
  uniform float uHasSwatch2;

  uniform vec2 uResolution;
  uniform float uImageAspect;

  // True 3x3 projective homography matrices for 3-plane 2.5D spatial parallax (zero nonlinear distortion!)
  uniform mat3 uFgPerspMat;    // Foreground subject plane (gentle <= 4.2 deg projective foreshortening)
  uniform mat3 uMidPerspMat;   // Mid-depth defocused architectural gallery wall & window recess
  uniform mat3 uFarPerspMat;   // Far-depth optical f/1.8 bokeh light orbs & atmospheric skylight

  // Interactive camera / figure framing & silky multi-angle transitions
  uniform float uYaw;          // -1 (left 3/4) .. 0 (front) .. +1 (right/rear 3/4)
  uniform float uLocalYaw;     // -1 .. +1 local angle offset inside current studio anchor
  uniform float uHandoffMix;   // 0 when stationary; brief 0..0.46 during active turntable crossing
  uniform float uHandoffDir;   // -1 or +1 turn direction
  uniform float uAngleFade;    // 0..1 smooth cosine-eased glide between studio frames
  uniform float uAngularVel;   // smoothed angular velocity
  uniform float uPitch;        // -1 .. +1 vertical camera elevation
  uniform vec2 uHoverTilt;     // subtle passive hover parallax
  uniform vec2 uPan;           // free drag pan offset
  uniform float uZoom;         // 0.88 .. 3.2
  uniform float uTime;

  // Interactive studio key light & smooth 4-channel lightingMood weights
  uniform vec2 uLightPos;
  uniform vec4 uMoodWeights;   // (daylight, golden, runway-dark, tokyo-night), sums to 1.0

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
  uniform float uOuterBottomY; // 0.425 for blazer/jacket hem, 0.22 for long coat hem
  uniform float uFabricSheen;  // specular multiplier by fabric
  uniform float uFabricType;   // 0 wool, 1 knit, 2 denim, 3 silk, 4 cotton, 5 leather
  uniform float uMetallicFactor;
  uniform float uMatteRoughness;
  uniform float uDrapeWeight;

  // True in-shader optical 2.4x fabric loupe
  uniform vec3 uLoupe;

  float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Exact projective 3x3 homography application around center pivot (0.5, 0.5)
  vec2 applyProjectiveMat(mat3 m, vec2 uv) {
    vec3 projected = m * vec3(uv - vec2(0.5, 0.5), 1.0);
    return projected.xy / max(0.55, projected.z) + vec2(0.5, 0.5);
  }

  // Optical f/1.4 circular prime-lens bokeh disc with aspect-true creamy Gaussian-edge falloff
  float bokehDisc(vec2 uv, vec2 center, float radius, float softness) {
    float aspectComp = clamp(uResolution.x / max(1.0, uResolution.y), 0.72, 1.45);
    float d = length((uv - center) * vec2(aspectComp, 1.0));
    float soft = max(0.32, softness);
    float body = 1.0 - smoothstep(radius * (1.0 - soft), radius * (1.0 + soft * 1.15), d);
    float core = exp(-dot(d, d) / max(0.0001, radius * radius * 0.85));
    float subtleRim = smoothstep(radius * 0.58, radius * 0.92, d) * body;
    return clamp(body * (0.64 + subtleRim * 0.10) + core * 0.24, 0.0, 1.0);
  }

  // Gentle Gaussian-windowed anthropometric proportion calibration (exact identity at default profile)
  vec2 applyBodyCalibration(vec2 uv) {
    float deltaSum =
      abs(uHeightScale - 1.0) +
      abs(uShoulderScale - 1.0) +
      abs(uWaistScale - 1.0) +
      abs(uHipScale - 1.0);
    if (deltaSum < 0.002) return uv;

    vec2 c = uv - vec2(0.5, 0.5);
    float centerMask = exp(-pow(c.x / 0.25, 2.0));

    float hDelta = (uHeightScale - 1.0) * 0.36;
    float yShift = (uv.y - 0.52) * (-hDelta) * centerMask * smoothstep(0.06, 0.22, uv.y) * smoothstep(0.96, 0.84, uv.y);

    float shoulderBand = exp(-pow((uv.y - 0.73) / 0.10, 2.0));
    float waistBand    = exp(-pow((uv.y - 0.58) / 0.08, 2.0));
    float hipBand      = exp(-pow((uv.y - 0.48) / 0.10, 2.0));

    float widthFactor = 1.0
      + (uShoulderScale - 1.0) * 0.40 * shoulderBand
      + (uWaistScale    - 1.0) * 0.42 * waistBand
      + (uHipScale      - 1.0) * 0.40 * hipBand;

    float xNew = 0.5 + mix(c.x, c.x / max(0.76, widthFactor), centerMask * 0.84);
    return vec2(xNew, clamp(uv.y + yShift, 0.002, 0.998));
  }

  // Helper returning premultiplied-safe RGBA from native cutout OR fallback matte texture
  vec4 sampleSubjectTex(sampler2D colorTex, sampler2D maskTex, vec2 uv, float nativeAlpha) {
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998) {
      return vec4(0.0);
    }
    vec4 s = texture2D(colorTex, uv);
    float a = nativeAlpha > 0.5 ? s.a : texture2D(maskTex, uv).r;
    return vec4(s.rgb, clamp(a, 0.0, 1.0));
  }

  // Distortion-free projective turntable foreground sampler:
  // Uses exact collinearity-preserving 3x3 perspective matrix + cosine-eased premultiplied handoffs
  vec4 sampleTurntableSubject(vec2 uv) {
    vec4 curr = sampleSubjectTex(uTexCurr, uMaskCurr, uv, uUseNativeAlpha);

    // 1. Silky cosine-eased frame glide when stepping or jumping between studio anchors
    if (uHasAngles > 0.5 && uAngleFade < 0.998) {
      float fEase = 0.5 - 0.5 * cos(clamp(uAngleFade, 0.0, 1.0) * 3.14159265);
      vec4 fromS = sampleSubjectTex(uTexFadeFrom, uMaskFadeFrom, uv, uUseNativeAlpha);
      vec3 premul = mix(fromS.rgb * fromS.a, curr.rgb * curr.a, fEase);
      float mixA = mix(fromS.a, curr.a, fEase);
      curr = vec4(mixA > 0.001 ? premul / mixA : curr.rgb, mixA);
    }

    // 2. Active-drag brief seam crossfade with gentle tangential glide (premultiplied alpha)
    if (uHasAngles > 0.5 && uHandoffMix > 0.002) {
      float glide = 0.0055 * uHandoffDir;
      vec2 uvA = clamp(uv + vec2(glide * uHandoffMix, 0.0), vec2(0.002), vec2(0.998));
      vec2 uvB = clamp(uv - vec2(glide * (1.0 - uHandoffMix), 0.0), vec2(0.002), vec2(0.998));
      vec4 sA = sampleSubjectTex(uTexCurr, uMaskCurr, uvA, uUseNativeAlpha);
      vec4 sB = sampleSubjectTex(uTexAdj, uMaskAdj, uvB, uUseNativeAlpha);
      vec3 premul = mix(sA.rgb * sA.a, sB.rgb * sB.a, uHandoffMix);
      float mixA = mix(sA.a, sB.a, uHandoffMix);
      curr = vec4(mixA > 0.001 ? premul / mixA : sA.rgb, mixA);
    }

    return curr;
  }

  /**
   * Immersive Multi-Plane Architectural Studio Backdrop with Optical f/1.8 DoF Bokeh
   * & Continuous Real-Time lightingMood Gradient Interpolation:
   * - Plane 1 (uFarPerspMat, z = -2.6): Defocused atelier skylight, soft window bloom & circular bokeh orbs
   * - Plane 2 (uMidPerspMat, z = -1.6): Optically softened Venetian plaster gallery panels & recessed arch niche
   * - Plane 3 (focal plane): Perspective micro-cement floor with distance blur & mood-reactive specular bounce
   * - Plane 4 (z = -0.10, crisp focus): Sculptural round honed-travertine pedestal + real-time shoe contact shadow
   */
  vec3 renderImmersiveStudioBackdrop(
    vec2 baseUv,
    vec2 fgUv,
    float subjectAlpha
  ) {
    float wDay   = uMoodWeights.x;
    float wGold  = uMoodWeights.y;
    float wDark  = uMoodWeights.z;
    float wTokyo = uMoodWeights.w;
    float darkFactor = clamp(wDark + wTokyo, 0.0, 1.0);

    // True projective 3x3 depth-plane UVs (far bokeh plane orbits faster than mid plaster wall!)
    vec2 midUv = applyProjectiveMat(uMidPerspMat, baseUv);
    vec2 farUv = applyProjectiveMat(uFarPerspMat, baseUv);

    // Subtle studio floor horizon (stationary room architecture — person turns on plinth, wall never slides sideways)
    float floorY = 0.190 - uPitch * 0.012;
    // Soft optical depth-of-field cyclorama cove transition (seamless curved studio wall-to-floor sweep)
    float isWall = smoothstep(floorY - 0.014, floorY + 0.014, baseUv.y);

    // Soft defocused mineral limewash plaster texture anchored to stationary studio room
    float plasterSoftA = valueNoise(midUv * vec2(4.2, 5.6));
    float plasterSoftB = valueNoise(midUv * vec2(11.0, 14.5));
    float plasterGrain = (plasterSoftA - 0.5) * 0.022 + (plasterSoftB - 0.5) * 0.007;

    // Seamless cylindrical studio cyclorama dome falloff (ZERO hard vertical wall seams sliding across frame!)
    float cycCurve = 1.0 - smoothstep(0.28, 0.96, abs(baseUv.x - 0.5) * 1.48) * 0.16;
    float alcoveGlow = exp(-length((baseUv - vec2(0.5, 0.54)) * vec2(1.42, 0.96)) * 1.35);

    // Interactive key-light radial gradient across the seamless studio cove
    vec2 lightAnchor = vec2(mix(0.5, uLightPos.x, 0.78), mix(0.62, uLightPos.y, 0.72));
    float keyDist = length((farUv - lightAnchor) * vec2(1.04, 0.86));
    float keyWash = exp(-keyDist * 1.15);
    float topGrad = smoothstep(0.08, 0.96, midUv.y);
    float wallVignette = cycCurve;

    // Soft cyclorama cove floor shadow & upper ceiling vignette
    float baseboardAO = 1.0 - exp(-max(0.0, baseUv.y - floorY) * 34.0) * 0.085;
    float topShadow = 1.0 - smoothstep(0.86, 1.02, baseUv.y) * 0.085;

    // --- 4 Continuous Mood Atmospheres (computed cleanly & smoothly blended via uMoodWeights) ---

    // 0) Daylight Salon — Parisian north-facing seamless cyclorama atelier with frosted soft skylight bloom
    float dayWindowBloom = exp(-length((farUv - vec2(0.14, 0.68)) * vec2(1.35, 0.78)) * 1.45);
    float dayBokehSoft =
      bokehDisc(farUv, vec2(0.18, 0.74), 0.14, 0.65) * 0.45 +
      bokehDisc(farUv, vec2(0.82, 0.66), 0.12, 0.70) * 0.25;
    vec3 wallDay = mix(vec3(0.838, 0.820, 0.790), vec3(0.935, 0.920, 0.892), clamp(keyWash * 0.56 + topGrad * 0.22 + dayWindowBloom * 0.30 + alcoveGlow * 0.16, 0.0, 1.0));
    wallDay += vec3(0.99, 0.97, 0.94) * (dayBokehSoft * 0.055);
    vec3 floorDay = mix(vec3(0.778, 0.758, 0.726), vec3(0.862, 0.844, 0.814), smoothstep(floorY, 0.0, baseUv.y) * 0.75 + keyWash * 0.25);
    vec3 plinthTopDay = vec3(0.898, 0.878, 0.844);
    vec3 plinthSideDay = vec3(0.788, 0.766, 0.728);

    // 1) Golden Hour — 3400K sunset atelier with optically blurred sunbeams & warm floating bokeh
    float diag = (farUv.x * 0.76 + farUv.y * 0.58) * 6.8 + (uLightPos.x - 0.5) * 1.9;
    float softBlinds = smoothstep(0.08, 0.92, sin(diag) * 0.5 + 0.5);
    float sunSweep = smoothstep(-0.05, 0.95, 1.02 - farUv.x * 0.88 + farUv.y * 0.36);
    float goldBokeh =
      bokehDisc(farUv, vec2(0.20 + sin(uTime * 0.18) * 0.008, 0.76), 0.13, 0.62) * 0.65 +
      bokehDisc(farUv, vec2(0.32, 0.60 + cos(uTime * 0.15) * 0.007), 0.085, 0.58) * 0.52 +
      bokehDisc(farUv, vec2(0.79, 0.72), 0.11, 0.68) * 0.38;
    vec3 wallGold = mix(vec3(0.685, 0.590, 0.495), vec3(0.955, 0.835, 0.665), clamp(keyWash * 0.46 + softBlinds * sunSweep * 0.50 + alcoveGlow * 0.12, 0.0, 1.0));
    wallGold += vec3(1.0, 0.84, 0.54) * (goldBokeh * 0.16);
    vec3 floorGold = mix(vec3(0.625, 0.542, 0.455), vec3(0.845, 0.730, 0.590), smoothstep(floorY, 0.0, baseUv.y) * (0.55 + softBlinds * 0.45));
    vec3 plinthTopGold = vec3(0.902, 0.812, 0.692);
    vec3 plinthSideGold = vec3(0.715, 0.622, 0.518);

    // 2) Runway Dark — Milan obsidian gallery with volumetric overhead cone + soft backstage tungsten bokeh
    float coneX = mix(0.5, uLightPos.x, 0.48);
    float coneWidth = mix(0.18, 0.44, 1.0 - farUv.y);
    float cone = exp(-pow((farUv.x - coneX) / coneWidth, 2.0)) * smoothstep(0.02, 0.96, farUv.y + 0.12);
    float darkHaze = exp(-length((midUv - vec2(0.5, 0.56)) * vec2(1.45, 1.05)) * 1.65);
    float darkBokeh =
      bokehDisc(farUv, vec2(0.15, 0.72), 0.068, 0.48) * 0.65 +
      bokehDisc(farUv, vec2(0.24, 0.64), 0.046, 0.44) * 0.48 +
      bokehDisc(farUv, vec2(0.83, 0.75), 0.072, 0.52) * 0.62 +
      bokehDisc(farUv, vec2(0.75, 0.61), 0.042, 0.46) * 0.42;
    vec3 wallDark = mix(vec3(0.052, 0.058, 0.074), vec3(0.215, 0.228, 0.262), clamp(cone * 0.78 + darkHaze * 0.28 + keyWash * 0.18, 0.0, 1.0));
    wallDark += vec3(0.95, 0.86, 0.72) * darkBokeh * 0.14;
    vec3 floorDark = mix(vec3(0.044, 0.049, 0.062), vec3(0.158, 0.166, 0.190), exp(-pow((baseUv.x - coneX) / 0.34, 2.0)) * (0.65 + smoothstep(floorY, 0.0, baseUv.y) * 0.35));
    vec3 plinthTopDark = vec3(0.258, 0.256, 0.262);
    vec3 plinthSideDark = vec3(0.118, 0.122, 0.138);

    // 3) Tokyo Rainy Night — Twilight indigo glass gallery with lush multi-depth amber & cyan f/1.8 bokeh
    float leftGlow = exp(-length((farUv - vec2(0.15, 0.62)) * vec2(1.22, 0.85)) * 1.38);
    float rightGlow = exp(-length((farUv - vec2(0.85, 0.58)) * vec2(1.22, 0.85)) * 1.38);
    float tokyoAmberBokeh =
      bokehDisc(farUv, vec2(0.14, 0.74 + sin(uTime * 0.22) * 0.006), 0.078, 0.42) * 0.90 +
      bokehDisc(farUv, vec2(0.26, 0.58), 0.052, 0.38) * 0.75 +
      bokehDisc(midUv, vec2(0.20, 0.42), 0.044, 0.46) * 0.58 +
      bokehDisc(farUv, vec2(0.35, 0.79), 0.036, 0.40) * 0.52;
    float tokyoCyanBokeh =
      bokehDisc(farUv, vec2(0.85, 0.70 + cos(uTime * 0.20) * 0.006), 0.084, 0.44) * 0.92 +
      bokehDisc(farUv, vec2(0.74, 0.54), 0.054, 0.38) * 0.76 +
      bokehDisc(midUv, vec2(0.81, 0.39), 0.048, 0.46) * 0.60 +
      bokehDisc(farUv, vec2(0.67, 0.77), 0.038, 0.40) * 0.50;
    vec3 wallTokyo = mix(vec3(0.058, 0.082, 0.142), vec3(0.115, 0.150, 0.235), topGrad * 0.55 + keyWash * 0.35)
      + vec3(0.32, 0.16, 0.06) * leftGlow * 0.88
      + vec3(0.05, 0.22, 0.34) * rightGlow * 0.92
      + vec3(1.0, 0.66, 0.32) * tokyoAmberBokeh * 0.34
      + vec3(0.26, 0.82, 1.0) * tokyoCyanBokeh * 0.34;
    vec3 floorTokyo = vec3(0.052, 0.070, 0.118)
      + vec3(0.20, 0.11, 0.05) * exp(-pow((baseUv.x - 0.24) / 0.30, 2.0)) * 0.52
      + vec3(0.05, 0.16, 0.25) * exp(-pow((baseUv.x - 0.76) / 0.30, 2.0)) * 0.52;
    vec3 plinthTopTokyo = vec3(0.210, 0.238, 0.302);
    vec3 plinthSideTokyo = vec3(0.105, 0.125, 0.180);

    // Smooth continuous blend across all 4 lighting moods!
    vec3 wallBase = wallDay * wDay + wallGold * wGold + wallDark * wDark + wallTokyo * wTokyo;
    vec3 floorBase = floorDay * wDay + floorGold * wGold + floorDark * wDark + floorTokyo * wTokyo;
    vec3 plinthTopBase = plinthTopDay * wDay + plinthTopGold * wGold + plinthTopDark * wDark + plinthTopTokyo * wTokyo;
    vec3 plinthSideBase = plinthSideDay * wDay + plinthSideGold * wGold + plinthSideDark * wDark + plinthSideTokyo * wTokyo;

    vec3 wallCol = (wallBase + plasterGrain) * wallVignette * baseboardAO * topShadow;

    // Optical depth-separation subtle studio hair-bounce mist behind model silhouette
    float depthMist = exp(-length((baseUv - vec2(0.5, 0.55)) * vec2(1.65, 1.10)) * 1.85);
    vec3 mistTint = vec3(0.98, 0.96, 0.93) * wDay
      + vec3(1.0, 0.87, 0.68) * wGold
      + vec3(0.28, 0.31, 0.38) * wDark
      + vec3(0.20, 0.34, 0.50) * wTokyo;
    wallCol = mix(wallCol, mistTint, depthMist * mix(0.075, 0.14, darkFactor));

    // Perspective floor with progressive distance softness & subtle specular reflection pool
    float floorCrease = 1.0 - exp(-max(0.0, floorY - baseUv.y) * 44.0) * 0.14;
    float floorDistFade = smoothstep(0.0, floorY, baseUv.y);
    float floorSpecPool = exp(-pow((baseUv.x - mix(0.5, uLightPos.x, 0.55)) / 0.30, 2.0)) * (1.0 - floorDistFade * 0.45);
    vec3 floorCol = (floorBase + plasterGrain * (0.68 - floorDistFade * 0.28)) * floorCrease;
    floorCol += mistTint * floorSpecPool * mix(0.035, 0.085, darkFactor);

    // Soft out-of-focus ambient shadow cast by model onto gallery wall opposite key light
    vec2 shadowCenter = vec2(0.5 + (0.5 - uLightPos.x) * 0.14, 0.46);
    vec2 sd = (baseUv - shadowCenter) / vec2(0.18, 0.36);
    float wallCastShadow = exp(-dot(sd, sd) * 1.35) * 0.068 * (1.0 - subjectAlpha * 0.5);
    wallCol *= (1.0 - wallCastShadow);

    vec3 roomCol = mix(floorCol, wallCol, isWall);

    // Sculptural Round Honed Travertine Plinth in crisp focal plane beneath normalized shoes (y ≈ 0.098)
    vec2 plinthCenter = vec2(0.5 - uYaw * 0.008 - uHoverTilt.x * 0.002, 0.096 - uPitch * 0.009);
    float rx = 0.232;
    float ry = 0.036 + uPitch * 0.004;
    float plinthThick = 0.038;

    // Grounded ambient shadow cast by plinth onto micro-cement floor
    vec2 pShD = (baseUv - (plinthCenter - vec2((uLightPos.x - 0.5) * 0.026, plinthThick + 0.009))) / vec2(rx * 1.14, ry * 1.28);
    float plinthFloorShadow = exp(-dot(pShD, pShD) * 1.35) * mix(0.21, 0.50, darkFactor);
    roomCol *= (1.0 - plinthFloorShadow * (1.0 - isWall * 0.85));

    // Crisp in-focus travertine horizontal stone veining (rotates smoothly with yaw)
    float travVein = (valueNoise(vec2(baseUv.x * 16.0 - uYaw * 1.15, baseUv.y * 65.0)) - 0.5) * 0.042;

    vec2 topD = (baseUv - plinthCenter) / vec2(rx, ry);
    float topDist = length(topD);
    float inTop = 1.0 - smoothstep(0.975, 1.015, topDist);

    float sideDx = (baseUv.x - plinthCenter.x) / rx;
    float inSideX = 1.0 - smoothstep(0.985, 1.015, abs(sideDx));
    float arcTopY = plinthCenter.y - ry * sqrt(max(0.0, 1.0 - clamp(sideDx * sideDx, 0.0, 1.0)));
    float arcBotY = arcTopY - plinthThick;
    float inSideY = smoothstep(arcBotY - 0.003, arcBotY + 0.003, baseUv.y) * (1.0 - smoothstep(arcTopY - 0.002, arcTopY + 0.003, baseUv.y));
    float inSide = inSideX * inSideY * (1.0 - inTop);

    float cylShade = 0.82 + 0.24 * clamp(1.0 - abs(sideDx - (uLightPos.x - 0.5) * 1.35), 0.0, 1.0);
    vec3 plinthSideCol = (plinthSideBase + travVein * 0.9) * cylShade * mix(0.86, 1.0, smoothstep(arcBotY, arcTopY, baseUv.y));

    float topBevel = smoothstep(0.86, 0.97, topDist) * (1.0 - smoothstep(0.97, 1.01, topDist)) * 0.055;
    float topLight = 0.94 + 0.10 * clamp(1.0 - length(baseUv - vec2(uLightPos.x, 0.14)), 0.0, 1.0);
    vec3 plinthTopCol = (plinthTopBase + travVein) * topLight + vec3(topBevel);

    // Real-time silhouette-projected shoe contact shadow cast onto the travertine plinth top
    if (inTop > 0.01 && fgUv.x > 0.15 && fgUv.x < 0.85) {
      float lightShiftX = (0.5 - uLightPos.x) * 0.022;
      float sNear = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(vec2(fgUv.x - lightShiftX * 0.4, fgUv.y + 0.012), vec2(0.002), vec2(0.998)), uUseNativeAlpha).a;
      float sMid  = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(vec2(fgUv.x - lightShiftX, fgUv.y + 0.026), vec2(0.002), vec2(0.998)), uUseNativeAlpha).a;
      float sWide = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(vec2(fgUv.x - lightShiftX * 1.6, fgUv.y + 0.044), vec2(0.002), vec2(0.998)), uUseNativeAlpha).a;
      float soleProximity = smoothstep(0.055, 0.115, baseUv.y) * smoothstep(0.145, 0.095, baseUv.y);
      float shoeCast = clamp(sNear * 0.65 + sMid * 0.45 + sWide * 0.25, 0.0, 1.0) * soleProximity;

      vec2 shoeAmbD = (baseUv - vec2(plinthCenter.x + lightShiftX * 0.9, plinthCenter.y + 0.004)) / vec2(0.115, 0.020);
      float ambFoot = exp(-dot(shoeAmbD, shoeAmbD) * 1.55) * 0.45;
      float totalFootShadow = clamp(max(shoeCast, ambFoot), 0.0, 1.0);
      plinthTopCol *= (1.0 - totalFootShadow * mix(0.34, 0.58, darkFactor));
    }

    roomCol = mix(roomCol, plinthSideCol, inSide);
    roomCol = mix(roomCol, plinthTopCol, inTop);

    return roomCol;
  }

  // Chromatic-locked edge-sharp segmentation for custom scanned & mix-and-match garments
  float garmentZoneMaskFor(vec2 p, vec3 rgb, float zone, vec3 srcCol, float fgAlpha) {
    if (zone < 0.5) return 0.0;

    float skinScore = smoothstep(0.06, 0.16, rgb.r - rgb.b) * smoothstep(0.50, 0.72, rgb.r) * (1.0 - smoothstep(0.15, 0.34, abs(rgb.r - rgb.g - 0.10)));
    float notSkin = 1.0 - skinScore * 0.88;
    float faceY = smoothstep(0.77, 0.725, p.y);

    vec3 nRgb = normalize(rgb + vec3(0.08));
    vec3 nSrc = normalize(srcCol + vec3(0.08));
    float dirDist = length(nRgb - nSrc);
    float lumDiff = abs(luma(rgb) - luma(srcCol));
    float chromaRaw =
      (1.0 - smoothstep(0.15, 0.35, dirDist)) *
      (1.0 - smoothstep(0.28, 0.55, lumDiff));
    float chromaMatch = smoothstep(0.08, 0.45, chromaRaw);

    float dx = abs(p.x - 0.5);
    float bodyX = 1.0 - smoothstep(0.18, 0.29, dx);
    float zoneY = 0.0;

    if (zone < 1.5) {
      zoneY = smoothstep(uOuterBottomY - 0.018, uOuterBottomY + 0.025, p.y) * smoothstep(0.76, 0.69, p.y);
      return clamp(zoneY * bodyX * faceY * fgAlpha * notSkin * chromaMatch, 0.0, 1.0);
    } else if (zone < 2.5) {
      zoneY = smoothstep(0.47, 0.535, p.y) * smoothstep(0.76, 0.70, p.y);
      float coreX = 1.0 - smoothstep(0.13, 0.22, dx);
      return clamp(zoneY * coreX * faceY * fgAlpha * notSkin * chromaMatch, 0.0, 1.0);
    } else if (zone < 3.5) {
      zoneY = smoothstep(0.135, 0.175, p.y) * smoothstep(0.605, 0.555, p.y);
      float legX = 1.0 - smoothstep(0.12, 0.21, dx);
      return clamp(zoneY * legX * fgAlpha * notSkin * chromaMatch, 0.0, 1.0);
    } else {
      zoneY = smoothstep(0.145, 0.21, p.y) * smoothstep(0.76, 0.70, p.y);
      float dressX = 1.0 - smoothstep(0.14, 0.23, dx);
      return clamp(zoneY * dressX * faceY * fgAlpha * notSkin * chromaMatch, 0.0, 1.0);
    }
  }

  // Real-time photorealistic virtual-self skin tone & hair hue grading
  vec3 applyVirtualSelfGrading(vec3 rgb, vec2 p, float fgAlpha) {
    vec3 outCol = rgb;

    vec3 baseSkin = vec3(0.898, 0.780, 0.698);
    float skinDelta = length(uSkinTone - baseSkin);
    if (skinDelta > 0.02) {
      float isSkin =
        smoothstep(0.05, 0.14, rgb.r - rgb.b) *
        smoothstep(0.42, 0.66, rgb.r) *
        (1.0 - smoothstep(0.12, 0.28, abs(rgb.r - rgb.g - 0.10))) *
        fgAlpha;
      if (isSkin > 0.01) {
        vec3 ratio = clamp(uSkinTone / max(baseSkin, vec3(0.15)), vec3(0.52), vec3(1.16));
        outCol = mix(outCol, clamp(outCol * ratio, 0.0, 1.0), isSkin * 0.72);
      }
    }

    vec3 baseHair = vec3(0.137, 0.122, 0.125);
    float hairDelta = length(uHairColor - baseHair);
    if (hairDelta > 0.03) {
      vec2 hd = (p - vec2(0.5, 0.815)) / vec2(0.12, 0.12);
      float headRegion = exp(-dot(hd, hd) * 1.35) * smoothstep(0.69, 0.74, p.y) * fgAlpha;
      float isDarkHair = (1.0 - smoothstep(0.16, 0.34, luma(rgb))) * headRegion;
      if (isDarkHair > 0.01) {
        float lum = luma(rgb);
        vec3 gradedHair = mix(rgb, uHairColor * (0.55 + lum * 2.6), 0.62);
        outCol = mix(outCol, clamp(gradedHair, 0.0, 1.0), isDarkHair * 0.78);
      }
    }

    return outCol;
  }

  vec3 filmicRollOff(vec3 c) {
    vec3 excess = max(c - vec3(0.87), vec3(0.0));
    return min(c, vec3(0.87)) + excess / (vec3(1.0) + excess * 2.2);
  }

  float computeGarmentOnlyMask(vec2 p, vec3 rgb, float fgCore) {
    float skinScore =
      smoothstep(0.06, 0.16, rgb.r - rgb.b) *
      smoothstep(0.48, 0.70, rgb.r) *
      (1.0 - smoothstep(0.14, 0.30, abs(rgb.r - rgb.g - 0.10)));
    float notSkin = 1.0 - skinScore * 0.90;
    float verticalBand = smoothstep(0.135, 0.195, p.y) * smoothstep(0.76, 0.695, p.y);
    return clamp(fgCore * verticalBand * notSkin, 0.0, 1.0);
  }

  // Real-time Sobel micro-normal reconstruction + Smooth Mood-Blended Garment Relighting
  vec3 relightForegroundSubject(
    vec3 col,
    vec2 p,
    float fgAlpha,
    vec2 texel,
    out float outFgCore
  ) {
    vec4 sL = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(p - vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)), uUseNativeAlpha);
    vec4 sR = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(p + vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)), uUseNativeAlpha);
    vec4 sD = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(p - vec2(0.0, texel.y), vec2(0.002), vec2(0.998)), uUseNativeAlpha);
    vec4 sU = sampleSubjectTex(uTexCurr, uMaskCurr, clamp(p + vec2(0.0, texel.y), vec2(0.002), vec2(0.998)), uUseNativeAlpha);

    float fgCore = min(fgAlpha, min(min(sL.a, sR.a), min(sD.a, sU.a)));
    outFgCore = fgCore;

    float gx = luma(sR.rgb) - luma(sL.rgb);
    float gy = luma(sU.rgb) - luma(sD.rgb);
    float gradMag = length(vec2(gx, gy));

    // Subtle Leica micro-clarity unsharp polish strictly inside garment interior
    vec3 blur4 = (sL.rgb + sR.rgb + sD.rgb + sU.rgb) * 0.25;
    col = clamp(col + (col - blur4) * 0.22 * fgCore, 0.0, 1.0);

    float garmentMask = computeGarmentOnlyMask(p, col, fgCore);

    float detailGain = clamp((uZoom - 0.85) * 0.56 + (uLoupe.z > 0.5 ? 0.58 : 0.24), 0.18, 1.0);
    float weaveSignal = 0.0;
    if (uFabricType < 0.5) {
      weaveSignal = sin((p.x * 520.0 + p.y * 520.0)) * 0.55 + sin((p.x * 260.0 - p.y * 260.0)) * 0.25;
    } else if (uFabricType < 1.5) {
      weaveSignal = sin(p.x * 420.0) * 0.75 + sin(p.y * 620.0) * 0.2;
    } else if (uFabricType < 2.5) {
      weaveSignal = sin((p.x * 480.0 - p.y * 480.0)) * 0.8;
    } else if (uFabricType < 3.5) {
      weaveSignal = sin(p.y * 740.0) * 0.38 + sin((p.x * 360.0 + p.y * 360.0)) * 0.22;
    } else if (uFabricType < 4.5) {
      weaveSignal = sin(p.x * 560.0) * sin(p.y * 560.0) * 0.65;
    } else {
      weaveSignal = sin(p.x * 390.0 + sin(p.y * 310.0) * 1.4) * 0.55;
    }
    col = clamp(col * (1.0 + weaveSignal * 0.019 * garmentMask * detailGain), 0.0, 1.0);

    float lightYawOrbit = uHasAngles < 0.5 ? uYaw * 0.55 : uLocalYaw * 0.20;
    vec3 bodyNormal = normalize(vec3((p.x - 0.5) * 1.85 + lightYawOrbit, (p.y - 0.55) * 0.45, 1.0));
    vec3 microNormal = normalize(vec3(-gx * 4.2, -gy * 4.0, 1.0));
    vec3 N = normalize(mix(bodyNormal, microNormal, mix(0.52, 0.72, uDrapeWeight) * fgCore));

    vec3 L = normalize(vec3((uLightPos.x - p.x) * 1.65, (uLightPos.y - p.y) * 1.35, 0.62));
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 H = normalize(L + V);

    float ndotl = max(dot(N, L), 0.0);
    float ndoth = max(dot(N, H), 0.0);
    float ndotv = max(dot(N, V), 0.0);
    float lum = luma(col);

    float spec = pow(ndoth, mix(18.0, 46.0, uFabricSheen)) * (0.075 + uFabricSheen * 0.15) * fgCore;
    float warmHardwareCue = smoothstep(0.04, 0.24, col.r - col.b) * smoothstep(0.28, 0.78, lum);
    float glintCarrier = clamp(smoothstep(0.012, 0.085, gradMag) * 0.75 + warmHardwareCue * 0.65, 0.0, 1.0);
    float metalGlint = pow(ndoth, 74.0) * uMetallicFactor * glintCarrier * garmentMask * 0.40;

    float grazingDiffuse = pow(1.0 - ndotv, 1.8) * ndotl * uMatteRoughness * garmentMask;
    float matteVelvetLift = grazingDiffuse * 0.08;
    float matteCreaseDepth = smoothstep(0.018, 0.11, gradMag) * (1.0 - ndotl) * uMatteRoughness * garmentMask * 0.085;

    float foldCrease = clamp(luma(blur4) - lum, 0.0, 0.22);
    float drapeAO = 1.0 - foldCrease * (1.10 + uDrapeWeight * 1.30) * garmentMask;
    float directionalFold = clamp((-gx * L.x - gy * L.y) * 3.2, -0.16, 0.22) * uDrapeWeight * garmentMask;
    float drapeShade = clamp(drapeAO + directionalFold * 0.52 - matteCreaseDepth, 0.78, 1.16);

    float fresnel = pow(1.0 - ndotv, 2.3) * (0.035 + uFabricSheen * 0.07) * garmentMask;
    float edgeRim = smoothstep(0.15, 0.85, fgAlpha) * (1.0 - fgCore) * smoothstep(0.12, 0.24, p.y);
    float plinthBounce = smoothstep(0.28, 0.09, p.y) * fgAlpha;

    float lightFalloff = exp(-distance(p, uLightPos) * 1.35);
    float keyLift = mix(0.93, 1.10, ndotl * 0.65 + lightFalloff * 0.35);

    vec3 shapedCol = col * mix(1.0, drapeShade, garmentMask);
    shapedCol += col * matteVelvetLift;

    vec3 acc = vec3(0.0);

    // 0: Daylight Salon
    if (uMoodWeights.x > 0.001) {
      vec3 lit = shapedCol * mix(1.0, keyLift, 0.42 * fgCore);
      lit += vec3(1.0, 0.99, 0.96) * (spec * 0.72 + fresnel * 0.88 + edgeRim * 0.022);
      lit += mix(vec3(1.0, 0.96, 0.88), vec3(0.95, 0.85, 0.62), warmHardwareCue) * metalGlint * 0.82;
      lit += vec3(0.96, 0.93, 0.88) * plinthBounce * 0.025;
      acc += lit * uMoodWeights.x;
    }

    // 1: Golden Hour
    if (uMoodWeights.y > 0.001) {
      float diag = (p.x * 0.76 + p.y * 0.58) * 6.8 + (uLightPos.x - 0.5) * 1.9;
      float blinds = smoothstep(0.10, 0.90, sin(diag) * 0.5 + 0.5);
      float sunBeam = mix(0.88, 1.15, blinds * smoothstep(0.08, 0.92, p.x + 0.22));
      vec3 warm = shapedCol * vec3(1.08, 0.985, 0.865) * sunBeam * mix(0.94, keyLift, 0.48);
      warm += vec3(1.0, 0.82, 0.54) * (spec * 1.12 + fresnel * 0.72);
      warm += vec3(1.0, 0.86, 0.52) * metalGlint * (1.20 + blinds * 0.30);
      warm += vec3(1.0, 0.78, 0.46) * (edgeRim * 0.052 + plinthBounce * 0.044);
      acc += warm * uMoodWeights.y;
    }

    // 2: Runway Dark
    if (uMoodWeights.z > 0.001) {
      float spotDist = length((p - vec2(mix(0.5, uLightPos.x, 0.45), mix(0.56, uLightPos.y, 0.32))) * vec2(1.38, 0.92));
      float spot = smoothstep(0.92, 0.14, spotDist);
      float figureLift = mix(0.58, 1.09, clamp(spot * 0.82 + 0.24, 0.0, 1.0));
      vec3 moody = shapedCol * figureLift * mix(0.94, keyLift, 0.54);
      moody += vec3(0.86, 0.91, 1.0) * (spec * 1.35 + fresnel * 0.96 + edgeRim * 0.068);
      moody += mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.86, 0.56), warmHardwareCue) * metalGlint * 1.38;
      moody += vec3(0.76, 0.74, 0.70) * plinthBounce * 0.032;
      acc += moody * uMoodWeights.z;
    }

    // 3: Tokyo Rainy Night
    if (uMoodWeights.w > 0.001) {
      vec3 nightBase = shapedCol * vec3(0.65, 0.73, 0.90) * mix(0.92, keyLift, 0.52);
      float leftRim = smoothstep(0.58, 0.34, p.x);
      float rightRim = smoothstep(0.42, 0.66, p.x);
      nightBase += vec3(1.0, 0.62, 0.34) * (leftRim * (0.088 + lum * 0.085) + edgeRim * leftRim * 0.085);
      nightBase += vec3(0.28, 0.76, 1.0) * (rightRim * (0.088 + lum * 0.085) + edgeRim * rightRim * 0.085);
      nightBase += vec3(0.65, 0.82, 1.0) * (spec * 1.24 + fresnel * 0.84);
      nightBase += mix(vec3(0.45, 0.82, 1.0), vec3(1.0, 0.74, 0.42), step(p.x, 0.5)) * metalGlint * 1.48;
      acc += nightBase * uMoodWeights.w;
    }

    return filmicRollOff(acc);
  }

  vec3 renderMirrorAt(vec2 screenUv, float viewAspect, bool highDetail) {
    vec2 centered = screenUv - 0.5;
    if (viewAspect > uImageAspect) {
      centered.x *= viewAspect / uImageAspect;
    } else {
      centered.y *= uImageAspect / viewAspect;
    }

    float effectiveZoom = uZoom * 1.02;
    vec2 baseUv = (centered - uPan) / effectiveZoom + vec2(0.5, 0.5);

    if (baseUv.x < 0.0 || baseUv.x > 1.0 || baseUv.y < 0.0 || baseUv.y > 1.0) {
      vec2 extUv = clamp(baseUv, vec2(0.002), vec2(0.998));
      return renderImmersiveStudioBackdrop(baseUv, extUv, 0.0) * (1.0 - smoothstep(0.0, 0.28, length(baseUv - extUv)) * 0.06);
    }

    // 1. Body proportion calibration (strictly identity at default measurements)
    vec2 calUv = applyBodyCalibration(baseUv);

    // 2. Exact collinearity-preserving 3x3 projective perspective matrix on foreground plane!
    //    Straight coat lapels & facial proportions stay 100% straight while orbiting smoothly in 2.5D.
    vec2 fgUv = applyProjectiveMat(uFgPerspMat, calUv);

    // Sample current neural-matted subject
    vec4 currSubj = sampleTurntableSubject(fgUv);
    vec4 prevSubj = sampleSubjectTex(uTexPrev, uMaskPrev, fgUv, uUseNativeAlphaPrev);

    vec3 colCurr = currSubj.rgb;
    float alphaCurr = currSubj.a;

    // 3. Dual-zone chromatic-locked custom fabric transfer strictly inside foreground subject
    vec3 origCurr = colCurr;
    if (uTintZone > 0.5 && alphaCurr > 0.05) {
      float zMask = garmentZoneMaskFor(fgUv, origCurr, uTintZone, uSourceColor, alphaCurr);
      if (zMask > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.14, luma(uSourceColor));
        float foldDelta = clamp((lum - srcLum) / max(0.16, srcLum), -0.55, 0.65);

        vec3 targetFabric = uTintColor;
        if (uHasSwatch > 0.5) {
          vec2 tileUv = fract(fgUv * vec2(7.0, 9.0));
          vec3 swatchSample = texture2D(uSwatchTex, tileUv).rgb;
          targetFabric = mix(uTintColor, swatchSample, 0.74);
        }
        vec3 draped = targetFabric * clamp(0.89 + foldDelta * 0.30, 0.50, 1.18);
        colCurr = mix(colCurr, draped, zMask * 0.94);
      }
    }
    if (uTintZone2 > 0.5 && alphaCurr > 0.05) {
      float zMask2 = garmentZoneMaskFor(fgUv, origCurr, uTintZone2, uSourceColor2, alphaCurr);
      if (zMask2 > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.14, luma(uSourceColor2));
        float foldDelta = clamp((lum - srcLum) / max(0.16, srcLum), -0.55, 0.65);

        vec3 targetFabric2 = uTintColor2;
        if (uHasSwatch2 > 0.5) {
          vec2 tileUv = fract(fgUv * vec2(7.0, 9.0));
          vec3 swatchSample2 = texture2D(uSwatchTex2, tileUv).rgb;
          targetFabric2 = mix(uTintColor2, swatchSample2, 0.74);
        }
        vec3 draped2 = targetFabric2 * clamp(0.89 + foldDelta * 0.30, 0.50, 1.18);
        colCurr = mix(colCurr, draped2, zMask2 * 0.92);
      }
    }

    // 3.5 Live virtual-self skin tone & hair hue grading
    if (alphaCurr > 0.05) {
      colCurr = applyVirtualSelfGrading(colCurr, fgUv, alphaCurr);
    }

    // 4. Outfit Crossfade / Split Comparison ONLY on the foreground subject
    vec3 subjCol = colCurr;
    float fgAlpha = alphaCurr;
    float veilGlow = 0.0;

    if (uSplitMode > 0.5) {
      if (screenUv.x < uSplitX) {
        subjCol = prevSubj.rgb;
        fgAlpha = prevSubj.a;
      }
    } else if (uScanProgress < 0.999) {
      float ease = uScanProgress * uScanProgress * (3.0 - 2.0 * uScanProgress);
      float beamY = 1.06 - ease * 1.12;
      float veil = smoothstep(beamY - 0.22, beamY + 0.22, fgUv.y);
      float blendFactor = clamp(mix(ease, veil, 0.56), 0.0, 1.0);
      vec3 premul = mix(prevSubj.rgb * prevSubj.a, colCurr * alphaCurr, blendFactor);
      fgAlpha = mix(prevSubj.a, alphaCurr, blendFactor);
      subjCol = fgAlpha > 0.001 ? premul / fgAlpha : colCurr;
      veilGlow = exp(-abs(fgUv.y - beamY) * 58.0) * sin(uScanProgress * 3.14159) * fgAlpha;
    }

    // 5. Render Immersive Multi-Plane Studio Backdrop (DoF bokeh + mood gradients + live shoe shadow!)
    vec3 studioBg = renderImmersiveStudioBackdrop(baseUv, fgUv, fgAlpha);

    // 6. Relight foreground model + garments seamlessly matching real-time mood weights
    vec3 composed = studioBg;
    if (fgAlpha > 0.004) {
      vec2 texel = highDetail ? vec2(0.0012, 0.0015) : vec2(0.0018, 0.0022);
      float fgCore = 1.0;
      vec3 litSubject = relightForegroundSubject(subjCol, fgUv, fgAlpha, texel, fgCore);
      litSubject += vec3(0.88, 0.80, 0.62) * veilGlow * 0.26;

      // Dark-stage edge decontamination on semi-transparent anti-alias hair/shoulder boundary
      float darkFactor = clamp(uMoodWeights.z + uMoodWeights.w, 0.0, 1.0);
      float fringe = fgAlpha * (1.0 - fgCore);
      if (darkFactor > 0.05 && fringe > 0.01) {
        float brightFringe = smoothstep(0.44, 0.80, luma(litSubject)) * fringe;
        litSubject = mix(litSubject, studioBg * 1.15, brightFringe * 0.64 * darkFactor);
      }

      composed = mix(studioBg, litSubject, fgAlpha);
    }

    // Crisp hairline divider in Before/After Split Comparison mode
    if (uSplitMode > 0.5) {
      float lineDist = abs(screenUv.x - uSplitX);
      if (lineDist < 0.0022) {
        composed = mix(composed, vec3(0.96, 0.94, 0.89), 0.92);
      }
    }

    return composed;
  }

  void main() {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);
    vec3 finalCol = renderMirrorAt(vUv, viewAspect, true);

    float vig = 1.0 - smoothstep(0.66, 1.34, length((vUv - 0.5) * 1.28)) * 0.11;
    finalCol *= vig;

    // True Optical 2.4x Fabric Macro Loupe rendered directly in WebGL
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
    onSwitchTo3D,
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
  const assetCacheRef = useRef<Map<string, CachedMirrorAsset>>(new Map());
  const swatchCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const pendingLoadsRef = useRef<Map<string, Array<(asset: CachedMirrorAsset) => void>>>(
    new Map(),
  );
  const turntableFramesRef = useRef<CachedMirrorAsset[]>([]);
  const lastPrimaryIdxRef = useRef<number>(-1);
  const presetJumpTargetIdxRef = useRef<number | null>(null);
  const angleFadeRef = useRef<number>(1.0);
  const angularSpeedRef = useRef(0);
  const moodWeightsRef = useRef<LightingMoodWeights>([1, 0, 0, 0]);
  const targetMoodIdxRef = useRef<number>(moodIndexFromId(lightingMood));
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

  // Deduplicated neural cutout loader with immediate GPU pre-upload (zero CPU matting for built-in looks!)
  const loadMirrorAsset = (
    originalUrl: string,
    onLoaded?: (asset: CachedMirrorAsset) => void,
  ) => {
    const cached = assetCacheRef.current.get(originalUrl);
    if (cached) {
      onLoaded?.(cached);
      return;
    }
    const existingPending = pendingLoadsRef.current.get(originalUrl);
    if (existingPending) {
      if (onLoaded) existingPending.push(onLoaded);
      return;
    }
    const callbacks: Array<(asset: CachedMirrorAsset) => void> = onLoaded ? [onLoaded] : [];
    pendingLoadsRef.current.set(originalUrl, callbacks);

    if (!textureLoaderRef.current) {
      textureLoaderRef.current = new THREE.TextureLoader();
    }

    const { url: resolvedUrl, hasNativeAlpha } = resolveMirrorCutoutUrl(originalUrl);

    textureLoaderRef.current.load(
      resolvedUrl,
      (tex) => {
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;

        const renderer = rendererRef.current;
        if (renderer) {
          tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        }

        let maskTex: THREE.DataTexture | null = null;
        if (!hasNativeAlpha) {
          // Graceful runtime matting fallback only for non-precomputed custom photos
          try {
            const matte = extractMatteFromImage(tex.image as HTMLImageElement, 224, 298);
            maskTex = new THREE.DataTexture(
              matte.data,
              matte.width,
              matte.height,
              THREE.RGBAFormat,
            );
            maskTex.flipY = true;
            maskTex.colorSpace = THREE.NoColorSpace;
            maskTex.minFilter = THREE.LinearFilter;
            maskTex.magFilter = THREE.LinearFilter;
            maskTex.generateMipmaps = false;
            maskTex.needsUpdate = true;
          } catch {
            maskTex = null;
          }
        }

        // Pre-upload to GPU VRAM immediately so rotating angles NEVER stalls a frame
        if (renderer && !isSoftwareGlRef.current) {
          renderer.initTexture(tex);
          if (maskTex) renderer.initTexture(maskTex);
        }

        const asset: CachedMirrorAsset = { tex, maskTex, hasNativeAlpha };
        assetCacheRef.current.set(originalUrl, asset);
        const queued = pendingLoadsRef.current.get(originalUrl) ?? [];
        pendingLoadsRef.current.delete(originalUrl);
        for (const cb of queued) {
          cb(asset);
        }
      },
      undefined,
      () => {
        pendingLoadsRef.current.delete(originalUrl);
      },
    );
  };

  // Dedicated swatch loader
  const loadSwatchTexture = (url: string, onLoaded: (tex: THREE.Texture) => void) => {
    const cached = swatchCacheRef.current.get(url);
    if (cached) {
      onLoaded(cached);
      return;
    }
    if (!textureLoaderRef.current) {
      textureLoaderRef.current = new THREE.TextureLoader();
    }
    textureLoaderRef.current.load(url, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = false;
      swatchCacheRef.current.set(url, tex);
      onLoaded(tex);
    });
  };

  // 1. Mount Three.js WebGL 2.5D Mirror Pipeline ONCE + Staggered Preload of Cutouts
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

    const placeholderData = new Uint8Array([229, 227, 221, 0]);
    const placeholderTex = new THREE.DataTexture(placeholderData, 1, 1, THREE.RGBAFormat);
    placeholderTex.colorSpace = THREE.NoColorSpace;
    placeholderTex.needsUpdate = true;

    const emptyMaskData = new Uint8Array([0, 0, 0, 255]);
    const emptyMaskTex = new THREE.DataTexture(emptyMaskData, 1, 1, THREE.RGBAFormat);
    emptyMaskTex.colorSpace = THREE.NoColorSpace;
    emptyMaskTex.needsUpdate = true;

    // Pre-allocated zero-GC 3x3 projective homography matrices for 3-plane 2.5D spatial parallax
    const fgPerspMat = new THREE.Matrix3();
    const midPerspMat = new THREE.Matrix3();
    const farPerspMat = new THREE.Matrix3();
    const initMoodIdx = targetMoodIdxRef.current;
    moodWeightsRef.current = [
      initMoodIdx === 0 ? 1 : 0,
      initMoodIdx === 1 ? 1 : 0,
      initMoodIdx === 2 ? 1 : 0,
      initMoodIdx === 3 ? 1 : 0,
    ];

    const uniforms: Record<string, THREE.IUniform> = {
      uTexCurr: { value: placeholderTex },
      uMaskCurr: { value: emptyMaskTex },
      uTexAdj: { value: placeholderTex },
      uMaskAdj: { value: emptyMaskTex },
      uTexFadeFrom: { value: placeholderTex },
      uMaskFadeFrom: { value: emptyMaskTex },
      uTexPrev: { value: placeholderTex },
      uMaskPrev: { value: emptyMaskTex },
      uSwatchTex: { value: placeholderTex },
      uSwatchTex2: { value: placeholderTex },
      uUseNativeAlpha: { value: 1.0 },
      uUseNativeAlphaPrev: { value: 1.0 },
      uHasAngles: { value: 0.0 },
      uHasSwatch: { value: 0.0 },
      uHasSwatch2: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(initW, initH) },
      uImageAspect: { value: 0.75 },
      uFgPerspMat: { value: fgPerspMat },
      uMidPerspMat: { value: midPerspMat },
      uFarPerspMat: { value: farPerspMat },
      uYaw: { value: 0.0 },
      uLocalYaw: { value: 0.0 },
      uHandoffMix: { value: 0.0 },
      uHandoffDir: { value: 1.0 },
      uAngleFade: { value: 1.0 },
      uAngularVel: { value: 0.0 },
      uPitch: { value: 0.0 },
      uHoverTilt: { value: new THREE.Vector2(0, 0) },
      uPan: { value: new THREE.Vector2(0, 0) },
      uZoom: { value: 1.0 },
      uTime: { value: 0.0 },
      uLightPos: { value: new THREE.Vector2(INITIAL_MIRROR_VIEW.lightX, INITIAL_MIRROR_VIEW.lightY) },
      uMoodWeights: {
        value: new THREE.Vector4(
          moodWeightsRef.current[0],
          moodWeightsRef.current[1],
          moodWeightsRef.current[2],
          moodWeightsRef.current[3],
        ),
      },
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
      uMetallicFactor: { value: 0.28 },
      uMatteRoughness: { value: 0.68 },
      uDrapeWeight: { value: 0.62 },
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

    // Staggered background preloader for lightweight 45KB WebP cutouts (front first, then all turntable angles)
    let preloadTimer = 0;
    const allPreloadUrls = Array.from(
      new Set([
        ...MIRROR_LOOK_ASSETS.map((a) => a.imageUrl),
        ...MIRROR_LOOK_ASSETS.flatMap((a) => a.turntableUrls ?? []),
      ]),
    );
    let preloadIdx = 0;
    const preloadNextBatch = () => {
      if (unmounted || preloadIdx >= allPreloadUrls.length) return;
      if (dragStateRef.current.active) {
        preloadTimer = window.setTimeout(preloadNextBatch, 220);
        return;
      }
      const nextPreload = allPreloadUrls[preloadIdx++];
      if (nextPreload && !assetCacheRef.current.has(nextPreload)) {
        loadMirrorAsset(nextPreload);
      }
      if (preloadIdx < allPreloadUrls.length) {
        preloadTimer = window.setTimeout(preloadNextBatch, 140);
      }
    };
    preloadTimer = window.setTimeout(preloadNextBatch, 650);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let unmounted = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 8);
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
          frameId = window.setTimeout(cb, 8);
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

        if (autoTurnRef.current && !dragStateRef.current.active) {
          autoTurnTimeRef.current += dt;
          targetViewRef.current = {
            ...targetViewRef.current,
            yaw: computeAutoTurnYaw(autoTurnTimeRef.current),
          };
          needsMore = true;
          syncHudThrottled(false);
        }

        if (momentumActiveRef.current && !dragStateRef.current.active) {
          const res = stepMomentum(targetViewRef.current, velocityRef.current, dt);
          targetViewRef.current = res.state;
          velocityRef.current = res.vel;
          momentumActiveRef.current = res.active;
          if (res.active) {
            needsMore = true;
            syncHudThrottled(false);
          } else {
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

        // Responsive critically-damped spring interpolation
        const alpha = isSoftwareGl ? 0.72 : 1 - Math.exp(-15.0 * dt);
        const cur = currentViewRef.current;
        const tgt = targetViewRef.current;
        const prevYaw = cur.yaw;

        const dampProp = (key: keyof MirrorViewState) => {
          const next = cur[key] + (tgt[key] - cur[key]) * alpha;
          cur[key] = next;
          if (Math.abs(tgt[key] - next) > 0.0018) {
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

        // Smooth angular speed; snaps cleanly to 0 as soon as spring converges -> ZERO ghosting!
        const yawRemaining = Math.abs(tgt.yaw - cur.yaw);
        const instAngularSpeed = Math.abs(cur.yaw - prevYaw) / dt;
        const velDecay = isSoftwareGl ? 0.25 : Math.exp(-15 * dt);
        angularSpeedRef.current =
          angularSpeedRef.current * velDecay + instAngularSpeed * (1 - velDecay);
        if (
          !dragStateRef.current.active &&
          !autoTurnRef.current &&
          !momentumActiveRef.current &&
          yawRemaining < 0.03
        ) {
          angularSpeedRef.current = 0;
        } else if (angularSpeedRef.current > 0.025) {
          needsMore = true;
        } else {
          angularSpeedRef.current = 0;
        }

        // Resolve active studio frame + zero-hitch direct preset glide OR continuous turntable handoff
        const frames = turntableFramesRef.current;
        const sample = resolveTurntableSample(
          cur.yaw,
          frames.length,
          angularSpeedRef.current,
        );
        let activePrimaryIdx = sample.primaryIndex;
        let activeHandoffMix = sample.handoffMix;

        if (frames.length > 1) {
          // If jumping directly to a clicked preset angle, hold the exact destination frame
          // during the single smooth glide so intermediate angles never pop or stutter mid-flight!
          const jumpIdx = presetJumpTargetIdxRef.current;
          if (jumpIdx !== null && jumpIdx >= 0 && jumpIdx < frames.length) {
            activePrimaryIdx = jumpIdx;
            activeHandoffMix = 0;
            if (yawRemaining < 0.015 && angleFadeRef.current >= 0.995) {
              presetJumpTargetIdxRef.current = null;
            }
          }

          const nextPrimary = frames[activePrimaryIdx];
          const nextAdj = frames[sample.adjacentIndex];

          if (
            lastPrimaryIdxRef.current >= 0 &&
            lastPrimaryIdxRef.current !== activePrimaryIdx &&
            lastPrimaryIdxRef.current < frames.length
          ) {
            const prevFrame = frames[lastPrimaryIdxRef.current];
            if (prevFrame) {
              uniforms.uTexFadeFrom.value = prevFrame.tex;
              uniforms.uMaskFadeFrom.value = prevFrame.maskTex ?? emptyMaskTex;
              angleFadeRef.current = isSoftwareGl ? 1.0 : 0.0;
            }
          }
          lastPrimaryIdxRef.current = activePrimaryIdx;

          uniforms.uTexCurr.value = nextPrimary.tex;
          uniforms.uMaskCurr.value = nextPrimary.maskTex ?? emptyMaskTex;
          uniforms.uTexAdj.value = nextAdj.tex;
          uniforms.uMaskAdj.value = nextAdj.maskTex ?? emptyMaskTex;
          uniforms.uUseNativeAlpha.value = nextPrimary.hasNativeAlpha ? 1.0 : 0.0;
        }

        if (angleFadeRef.current < 1.0) {
          const fadeRate = presetJumpTargetIdxRef.current !== null ? 5.8 : 7.8;
          angleFadeRef.current = Math.min(1.0, angleFadeRef.current + dt * fadeRate);
          if (angleFadeRef.current < 1.0) needsMore = true;
        }
        uniforms.uAngleFade.value = angleFadeRef.current;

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

        // Smooth 4-channel lightingMood real-time illumination & bokeh gradient morph
        const moodStep = stepLightingMoodWeights(
          moodWeightsRef.current,
          targetMoodIdxRef.current,
          dt,
          isSoftwareGl,
        );
        moodWeightsRef.current = moodStep.weights;
        (uniforms.uMoodWeights.value as THREE.Vector4).set(
          moodStep.weights[0],
          moodStep.weights[1],
          moodStep.weights[2],
          moodStep.weights[3],
        );
        if (!moodStep.settled) {
          needsMore = true;
        }

        // Update exact collinearity-preserving 3x3 projective homography matrices (zero GC!)
        const hx = currentHoverRef.current.x;
        const hy = currentHoverRef.current.y;
        const hasRealMultiAngles = frames.length > 1;
        const effectiveLocalYaw =
          !hasRealMultiAngles
            ? 0
            : presetJumpTargetIdxRef.current !== null
              ? (cur.yaw - tgt.yaw) * 0.45
              : sample.localYaw;

        // Plane 0 (Foreground Subject): gentle <= 4.0° projective yaw ONLY during real multi-angle turns
        const fgYawRad = effectiveLocalYaw * 0.068 + hx * 0.018;
        const fgPitchRad = cur.pitch * 0.038 + hy * 0.012;
        fgPerspMat.fromArray(
          computePerspectiveHomography3x3(fgYawRad, fgPitchRad, 4.3, -hx * 0.0028, -hy * 0.0018),
        );

        // Plane 1 (Stationary Seamless Cyclorama Studio Room): stays rock-solid anchored while the person turns!
        // Only subtle passive head-breathing micro-parallax from hover (zero sliding flat wall board!)
        const midYawRad = -hx * 0.016;
        const midPitchRad = -cur.pitch * 0.025 - hy * 0.012;
        midPerspMat.fromArray(
          computePerspectiveHomography3x3(
            midYawRad,
            midPitchRad,
            3.6,
            -hx * 0.006,
            -cur.pitch * 0.008 - hy * 0.004,
          ),
        );

        // Plane 2 (Far Optical f/1.4 Bokeh & Skylight Atmosphere): delicate atmospheric depth drift only
        const farYawDrive = hasRealMultiAngles ? cur.yaw * 0.028 : 0;
        const farYawRad = -farYawDrive - hx * 0.026;
        const farPitchRad = -cur.pitch * 0.040 - hy * 0.016;
        farPerspMat.fromArray(
          computePerspectiveHomography3x3(
            farYawRad,
            farPitchRad,
            3.1,
            -(hasRealMultiAngles ? cur.yaw * 0.016 : 0) - hx * 0.012,
            -cur.pitch * 0.012 - hy * 0.006,
          ),
        );

        uniforms.uYaw.value = cur.yaw;
        uniforms.uLocalYaw.value = sample.localYaw;
        uniforms.uHandoffMix.value = activeHandoffMix;
        uniforms.uHandoffDir.value = sample.handoffDir;
        uniforms.uAngularVel.value = angularSpeedRef.current;
        uniforms.uPitch.value = cur.pitch;
        (uniforms.uPan.value as THREE.Vector2).set(cur.panX, cur.panY);
        uniforms.uZoom.value = cur.zoom;
        (uniforms.uLightPos.value as THREE.Vector2).set(cur.lightX, cur.lightY);

        if (scanAnimRef.current.active) {
          scanAnimRef.current.progress = isSoftwareGl
            ? 1.0
            : Math.min(1.0, scanAnimRef.current.progress + dt * 5.2);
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
      for (const asset of assetCacheRef.current.values()) {
        asset.tex.dispose();
        asset.maskTex?.dispose();
      }
      assetCacheRef.current.clear();
      for (const tex of swatchCacheRef.current.values()) {
        tex.dispose();
      }
      swatchCacheRef.current.clear();
      pendingLoadsRef.current.clear();
      placeholderTex.dispose();
      emptyMaskTex.dispose();
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync Front + Multi-Angle Turntable Assets + Chromatic Fabric Transfer
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;

    let cancelled = false;
    const nextUrl = resolvedLook.asset.imageUrl;
    const hasPreviousLook = currentUrlRef.current.length > 0;
    const isNewLook = hasPreviousLook && nextUrl !== currentUrlRef.current;

    if (isNewLook || activeTurntableUrls.length <= 1) {
      lastPrimaryIdxRef.current = -1;
      presetJumpTargetIdxRef.current = null;
      angleFadeRef.current = 1.0;
      uniforms.uAngleFade.value = 1.0;
    }
    if (activeTurntableUrls.length <= 1) {
      autoTurnRef.current = false;
      setAutoTurn(false);
      if (Math.abs(targetViewRef.current.yaw) > 0.005) {
        targetViewRef.current = { ...targetViewRef.current, yaw: 0 };
        syncHudThrottled(true);
      }
    }

    loadMirrorAsset(nextUrl, (asset) => {
      if (cancelled) return;
      const u = uniformsRef.current;
      if (!u) return;

      if (isNewLook && u.uTexCurr.value !== asset.tex) {
        u.uTexPrev.value = u.uTexCurr.value;
        u.uMaskPrev.value = u.uMaskCurr.value;
        u.uUseNativeAlphaPrev.value = u.uUseNativeAlpha.value;
        u.uTexCurr.value = asset.tex;
        if (asset.maskTex) u.uMaskCurr.value = asset.maskTex;
        u.uTexAdj.value = asset.tex;
        if (asset.maskTex) u.uMaskAdj.value = asset.maskTex;
        u.uTexFadeFrom.value = asset.tex;
        if (asset.maskTex) u.uMaskFadeFrom.value = asset.maskTex;
        u.uUseNativeAlpha.value = asset.hasNativeAlpha ? 1.0 : 0.0;
        currentUrlRef.current = nextUrl;
        if (isSoftwareGlRef.current) {
          scanAnimRef.current = { active: false, progress: 1.0 };
          u.uScanProgress.value = 1.0;
        } else {
          scanAnimRef.current = { active: true, progress: 0.0 };
          u.uScanProgress.value = 0.0;
        }
      } else {
        u.uTexCurr.value = asset.tex;
        if (asset.maskTex) u.uMaskCurr.value = asset.maskTex;
        u.uTexAdj.value = asset.tex;
        if (asset.maskTex) u.uMaskAdj.value = asset.maskTex;
        u.uTexFadeFrom.value = asset.tex;
        if (asset.maskTex) u.uMaskFadeFrom.value = asset.maskTex;
        u.uUseNativeAlpha.value = asset.hasNativeAlpha ? 1.0 : 0.0;
        if (!hasPreviousLook) {
          u.uTexPrev.value = asset.tex;
          if (asset.maskTex) u.uMaskPrev.value = asset.maskTex;
          u.uUseNativeAlphaPrev.value = asset.hasNativeAlpha ? 1.0 : 0.0;
        }
        currentUrlRef.current = nextUrl;
      }

      if (activeTurntableUrls.length <= 1) {
        turntableFramesRef.current = [];
        u.uHasAngles.value = 0.0;
      }
      requestRenderRef.current();
    });

    // Load & GPU-initialize ALL multi-angle studio cutouts progressively so clicking any angle responds immediately
    if (activeTurntableUrls.length > 1) {
      const loadedSlots: Array<CachedMirrorAsset | null> = activeTurntableUrls.map(
        (u) => assetCacheRef.current.get(u) ?? null,
      );
      const frontIdx = Math.floor(activeTurntableUrls.length / 2);

      const syncReadyFrames = () => {
        const fallback =
          assetCacheRef.current.get(nextUrl) ??
          loadedSlots[frontIdx] ??
          loadedSlots.find((s): s is CachedMirrorAsset => s !== null) ??
          null;
        if (!fallback) return;
        turntableFramesRef.current = loadedSlots.map((slot) => slot ?? fallback);
        const u = uniformsRef.current;
        if (u) {
          u.uHasAngles.value = 1.0;
          requestRenderRef.current();
        }
      };

      const allCached = loadedSlots.every((s) => s !== null);
      if (allCached) {
        turntableFramesRef.current = loadedSlots as CachedMirrorAsset[];
        uniforms.uHasAngles.value = 1.0;
        requestRenderRef.current();
      } else {
        if (isNewLook) {
          turntableFramesRef.current = [];
          uniforms.uHasAngles.value = 0.0;
        }
        syncReadyFrames();
        activeTurntableUrls.forEach((url, idx) => {
          if (loadedSlots[idx]) return;
          loadMirrorAsset(url, (asset) => {
            if (cancelled) return;
            loadedSlots[idx] = asset;
            syncReadyFrames();
          });
        });
      }
    } else {
      turntableFramesRef.current = [];
      uniforms.uHasAngles.value = 0.0;
    }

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
    const hasMetallicDetail = wornList.some(
      (g) =>
        g.sourceModule === 'huashang' ||
        /织金|提花|盘扣|丝绒|双排扣|皮衣|机车/.test(g.name) ||
        g.fabric === 'leather',
    );
    const hasFluidDrape = wornList.some(
      (g) =>
        g.fabric === 'silk' ||
        g.silhouette === 'skirt' ||
        g.silhouette === 'dress' ||
        g.silhouette === 'coat',
    );
    const hasMatteWeave = wornList.some(
      (g) => g.fabric === 'wool' || g.fabric === 'knit' || g.fabric === 'denim' || g.fabric === 'cotton',
    );
    uniforms.uFabricSheen.value = sheenByFabric[dominantFabric] ?? 0.35;
    uniforms.uFabricType.value = typeByFabric[dominantFabric] ?? 0;
    uniforms.uMetallicFactor.value = hasMetallicDetail
      ? 0.88
      : dominantFabric === 'silk'
        ? 0.52
        : 0.22;
    uniforms.uMatteRoughness.value =
      dominantFabric === 'wool' || dominantFabric === 'knit'
        ? 0.90
        : hasMatteWeave
          ? 0.66
          : 0.26;
    uniforms.uDrapeWeight.value = hasFluidDrape ? 0.92 : 0.58;

    if (resolvedLook.swatchDataUrl) {
      loadSwatchTexture(resolvedLook.swatchDataUrl, (swatchTex) => {
        const u = uniformsRef.current;
        if (!u) return;
        u.uSwatchTex.value = swatchTex;
        u.uHasSwatch.value = 1.0;
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasSwatch.value = 0.0;
    }

    if (resolvedLook.secondarySwatchDataUrl) {
      loadSwatchTexture(resolvedLook.secondarySwatchDataUrl, (swatchTex2) => {
        const u = uniformsRef.current;
        if (!u) return;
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

    targetMoodIdxRef.current = moodIndexFromId(lightingMood);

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
        if (turntableFramesRef.current.length <= 1) return;
        autoTurnRef.current = false;
        setAutoTurn(false);
        presetJumpTargetIdxRef.current = null;
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        targetViewRef.current = {
          ...targetViewRef.current,
          yaw: Math.max(-1, targetViewRef.current.yaw - 0.25),
        };
        requestRenderRef.current();
        syncHudThrottled(true);
      } else if (e.key === 'ArrowRight') {
        if (turntableFramesRef.current.length <= 1) return;
        autoTurnRef.current = false;
        setAutoTurn(false);
        presetJumpTargetIdxRef.current = null;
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
        presetJumpTargetIdxRef.current = null;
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
    if (!hasMultiAngle) return;
    const next = !autoTurnRef.current;
    autoTurnRef.current = next;
    setAutoTurn(next);
    presetJumpTargetIdxRef.current = null;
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
    const frames = turntableFramesRef.current;
    presetJumpTargetIdxRef.current =
      frames.length > 1 ? resolveTurntableSample(0, frames.length, 0).primaryIndex : null;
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
    if (!hasMultiAngle) return;
    stopMotion();
    presetJumpTargetIdxRef.current = null;
    targetViewRef.current = {
      ...targetViewRef.current,
      yaw: nextYaw,
    };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handleAnglePreset = (nextYaw: number) => {
    if (!hasMultiAngle) return;
    stopMotion();
    const angleCount = Math.max(activeTurntableUrls.length, turntableFramesRef.current.length);
    if (angleCount > 1) {
      const destSample = resolveTurntableSample(nextYaw, angleCount, 0);
      presetJumpTargetIdxRef.current = destSample.primaryIndex;
    } else {
      presetJumpTargetIdxRef.current = null;
    }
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
    presetJumpTargetIdxRef.current = null;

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
        // On single-angle studio photos, horizontal drag pans/adjusts light smoothly instead of faking a body turn
        const effectiveMode: MirrorInteractMode =
          !hasMultiAngle && interactMode === 'turn' && !dragStateRef.current.forcePan
            ? 'light'
            : interactMode;
        const next = applyDragGesture(
          prev,
          dxNorm,
          dyNorm,
          effectiveMode,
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

  const garmentOpticalProfile = useMemo(() => {
    const hasHuashangGold = wornList.some(
      (g) => g.sourceModule === 'huashang' || /织金|提花|盘扣|丝绒/.test(g.name),
    );
    const hasSilkDrape = wornList.some(
      (g) => g.fabric === 'silk' || g.silhouette === 'skirt' || g.silhouette === 'dress',
    );
    const hasLeather = wornList.some(
      (g) => g.fabric === 'leather' && g.category !== 'shoes',
    );

    if (hasHuashangGold) {
      return {
        id: 'metallic-brocade' as const,
        label: '织金丝绒高光',
        metallicOpacity: 0.34,
        drapeOpacity: 0.28,
      };
    }
    if (hasLeather) {
      return {
        id: 'structured-leather' as const,
        label: '植鞣皮革反光',
        metallicOpacity: 0.30,
        drapeOpacity: 0.22,
      };
    }
    if (hasSilkDrape) {
      return {
        id: 'drape-silk' as const,
        label: '重磅真丝垂坠',
        metallicOpacity: 0.26,
        drapeOpacity: 0.32,
      };
    }
    return {
      id: 'matte-wool' as const,
      label: '哑光精纺肌理',
      metallicOpacity: 0.14,
      drapeOpacity: 0.26,
    };
  }, [wornList]);

  const garmentLightingMaskStyle = useMemo(() => {
    const lx = Math.round(hudView.lightX * 100);
    const ly = Math.round((1 - hudView.lightY) * 100);
    const maskCenterX = 50 + hudView.panX * 42;
    const maskCenterY = 53 - hudView.panY * 42;
    const maskRx = Math.min(32, 16 * hudView.zoom);
    const maskRy = Math.min(52, 33 * hudView.zoom);
    const garmentEnvelopeMask = `radial-gradient(${maskRx}% ${maskRy}% at ${maskCenterX.toFixed(1)}% ${maskCenterY.toFixed(1)}%, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.82) 52%, rgba(0,0,0,0.18) 80%, transparent 100%)`;

    if (lightingMood === 'golden') {
      return {
        mask: garmentEnvelopeMask,
        drapeGradient: `linear-gradient(${Math.round(115 + (hudView.lightX - 0.5) * 38)}deg, rgba(255, 224, 168, 0.30) 0%, rgba(255, 200, 128, 0.11) 38%, rgba(48, 28, 12, 0.20) 100%)`,
        specularGradient: `radial-gradient(46% 52% at ${lx}% ${ly}%, rgba(255, 234, 184, ${(garmentOpticalProfile.metallicOpacity * 0.85).toFixed(2)}) 0%, rgba(255, 204, 130, 0.08) 48%, transparent 78%)`,
      };
    }
    if (lightingMood === 'runway-dark') {
      return {
        mask: garmentEnvelopeMask,
        drapeGradient: `radial-gradient(52% 62% at ${lx}% ${Math.max(18, ly - 8)}%, rgba(235, 242, 255, 0.26) 0%, rgba(16, 20, 32, 0.14) 56%, rgba(8, 10, 16, 0.34) 100%)`,
        specularGradient: `radial-gradient(38% 46% at ${lx}% ${ly}%, rgba(242, 246, 255, ${(garmentOpticalProfile.metallicOpacity * 0.95).toFixed(2)}) 0%, rgba(212, 222, 248, 0.10) 45%, transparent 76%)`,
      };
    }
    if (lightingMood === 'tokyo-night') {
      return {
        mask: garmentEnvelopeMask,
        drapeGradient: `linear-gradient(96deg, rgba(255, 164, 92, 0.24) 0%, rgba(30, 44, 78, 0.14) 48%, rgba(82, 198, 255, 0.26) 100%)`,
        specularGradient: `radial-gradient(42% 48% at ${lx}% ${ly}%, rgba(154, 214, 255, ${(garmentOpticalProfile.metallicOpacity * 0.95).toFixed(2)}) 0%, rgba(255, 178, 118, 0.11) 52%, transparent 80%)`,
      };
    }
    // daylight
    return {
      mask: garmentEnvelopeMask,
      drapeGradient: `linear-gradient(${Math.round(124 + (hudView.lightX - 0.5) * 32)}deg, rgba(255, 253, 248, 0.20) 0%, rgba(245, 240, 232, 0.03) 48%, rgba(44, 40, 34, 0.11) 100%)`,
      specularGradient: `radial-gradient(44% 50% at ${lx}% ${ly}%, rgba(255, 252, 244, ${(garmentOpticalProfile.metallicOpacity * 0.72).toFixed(2)}) 0%, rgba(255, 248, 236, 0.05) 50%, transparent 78%)`,
    };
  }, [
    hudView.lightX,
    hudView.lightY,
    hudView.panX,
    hudView.panY,
    hudView.zoom,
    lightingMood,
    garmentOpticalProfile.metallicOpacity,
  ]);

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
      data-material-profile={garmentOpticalProfile.id}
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
      data-perspective-matrix="true"
      data-backdrop-dof="true"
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

      {/* Synchronized Garment Optical Lighting Mask Layer (tracks lightingMood, key light & fabric finish; NO backdrop-filter) */}
      <div
        aria-hidden="true"
        data-testid="garment-lighting-mask-layer"
        data-lighting-mood={lightingMood}
        data-material-profile={garmentOpticalProfile.id}
        style={{
          WebkitMaskImage: garmentLightingMaskStyle.mask,
          maskImage: garmentLightingMaskStyle.mask,
          opacity: splitMode || loupeEnabled ? 0 : 1,
        }}
        className="pointer-events-none absolute inset-0 z-[2] transition-opacity duration-200"
      >
        {/* Soft-light directional drape & matte shadow veil */}
        <div
          style={{
            background: garmentLightingMaskStyle.drapeGradient,
            mixBlendMode: 'soft-light',
          }}
          className="absolute inset-0"
        />
        {/* Screen-blended anisotropic metallic & silk specular crest */}
        <div
          style={{
            background: garmentLightingMaskStyle.specularGradient,
            mixBlendMode: 'screen',
          }}
          className="absolute inset-0"
        />
      </div>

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
            <span className="opacity-80">
              {hasMultiAngle ? turntable.angleLabel : '正面实拍'}
            </span>
            <span className="mx-1.5 opacity-40">·</span>
            <span className={hasMultiAngle ? 'text-[#8E6F3E] font-medium' : 'opacity-65'}>
              {hasMultiAngle ? `${activeTurntableUrls.length} 视角` : '单视角'}
            </span>
            <span className="mx-1.5 opacity-40">·</span>
            <span className="font-mono-num opacity-75">
              {Math.round(hudView.zoom * 100)}%
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-mono-num opacity-70">
            {profile.heightCm} cm / 肩 {profile.shoulderCm} / 腰 {profile.waistCm} / 臀{' '}
            {profile.hipCm}
            <span className="mx-1.5 opacity-40">·</span>
            <span className="font-sans">{garmentOpticalProfile.label}</span>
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
            className={`absolute left-8 top-[13%] bottom-[10%] w-px ${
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
              { label: '肩宽', value: profile.shoulderCm, top: '27%' },
              { label: '腰围', value: profile.waistCm, top: '42%' },
              { label: '臀围', value: profile.hipCm, top: '52%' },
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
            {hasMultiAngle ? (
              <>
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
                  onClick={() => handleAnglePreset(-1)}
                  className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                    hudView.yaw <= -0.75
                      ? isDarkStage
                        ? 'bg-white/16 text-white font-medium'
                        : 'bg-[#18181B] text-white font-medium'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  左侧 -45°
                </button>
                {activeTurntableUrls.length >= 5 && (
                  <button
                    type="button"
                    onClick={() => handleAnglePreset(-0.5)}
                    className={`hidden sm:inline-block px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                      hudView.yaw > -0.75 && hudView.yaw <= -0.25
                        ? isDarkStage
                          ? 'bg-white/16 text-white font-medium'
                          : 'bg-[#18181B] text-white font-medium'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    -22°
                  </button>
                )}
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
                  className="w-20 sm:w-32 accent-[#A68B5B] h-1 cursor-ew-resize"
                />
                <button
                  type="button"
                  onClick={() => handleAnglePreset(0)}
                  className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                    Math.abs(hudView.yaw) < 0.25
                      ? isDarkStage
                        ? 'bg-white/16 text-white font-medium'
                        : 'bg-[#18181B] text-white font-medium'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  正面
                </button>
                {activeTurntableUrls.length >= 5 && (
                  <button
                    type="button"
                    onClick={() => handleAnglePreset(0.5)}
                    className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                      hudView.yaw >= 0.25 && hudView.yaw < 0.75
                        ? isDarkStage
                          ? 'bg-white/16 text-white font-medium'
                          : 'bg-[#18181B] text-white font-medium'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    +32°
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleAnglePreset(1)}
                  className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                    hudView.yaw >= 0.75
                      ? isDarkStage
                        ? 'bg-white/16 text-white font-medium'
                        : 'bg-[#18181B] text-white font-medium'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {activeTurntableUrls.length >= 5 ? '后侧 +60°' : '右侧 +45°'}
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="opacity-75">当前为单视角正面实拍（拖动可调光影）</span>
                {onSwitchTo3D && (
                  <button
                    type="button"
                    onClick={onSwitchTo3D}
                    className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                      isDarkStage
                        ? 'bg-white/16 text-white hover:bg-white/24'
                        : 'bg-[#18181B] text-white hover:bg-[#2F2E2C]'
                    }`}
                  >
                    切 3D 真人台 360° 旋转
                  </button>
                )}
              </div>
            )}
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
