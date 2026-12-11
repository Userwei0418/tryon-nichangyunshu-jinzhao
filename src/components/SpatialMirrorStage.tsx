import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Columns2,
  Eye,
  Film,
  Hand,
  Image as ImageIcon,
  Lock,
  Pause,
  Play,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  Ruler,
  Scan,
  Sparkles,
  Sun,
  Unlock,
  UserCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  Garment,
  GarmentCategory,
  LightingMoodId,
  OutfitSelection,
  StudioSceneId,
  VirtualSelfProfile,
} from '../types/wardrobe';
import {
  ATELIER_SPRINGS,
  createSpringState,
  resolveDressingSpringConfig,
  stepSpringInPlace,
  toMotionSpring,
  type SpringConfig,
  type SpringState,
} from '../utils/springPhysics';
import {
  DEFAULT_STUDIO_SCENE,
  resolveStudioScene,
  STUDIO_SCENE_ORDER,
  STUDIO_SCENES,
} from '../utils/studioScenes';
import {
  CATEGORY_LABELS,
  computeBodyRigScales,
  FABRIC_LABELS,
  LIGHTING_META,
  MIRROR_LOOK_ASSETS,
  resolveMirrorLook,
  type TurntableAngleSpec,
} from '../utils/wardrobeLogic';
import {
  applyDragGesture,
  applyPinchGesture,
  applyWheelZoom,
  computeAutoTurnYaw,
  computePerspectiveHomography3x3,
  computeTurntableWeights,
  INITIAL_MIRROR_VIEW,
  isMirrorViewModified,
  moodIndexFromId,
  resolveTurntableSample,
  settleTurntableYaw,
  shortestYawDelta,
  stepLightingMoodWeights,
  stepMomentum,
  wrapYaw360,
  type LightingMoodWeights,
  type MirrorInteractMode,
  type MirrorVelocity,
  type MirrorViewState,
} from '../utils/mirrorInteraction';
import { extractMatteFromImage } from '../utils/studioMatting';
import {
  applyFilmPreset,
  DEFAULT_FILM_LOOK,
  FILM_PRESET_ORDER,
  FILM_PRESETS,
  isFilmLookActive,
  resolveFilmUniformData,
  type FilmLookConfig,
} from '../utils/filmLook';
import {
  CANONICAL_HEAD_LOCK_IMAGE_URL,
  computeHeadLockYawWeight,
  DEFAULT_HEAD_ANCHOR,
  detectHeadAnchorFromImage,
  type HeadAnchor,
} from '../utils/headIdentityLock';
import {
  computeTurnStabilization,
  DEFAULT_POSE_KEYPOINTS,
  detectPoseKeypointsFromImage,
  detectPoseKeypointsFromRgba,
  packPoseKeypointsToVec4s,
  smoothPoseKeypoints,
  type PoseKeypoints,
} from '../utils/poseMeshWarp';
import {
  resolveStudioCutoutUrl,
  resolveStudioSceneImageUrl,
} from '../utils/cutoutResolver';
import type { DressingTransitionEvent } from '../utils/dressingTransition';
import { GarmentVisual } from './GarmentVisual';

const resolveMirrorCutoutUrl = resolveStudioCutoutUrl;

interface CachedMirrorAsset {
  tex: THREE.Texture;
  maskTex: THREE.DataTexture | null;
  hasNativeAlpha: boolean;
  headAnchor: HeadAnchor;
  poseKeypoints: PoseKeypoints;
}

export interface SpatialMirrorHandle {
  captureSnapshot: (options?: { rawWithoutFilm?: boolean }) => string | null;
}

export interface StudioPlateMirrorOverride {
  outfitKey: string;
  imageUrl: string;
  gradeLabel: string;
}

interface BaselineMeta {
  compositeKey: string;
  url: string;
  label: string;
  paletteHexes: string[];
}

interface SpatialMirrorStageProps {
  profile: VirtualSelfProfile;
  wardrobe: Garment[];
  outfit: OutfitSelection;
  wornList: Garment[];
  focusCategory?: GarmentCategory | null;
  lightingMood: LightingMoodId;
  onLightingChange: (mood: LightingMoodId) => void;
  studioScene?: StudioSceneId;
  onStudioSceneChange?: (scene: StudioSceneId) => void;
  filmLook?: FilmLookConfig;
  onFilmLookChange?: (next: FilmLookConfig) => void;
  onToggleGarment?: (garment: Garment) => void;
  onRestoreDefaultOutfit?: () => void;
  onOpenL2Compare?: () => void;
  studioPlateOverride?: StudioPlateMirrorOverride | null;
  onClearStudioPlate?: () => void;
  dressingEvent?: DressingTransitionEvent | null;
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
  uniform sampler2D uTexFadeFrom;
  uniform sampler2D uTexPrev;
  uniform sampler2D uTexInnerTop;
  uniform sampler2D uTexInnerTopPrev;
  uniform sampler2D uTexLower;
  uniform sampler2D uTexLowerPrev;
  uniform sampler2D uTexShoes;
  uniform sampler2D uTexShoesPrev;
  uniform sampler2D uSwatchTex;
  uniform sampler2D uTexSceneCurr;
  uniform sampler2D uTexScenePrev;
  uniform float uUseNativeAlpha;
  uniform float uUseNativeAlphaPrev;
  uniform float uHasInnerTop;
  uniform vec4 uInnerTopAlign;       // (upperNeckCx, donorNeckCx, upperWaistY, donorYOffset)
  uniform vec4 uInnerTopBounds;      // (bottomY, topY, topHalfW, botHalfW)
  uniform vec3 uInnerBaseTopCol;
  uniform vec3 uInnerBaseOuterCol;
  uniform float uHasInnerTopPrev;
  uniform vec4 uInnerTopAlignPrev;
  uniform vec4 uInnerTopBoundsPrev;
  uniform vec3 uInnerBaseTopColPrev;
  uniform vec3 uInnerBaseOuterColPrev;
  uniform float uHasLowerLayer;
  uniform vec4 uLowerAlign;       // (upperWaistCx, lowerWaistCx, xScale, upperSoleY)
  uniform vec4 uSpliceParams;     // (hemY, sleeveDrop, openTopW, upperWaistY)
  uniform vec4 uSpliceTrapezoid;  // (openBotW, openBiasX, lowerSoleY, lowerYScale)
  uniform float uHasLowerLayerPrev;
  uniform vec4 uLowerAlignPrev;
  uniform vec4 uSpliceParamsPrev;
  uniform vec4 uSpliceTrapezoidPrev;
  uniform float uHasShoesLayer;
  uniform vec4 uShoesAlign;       // (bodyFootCx, shoesFootCx, shoeSpliceY, shoesYOffset)
  uniform float uShoesScaleX;
  uniform float uHasShoesLayerPrev;
  uniform vec4 uShoesAlignPrev;
  uniform float uShoesScaleXPrev;
  uniform float uShoesAreLight;
  uniform float uHasSceneCurr;
  uniform float uHasScenePrev;
  uniform float uSceneMix;
  uniform vec3 uSceneAmbient;
  uniform vec3 uSceneFloorBounce;
  uniform vec4 uSceneMetrics;     // (sceneDarkness, shadowStrength, floorPivotY, reserved)
  uniform float uHasAngles;
  uniform float uHasSwatch;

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

  // Optical dressing curtain, spring-driven directional garment drape/swap & before/after split
  uniform float uScanProgress;
  uniform float uDressingSpring;
  uniform vec4 uDressingZone;  // (zoneMinY, zoneMaxY, direction: -1 wear / +1 remove / 0 swap, settleAmp)
  uniform vec3 uDressingTint;  // fabric-harmonized champagne sheen tint
  uniform float uSplitMode;
  uniform float uSplitX;

  // Parametric anthropometric body calibration & live virtual-self appearance
  uniform float uHeightScale;
  uniform float uShoulderScale;
  uniform float uChestScale;
  uniform float uWaistScale;
  uniform float uHipScale;
  uniform float uSleeveScale;
  uniform vec3 uSkinTone;      // target sRGB skin tone (baseline #E5C7B2)
  uniform vec3 uHairColor;     // target sRGB hair color (baseline #231F20)

  // Adaptive pose-keypoint mesh deformation & wide-angle turn boundary stabilization
  uniform float uTurnStability;    // 0 at rest .. 1 during wide-angle turns
  uniform float uWarpAlignWeight;  // 0..1 cross-angle keypoint correspondence warp
  uniform vec4 uPoseCurr0;         // (shoulderCx, shoulderHalfW, shoulderY, neckCx)
  uniform vec4 uPoseCurr1;         // (chestCx, chestHalfW, chestY, neckY)
  uniform vec4 uPoseCurr2;         // (waistCx, waistHalfW, waistY, crownY)
  uniform vec4 uPoseCurr3;         // (hipCx, hipHalfW, hipY, soleY)
  uniform vec4 uPoseCurr4;         // (hemCx, hemHalfW, hemY, confidence)
  uniform vec4 uPoseAdj0;
  uniform vec4 uPoseAdj1;
  uniform vec4 uPoseAdj2;
  uniform vec4 uPoseAdj3;
  uniform vec4 uPoseAdj4;
  uniform vec4 uPoseFrom0;
  uniform vec4 uPoseFrom1;
  uniform vec4 uPoseFrom2;
  uniform vec4 uPoseFrom3;
  uniform vec4 uPoseFrom4;

  // Dual-zone chromatic-locked custom garment transfer
  uniform float uTintZone;     // 0 none, 1 outerwear, 2 top, 3 bottom, 4 dress
  uniform vec3 uTintColor;
  uniform vec3 uSourceColor;
  uniform float uTintZone2;
  uniform vec3 uTintColor2;
  uniform vec3 uSourceColor2;
  uniform float uOuterBottomY; // 0.545 cropped jacket, 0.455 blazer/mid-jacket, 0.24 long coat
  uniform float uBottomSleeveGuard; // 1.0 when untinted outerwear shares similar color with bottom (e.g. mocha suit)
  uniform float uFabricSheen;  // specular multiplier by fabric
  uniform float uFabricType;   // 0 wool, 1 knit, 2 denim, 3 silk, 4 cotton, 5 leather
  uniform float uMetallicFactor;
  uniform float uMatteRoughness;
  uniform float uDrapeWeight;

  // True in-shader optical 2.4x fabric loupe
  uniform vec3 uLoupe;

  // Real-time analog Film Look grading & organic 35mm silver-halide grain
  uniform float uFilmActive;
  uniform vec4 uFilmParams;        // (grain, fade, warmth, halation)
  uniform vec4 uFilmTone;          // (contrast, saturation, monoAmount, splitStrength)
  uniform vec3 uFilmShadowTint;
  uniform vec3 uFilmHighlightTint;

  // Client-side Identity Head-Lock Fusion (keeps canonical face & hairstyle rock-steady across outfits)
  uniform sampler2D uTexHeadRef;
  uniform float uHeadLockWeight;   // 0..1 (1.0 at frontal view, smoothly fades to 0 during side/back rotation)
  uniform vec4 uHeadRefAnchor;     // (centerX, neckY, headHeight, crownY)
  uniform vec3 uHeadRefSkin;
  uniform vec4 uHeadCurrAnchor;
  uniform vec3 uHeadCurrSkin;
  uniform vec4 uHeadPrevAnchor;
  uniform vec3 uHeadPrevSkin;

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

  // Piecewise-Hermite silhouette centerX & halfWidth evaluator across detected pose keypoints
  vec2 evalPoseProfile(vec4 b0, vec4 b1, vec4 b2, vec4 b3, vec4 b4, float y) {
    // Bands ordered bottom -> top: hem(b4) -> hip(b3) -> waist(b2) -> chest(b1) -> shoulder(b0) -> neck(b0.w, b1.w)
    if (y <= b4.z) return b4.xy;
    if (y <= b3.z) {
      float t = smoothstep(b4.z, max(b4.z + 0.001, b3.z), y);
      return mix(b4.xy, b3.xy, t);
    }
    if (y <= b2.z) {
      float t = smoothstep(b3.z, max(b3.z + 0.001, b2.z), y);
      return mix(b3.xy, b2.xy, t);
    }
    if (y <= b1.z) {
      float t = smoothstep(b2.z, max(b2.z + 0.001, b1.z), y);
      return mix(b2.xy, b1.xy, t);
    }
    if (y <= b0.z) {
      float t = smoothstep(b1.z, max(b1.z + 0.001, b0.z), y);
      return mix(b1.xy, b0.xy, t);
    }
    float tNeck = smoothstep(b0.z, max(b0.z + 0.001, b1.w), y);
    return mix(b0.xy, vec2(b0.w, max(0.045, b0.y * 0.45)), tNeck);
  }

  // Cross-angle pose-keypoint correspondence mesh warp:
  // Aligns source frame keypoints onto an interpolated target pose skeleton so shoulders,
  // sleeves, waistlines, and skirt hems morph cohesively during wide-angle turns without jitter.
  vec2 warpPoseToTarget(
    vec2 uv,
    vec4 s0, vec4 s1, vec4 s2, vec4 s3, vec4 s4,
    vec4 d0, vec4 d1, vec4 d2, vec4 d3, vec4 d4,
    float strength
  ) {
    if (strength <= 0.002) return uv;
    float conf = min(s4.w, d4.w);
    if (conf < 0.25) return uv;

    // Pin crown/head and plinth sole smoothly so face & footwear never swim
    float footPin = smoothstep(s3.w, s3.w + 0.09, uv.y);
    float headPin = smoothstep(s2.w, s2.w - 0.11, uv.y);
    float effW = strength * (0.26 + 0.74 * footPin * headPin);

    vec2 srcBand = evalPoseProfile(s0, s1, s2, s3, s4, uv.y);
    vec2 dstBand = evalPoseProfile(d0, d1, d2, d3, d4, uv.y);

    // Jacobian-clamped width ratio preserves fabric weave and prevents fold-over
    float ratio = mix(1.0, clamp(srcBand.y / max(0.045, dstBand.y), 0.78, 1.28), effW);
    float tgtCx = mix(srcBand.x, dstBand.x, effW);
    float alignedX = srcBand.x + (uv.x - tgtCx) * ratio;

    float srcSpan = max(0.25, s0.z - s4.z);
    float dstSpan = max(0.25, d0.z - d4.z);
    float yScale = mix(1.0, clamp(srcSpan / dstSpan, 0.94, 1.06), effW * 0.52);
    float alignedY = s2.z + (uv.y - mix(s2.z, d2.z, effW)) * yScale;

    return clamp(vec2(alignedX, alignedY), vec2(0.002), vec2(0.998));
  }

  // Pose-keypoint anchored anthropometric mesh calibration (exact identity at default profile)
  vec2 applyBodyCalibration(vec2 uv) {
    float deltaSum =
      abs(uHeightScale - 1.0) +
      abs(uShoulderScale - 1.0) +
      abs(uChestScale - 1.0) +
      abs(uWaistScale - 1.0) +
      abs(uHipScale - 1.0) +
      abs(uSleeveScale - 1.0);
    if (deltaSum < 0.002) return uv;

    vec2 poseAtY = evalPoseProfile(uPoseCurr0, uPoseCurr1, uPoseCurr2, uPoseCurr3, uPoseCurr4, uv.y);
    float cx = poseAtY.x;
    float dx = uv.x - cx;
    float centerMask = exp(-pow(dx / max(0.20, poseAtY.y * 1.9), 2.0));

    float soleY = uPoseCurr3.w;
    float crownY = uPoseCurr2.w;
    float neckY = uPoseCurr1.w;

    // Keep head & hair strictly 1:1 aspect ratio: stretch legs/torso up to neckY,
    // then carry the entire head + hair rigidly at constant vertical shift all the way past crownY!
    float hDelta = (uHeightScale - 1.0) * 0.34;
    float yEval = min(uv.y, neckY);
    float yShift = (yEval - uPoseCurr2.z) * (-hDelta) * centerMask *
      smoothstep(soleY, soleY + 0.14, yEval) * smoothstep(crownY + 0.10, crownY + 0.03, uv.y);
    float v = clamp(uv.y + yShift, 0.002, 0.998);

    // Protect neck, chin, face, and hair completely from shoulder/torso width scaling (even at wide 52cm shoulders)
    float headProtect = 1.0 - smoothstep(neckY - 0.055, neckY - 0.006, v);

    float shoulderBand = exp(-pow((v - uPoseCurr0.z) / 0.080, 2.0));
    float chestBand    = exp(-pow((v - uPoseCurr1.z) / 0.085, 2.0));
    float waistBand    = exp(-pow((v - uPoseCurr2.z) / 0.085, 2.0));
    float hipBand      = exp(-pow((v - uPoseCurr3.z) / 0.095, 2.0));

    float widthFactor = clamp(
      1.0 + headProtect * (
        (uShoulderScale - 1.0) * 0.38 * shoulderBand +
        (uChestScale    - 1.0) * 0.34 * chestBand +
        (uWaistScale    - 1.0) * 0.42 * waistBand +
        (uHipScale      - 1.0) * 0.40 * hipBand
      ),
      0.80,
      1.24
    );

    float xNew = cx + mix(dx, dx / widthFactor, centerMask * 0.86);

    // Subtle outer-sleeve vertical calibration outside torso core between shoulder and waist
    float armMask = smoothstep(poseAtY.y * 0.56, poseAtY.y * 0.96, abs(dx)) *
      exp(-pow((v - (uPoseCurr0.z + uPoseCurr2.z) * 0.5) / 0.13, 2.0)) *
      headProtect;
    float vFinal = clamp(v - (uSleeveScale - 1.0) * 0.028 * armMask, 0.002, 0.998);

    return vec2(clamp(xNew, 0.002, 0.998), vFinal);
  }

  // Clean leftover floor-plinth fragments & matte specks strictly inside the shoe/floor gap
  // (preserves white sneakers when uShoesAreLight > 0.5 and always preserves bare skin ankles)
  vec4 cleanShoePlinthResidual(vec4 s, vec2 uv) {
    if (uv.y > 0.168) return s;
    if (s.a < 0.035) return vec4(s.rgb, 0.0);
    if (uShoesAreLight > 0.5) return s;

    float lum = luma(s.rgb);
    float maxC = max(s.r, max(s.g, s.b));
    float minC = min(s.r, min(s.g, s.b));
    float sat = maxC - minC;

    // Warm peach skin ankles have clear R > G > B separation — never erase skin
    float isSkin =
      smoothstep(0.055, 0.11, s.r - s.g) *
      smoothstep(0.11, 0.21, s.r - s.b) *
      smoothstep(0.42, 0.65, s.r);
    if (isSkin > 0.35) return s;

    // 1. Opaque bright neutral/beige studio plinth chunks trapped between left & right boots
    float inCenterGap = 1.0 - smoothstep(0.048, 0.088, abs(uv.x - 0.5));
    float lowFloorBand = 1.0 - smoothstep(0.146, 0.164, uv.y);
    float isBeigeFloor =
      smoothstep(0.54, 0.66, lum) *
      (1.0 - smoothstep(0.09, 0.16, sat)) *
      lowFloorBand *
      inCenterGap;

    // 2. Hard bright white/alabaster cutout specks directly on dark shoe vamps/soles
    float veryLowBand = 1.0 - smoothstep(0.132, 0.148, uv.y);
    float isWhiteSpeck =
      smoothstep(0.76, 0.86, lum) *
      (1.0 - smoothstep(0.05, 0.11, sat)) *
      veryLowBand;

    float erase = clamp(max(isBeigeFloor, isWhiteSpeck), 0.0, 1.0);
    return vec4(s.rgb, s.a * (1.0 - erase));
  }

  // Helper returning premultiplied-safe RGBA from native cutout OR fallback matte texture
  vec4 sampleSubjectTex(sampler2D colorTex, sampler2D maskTex, vec2 uv, float nativeAlpha) {
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998) {
      return vec4(0.0);
    }
    vec4 s = texture2D(colorTex, uv);
    float a = nativeAlpha > 0.5 ? s.a : texture2D(maskTex, uv).r;
    return cleanShoePlinthResidual(vec4(s.rgb, clamp(a, 0.0, 1.0)), uv);
  }

  // Wide-angle boundary anti-jitter sampler:
  // Leaves interior garment weave 100% untouched (zero blur!), and only stabilizes
  // semi-transparent silhouette boundary pixels (0.03 < a < 0.97) during active turns.
  vec4 sampleStabilizedSubjectTex(
    sampler2D colorTex,
    sampler2D maskTex,
    vec2 uv,
    float nativeAlpha,
    float stab
  ) {
    vec4 c = sampleSubjectTex(colorTex, maskTex, uv, nativeAlpha);
    if (stab <= 0.015) return c;
    float edgeMask = smoothstep(0.02, 0.22, c.a) * (1.0 - smoothstep(0.76, 0.97, c.a));
    if (edgeMask <= 0.01) return c;

    vec2 px = vec2(1.0 / max(480.0, uResolution.x), 1.0 / max(640.0, uResolution.y)) * (0.95 + stab * 0.65);
    vec4 l = sampleSubjectTex(colorTex, maskTex, uv - vec2(px.x, 0.0), nativeAlpha);
    vec4 r = sampleSubjectTex(colorTex, maskTex, uv + vec2(px.x, 0.0), nativeAlpha);
    vec4 t = sampleSubjectTex(colorTex, maskTex, uv + vec2(0.0, px.y * 0.75), nativeAlpha);
    vec4 b = sampleSubjectTex(colorTex, maskTex, uv - vec2(0.0, px.y * 0.75), nativeAlpha);

    vec3 premulAvg = (c.rgb * c.a * 2.4 + l.rgb * l.a + r.rgb * r.a + t.rgb * t.a * 0.8 + b.rgb * b.a * 0.8) / 6.0;
    float aAvg = (c.a * 2.4 + l.a + r.a + t.a * 0.8 + b.a * 0.8) / 6.0;
    vec3 stabRgb = aAvg > 0.002 ? premulAvg / aAvg : c.rgb;
    float blendAmt = stab * edgeMask * 0.62;
    return vec4(mix(c.rgb, stabRgb, blendAmt), mix(c.a, aAvg, blendAmt));
  }

  // Adaptive pose-keypoint turntable foreground sampler:
  // Morphs source/target silhouettes onto a shared interpolated pose skeleton during wide turns
  // and applies edge-only anti-jitter stabilization for butter-smooth multi-angle rotation.
  vec4 sampleTurntableSubject(vec2 uv) {
    float stab = uTurnStability;
    vec4 curr = sampleStabilizedSubjectTex(uTexCurr, uMaskCurr, uv, uUseNativeAlpha, stab * 0.65);

    // 1. Silky cosine-eased frame glide with pose-keypoint silhouette alignment on angle jumps
    if (uHasAngles > 0.5 && uAngleFade < 0.998) {
      float fEase = 0.5 - 0.5 * cos(clamp(uAngleFade, 0.0, 1.0) * 3.14159265);
      vec4 m0 = mix(uPoseFrom0, uPoseCurr0, fEase);
      vec4 m1 = mix(uPoseFrom1, uPoseCurr1, fEase);
      vec4 m2 = mix(uPoseFrom2, uPoseCurr2, fEase);
      vec4 m3 = mix(uPoseFrom3, uPoseCurr3, fEase);
      vec4 m4 = mix(uPoseFrom4, uPoseCurr4, fEase);

      float alignW = max(0.35, uWarpAlignWeight);
      vec2 uvFrom = warpPoseToTarget(
        uv,
        uPoseFrom0, uPoseFrom1, uPoseFrom2, uPoseFrom3, uPoseFrom4,
        m0, m1, m2, m3, m4,
        alignW * (1.0 - fEase * 0.35)
      );
      vec2 uvTo = warpPoseToTarget(
        uv,
        uPoseCurr0, uPoseCurr1, uPoseCurr2, uPoseCurr3, uPoseCurr4,
        m0, m1, m2, m3, m4,
        alignW * (0.35 + (1.0 - fEase) * 0.65)
      );

      vec4 fromS = sampleStabilizedSubjectTex(uTexFadeFrom, uMaskCurr, uvFrom, 1.0, stab);
      vec4 toS = sampleStabilizedSubjectTex(uTexCurr, uMaskCurr, uvTo, uUseNativeAlpha, stab);
      vec3 premul = mix(fromS.rgb * fromS.a, toS.rgb * toS.a, fEase);
      float mixA = mix(fromS.a, toS.a, fEase);
      curr = vec4(mixA > 0.001 ? premul / mixA : toS.rgb, mixA);
    }

    // 2. Active-drag seam crossfade with pose-keypoint correspondence warp (eliminates edge tremor)
    if (uHasAngles > 0.5 && uHandoffMix > 0.002) {
      float m = clamp(uHandoffMix, 0.0, 1.0);
      vec4 mid0 = mix(uPoseCurr0, uPoseAdj0, m);
      vec4 mid1 = mix(uPoseCurr1, uPoseAdj1, m);
      vec4 mid2 = mix(uPoseCurr2, uPoseAdj2, m);
      vec4 mid3 = mix(uPoseCurr3, uPoseAdj3, m);
      vec4 mid4 = mix(uPoseCurr4, uPoseAdj4, m);

      float alignW = max(0.45, uWarpAlignWeight);
      float microGlide = 0.0028 * uHandoffDir;
      vec2 uvA = warpPoseToTarget(
        clamp(uv + vec2(microGlide * m, 0.0), vec2(0.002), vec2(0.998)),
        uPoseCurr0, uPoseCurr1, uPoseCurr2, uPoseCurr3, uPoseCurr4,
        mid0, mid1, mid2, mid3, mid4,
        alignW
      );
      vec2 uvB = warpPoseToTarget(
        clamp(uv - vec2(microGlide * (1.0 - m), 0.0), vec2(0.002), vec2(0.998)),
        uPoseAdj0, uPoseAdj1, uPoseAdj2, uPoseAdj3, uPoseAdj4,
        mid0, mid1, mid2, mid3, mid4,
        alignW
      );

      vec4 sA = sampleStabilizedSubjectTex(uTexCurr, uMaskCurr, uvA, uUseNativeAlpha, stab);
      vec4 sB = sampleStabilizedSubjectTex(uTexAdj, uMaskCurr, uvB, 1.0, stab);
      vec3 premul = mix(sA.rgb * sA.a, sB.rgb * sB.a, m);
      float mixA = mix(sA.a, sB.a, m);
      curr = vec4(mixA > 0.001 ? premul / mixA : sA.rgb, mixA);
    }

    return curr;
  }

  // Helper sampling native RGBA studio cutout texture (all built-in studio cutouts have precomputed alpha)
  vec4 sampleNativeCutoutTex(sampler2D colorTex, vec2 uv) {
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998) {
      return vec4(0.0);
    }
    vec4 s = texture2D(colorTex, uv);
    return cleanShoePlinthResidual(vec4(s.rgb, clamp(s.a, 0.0, 1.0)), uv);
  }

  // Independent Real-Photo Inner-Top Compositing inside Outerwear Chest V-Opening:
  // Preserves outerwear lapels, shoulders, sleeves, face, chin, and hair tips at sub-pixel precision
  // while replacing the visible inner garment with the real studio photograph of the chosen blouse,
  // turtleneck, cable knit, cocoa polo, pankou top, or sleek minimalist base (when top is removed).
  vec4 spliceInnerTopWith(
    vec4 upperSample,
    vec2 uv,
    sampler2D texInnerTop,
    float hasInnerTop,
    vec4 topAlign,
    vec4 topBounds,
    vec3 baseTopCol,
    vec3 baseOuterCol
  ) {
    if (hasInnerTop < 0.5 || upperSample.a < 0.08) return upperSample;

    float upperCx = topAlign.x;
    float donorCx = topAlign.y;
    float donorYOff = topAlign.w;
    float bottomY = topBounds.x;
    float topY = topBounds.y;
    float topHalfW = topBounds.z;
    float botHalfW = topBounds.w;

    // 1. Tight geometric V-corridor envelope (never touches sleeves, trousers below waist, or face above chin)
    float tY = clamp((uv.y - bottomY) / max(0.04, topY - bottomY), 0.0, 1.0);
    float halfW = mix(botHalfW, topHalfW, tY);
    float dx = abs(uv.x - upperCx);
    float inX = 1.0 - smoothstep(halfW - 0.010, halfW + 0.008, dx);
    float inBot = smoothstep(bottomY - 0.006, bottomY + 0.008, uv.y);
    float inTop = 1.0 - smoothstep(topY - 0.014, topY + 0.004, uv.y);
    float geoMask = inX * inBot * inTop;
    if (geoMask <= 0.002) return upperSample;

    // 2. Protect dark bob hair tips resting near the collarbone corners so hair always drapes over collars
    float upperLum = luma(upperSample.rgb);
    float hairZone = smoothstep(topY - 0.052, topY - 0.016, uv.y) * smoothstep(0.024, 0.042, dx);
    float isDarkHair = (1.0 - smoothstep(0.16, 0.28, upperLum)) * hairZone;
    float notHair = 1.0 - isDarkHair;

    // 3. Sub-pixel lapel protection via 2-class perceptual separation (Outerwear Lapel vs Base Inner Top)
    float outerTopContrast = length(baseOuterCol - baseTopCol);
    float lapelOpenMask = 1.0;
    if (outerTopContrast > 0.14) {
      float dOuter = length(upperSample.rgb - baseOuterCol) * 0.72 + abs(upperLum - luma(baseOuterCol)) * 0.65;
      float dTop   = length(upperSample.rgb - baseTopCol)   * 0.72 + abs(upperLum - luma(baseTopCol))   * 0.65;
      // Allow smooth collar-height swap (e.g. turtleneck <-> low V-bow blouse) across bare neck skin inside collar
      float isNeckSkin =
        smoothstep(topY - 0.072, topY - 0.032, uv.y) *
        smoothstep(0.04, 0.12, upperSample.r - upperSample.b) *
        smoothstep(0.38, 0.58, upperSample.r) *
        (1.0 - smoothstep(0.034, 0.050, dx));
      float softOpen = smoothstep(-0.04, 0.09, dOuter - dTop);
      lapelOpenMask = clamp(max(softOpen, isNeckSkin * 0.96), 0.0, 1.0);
    } else {
      // Tone-on-tone outerwear + top (e.g. ivory linen blazer + white shirt): stay cleanly inside lapel crease
      float narrowW = mix(botHalfW * 0.62, topHalfW * 0.76, tY);
      lapelOpenMask = 1.0 - smoothstep(narrowW - 0.010, narrowW + 0.008, dx);
    }

    float useInner = clamp(geoMask * notHair * lapelOpenMask, 0.0, 1.0);
    if (useInner <= 0.002) return upperSample;

    vec2 topUv = vec2(donorCx + (uv.x - upperCx), uv.y + donorYOff);
    vec4 topSample = sampleNativeCutoutTex(texInnerTop, topUv);
    if (topSample.a < 0.5) return upperSample;

    // Subtle 3D cast ambient shadow directly under the outerwear lapel edge
    float lapelBorder = clamp(4.0 * lapelOpenMask * (1.0 - lapelOpenMask), 0.0, 1.0);
    float innerLapelAO = 1.0 - clamp(lapelBorder * 0.15 + smoothstep(halfW * 0.58, halfW, dx) * 0.09, 0.0, 0.20);
    vec3 shadedTop = topSample.rgb * innerLapelAO;

    return vec4(mix(upperSample.rgb, shadedTop, useInner), upperSample.a);
  }

  // Compute exact Waist-to-Sole anchored lower UV so the lower garment waistband meets the upper hem/waist
  // at 0.000px precision while keeping feet grounded directly on the floor.
  vec2 computeLowerLayerUv(vec2 uv, vec4 lowerAlign, vec4 spliceTrap) {
    float lUvX = lowerAlign.y + (uv.x - lowerAlign.x) * lowerAlign.z;
    float lUvY = spliceTrap.z + (uv.y - lowerAlign.w) * spliceTrap.w;
    return vec2(lUvX, lUvY);
  }

  // Independent Upper-Body + Lower-Body real-photo garment splicing:
  // Keeps the user's worn upper garment (and hanging sleeves/hands) intact above the tailored hem seam
  // while cleanly compositing the user's chosen lower garment/dress photo below AND inside exact
  // geometric open-coat trapezoids with natural 3D lapel & hem shadows (zero chromatic speckling!).
  vec4 spliceLowerGarmentWith(
    vec4 upperSample,
    vec2 uv,
    sampler2D texLower,
    float hasLower,
    vec4 lowerAlign,
    vec4 spliceParams,
    vec4 spliceTrap
  ) {
    if (hasLower < 0.5) return upperSample;

    vec2 lowerUv = computeLowerLayerUv(uv, lowerAlign, spliceTrap);
    vec4 lowerSample = sampleNativeCutoutTex(texLower, lowerUv);

    float dxUpper = abs(uv.x - lowerAlign.x);
    float spliceY = spliceParams.x;
    float sleeveDrop = spliceParams.y;
    float openTopW = spliceParams.z;
    float waistY = spliceParams.w;
    float openBotW = spliceTrap.x;
    float openBiasX = spliceTrap.y;

    // Curve seam downward along outer arm/wrist columns so upper sleeves & hands drape over the lower garment
    float outerSleeveCurve = smoothstep(0.096, 0.128, dxUpper) * sleeveDrop;
    float localSeamY = spliceY - outerSleeveCurve;

    float belowMainHem = 1.0 - smoothstep(localSeamY - 0.008, localSeamY + 0.008, uv.y);

    // Exact geometric open-front trapezoid for open blazers & open long coats:
    // Smoothly widens from openTopW at waistY to openBotW at localSeamY with zero per-pixel color speckling.
    float inCenterSlit = 0.0;
    float lapelAO = 1.0;
    float openCorridorMask = 0.0;
    if (openTopW > 0.002 || openBotW > 0.002) {
      float tOpen = clamp((waistY - uv.y) / max(0.02, waistY - localSeamY), 0.0, 1.0);
      float slitHalfW = mix(openTopW, openBotW, tOpen);
      float slitDx = abs(uv.x - (lowerAlign.x + openBiasX));
      openCorridorMask = 1.0 - smoothstep(slitHalfW - 0.007, slitHalfW + 0.007, slitDx);
      // Extend slit continuously below localSeamY so useLower never dips to 0.5 right on the hem line!
      float belowWaist = 1.0 - smoothstep(waistY - 0.008, waistY + 0.008, uv.y);
      inCenterSlit = openCorridorMask * belowWaist;
      // Realistic soft 3D inner-lapel ambient shadow cast inward by the left & right coat panels
      float aboveHem = smoothstep(localSeamY - 0.015, localSeamY + 0.015, uv.y);
      float distInsideLapel = max(0.0, slitHalfW - slitDx);
      lapelAO = 1.0 - exp(-distInsideLapel * 72.0) * 0.15 * inCenterSlit * aboveHem;
    }

    float useLower = clamp(max(belowMainHem, inCenterSlit), 0.0, 1.0);
    if (useLower <= 0.002) return upperSample;

    // Subtle 3D cast hem AO shadow strictly underneath closed coat panels (masked out across open corridors!)
    float distBelowHem = max(0.0, localSeamY - uv.y);
    float hemAO = 1.0 - exp(-distBelowHem * 58.0) * 0.085 * upperSample.a * belowMainHem * (1.0 - openCorridorMask);
    float shadeL = hemAO * lapelAO;

    vec3 premulU = upperSample.rgb * upperSample.a;
    vec3 premulL = (lowerSample.rgb * shadeL) * lowerSample.a;
    float compA = mix(upperSample.a, lowerSample.a, useLower);
    vec3 compPremul = mix(premulU, premulL, useLower);
    vec3 compRgb = compA > 0.002 ? clamp(compPremul / compA, 0.0, 1.0) : upperSample.rgb;
    return vec4(compRgb, compA);
  }

  // Independent 3rd-Layer Real-Photo Shoes compositing strictly below ankle/cuff seam
  vec4 spliceShoesLayerWith(
    vec4 bodySample,
    vec2 uv,
    sampler2D texShoes,
    float hasShoes,
    vec4 shoesAlign,
    float shoesScaleX
  ) {
    if (hasShoes < 0.5) return bodySample;
    float shoeSeamY = shoesAlign.z;
    // Smooth feather above the shoe vamp/laces so ankles & trouser cuffs transition cleanly
    float useShoes = 1.0 - smoothstep(shoeSeamY - 0.009, shoeSeamY + 0.009, uv.y);
    if (useShoes <= 0.002) return bodySample;

    vec2 shoeUv = vec2(
      shoesAlign.y + (uv.x - shoesAlign.x) * shoesScaleX,
      uv.y + shoesAlign.w
    );
    vec4 shoeSample = sampleNativeCutoutTex(texShoes, shoeUv);

    // Subtle trouser-hem / ankle cast AO right below the splice seam
    float distBelowSeam = max(0.0, shoeSeamY - uv.y);
    float cuffAO = 1.0 - exp(-distBelowSeam * 85.0) * 0.075 * bodySample.a;

    vec3 premulB = bodySample.rgb * bodySample.a;
    vec3 premulS = (shoeSample.rgb * cuffAO) * shoeSample.a;
    float compA = mix(bodySample.a, shoeSample.a, useShoes);
    vec3 compPremul = mix(premulB, premulS, useShoes);
    vec3 compRgb = compA > 0.002 ? clamp(compPremul / compA, 0.0, 1.0) : bodySample.rgb;
    return vec4(compRgb, compA);
  }

  // Ultra-fast 1-tap foot alpha helper for real-time floor contact shadows (avoids heavy 3-layer inlining)
  float sampleFootShadowAlpha(vec2 uv) {
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998) return 0.0;
    if (uHasShoesLayer > 0.5 && uv.y < uShoesAlign.z + 0.015) {
      vec2 sUv = clamp(vec2(uShoesAlign.y + (uv.x - uShoesAlign.x) * uShoesScaleX, uv.y + uShoesAlign.w), vec2(0.002), vec2(0.998));
      return cleanShoePlinthResidual(texture2D(uTexShoes, sUv), sUv).a;
    }
    if (uHasLowerLayer > 0.5 && uv.y < uSpliceParams.x) {
      vec2 lUv = clamp(computeLowerLayerUv(uv, uLowerAlign, uSpliceTrapezoid), vec2(0.002), vec2(0.998));
      return cleanShoePlinthResidual(texture2D(uTexLower, lUv), lUv).a;
    }
    return sampleSubjectTex(uTexCurr, uMaskCurr, uv, uUseNativeAlpha).a;
  }

  // Smooth Gaussian-weighted multi-tap sole contact shadow (eliminates sharp duplicate silhouette blocks on the floor)
  float sampleSoftSoleShadow(vec2 uv, float rx, float ry) {
    float c  = sampleFootShadowAlpha(clamp(uv, vec2(0.002), vec2(0.998)));
    float l1 = sampleFootShadowAlpha(clamp(uv + vec2(-rx, 0.0), vec2(0.002), vec2(0.998)));
    float r1 = sampleFootShadowAlpha(clamp(uv + vec2( rx, 0.0), vec2(0.002), vec2(0.998)));
    float l2 = sampleFootShadowAlpha(clamp(uv + vec2(-rx * 1.85,  ry), vec2(0.002), vec2(0.998)));
    float r2 = sampleFootShadowAlpha(clamp(uv + vec2( rx * 1.85,  ry), vec2(0.002), vec2(0.998)));
    float u1 = sampleFootShadowAlpha(clamp(uv + vec2(0.0,  ry * 1.35), vec2(0.002), vec2(0.998)));
    float d1 = sampleFootShadowAlpha(clamp(uv + vec2(0.0, -ry * 0.85), vec2(0.002), vec2(0.998)));
    float blurred = c * 0.28 + (l1 + r1) * 0.19 + (l2 + r2) * 0.08 + (u1 + d1) * 0.09;
    return smoothstep(0.08, 0.92, blurred);
  }

  // Lightweight 1-tap surface sampler for Sobel micro-normals & Leica unsharp clarity:
  // Matches active spliced shoes, lower hems, open-coat corridors, AND inner-top V-openings.
  vec4 sampleSurfaceFast(vec2 uv) {
    if (uHasShoesLayer > 0.5 && uv.y < uShoesAlign.z - 0.005) {
      vec2 sUv = clamp(vec2(uShoesAlign.y + (uv.x - uShoesAlign.x) * uShoesScaleX, uv.y + uShoesAlign.w), vec2(0.002), vec2(0.998));
      return texture2D(uTexShoes, sUv);
    }
    if (uHasLowerLayer > 0.5) {
      float dxUpper = abs(uv.x - uLowerAlign.x);
      float localSeamY = uSpliceParams.x - smoothstep(0.096, 0.128, dxUpper) * uSpliceParams.y;
      bool inLower = uv.y < localSeamY - 0.006;
      if (!inLower && (uSpliceParams.z > 0.002 || uSpliceTrapezoid.x > 0.002) && uv.y < uSpliceParams.w - 0.006) {
        float tOpen = clamp((uSpliceParams.w - uv.y) / max(0.02, uSpliceParams.w - localSeamY), 0.0, 1.0);
        float halfW = mix(uSpliceParams.z, uSpliceTrapezoid.x, tOpen);
        inLower = abs(uv.x - (uLowerAlign.x + uSpliceTrapezoid.y)) < halfW - 0.004;
      }
      if (inLower) {
        vec2 lUv = clamp(computeLowerLayerUv(uv, uLowerAlign, uSpliceTrapezoid), vec2(0.002), vec2(0.998));
        return texture2D(uTexLower, lUv);
      }
    }
    if (uHasInnerTop > 0.5 && uv.y > uInnerTopBounds.x + 0.004 && uv.y < uInnerTopBounds.y - 0.006) {
      float tY = clamp((uv.y - uInnerTopBounds.x) / max(0.04, uInnerTopBounds.y - uInnerTopBounds.x), 0.0, 1.0);
      float halfW = mix(uInnerTopBounds.w, uInnerTopBounds.z, tY) * 0.72;
      if (abs(uv.x - uInnerTopAlign.x) < halfW) {
        vec2 tUv = clamp(vec2(uInnerTopAlign.y + (uv.x - uInnerTopAlign.x), uv.y + uInnerTopAlign.w), vec2(0.002), vec2(0.998));
        return texture2D(uTexInnerTop, tUv);
      }
    }
    return sampleSubjectTex(uTexCurr, uMaskCurr, uv, uUseNativeAlpha);
  }

  /**
   * Immersive Multi-Plane Architectural Studio Backdrop with Optical f/1.8 DoF Bokeh
   * & Continuous Real-Time lightingMood Gradient Interpolation:
   * - Plane 1 (uFarPerspMat, z = -2.6): Defocused atelier skylight, soft window bloom & circular bokeh orbs
   * - Plane 2 (uMidPerspMat, z = -1.6): Optically softened Venetian plaster gallery panels & recessed arch niche
   * - Plane 3 (focal plane): Perspective micro-cement floor with distance blur & mood-reactive specular bounce
   * - Plane 4 (z = -0.10, crisp focus): Sculptural round honed-travertine pedestal + real-time shoe contact shadow
   */
  // Compute isotropic cover-fitted architectural scene UV anchored on the floor pivot
  // so the room spans edge-to-edge on wide viewports with ZERO stretching and stays 100% FIXED across outfit swaps.
  vec2 computeScenePlateUv(vec2 baseUv, vec2 midUv, float viewAspect, float pivotY) {
    float coverR = max(1.0, viewAspect / max(0.35, uImageAspect));
    vec2 parallax = (midUv - baseUv) * 0.34;
    vec2 sUv = vec2(
      0.5 + (baseUv.x - 0.5) / coverR,
      pivotY + (baseUv.y - pivotY) / coverR
    ) + parallax;
    return clamp(sUv, vec2(0.004), vec2(0.996));
  }

  // Harmonize architectural photograph backdrop smoothly with the active lightingMood & interactive key light
  vec3 gradeScenePlateForMood(vec3 plateCol, vec2 baseUv, vec2 farUv) {
    float wDay   = uMoodWeights.x;
    float wGold  = uMoodWeights.y;
    float wDark  = uMoodWeights.z;
    float wTokyo = uMoodWeights.w;

    vec2 lightAnchor = vec2(mix(0.5, uLightPos.x, 0.72), mix(0.62, uLightPos.y, 0.65));
    float keyWash = exp(-length((farUv - lightAnchor) * vec2(0.95, 0.85)) * 1.15);

    // Daylight: clean true architectural plate + subtle interactive key lift
    vec3 cDay = plateCol * mix(0.94, 1.07, keyWash);

    // Golden Hour: 3400K diagonal warm afternoon sun wash across the room
    float diag = (farUv.x * 0.76 + farUv.y * 0.58) * 6.4 + (uLightPos.x - 0.5) * 1.8;
    float sunBlinds = smoothstep(0.12, 0.88, sin(diag) * 0.5 + 0.5);
    float sunSweep = smoothstep(-0.08, 0.92, 1.02 - farUv.x * 0.85 + farUv.y * 0.34);
    vec3 cGold = plateCol * vec3(1.09, 0.97, 0.82) * mix(0.84, 1.14, clamp(keyWash * 0.45 + sunBlinds * sunSweep * 0.58, 0.0, 1.0));
    cGold += vec3(0.16, 0.09, 0.02) * sunBlinds * sunSweep * 0.25;

    // Runway Dark: moody dimmed gallery with vertical overhead spotlight pool
    float coneX = mix(0.5, uLightPos.x, 0.46);
    float coneW = mix(0.20, 0.46, 1.0 - clamp(farUv.y, 0.0, 1.0));
    float cone = exp(-pow((farUv.x - coneX) / coneW, 2.0)) * smoothstep(0.0, 0.95, farUv.y + 0.12);
    vec3 cDark = plateCol * vec3(0.32, 0.34, 0.39) * mix(0.45, 1.55, cone);

    // Tokyo Rainy Night: twilight indigo gallery with subtle warm amber left & cyan right ambient wash
    float leftG = exp(-length((farUv - vec2(0.16, 0.62)) * vec2(1.25, 0.88)) * 1.40);
    float rightG = exp(-length((farUv - vec2(0.84, 0.58)) * vec2(1.25, 0.88)) * 1.40);
    vec3 cTokyo = plateCol * vec3(0.26, 0.33, 0.52) * mix(0.75, 1.20, keyWash)
      + vec3(0.26, 0.13, 0.04) * leftG * 0.72
      + vec3(0.04, 0.19, 0.30) * rightG * 0.76;

    return clamp(cDay * wDay + cGold * wGold + cDark * wDark + cTokyo * wTokyo, 0.0, 1.0);
  }

  vec3 renderImmersiveStudioBackdrop(
    vec2 baseUv,
    vec2 fgUv,
    float viewAspect,
    float subjectAlpha
  ) {
    float wDay   = uMoodWeights.x;
    float wGold  = uMoodWeights.y;
    float wDark  = uMoodWeights.z;
    float wTokyo = uMoodWeights.w;
    float darkFactor = clamp(wDark + wTokyo, 0.0, 1.0);

    vec2 midUv = applyProjectiveMat(uMidPerspMat, baseUv);
    vec2 farUv = applyProjectiveMat(uFarPerspMat, baseUv);

    // Smooth crossfade factor between photographic architectural scene and procedural cyclorama
    float sEase = uSceneMix * uSceneMix * (3.0 - 2.0 * uSceneMix);
    float photoBlend = mix(uHasScenePrev, uHasSceneCurr, sEase);

    // 1. Procedural Seamless Cyclorama (used directly for 'pure-cyclorama' or smoothly crossfading)
    vec3 procRoomCol = vec3(0.85, 0.83, 0.80);
    if (photoBlend < 0.995) {
      float floorY = 0.190 - uPitch * 0.012;
      float isWall = smoothstep(floorY - 0.014, floorY + 0.014, baseUv.y);
      float plasterSoftA = valueNoise(midUv * vec2(4.2, 5.6));
      float plasterSoftB = valueNoise(midUv * vec2(11.0, 14.5));
      float plasterGrain = (plasterSoftA - 0.5) * 0.022 + (plasterSoftB - 0.5) * 0.007;

      float cycCurve = 1.0 - smoothstep(0.28, 0.96, abs(baseUv.x - 0.5) * 1.48) * 0.16;
      float alcoveGlow = exp(-length((baseUv - vec2(0.5, 0.54)) * vec2(1.42, 0.96)) * 1.35);

      vec2 lightAnchor = vec2(mix(0.5, uLightPos.x, 0.78), mix(0.62, uLightPos.y, 0.72));
      float keyDist = length((farUv - lightAnchor) * vec2(1.04, 0.86));
      float keyWash = exp(-keyDist * 1.15);
      float topGrad = smoothstep(0.08, 0.96, midUv.y);
      float baseboardAO = 1.0 - exp(-max(0.0, baseUv.y - floorY) * 34.0) * 0.085;
      float topShadow = 1.0 - smoothstep(0.86, 1.02, baseUv.y) * 0.085;

      float dayWindowBloom = exp(-length((farUv - vec2(0.14, 0.68)) * vec2(1.35, 0.78)) * 1.45);
      float dayBokehSoft =
        bokehDisc(farUv, vec2(0.18, 0.74), 0.14, 0.65) * 0.45 +
        bokehDisc(farUv, vec2(0.82, 0.66), 0.12, 0.70) * 0.25;
      vec3 wallDay = mix(vec3(0.838, 0.820, 0.790), vec3(0.935, 0.920, 0.892), clamp(keyWash * 0.56 + topGrad * 0.22 + dayWindowBloom * 0.30 + alcoveGlow * 0.16, 0.0, 1.0));
      wallDay += vec3(0.99, 0.97, 0.94) * (dayBokehSoft * 0.055);
      vec3 floorDay = mix(vec3(0.778, 0.758, 0.726), vec3(0.862, 0.844, 0.814), smoothstep(floorY, 0.0, baseUv.y) * 0.75 + keyWash * 0.25);
      vec3 plinthTopDay = vec3(0.898, 0.878, 0.844);
      vec3 plinthSideDay = vec3(0.788, 0.766, 0.728);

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

      vec3 wallBase = wallDay * wDay + wallGold * wGold + wallDark * wDark + wallTokyo * wTokyo;
      vec3 floorBase = floorDay * wDay + floorGold * wGold + floorDark * wDark + floorTokyo * wTokyo;
      vec3 plinthTopBase = plinthTopDay * wDay + plinthTopGold * wGold + plinthTopDark * wDark + plinthTopTokyo * wTokyo;
      vec3 plinthSideBase = plinthSideDay * wDay + plinthSideGold * wGold + plinthSideDark * wDark + plinthSideTokyo * wTokyo;

      vec3 wallCol = (wallBase + plasterGrain) * cycCurve * baseboardAO * topShadow;
      float depthMist = exp(-length((baseUv - vec2(0.5, 0.55)) * vec2(1.65, 1.10)) * 1.85);
      vec3 mistTint = vec3(0.98, 0.96, 0.93) * wDay
        + vec3(1.0, 0.87, 0.68) * wGold
        + vec3(0.28, 0.31, 0.38) * wDark
        + vec3(0.20, 0.34, 0.50) * wTokyo;
      wallCol = mix(wallCol, mistTint, depthMist * mix(0.075, 0.14, darkFactor));

      float floorCrease = 1.0 - exp(-max(0.0, floorY - baseUv.y) * 44.0) * 0.14;
      float floorDistFade = smoothstep(0.0, floorY, baseUv.y);
      float floorSpecPool = exp(-pow((baseUv.x - mix(0.5, uLightPos.x, 0.55)) / 0.30, 2.0)) * (1.0 - floorDistFade * 0.45);
      vec3 floorCol = (floorBase + plasterGrain * (0.68 - floorDistFade * 0.28)) * floorCrease;
      floorCol += mistTint * floorSpecPool * mix(0.035, 0.085, darkFactor);

      vec2 shadowCenter = vec2(0.5 + (0.5 - uLightPos.x) * 0.14, 0.46);
      vec2 sd = (baseUv - shadowCenter) / vec2(0.18, 0.36);
      float wallCastShadow = exp(-dot(sd, sd) * 1.35) * 0.068 * (1.0 - subjectAlpha * 0.5);
      wallCol *= (1.0 - wallCastShadow);

      procRoomCol = mix(floorCol, wallCol, isWall);

      // Sculpted round honed-travertine plinth exclusively for pure-cyclorama mode
      vec2 plinthCenter = vec2(0.5 - uYaw * 0.008 - uHoverTilt.x * 0.002, 0.096 - uPitch * 0.009);
      float rx = 0.232;
      float ry = 0.036 + uPitch * 0.004;
      float plinthThick = 0.038;

      vec2 pShD = (baseUv - (plinthCenter - vec2((uLightPos.x - 0.5) * 0.026, plinthThick + 0.009))) / vec2(rx * 1.14, ry * 1.28);
      float plinthFloorShadow = exp(-dot(pShD, pShD) * 1.35) * mix(0.21, 0.50, darkFactor);
      procRoomCol *= (1.0 - plinthFloorShadow * (1.0 - isWall * 0.85));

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

      if (inTop > 0.01 && fgUv.x > 0.18 && fgUv.x < 0.82) {
        float lightShiftX = (0.5 - uLightPos.x) * 0.020;
        float sNear = sampleSoftSoleShadow(vec2(fgUv.x - lightShiftX * 0.35, fgUv.y + 0.010), 0.014, 0.007);
        float sSoft = sampleSoftSoleShadow(vec2(fgUv.x - lightShiftX * 0.95, fgUv.y + 0.020), 0.024, 0.010);
        float soleProximity = smoothstep(0.060, 0.102, baseUv.y) * smoothstep(0.132, 0.095, baseUv.y);
        float shoeCast = clamp(sNear * 0.65 + sSoft * 0.32, 0.0, 1.0) * soleProximity;

        vec2 shoeAmbD = (baseUv - vec2(plinthCenter.x + lightShiftX * 0.8, plinthCenter.y + 0.003)) / vec2(0.118, 0.020);
        float ambFoot = exp(-dot(shoeAmbD, shoeAmbD) * 1.55) * 0.44;
        float totalFootShadow = clamp(max(shoeCast, ambFoot), 0.0, 1.0);
        plinthTopCol *= (1.0 - totalFootShadow * mix(0.32, 0.56, darkFactor));
      }

      procRoomCol = mix(procRoomCol, plinthSideCol, inSide);
      procRoomCol = mix(procRoomCol, plinthTopCol, inTop);
    }

    // 2. Fixed Photorealistic Architectural Scene Plate (100% invariant across outfit swaps!)
    if (photoBlend > 0.005) {
      vec2 sceneUv = computeScenePlateUv(baseUv, midUv, viewAspect, uSceneMetrics.z);
      vec3 currPlate = uHasSceneCurr > 0.5 ? texture2D(uTexSceneCurr, sceneUv).rgb : procRoomCol;
      vec3 prevPlate = uHasScenePrev > 0.5 ? texture2D(uTexScenePrev, sceneUv).rgb : procRoomCol;
      vec3 rawPlate = mix(prevPlate, currPlate, sEase);
      vec3 photoCol = gradeScenePlateForMood(rawPlate, baseUv, farUv);

      // Soft out-of-focus ambient shadow cast by model onto the architectural back wall opposite key light
      vec2 wallShCenter = vec2(0.5 + (0.5 - uLightPos.x) * 0.13, 0.46);
      vec2 wsd = (baseUv - wallShCenter) / vec2(0.17, 0.34);
      float wallSh = exp(-dot(wsd, wsd) * 1.45) * 0.075 * smoothstep(0.16, 0.28, baseUv.y) * (1.0 - subjectAlpha * 0.45);
      photoCol *= (1.0 - wallSh);

      // Grounded Soft-Blurred Floor Contact AO directly under both shoe soles (zero hard silhouette stamps)
      float floorMask = 1.0 - smoothstep(0.140, 0.205, baseUv.y);
      if (floorMask > 0.005 && fgUv.x > 0.18 && fgUv.x < 0.82) {
        float lightShiftX = (0.5 - uLightPos.x) * 0.024;
        float sTight = sampleSoftSoleShadow(vec2(fgUv.x - lightShiftX * 0.30, fgUv.y + 0.009), 0.015, 0.007);
        float sWide  = sampleSoftSoleShadow(vec2(fgUv.x - lightShiftX * 1.05, fgUv.y + 0.022), 0.028, 0.012);

        float soleBand = smoothstep(0.062, 0.098, baseUv.y) * smoothstep(0.132, 0.094, baseUv.y);
        float contactAO = clamp(sTight * 0.72, 0.0, 1.0) * soleBand;
        float softCast = clamp(sWide * 0.34, 0.0, 1.0) * smoothstep(0.048, 0.096, baseUv.y) * smoothstep(0.142, 0.096, baseUv.y);

        // Smooth elliptical foot-base ambient occlusion pool anchoring posture weight onto the floor
        vec2 ambFootD = (baseUv - vec2(0.5 + lightShiftX * 0.65, 0.096)) / vec2(0.126, 0.022);
        float ambPool = exp(-dot(ambFootD, ambFootD) * 1.50) * 0.38;

        // Longer soft directional cast shadow stretching gently away from key light
        vec2 dirCastD = (baseUv - vec2(0.5 + lightShiftX * 2.1, 0.092)) / vec2(0.182, 0.032);
        float dirPool = exp(-dot(dirCastD, dirCastD) * 1.35) * 0.20;

        float totalFloorShadow = clamp(max(contactAO, max(softCast, max(ambPool, dirPool))), 0.0, 1.0);
        float strength = uSceneMetrics.y * mix(0.42, 0.62, clamp(darkFactor + uSceneMetrics.x, 0.0, 1.0));
        photoCol *= (1.0 - totalFloorShadow * strength * floorMask);
      }

      return mix(procRoomCol, photoCol, photoBlend);
    }

    return procRoomCol;
  }

  // Blotch-free geometric + smooth perceptual segmentation for custom scanned & fallback garment color transfer
  float garmentZoneMaskFor(vec2 p, vec3 rgb, float zone, vec3 srcCol, float fgAlpha) {
    if (zone < 0.5) return 0.0;

    // Strict pinkish-peach skin filter so neutral oat/ivory/champagne fabrics never mask out
    float skinScore =
      smoothstep(0.055, 0.105, rgb.r - rgb.g) *
      smoothstep(0.12, 0.22, rgb.r - rgb.b) *
      smoothstep(0.46, 0.68, rgb.r) *
      (1.0 - smoothstep(0.15, 0.32, abs(rgb.r - rgb.g - 0.10)));
    float notSkin = 1.0 - skinScore * 0.90;
    float faceY = smoothstep(0.77, 0.725, p.y);

    // Wide, continuous perceptual distance (NEVER hard-thresholds dark creases, seams, or highlights!)
    vec3 nRgb = normalize(rgb + vec3(0.14));
    vec3 nSrc = normalize(srcCol + vec3(0.14));
    float dirDist = length(nRgb - nSrc);
    float lumDiff = abs(luma(rgb) - luma(srcCol));
    float chromaMatch =
      (1.0 - smoothstep(0.18, 0.44, dirDist)) *
      (1.0 - smoothstep(0.30, 0.66, lumDiff));

    float dx = abs(p.x - 0.5);
    float bodyX = 1.0 - smoothstep(0.18, 0.29, dx);
    float zoneY = 0.0;

    if (zone < 1.5) {
      // Outerwear: crisp cutoff cleanly at uOuterBottomY so color never bleeds down onto skirts/trousers
      zoneY = smoothstep(uOuterBottomY - 0.012, uOuterBottomY + 0.016, p.y) * smoothstep(0.76, 0.69, p.y);
      return clamp(zoneY * bodyX * faceY * fgAlpha * notSkin * chromaMatch, 0.0, 1.0);
    } else if (zone < 2.5) {
      zoneY = smoothstep(0.50, 0.555, p.y) * smoothstep(0.758, 0.705, p.y);
      float coreX = 1.0 - smoothstep(0.068, 0.125, dx);
      float hairGuard = 1.0 - (1.0 - smoothstep(0.14, 0.26, luma(rgb))) * smoothstep(0.69, 0.74, p.y) * smoothstep(0.025, 0.055, dx);
      return clamp(zoneY * coreX * faceY * fgAlpha * notSkin * hairGuard * chromaMatch, 0.0, 1.0);
    } else if (zone < 3.5) {
      // Bottom (trousers / skirt):
      // Strictly below the outerwear hem (belowHem), 100% of non-skin foreground pixels ARE the trousers/skirt!
      // Trusting the neural foreground alpha directly below the hem completely eliminates dark fold/zipper blotches!
      float shoeClearY = smoothstep(0.138, 0.164, p.y);
      float waistTopY = smoothstep(0.594, 0.562, p.y);
      float belowHem = 1.0 - smoothstep(uOuterBottomY - 0.016, uOuterBottomY + 0.010, p.y);
      float lowerLegX = 1.0 - smoothstep(0.145, 0.215, dx);
      float upperWaistX = 1.0 - smoothstep(0.082, 0.128, dx);
      float suitCenterV = 1.0 - smoothstep(0.044, 0.072, dx);
      float guardedUpperX = mix(upperWaistX, suitCenterV, uBottomSleeveGuard);
      float legX = mix(guardedUpperX, lowerLegX, belowHem);
      // Use smooth perceptual guard ONLY above the outer hem (where blazer/coat panels sit beside trousers);
      // below the hem, apply a uniform 1.0 fabric coverage across every crease, seam, and highlight!
      float effectiveColorMask = mix(chromaMatch, 1.0, belowHem);
      zoneY = shoeClearY * waistTopY;
      return clamp(zoneY * legX * fgAlpha * notSkin * effectiveColorMask, 0.0, 1.0);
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
    vec4 sL = sampleSurfaceFast(clamp(p - vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)));
    vec4 sR = sampleSurfaceFast(clamp(p + vec2(texel.x, 0.0), vec2(0.002), vec2(0.998)));
    vec4 sD = sampleSurfaceFast(clamp(p - vec2(0.0, texel.y), vec2(0.002), vec2(0.998)));
    vec4 sU = sampleSurfaceFast(clamp(p + vec2(0.0, texel.y), vec2(0.002), vec2(0.998)));

    float fgCore = min(fgAlpha, min(min(sL.a, sR.a), min(sD.a, sU.a)));
    outFgCore = fgCore;

    float gx = luma(sR.rgb) - luma(sL.rgb);
    float gy = luma(sU.rgb) - luma(sD.rgb);
    float gradMag = length(vec2(gx, gy));

    // Subtle Leica micro-clarity unsharp polish strictly inside garment interior (no crunchy edge halos)
    vec3 blur4 = (sL.rgb + sR.rgb + sD.rgb + sU.rgb) * 0.25;
    col = clamp(col + (col - blur4) * 0.11 * fgCore, 0.0, 1.0);

    float garmentMask = computeGarmentOnlyMask(p, col, fgCore);

    // Subtle fabric weave micro-texture ONLY when zoomed in or inside the 2.4x optical macro loupe
    float zoomInspect = clamp((uZoom - 1.22) * 1.15 + (uLoupe.z > 0.5 ? 0.65 : 0.0), 0.0, 1.0);
    if (zoomInspect > 0.02) {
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
      col = clamp(col * (1.0 + weaveSignal * 0.008 * garmentMask * zoomInspect), 0.0, 1.0);
    }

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

    // 0: Daylight Salon (harmonized dynamically with chosen architectural scene ambient & floor bounce)
    if (uMoodWeights.x > 0.001) {
      vec3 lit = shapedCol * mix(1.0, keyLift, 0.42 * fgCore);
      lit = mix(lit, lit * uSceneAmbient, 0.26 * garmentMask);
      lit *= (1.0 - uSceneMetrics.x * 0.42);
      lit += uSceneAmbient * (spec * 0.72 + fresnel * 0.88 + edgeRim * 0.028);
      lit += mix(vec3(1.0, 0.96, 0.88), vec3(0.95, 0.85, 0.62), warmHardwareCue) * metalGlint * 0.82;
      lit += uSceneFloorBounce * plinthBounce * 0.042;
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

  // Zero-Artifact Inner-Face Identity Lock (optional toggle):
  // Blends ONLY inside a soft-feathered inner facial skin oval anchored at mid-face (eyes/cheekbones).
  // NEVER touches outer hair edges, jawline contour, neck, turtlenecks, shirt collars, or lapels —
  // making double-chin seams, collar bleed, and cutout halos mathematically impossible.
  vec4 applyIdentityHeadLock(
    vec4 bodySample,
    vec2 fgUv,
    vec4 targetAnchor,
    vec3 targetSkin,
    float lockWeight
  ) {
    if (lockWeight < 0.005 || bodySample.a < 0.5) return bodySample;

    float faceCenterX = targetAnchor.x;
    float faceCenterY = targetAnchor.y;
    float headH = max(0.082, targetAnchor.z);

    // Inner facial oval strictly inside forehead..upper-chin and cheekbone..cheekbone
    float rx = headH * 0.255;
    float ry = headH * 0.315;
    vec2 rel = vec2((fgUv.x - faceCenterX) / rx, (fgUv.y - faceCenterY) / ry);
    float ovalDist = length(rel);
    if (ovalDist >= 1.0) return bodySample;

    float headScale = clamp(uHeadRefAnchor.z / headH, 0.93, 1.07);
    vec2 refUv = vec2(
      uHeadRefAnchor.x + (fgUv.x - faceCenterX) * headScale,
      uHeadRefAnchor.y + (fgUv.y - faceCenterY) * headScale
    );
    if (refUv.x <= 0.002 || refUv.x >= 0.998 || refUv.y <= 0.002 || refUv.y >= 0.998) {
      return bodySample;
    }

    vec4 refHead = texture2D(uTexHeadRef, refUv);
    if (refHead.a < 0.85) return bodySample;

    // Full skin-tone & exposure harmonization so the inner facial features match target studio lighting
    vec3 skinRatio = clamp(targetSkin / max(uHeadRefSkin, vec3(0.12)), vec3(0.76), vec3(1.28));
    vec3 matchedRef = clamp(refHead.rgb * skinRatio, 0.0, 1.0);

    // Wide smooth radial feathering: 100% seamless perimeter fade into the photo's real cheeks, jaw & hair
    float innerMask = smoothstep(1.0, 0.38, ovalDist);
    float mixW = clamp(innerMask * lockWeight * 0.88, 0.0, 1.0);
    return vec4(mix(bodySample.rgb, matchedRef, mixW), bodySample.a);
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
      return renderImmersiveStudioBackdrop(baseUv, extUv, viewAspect, 0.0);
    }

    // 1. Body proportion calibration (strictly identity at default measurements)
    vec2 calUv = applyBodyCalibration(baseUv);

    // 2. Exact collinearity-preserving 3x3 projective perspective matrix on foreground plane!
    //    Straight coat lapels & facial proportions stay 100% straight while orbiting smoothly in 2.5D.
    vec2 fgUv = applyProjectiveMat(uFgPerspMat, calUv);

    // Subtle spring-driven zone-scoped fabric settle displacement during active garment wear / remove / swap
    // Strictly protects the head/face above y=0.76 and untouched body zones from moving a single pixel
    vec2 currFgUv = fgUv;
    vec2 prevFgUv = fgUv;
    if (uSplitMode < 0.5 && (uScanProgress < 0.999 || abs(1.0 - uDressingSpring) > 0.001)) {
      float zMin = uDressingZone.x;
      float zMax = min(uDressingZone.y, 0.77);
      float zDir = uDressingZone.z;
      float zAmp = uDressingZone.w;
      float inBand = smoothstep(zMin - 0.05, zMin + 0.04, fgUv.y) *
        (1.0 - smoothstep(zMax - 0.04, zMax + 0.05, fgUv.y));
      float p = clamp(uScanProgress, 0.0, 1.0);
      // Signed spring remainder: starts at +1.0, gently overshoots to ~-0.03 for organic silk settle, then rests at 0.0
      float springRemain = clamp(1.0 - uDressingSpring, -0.09, 1.0);
      float exitCurve = p * p * (3.0 - 2.0 * p);
      if (zDir < -0.5) {
        // Wear / Preset: incoming garment drapes downward with weighted-fabric spring cushion
        currFgUv.y = clamp(fgUv.y + springRemain * zAmp * 1.15 * inBand, 0.002, 0.998);
      } else if (zDir > 0.5) {
        // Remove: outgoing garment lifts gently upward as it dissolves
        prevFgUv.y = clamp(fgUv.y - exitCurve * zAmp * 1.12 * inBand, 0.002, 0.998);
      } else {
        // Tailored same-slot swap (top/bottom/outerwear/shoes): spring rail glide + soft vertical settle
        float horizIn = springRemain * zAmp * 1.25 * inBand;
        float horizOut = exitCurve * zAmp * 0.98 * inBand;
        currFgUv = clamp(fgUv + vec2(-horizIn, springRemain * zAmp * 0.42 * inBand), vec2(0.002), vec2(0.998));
        prevFgUv = clamp(fgUv + vec2(horizOut, 0.0), vec2(0.002), vec2(0.998));
      }
    }

    // Sample current & previous 4-layer neural-matted subjects (Outerwear + Inner Top + Lower + Shoes)
    vec4 currSubj = spliceInnerTopWith(
      sampleTurntableSubject(currFgUv),
      currFgUv,
      uTexInnerTop,
      uHasInnerTop,
      uInnerTopAlign,
      uInnerTopBounds,
      uInnerBaseTopCol,
      uInnerBaseOuterCol
    );
    currSubj = spliceLowerGarmentWith(
      currSubj,
      currFgUv,
      uTexLower,
      uHasLowerLayer,
      uLowerAlign,
      uSpliceParams,
      uSpliceTrapezoid
    );
    currSubj = spliceShoesLayerWith(
      currSubj,
      currFgUv,
      uTexShoes,
      uHasShoesLayer,
      uShoesAlign,
      uShoesScaleX
    );

    vec4 prevSubj = spliceInnerTopWith(
      sampleSubjectTex(uTexPrev, uMaskCurr, prevFgUv, uUseNativeAlphaPrev),
      prevFgUv,
      uTexInnerTopPrev,
      uHasInnerTopPrev,
      uInnerTopAlignPrev,
      uInnerTopBoundsPrev,
      uInnerBaseTopColPrev,
      uInnerBaseOuterColPrev
    );
    prevSubj = spliceLowerGarmentWith(
      prevSubj,
      prevFgUv,
      uTexLowerPrev,
      uHasLowerLayerPrev,
      uLowerAlignPrev,
      uSpliceParamsPrev,
      uSpliceTrapezoidPrev
    );
    prevSubj = spliceShoesLayerWith(
      prevSubj,
      prevFgUv,
      uTexShoesPrev,
      uHasShoesLayerPrev,
      uShoesAlignPrev,
      uShoesScaleXPrev
    );

    if (uHeadLockWeight > 0.005) {
      currSubj = applyIdentityHeadLock(
        currSubj,
        fgUv,
        uHeadCurrAnchor,
        uHeadCurrSkin,
        uHeadLockWeight * step(0.5, uUseNativeAlpha)
      );
      prevSubj = applyIdentityHeadLock(
        prevSubj,
        fgUv,
        uHeadPrevAnchor,
        uHeadPrevSkin,
        uHeadLockWeight * step(0.5, uUseNativeAlphaPrev)
      );
    }

    vec3 colCurr = currSubj.rgb;
    float alphaCurr = currSubj.a;

    // 3. Luminance-normalized blotch-free studio fabric dye (never stamps tiled flat-lay product photos!)
    vec3 origCurr = colCurr;
    if (uTintZone > 0.5 && alphaCurr > 0.05) {
      float zMask = garmentZoneMaskFor(fgUv, origCurr, uTintZone, uSourceColor, alphaCurr);
      if (zMask > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.12, luma(uSourceColor));
        float normLum = clamp((lum - srcLum) / max(0.16, srcLum * 0.85), -0.62, 0.72);
        float foldGain = 1.0 + normLum * 0.38;
        float hiLift = max(0.0, normLum - 0.18) * 0.055;
        vec3 draped = clamp(uTintColor * foldGain + vec3(hiLift), 0.0, 1.0);
        colCurr = mix(colCurr, draped, zMask * 0.95);
      }
    }
    if (uTintZone2 > 0.5 && alphaCurr > 0.05) {
      float zMask2 = garmentZoneMaskFor(fgUv, origCurr, uTintZone2, uSourceColor2, alphaCurr);
      if (zMask2 > 0.01) {
        float lum = luma(origCurr);
        float srcLum = max(0.12, luma(uSourceColor2));
        float normLum = clamp((lum - srcLum) / max(0.16, srcLum * 0.85), -0.62, 0.72);
        float foldGain = 1.0 + normLum * 0.38;
        float hiLift = max(0.0, normLum - 0.18) * 0.055;
        vec3 draped2 = clamp(uTintColor2 * foldGain + vec3(hiLift), 0.0, 1.0);
        colCurr = mix(colCurr, draped2, zMask2 * 0.93);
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
      float p = clamp(uScanProgress, 0.0, 1.0);
      float ease = 1.0 - pow(1.0 - p, 3.0);
      float zMin = uDressingZone.x;
      float zMax = uDressingZone.y;
      float zDir = uDressingZone.z;
      float zSpan = max(0.14, zMax - zMin);
      float inZone = smoothstep(zMin - 0.06, zMin + 0.04, fgUv.y) *
        (1.0 - smoothstep(zMax - 0.04, zMax + 0.06, fgUv.y));

      float veil = ease;
      float shimmerLine = 0.0;

      if (zDir < -0.5) {
        // Top-to-bottom silk drape strictly across the affected garment zone
        float beamY = (zMax + 0.08) - ease * (zSpan + 0.16);
        veil = smoothstep(beamY - 0.14, beamY + 0.14, fgUv.y);
        shimmerLine = exp(-abs(fgUv.y - beamY) * 46.0) * inZone;
      } else if (zDir > 0.5) {
        // Bottom-to-top airy lift-off for removing garments
        float beamY = (zMin - 0.08) + ease * (zSpan + 0.16);
        veil = 1.0 - smoothstep(beamY - 0.14, beamY + 0.14, fgUv.y);
        shimmerLine = exp(-abs(fgUv.y - beamY) * 46.0) * inZone;
      } else {
        // Tailored diagonal/lateral rail wipe for top/bottom/shoes slot swaps
        float diagCoord = clamp((fgUv.x - 0.24) / 0.52, 0.0, 1.0) * 0.72 +
          clamp((zMax - fgUv.y) / zSpan, 0.0, 1.0) * 0.28;
        float sweepFront = -0.16 + ease * 1.32;
        veil = 1.0 - smoothstep(sweepFront - 0.18, sweepFront + 0.18, diagCoord);
        shimmerLine = exp(-abs(diagCoord - sweepFront) * 26.0) * inZone;
      }

      // Inside target garment zone use directional veil; outside zone keep clean fast settle
      float zoneBlend = clamp(mix(ease, veil, 0.68), 0.0, 1.0);
      float outsideBlend = smoothstep(0.0, 0.55, p);
      float blendFactor = mix(outsideBlend, zoneBlend, inZone);

      vec3 premul = mix(prevSubj.rgb * prevSubj.a, colCurr * alphaCurr, blendFactor);
      fgAlpha = mix(prevSubj.a, alphaCurr, blendFactor);
      subjCol = fgAlpha > 0.001 ? premul / fgAlpha : colCurr;
      veilGlow = shimmerLine * sin(p * 3.14159) * fgAlpha;
    }

    // 5. Render Fixed Architectural Studio Backdrop (100% invariant on garment change + live grounded floor shadow)
    vec3 studioBg = renderImmersiveStudioBackdrop(baseUv, fgUv, viewAspect, fgAlpha);

    // 6. Relight foreground model + garments with optical edge light-wrap so the subject feels photographed IN the room
    vec3 composed = studioBg;
    if (fgAlpha > 0.004) {
      vec2 texel = highDetail ? vec2(0.0012, 0.0015) : vec2(0.0018, 0.0022);
      float fgCore = 1.0;
      vec3 litSubject = relightForegroundSubject(subjCol, fgUv, fgAlpha, texel, fgCore);
      litSubject += uDressingTint * veilGlow * 0.24;

      // Optical silhouette light-wrap & ambient edge decontamination (eliminates hard "贴图" cutout edges!)
      float darkFactor = clamp(uMoodWeights.z + uMoodWeights.w + uSceneMetrics.x * 1.4, 0.0, 1.0);
      float fringe = fgAlpha * (1.0 - fgCore);
      if (fringe > 0.006) {
        float bgLum = luma(studioBg);
        // Bright room light-wrap gently bleeds around hair & shoulder contour; dark showroom decontaminates bright fringes
        float brightFringe = smoothstep(0.42, 0.78, luma(litSubject)) * fringe;
        float wrapAmt = mix(0.24 + bgLum * 0.16, 0.56, darkFactor);
        litSubject = mix(litSubject, mix(studioBg * 1.06, litSubject * 0.35 + studioBg * 0.72, bgLum), clamp(fringe * wrapAmt + brightFringe * 0.36 * darkFactor, 0.0, 0.72));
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

  float filmHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 applyFilmLook(vec3 col, vec2 uv) {
    if (uFilmActive < 0.5) return col;
    float grainAmt = uFilmParams.x;
    float fadeAmt = uFilmParams.y;
    float warmthAmt = uFilmParams.z;
    float halationAmt = uFilmParams.w;

    float contrast = uFilmTone.x;
    float saturation = uFilmTone.y;
    float monoAmount = uFilmTone.z;
    float splitStrength = uFilmTone.w;

    vec3 c = (col - 0.5) * contrast + 0.5;
    c += vec3(warmthAmt * 0.075, warmthAmt * 0.018, -warmthAmt * 0.082);

    float lum = clamp(luma(c), 0.0, 1.0);
    if (monoAmount > 0.001) {
      float silverLum = clamp(dot(c, vec3(0.36, 0.52, 0.12)), 0.0, 1.0);
      c = mix(c, vec3(silverLum), monoAmount);
    } else {
      c = mix(vec3(lum), c, saturation);
    }

    if (splitStrength > 0.001) {
      float shadowW = (1.0 - lum) * (1.0 - lum) * splitStrength;
      float highW = lum * lum * splitStrength;
      c += uFilmShadowTint * shadowW + uFilmHighlightTint * highW;
    }

    if (fadeAmt > 0.001) {
      float lift = fadeAmt * 0.11;
      c = vec3(lift, lift * 0.98, lift * 0.94) + c * (1.0 - lift * 0.72);
    }

    if (halationAmt > 0.001) {
      float hl = clamp((lum - 0.62) / 0.38, 0.0, 1.0);
      float bloom = hl * hl * halationAmt;
      c += vec3(0.11, 0.052, 0.02) * bloom;
      float dist = length((uv - 0.5) * 1.18);
      float fVig = 1.0 - smoothstep(0.38, 0.93, dist) * halationAmt * 0.24;
      c *= fVig;
    }

    if (grainAmt > 0.001) {
      vec2 grainCoord = floor(gl_FragCoord.xy);
      float n1 = filmHash(grainCoord + vec2(17.13, 31.71));
      float n2 = filmHash(grainCoord * 1.03 + vec2(73.19, 11.47));
      float triNoise = n1 + n2 - 1.0;
      float midWeight = max(0.18, 1.0 - abs(lum - 0.5) * 1.35);
      float gDelta = triNoise * grainAmt * (0.048 + midWeight * 0.068);
      c += vec3(gDelta, gDelta * 0.96, gDelta * 0.92);
    }

    return clamp(c, 0.0, 1.0);
  }

  void main() {
    float viewAspect = uResolution.x / max(1.0, uResolution.y);

    // Single-pass UV routing for Optical 2.4x Fabric Macro Loupe (halves compiled shader size!)
    vec2 evalUv = vUv;
    float inLoupe = 0.0;
    float loupeRim = 0.0;
    float loupeBorder = 0.0;
    float loupeShadow = 0.0;
    if (uLoupe.z > 0.5) {
      vec2 delta = (vUv - uLoupe.xy) * vec2(viewAspect, 1.0);
      float dist = length(delta);
      float radius = 0.105;
      if (dist < radius) {
        evalUv = uLoupe.xy + (vUv - uLoupe.xy) / 2.45;
        inLoupe = 1.0;
        loupeRim = smoothstep(radius * 0.72, radius, dist);
      } else if (dist < radius + 0.0032) {
        loupeBorder = 1.0;
      } else if (dist < radius + 0.015) {
        loupeShadow = 1.0 - smoothstep(radius + 0.0032, radius + 0.015, dist);
      }
    }

    vec3 finalCol = renderMirrorAt(evalUv, viewAspect, true);

    if (inLoupe > 0.5) {
      finalCol = mix(finalCol, finalCol * 1.06 + vec3(0.02), loupeRim * 0.5);
    } else {
      float vig = 1.0 - smoothstep(0.66, 1.34, length((vUv - 0.5) * 1.28)) * 0.11;
      finalCol *= vig;
      if (loupeBorder > 0.5) {
        finalCol = vec3(0.96, 0.95, 0.92);
      } else if (loupeShadow > 0.001) {
        finalCol *= (1.0 - loupeShadow * 0.32);
      }
    }

    finalCol = applyFilmLook(finalCol, vUv);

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
    studioScene,
    onStudioSceneChange,
    filmLook,
    onFilmLookChange,
    onToggleGarment,
    onRestoreDefaultOutfit,
    onOpenL2Compare,
    studioPlateOverride = null,
    onClearStudioPlate,
    dressingEvent = null,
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
  const [activeCalloutCat, setActiveCalloutCat] = useState<GarmentCategory | null>(null);
  const [showRuler, setShowRuler] = useState(false);
  const [rulerFlash, setRulerFlash] = useState(false);
  const [autoTurn, setAutoTurn] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [filmPanelOpen, setFilmPanelOpen] = useState(false);
  const [scenePanelOpen, setScenePanelOpen] = useState(false);
  const [internalStudioScene, setInternalStudioScene] =
    useState<StudioSceneId>(DEFAULT_STUDIO_SCENE);
  const [internalFilmLook, setInternalFilmLook] = useState<FilmLookConfig>(DEFAULT_FILM_LOOK);
  const [webglFallback, setWebglFallback] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [baselineA, setBaselineA] = useState<BaselineMeta | null>(null);
  const [baselinePinned, setBaselinePinned] = useState(false);
  const [headLockEnabled, setHeadLockEnabled] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeWhisper, setActiveWhisper] = useState<DressingTransitionEvent | null>(null);
  const [pulsingCalloutCat, setPulsingCalloutCat] = useState<GarmentCategory | null>(null);

  const activeSceneId = studioScene ?? internalStudioScene;
  const activeSceneSpec = useMemo(() => resolveStudioScene(activeSceneId), [activeSceneId]);
  const updateStudioScene = (next: StudioSceneId) => {
    if (onStudioSceneChange) onStudioSceneChange(next);
    else setInternalStudioScene(next);
  };

  const activeFilmLook = filmLook ?? internalFilmLook;
  const filmActive = isFilmLookActive(activeFilmLook);
  const updateFilmLook = (next: FilmLookConfig) => {
    if (onFilmLookChange) onFilmLookChange(next);
    else setInternalFilmLook(next);
  };

  const [hudView, setHudView] = useState<MirrorViewState>(INITIAL_MIRROR_VIEW);

  const [loupePos, setLoupePos] = useState<{ x: number; y: number; visible: boolean }>({
    x: 0.5,
    y: 0.46,
    visible: false,
  });

  const currentOutfitKey = useMemo(
    () =>
      [
        outfit.outerwearId ?? '-',
        outfit.topId ?? '-',
        outfit.dressId ?? '-',
        outfit.bottomId ?? '-',
        outfit.shoesId ?? '-',
      ].join('|'),
    [outfit],
  );

  const isStudioPlateActive = Boolean(
    studioPlateOverride && studioPlateOverride.outfitKey === currentOutfitKey,
  );

  const resolvedLook = useMemo(
    () => resolveMirrorLook(outfit, wardrobe, focusCategory),
    [outfit, wardrobe, focusCategory],
  );

  const currentLookLabel = useMemo(() => {
    if (isStudioPlateActive && studioPlateOverride) {
      return `L2 ${studioPlateOverride.gradeLabel}`;
    }
    if (wornList.length === 0) return '素坯人台状态';
    return wornList
      .slice(0, 2)
      .map((g) => g.name.slice(0, 8))
      .join(' · ');
  }, [isStudioPlateActive, studioPlateOverride, wornList]);

  const currentPaletteHexes = useMemo(
    () => Array.from(new Set(wornList.map((g) => g.primaryColor))).slice(0, 4),
    [wornList],
  );

  const activePrimaryUrl = isStudioPlateActive
    ? (studioPlateOverride?.imageUrl ?? resolvedLook.asset.imageUrl)
    : resolvedLook.asset.imageUrl;

  const activeTopUrl = isStudioPlateActive
    ? null
    : (resolvedLook.topAsset?.imageUrl ?? null);

  const activeLowerUrl = isStudioPlateActive
    ? null
    : (resolvedLook.lowerAsset?.imageUrl ?? null);

  const activeShoesUrl = isStudioPlateActive
    ? null
    : (resolvedLook.shoesAsset?.imageUrl ?? null);

  const activeCompositeKey = `${activePrimaryUrl}|${activeTopUrl ?? ''}|${activeLowerUrl ?? ''}|${activeShoesUrl ?? ''}`;

  const activeTurntableUrls = useMemo(() => {
    if (isStudioPlateActive && studioPlateOverride) {
      return [studioPlateOverride.imageUrl];
    }
    // When inner-top, lower, or shoe photos are independently spliced, stay in crisp aligned frontal 2.5D mode
    // so all layers remain 100% locked across the lapel/waist/hem/ankle seams.
    if (resolvedLook.topAsset || resolvedLook.lowerAsset || resolvedLook.shoesAsset) {
      return [resolvedLook.asset.imageUrl];
    }
    const { asset } = resolvedLook;
    if (asset.turntableUrls && asset.turntableUrls.length >= 3) {
      return asset.turntableUrls;
    }
    if (asset.leftImageUrl && asset.rightImageUrl) {
      return [asset.leftImageUrl, asset.imageUrl, asset.rightImageUrl];
    }
    return [asset.imageUrl];
  }, [isStudioPlateActive, studioPlateOverride, resolvedLook]);

  const activeTurntableAngles: TurntableAngleSpec[] | undefined = useMemo(() => {
    if (isStudioPlateActive) return undefined;
    const angles = resolvedLook.asset.turntableAngles;
    if (angles && angles.length === activeTurntableUrls.length) {
      return angles;
    }
    return undefined;
  }, [isStudioPlateActive, resolvedLook, activeTurntableUrls.length]);

  const hasMultiAngle = activeTurntableUrls.length > 1;
  const is360Loop = !isStudioPlateActive && Boolean(resolvedLook.asset.is360Loop && hasMultiAngle);

  // Persistent Three.js WebGL & physics refs
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const uniformsRef = useRef<Record<string, THREE.IUniform> | null>(null);
  const textureLoaderRef = useRef<THREE.TextureLoader | null>(null);
  const assetCacheRef = useRef<Map<string, CachedMirrorAsset>>(new Map());
  const swatchCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const sceneTexCacheRef = useRef<Map<string, THREE.Texture>>(new Map());
  const sceneMixRef = useRef<number>(1.0);
  const lastSceneIdRef = useRef<StudioSceneId | null>(null);
  const pendingLoadsRef = useRef<Map<string, Array<(asset: CachedMirrorAsset) => void>>>(
    new Map(),
  );
  const turntableFramesRef = useRef<CachedMirrorAsset[]>([]);
  const is360LoopRef = useRef<boolean>(is360Loop);
  is360LoopRef.current = is360Loop;
  const baselinePinnedRef = useRef<boolean>(baselinePinned);
  baselinePinnedRef.current = baselinePinned;
  const headLockEnabledRef = useRef<boolean>(headLockEnabled);
  headLockEnabledRef.current = headLockEnabled;
  const headRefReadyRef = useRef<boolean>(false);
  const isStudioPlateActiveRef = useRef<boolean>(isStudioPlateActive);
  isStudioPlateActiveRef.current = isStudioPlateActive;
  const currentLookMetaRef = useRef<BaselineMeta>({
    compositeKey: activeCompositeKey,
    url: activePrimaryUrl,
    label: currentLookLabel,
    paletteHexes: currentPaletteHexes,
  });

  const lastPrimaryIdxRef = useRef<number>(-1);
  const presetJumpTargetIdxRef = useRef<number | null>(null);
  const angleFadeRef = useRef<number>(1.0);
  const angularSpeedRef = useRef(0);
  const smoothedPoseCurrRef = useRef<PoseKeypoints>({ ...DEFAULT_POSE_KEYPOINTS });
  const targetPoseCurrRef = useRef<PoseKeypoints>({ ...DEFAULT_POSE_KEYPOINTS });
  const activePoseAdjRef = useRef<PoseKeypoints>({ ...DEFAULT_POSE_KEYPOINTS });
  const activePoseFromRef = useRef<PoseKeypoints>({ ...DEFAULT_POSE_KEYPOINTS });
  const moodWeightsRef = useRef<LightingMoodWeights>([1, 0, 0, 0]);
  const targetMoodIdxRef = useRef<number>(moodIndexFromId(lightingMood));
  const currentUrlRef = useRef<string>('');
  const currentCompositeKeyRef = useRef<string>('');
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
  const scanAnimRef = useRef<{
    active: boolean;
    progress: number;
    spring: SpringState;
    springConfig: SpringConfig;
  }>({
    active: false,
    progress: 1.0,
    spring: createSpringState(1.0, 0),
    springConfig: ATELIER_SPRINGS.garmentWear,
  });
  const dressingEventRef = useRef<DressingTransitionEvent | null>(dressingEvent);
  dressingEventRef.current = dressingEvent;
  const whisperTimerRef = useRef<number | null>(null);
  const calloutPulseTimerRef = useRef<number | null>(null);

  // Pointer drag, multi-touch pinch-to-zoom, and touch loupe tracking refs
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    active: boolean;
    lastDist: number;
    lastMidX: number;
    lastMidY: number;
  }>({ active: false, lastDist: 0, lastMidX: 0, lastMidY: 0 });
  const loupeDraggingRef = useRef(false);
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
    captureSnapshot: (options?: { rawWithoutFilm?: boolean }) => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return null;
      const u = uniformsRef.current;
      const prevFilmActive = u ? (u.uFilmActive.value as number) : 0;
      if (options?.rawWithoutFilm && u) {
        u.uFilmActive.value = 0.0;
      }
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      if (options?.rawWithoutFilm && u) {
        u.uFilmActive.value = prevFilmActive;
        requestRenderRef.current();
      }
      return dataUrl;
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
        let runtimeMattePose: PoseKeypoints | null = null;
        if (!hasNativeAlpha) {
          // Graceful runtime matting fallback for studio photos without precomputed WebP alpha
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

            // Extract real anatomical pose keypoints from the runtime matte alpha (R channel)
            const matteRgba = new Uint8ClampedArray(matte.width * matte.height * 4);
            for (let i = 0; i < matte.width * matte.height; i++) {
              matteRgba[i * 4 + 3] = matte.data[i * 4];
            }
            runtimeMattePose = detectPoseKeypointsFromRgba(matteRgba, matte.width, matte.height);
          } catch {
            maskTex = null;
            runtimeMattePose = null;
          }
        }

        // Pre-upload to GPU VRAM immediately so rotating angles NEVER stalls a frame
        if (renderer && !isSoftwareGlRef.current) {
          renderer.initTexture(tex);
          if (maskTex) renderer.initTexture(maskTex);
        }

        const headAnchor: HeadAnchor = hasNativeAlpha
          ? detectHeadAnchorFromImage(tex.image as HTMLImageElement)
          : { ...DEFAULT_HEAD_ANCHOR };
        const poseKeypoints: PoseKeypoints = hasNativeAlpha
          ? detectPoseKeypointsFromImage(tex.image as HTMLImageElement)
          : (runtimeMattePose ?? { ...DEFAULT_POSE_KEYPOINTS });

        const asset: CachedMirrorAsset = { tex, maskTex, hasNativeAlpha, headAnchor, poseKeypoints };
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

  // Dedicated architectural scene backdrop plate loader (100% independent of garments)
  const loadSceneTexture = (rawUrl: string, onLoaded?: (tex: THREE.Texture) => void) => {
    const resolvedUrl = resolveStudioSceneImageUrl(rawUrl) ?? rawUrl;
    const cached = sceneTexCacheRef.current.get(resolvedUrl);
    if (cached) {
      onLoaded?.(cached);
      return;
    }
    if (!textureLoaderRef.current) {
      textureLoaderRef.current = new THREE.TextureLoader();
    }
    textureLoaderRef.current.load(resolvedUrl, (tex) => {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      const renderer = rendererRef.current;
      if (renderer) {
        tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
        if (!isSoftwareGlRef.current) {
          renderer.initTexture(tex);
        }
      }
      sceneTexCacheRef.current.set(resolvedUrl, tex);
      onLoaded?.(tex);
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
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));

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
      uTexFadeFrom: { value: placeholderTex },
      uTexPrev: { value: placeholderTex },
      uTexInnerTop: { value: placeholderTex },
      uTexInnerTopPrev: { value: placeholderTex },
      uTexLower: { value: placeholderTex },
      uTexLowerPrev: { value: placeholderTex },
      uTexShoes: { value: placeholderTex },
      uTexShoesPrev: { value: placeholderTex },
      uSwatchTex: { value: placeholderTex },
      uTexSceneCurr: { value: placeholderTex },
      uTexScenePrev: { value: placeholderTex },
      uUseNativeAlpha: { value: 1.0 },
      uUseNativeAlphaPrev: { value: 1.0 },
      uHasInnerTop: { value: 0.0 },
      uInnerTopAlign: { value: new THREE.Vector4(0.5, 0.5, 0.58, 0.0) },
      uInnerTopBounds: { value: new THREE.Vector4(0.58, 0.77, 0.056, 0.044) },
      uInnerBaseTopCol: { value: new THREE.Color('#EEECE7').convertLinearToSRGB() },
      uInnerBaseOuterCol: { value: new THREE.Color('#36383B').convertLinearToSRGB() },
      uHasInnerTopPrev: { value: 0.0 },
      uInnerTopAlignPrev: { value: new THREE.Vector4(0.5, 0.5, 0.58, 0.0) },
      uInnerTopBoundsPrev: { value: new THREE.Vector4(0.58, 0.77, 0.056, 0.044) },
      uInnerBaseTopColPrev: { value: new THREE.Color('#EEECE7').convertLinearToSRGB() },
      uInnerBaseOuterColPrev: { value: new THREE.Color('#36383B').convertLinearToSRGB() },
      uHasLowerLayer: { value: 0.0 },
      uLowerAlign: { value: new THREE.Vector4(0.5, 0.5, 1.0, 0.085) },
      uSpliceParams: { value: new THREE.Vector4(0.54, 0.05, 0.0, 0.57) },
      uSpliceTrapezoid: { value: new THREE.Vector4(0.0, 0.0, 0.085, 1.0) },
      uHasLowerLayerPrev: { value: 0.0 },
      uLowerAlignPrev: { value: new THREE.Vector4(0.5, 0.5, 1.0, 0.085) },
      uSpliceParamsPrev: { value: new THREE.Vector4(0.54, 0.05, 0.0, 0.57) },
      uSpliceTrapezoidPrev: { value: new THREE.Vector4(0.0, 0.0, 0.085, 1.0) },
      uHasShoesLayer: { value: 0.0 },
      uShoesAlign: { value: new THREE.Vector4(0.5, 0.5, 0.148, 0.0) },
      uShoesScaleX: { value: 1.0 },
      uHasShoesLayerPrev: { value: 0.0 },
      uShoesAlignPrev: { value: new THREE.Vector4(0.5, 0.5, 0.148, 0.0) },
      uShoesScaleXPrev: { value: 1.0 },
      uShoesAreLight: { value: 0.0 },
      uHasSceneCurr: { value: 0.0 },
      uHasScenePrev: { value: 0.0 },
      uSceneMix: { value: 1.0 },
      uSceneAmbient: { value: new THREE.Vector3(0.95, 0.91, 0.85) },
      uSceneFloorBounce: { value: new THREE.Vector3(0.92, 0.88, 0.81) },
      uSceneMetrics: { value: new THREE.Vector4(0.0, 0.92, 0.145, 0.0) },
      uHasAngles: { value: 0.0 },
      uHasSwatch: { value: 0.0 },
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
      uDressingSpring: { value: 1.0 },
      uDressingZone: { value: new THREE.Vector4(0.04, 0.94, -1.0, 0.009) },
      uDressingTint: { value: new THREE.Vector3(0.88, 0.80, 0.64) },
      uSplitMode: { value: 0.0 },
      uSplitX: { value: 0.5 },
      uHeightScale: { value: 1.0 },
      uShoulderScale: { value: 1.0 },
      uChestScale: { value: 1.0 },
      uWaistScale: { value: 1.0 },
      uHipScale: { value: 1.0 },
      uSleeveScale: { value: 1.0 },
      uTurnStability: { value: 0.0 },
      uWarpAlignWeight: { value: 0.0 },
      ...(() => {
        const p = packPoseKeypointsToVec4s(DEFAULT_POSE_KEYPOINTS);
        const mkVec4s = (prefix: string) => ({
          [`${prefix}0`]: { value: new THREE.Vector4(...p.b0) },
          [`${prefix}1`]: { value: new THREE.Vector4(...p.b1) },
          [`${prefix}2`]: { value: new THREE.Vector4(...p.b2) },
          [`${prefix}3`]: { value: new THREE.Vector4(...p.b3) },
          [`${prefix}4`]: { value: new THREE.Vector4(...p.b4) },
        });
        return {
          ...mkVec4s('uPoseCurr'),
          ...mkVec4s('uPoseAdj'),
          ...mkVec4s('uPoseFrom'),
        };
      })(),
      uSkinTone: { value: new THREE.Color('#E5C7B2').convertLinearToSRGB() },
      uHairColor: { value: new THREE.Color('#231F20').convertLinearToSRGB() },
      uTintZone: { value: 0.0 },
      uTintColor: { value: new THREE.Color('#5B252C') },
      uSourceColor: { value: new THREE.Color('#36383B') },
      uTintZone2: { value: 0.0 },
      uTintColor2: { value: new THREE.Color('#B8B2A6') },
      uSourceColor2: { value: new THREE.Color('#243146') },
      uOuterBottomY: { value: 0.455 },
      uBottomSleeveGuard: { value: 0.0 },
      uFabricSheen: { value: 0.35 },
      uFabricType: { value: 0.0 },
      uMetallicFactor: { value: 0.28 },
      uMatteRoughness: { value: 0.68 },
      uDrapeWeight: { value: 0.62 },
      uLoupe: { value: new THREE.Vector3(0.5, 0.5, 0.0) },
      uFilmActive: { value: 0.0 },
      uFilmParams: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFilmTone: { value: new THREE.Vector4(1, 1, 0, 0) },
      uFilmShadowTint: { value: new THREE.Vector3(0, 0, 0) },
      uFilmHighlightTint: { value: new THREE.Vector3(0, 0, 0) },
      uTexHeadRef: { value: placeholderTex },
      uHeadLockWeight: { value: 0.0 },
      uHeadRefAnchor: {
        value: new THREE.Vector4(
          DEFAULT_HEAD_ANCHOR.centerX,
          DEFAULT_HEAD_ANCHOR.faceCenterY,
          DEFAULT_HEAD_ANCHOR.headHeight,
          DEFAULT_HEAD_ANCHOR.crownY,
        ),
      },
      uHeadRefSkin: {
        value: new THREE.Vector3(
          DEFAULT_HEAD_ANCHOR.skinRgb[0],
          DEFAULT_HEAD_ANCHOR.skinRgb[1],
          DEFAULT_HEAD_ANCHOR.skinRgb[2],
        ),
      },
      uHeadCurrAnchor: {
        value: new THREE.Vector4(
          DEFAULT_HEAD_ANCHOR.centerX,
          DEFAULT_HEAD_ANCHOR.faceCenterY,
          DEFAULT_HEAD_ANCHOR.headHeight,
          DEFAULT_HEAD_ANCHOR.crownY,
        ),
      },
      uHeadCurrSkin: {
        value: new THREE.Vector3(
          DEFAULT_HEAD_ANCHOR.skinRgb[0],
          DEFAULT_HEAD_ANCHOR.skinRgb[1],
          DEFAULT_HEAD_ANCHOR.skinRgb[2],
        ),
      },
      uHeadPrevAnchor: {
        value: new THREE.Vector4(
          DEFAULT_HEAD_ANCHOR.centerX,
          DEFAULT_HEAD_ANCHOR.faceCenterY,
          DEFAULT_HEAD_ANCHOR.headHeight,
          DEFAULT_HEAD_ANCHOR.crownY,
        ),
      },
      uHeadPrevSkin: {
        value: new THREE.Vector3(
          DEFAULT_HEAD_ANCHOR.skinRgb[0],
          DEFAULT_HEAD_ANCHOR.skinRgb[1],
          DEFAULT_HEAD_ANCHOR.skinRgb[2],
        ),
      },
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
      try {
        renderer.compile(scene, camera);
        const glCtx = renderer.getContext();
        const prog = renderer.info.programs?.[0] as
          | { diagnostics?: { runnable?: boolean } }
          | undefined;
        if (glCtx.isContextLost() || prog?.diagnostics?.runnable === false) {
          setWebglFallback(true);
        }
      } catch {
        setWebglFallback(true);
      }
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

        const loop360 = is360LoopRef.current;

        if (autoTurnRef.current && !dragStateRef.current.active && !pinchStateRef.current.active) {
          autoTurnTimeRef.current += dt;
          targetViewRef.current = {
            ...targetViewRef.current,
            yaw: computeAutoTurnYaw(autoTurnTimeRef.current, loop360),
          };
          needsMore = true;
          syncHudThrottled(false);
        }

        if (momentumActiveRef.current && !dragStateRef.current.active && !pinchStateRef.current.active) {
          const res = stepMomentum(targetViewRef.current, velocityRef.current, dt, loop360);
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
              loop360,
            );
            if (settledYaw !== targetViewRef.current.yaw) {
              targetViewRef.current = { ...targetViewRef.current, yaw: settledYaw };
              needsMore = true;
            }
            syncHudThrottled(true);
          }
        }

        // Responsive critically-damped spring interpolation (shortest-arc periodic wrap for 360° looks)
        const alpha = isSoftwareGl ? 0.72 : 1 - Math.exp(-15.0 * dt);
        const cur = currentViewRef.current;
        const tgt = targetViewRef.current;
        const prevYaw = cur.yaw;

        const yawDiff = shortestYawDelta(cur.yaw, tgt.yaw, loop360);
        if (Math.abs(yawDiff) > 0.0018) {
          const rawNextYaw = cur.yaw + yawDiff * alpha;
          cur.yaw = loop360 ? wrapYaw360(rawNextYaw) : rawNextYaw;
          needsMore = true;
        } else {
          cur.yaw = loop360 ? wrapYaw360(tgt.yaw) : tgt.yaw;
        }

        const dampProp = (key: Exclude<keyof MirrorViewState, 'yaw'>) => {
          const next = cur[key] + (tgt[key] - cur[key]) * alpha;
          cur[key] = next;
          if (Math.abs(tgt[key] - next) > 0.0018) {
            needsMore = true;
          } else {
            cur[key] = tgt[key];
          }
        };

        dampProp('pitch');
        dampProp('panX');
        dampProp('panY');
        dampProp('zoom');
        dampProp('lightX');
        dampProp('lightY');

        // Smooth angular speed; snaps cleanly to 0 as soon as spring converges -> ZERO ghosting!
        const yawRemaining = Math.abs(shortestYawDelta(cur.yaw, tgt.yaw, loop360));
        const instAngularSpeed = Math.abs(shortestYawDelta(prevYaw, cur.yaw, loop360)) / dt;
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
          loop360,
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
              activePoseFromRef.current = prevFrame.poseKeypoints;
              angleFadeRef.current = isSoftwareGl ? 1.0 : 0.0;
            }
          }
          lastPrimaryIdxRef.current = activePrimaryIdx;

          uniforms.uTexCurr.value = nextPrimary.tex;
          uniforms.uMaskCurr.value = nextPrimary.maskTex ?? emptyMaskTex;
          uniforms.uTexAdj.value = nextAdj.tex;
          uniforms.uUseNativeAlpha.value = nextPrimary.hasNativeAlpha ? 1.0 : 0.0;
          targetPoseCurrRef.current = nextPrimary.poseKeypoints;
          activePoseAdjRef.current = nextAdj.poseKeypoints;
          (uniforms.uHeadCurrAnchor.value as THREE.Vector4).set(
            nextPrimary.headAnchor.centerX,
            nextPrimary.headAnchor.faceCenterY,
            nextPrimary.headAnchor.headHeight,
            nextPrimary.headAnchor.crownY,
          );
          (uniforms.uHeadCurrSkin.value as THREE.Vector3).set(
            nextPrimary.headAnchor.skinRgb[0],
            nextPrimary.headAnchor.skinRgb[1],
            nextPrimary.headAnchor.skinRgb[2],
          );
        }

        // Critically-damped temporal smoothing for active pose keypoints (eliminates anchor pops)
        const prevPose = smoothedPoseCurrRef.current;
        const nextSmoothPose = smoothPoseKeypoints(
          prevPose,
          targetPoseCurrRef.current,
          dt,
          isSoftwareGl,
        );
        smoothedPoseCurrRef.current = nextSmoothPose;
        if (
          Math.abs(nextSmoothPose.waist.centerX - targetPoseCurrRef.current.waist.centerX) > 0.0015 ||
          Math.abs(nextSmoothPose.shoulder.halfWidth - targetPoseCurrRef.current.shoulder.halfWidth) > 0.0015
        ) {
          needsMore = true;
        }
        const uploadPackedPose = (prefix: string, kp: PoseKeypoints) => {
          const packed = packPoseKeypointsToVec4s(kp);
          (uniforms[`${prefix}0`].value as THREE.Vector4).set(...packed.b0);
          (uniforms[`${prefix}1`].value as THREE.Vector4).set(...packed.b1);
          (uniforms[`${prefix}2`].value as THREE.Vector4).set(...packed.b2);
          (uniforms[`${prefix}3`].value as THREE.Vector4).set(...packed.b3);
          (uniforms[`${prefix}4`].value as THREE.Vector4).set(...packed.b4);
        };
        uploadPackedPose('uPoseCurr', nextSmoothPose);
        uploadPackedPose('uPoseAdj', activePoseAdjRef.current);
        uploadPackedPose('uPoseFrom', activePoseFromRef.current);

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

        // Wide-angle turn boundary stabilization: softly compresses extreme foreshortening
        // and drives edge-only anti-jitter filtering + keypoint correspondence warp
        const turnStab = computeTurnStabilization(
          effectiveLocalYaw,
          angularSpeedRef.current,
          activeHandoffMix,
          angleFadeRef.current,
          4.3,
        );

        // Plane 0 (Foreground Subject): stabilized projective yaw during real multi-angle turns
        const fgYawRad = turnStab.dampedLocalYaw * 0.24 + hx * 0.018;
        const fgPitchRad = cur.pitch * 0.038 + hy * 0.012;
        fgPerspMat.fromArray(
          computePerspectiveHomography3x3(
            fgYawRad,
            fgPitchRad,
            turnStab.effectiveFocal,
            -hx * 0.0028,
            -hy * 0.0018,
          ),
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
        uniforms.uLocalYaw.value = turnStab.dampedLocalYaw;
        uniforms.uTurnStability.value = hasRealMultiAngles ? turnStab.edgeStabilizeStrength : 0.0;
        uniforms.uWarpAlignWeight.value = hasRealMultiAngles ? turnStab.warpAlignmentStrength : 0.0;
        uniforms.uHandoffMix.value = activeHandoffMix;
        uniforms.uHandoffDir.value = sample.handoffDir;
        uniforms.uAngularVel.value = angularSpeedRef.current;
        uniforms.uPitch.value = cur.pitch;
        (uniforms.uPan.value as THREE.Vector2).set(cur.panX, cur.panY);
        uniforms.uZoom.value = cur.zoom;
        (uniforms.uLightPos.value as THREE.Vector2).set(cur.lightX, cur.lightY);
        uniforms.uHeadLockWeight.value =
          headLockEnabledRef.current &&
          headRefReadyRef.current &&
          !isStudioPlateActiveRef.current
            ? computeHeadLockYawWeight(hasRealMultiAngles ? cur.yaw : 0, activeHandoffMix)
            : 0.0;

        if (scanAnimRef.current.active) {
          if (isSoftwareGl) {
            scanAnimRef.current.progress = 1.0;
            scanAnimRef.current.spring.value = 1.0;
            scanAnimRef.current.spring.velocity = 0;
            scanAnimRef.current.active = false;
          } else {
            const settled = stepSpringInPlace(
              scanAnimRef.current.spring,
              1.0,
              scanAnimRef.current.springConfig,
              dt,
            );
            // Monotonic veil progress clamped to [0, 1] while spring displacement preserves gentle settle overshoot
            scanAnimRef.current.progress = Math.max(
              scanAnimRef.current.progress,
              Math.min(1.0, Math.max(0.0, scanAnimRef.current.spring.value)),
            );
            if (settled) {
              scanAnimRef.current.progress = 1.0;
              scanAnimRef.current.active = false;
            } else {
              needsMore = true;
            }
          }
          uniforms.uScanProgress.value = scanAnimRef.current.progress;
          uniforms.uDressingSpring.value = scanAnimRef.current.spring.value;
        }

        if (sceneMixRef.current < 1.0) {
          sceneMixRef.current = isSoftwareGl
            ? 1.0
            : Math.min(1.0, sceneMixRef.current + dt * 4.4);
          uniforms.uSceneMix.value = sceneMixRef.current;
          if (sceneMixRef.current < 1.0) {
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

    // Immediately load canonical frontal studio identity for zero-cost Identity Head-Lock Fusion
    loadMirrorAsset(CANONICAL_HEAD_LOCK_IMAGE_URL, (refAsset) => {
      if (unmounted) return;
      uniforms.uTexHeadRef.value = refAsset.tex;
      (uniforms.uHeadRefAnchor.value as THREE.Vector4).set(
        refAsset.headAnchor.centerX,
        refAsset.headAnchor.faceCenterY,
        refAsset.headAnchor.headHeight,
        refAsset.headAnchor.crownY,
      );
      (uniforms.uHeadRefSkin.value as THREE.Vector3).set(
        refAsset.headAnchor.skinRgb[0],
        refAsset.headAnchor.skinRgb[1],
        refAsset.headAnchor.skinRgb[2],
      );
      headRefReadyRef.current = true;
      requestRender();
    });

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
      headRefReadyRef.current = false;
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
      for (const tex of sceneTexCacheRef.current.values()) {
        tex.dispose();
      }
      sceneTexCacheRef.current.clear();
      pendingLoadsRef.current.clear();
      placeholderTex.dispose();
      emptyMaskTex.dispose();
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    };
  }, []);

  // 2. Sync Front + Multi-Angle Turntable Assets + Chromatic Fabric Transfer + Pinned A/B Baseline
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;

    let cancelled = false;
    const nextUrl = activePrimaryUrl;
    const nextCompositeKey = activeCompositeKey;
    const prevLookMeta = currentLookMetaRef.current;
    const hasPreviousLook = currentCompositeKeyRef.current.length > 0;
    const isNewPrimary = currentUrlRef.current.length > 0 && nextUrl !== currentUrlRef.current;
    const isNewComposite = hasPreviousLook && nextCompositeKey !== currentCompositeKeyRef.current;

    if (isNewPrimary || activeTurntableUrls.length <= 1) {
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

    // Snapshot the ENTIRE active multi-layer composite (upper + lower + shoes) into Baseline A
    // BEFORE mutating current layer uniforms, whenever ANY layer changes (and A is not locked).
    let capturedPrevSnapshot = false;
    const snapshotCurrentCompositeToPrev = (u: Record<string, THREE.IUniform>) => {
      if (capturedPrevSnapshot || !isNewComposite || baselinePinnedRef.current) return;
      capturedPrevSnapshot = true;
      u.uTexPrev.value = u.uTexCurr.value;
      u.uUseNativeAlphaPrev.value = u.uUseNativeAlpha.value;
      (u.uHeadPrevAnchor.value as THREE.Vector4).copy(
        u.uHeadCurrAnchor.value as THREE.Vector4,
      );
      (u.uHeadPrevSkin.value as THREE.Vector3).copy(
        u.uHeadCurrSkin.value as THREE.Vector3,
      );
      u.uTexInnerTopPrev.value = u.uTexInnerTop.value;
      u.uHasInnerTopPrev.value = u.uHasInnerTop.value;
      (u.uInnerTopAlignPrev.value as THREE.Vector4).copy(u.uInnerTopAlign.value as THREE.Vector4);
      (u.uInnerTopBoundsPrev.value as THREE.Vector4).copy(u.uInnerTopBounds.value as THREE.Vector4);
      (u.uInnerBaseTopColPrev.value as THREE.Color).copy(u.uInnerBaseTopCol.value as THREE.Color);
      (u.uInnerBaseOuterColPrev.value as THREE.Color).copy(u.uInnerBaseOuterCol.value as THREE.Color);
      u.uTexLowerPrev.value = u.uTexLower.value;
      u.uHasLowerLayerPrev.value = u.uHasLowerLayer.value;
      (u.uLowerAlignPrev.value as THREE.Vector4).copy(u.uLowerAlign.value as THREE.Vector4);
      (u.uSpliceParamsPrev.value as THREE.Vector4).copy(u.uSpliceParams.value as THREE.Vector4);
      (u.uSpliceTrapezoidPrev.value as THREE.Vector4).copy(u.uSpliceTrapezoid.value as THREE.Vector4);
      u.uTexShoesPrev.value = u.uTexShoes.value;
      u.uHasShoesLayerPrev.value = u.uHasShoesLayer.value;
      (u.uShoesAlignPrev.value as THREE.Vector4).copy(u.uShoesAlign.value as THREE.Vector4);
      u.uShoesScaleXPrev.value = u.uShoesScaleX.value;
      setBaselineA({ ...prevLookMeta });
    };

    const triggerCrossfadeVeil = (u: Record<string, THREE.IUniform>) => {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const ev = dressingEventRef.current;
      const s = ev?.shader ?? {
        zoneMinY: 0.04,
        zoneMaxY: 0.94,
        direction: -1,
        settleAmp: 0.009,
        durationSec: 0.42,
        accentRgb: [0.88, 0.80, 0.64] as [number, number, number],
      };
      (u.uDressingZone.value as THREE.Vector4).set(
        s.zoneMinY,
        s.zoneMaxY,
        s.direction,
        s.settleAmp,
      );
      (u.uDressingTint.value as THREE.Vector3).set(
        s.accentRgb[0],
        s.accentRgb[1],
        s.accentRgb[2],
      );
      const springCfg = resolveDressingSpringConfig(ev?.kind, ev?.category);
      if (isSoftwareGlRef.current || reducedMotion) {
        scanAnimRef.current = {
          active: false,
          progress: 1.0,
          spring: createSpringState(1.0, 0),
          springConfig: springCfg,
        };
        u.uScanProgress.value = 1.0;
        u.uDressingSpring.value = 1.0;
      } else {
        scanAnimRef.current = {
          active: true,
          progress: 0.0,
          spring: createSpringState(0.0, 0.35),
          springConfig: springCfg,
        };
        u.uScanProgress.value = 0.0;
        u.uDressingSpring.value = 0.0;
      }
    };

    // Snapshot immediately before updating lower/shoes when only lower/shoes changed on the same primary look
    if (isNewComposite) {
      snapshotCurrentCompositeToPrev(uniforms);
    }

    const syncInnerTopUniforms = (
      u: Record<string, THREE.IUniform>,
      upperAsset: CachedMirrorAsset,
      topLoaded: CachedMirrorAsset,
    ) => {
      const upperCx = upperAsset.headAnchor.centerX;
      const donorCx = topLoaded.headAnchor.centerX;
      const topY = Math.min(0.778, upperAsset.headAnchor.chinY - 0.004);
      const donorYOffset = Math.max(
        -0.025,
        Math.min(0.025, topLoaded.headAnchor.chinY - upperAsset.headAnchor.chinY),
      );
      u.uTexInnerTop.value = topLoaded.tex;
      (u.uInnerTopAlign.value as THREE.Vector4).set(
        upperCx,
        donorCx,
        resolvedLook.topSpliceBottomY,
        donorYOffset,
      );
      (u.uInnerTopBounds.value as THREE.Vector4).set(
        resolvedLook.topSpliceBottomY,
        topY,
        resolvedLook.topSpliceTopHalfW,
        resolvedLook.topSpliceBotHalfW,
      );
      (u.uInnerBaseTopCol.value as THREE.Color)
        .set(resolvedLook.topBaseColor ?? '#EEECE7')
        .convertLinearToSRGB();
      (u.uInnerBaseOuterCol.value as THREE.Color)
        .set(resolvedLook.topBaseOuterColor ?? '#36383B')
        .convertLinearToSRGB();
      u.uHasInnerTop.value = 1.0;
    };

    const syncLowerUniforms = (
      u: Record<string, THREE.IUniform>,
      upperPose: PoseKeypoints,
      lowerPose: PoseKeypoints,
    ) => {
      const upperWaistY = resolvedLook.lowerUpperWaistY;
      const yOffBase = Math.max(-0.032, Math.min(0.032, lowerPose.soleY - upperPose.soleY));
      const isDressLower = Boolean(resolvedLook.lowerAsset?.dressId);
      const targetTopLowerY = isDressLower
        ? upperWaistY + yOffBase
        : Math.min(resolvedLook.lowerDonorClearY, upperWaistY + yOffBase);
      const lowerYScale = Math.max(
        0.84,
        Math.min(1.06, (targetTopLowerY - lowerPose.soleY) / Math.max(0.25, upperWaistY - upperPose.soleY)),
      );
      (u.uLowerAlign.value as THREE.Vector4).set(
        upperPose.waist.centerX,
        lowerPose.waist.centerX,
        1.0,
        upperPose.soleY,
      );
      (u.uSpliceParams.value as THREE.Vector4).set(
        resolvedLook.lowerSpliceY,
        resolvedLook.lowerSleeveDrop,
        resolvedLook.lowerOpenTopWidth,
        upperWaistY,
      );
      (u.uSpliceTrapezoid.value as THREE.Vector4).set(
        resolvedLook.lowerCenterOpenWidth,
        resolvedLook.lowerOpenBiasX,
        lowerPose.soleY,
        lowerYScale,
      );
    };

    const syncShoesUniforms = (
      u: Record<string, THREE.IUniform>,
      shoesLoaded: CachedMirrorAsset,
      upperPose: PoseKeypoints,
      lowerPose: PoseKeypoints | null,
    ) => {
      const refPose = lowerPose ?? upperPose;
      const shoesPose = shoesLoaded.poseKeypoints;
      // Lower layer maps upperPose.soleY -> lowerPose.soleY, so floor contact sits at upperPose.soleY!
      const floorSoleY = lowerPose ? upperPose.soleY : refPose.soleY;
      const yOff = Math.max(-0.028, Math.min(0.028, shoesPose.soleY - floorSoleY));
      const footScaleX = Math.max(
        0.84,
        Math.min(1.18, shoesPose.foot.halfWidth / Math.max(0.045, refPose.foot.halfWidth)),
      );
      u.uTexShoes.value = shoesLoaded.tex;
      (u.uShoesAlign.value as THREE.Vector4).set(
        lowerPose ? upperPose.waist.centerX : refPose.foot.centerX,
        shoesPose.foot.centerX,
        resolvedLook.shoesSpliceY,
        yOff,
      );
      u.uShoesScaleX.value = footScaleX;
      u.uHasShoesLayer.value = 1.0;
    };

    loadMirrorAsset(nextUrl, (asset) => {
      if (cancelled) return;
      const u = uniformsRef.current;
      if (!u) return;

      if (isNewComposite) {
        snapshotCurrentCompositeToPrev(u);
      }

      u.uTexCurr.value = asset.tex;
      if (asset.maskTex) u.uMaskCurr.value = asset.maskTex;
      u.uTexAdj.value = asset.tex;
      u.uTexFadeFrom.value = asset.tex;
      u.uUseNativeAlpha.value = asset.hasNativeAlpha ? 1.0 : 0.0;
      (u.uHeadCurrAnchor.value as THREE.Vector4).set(
        asset.headAnchor.centerX,
        asset.headAnchor.faceCenterY,
        asset.headAnchor.headHeight,
        asset.headAnchor.crownY,
      );
      (u.uHeadCurrSkin.value as THREE.Vector3).set(
        asset.headAnchor.skinRgb[0],
        asset.headAnchor.skinRgb[1],
        asset.headAnchor.skinRgb[2],
      );

      if (!hasPreviousLook) {
        u.uTexPrev.value = asset.tex;
        u.uUseNativeAlphaPrev.value = asset.hasNativeAlpha ? 1.0 : 0.0;
        (u.uHeadPrevAnchor.value as THREE.Vector4).copy(
          u.uHeadCurrAnchor.value as THREE.Vector4,
        );
        (u.uHeadPrevSkin.value as THREE.Vector3).copy(
          u.uHeadCurrSkin.value as THREE.Vector3,
        );
        u.uHasInnerTopPrev.value = 0.0;
        u.uHasLowerLayerPrev.value = 0.0;
        u.uHasShoesLayerPrev.value = 0.0;
        setBaselineA({
          compositeKey: nextCompositeKey,
          url: nextUrl,
          label: currentLookLabel,
          paletteHexes: currentPaletteHexes,
        });
      }

      targetPoseCurrRef.current = asset.poseKeypoints;
      smoothedPoseCurrRef.current = smoothPoseKeypoints(
        smoothedPoseCurrRef.current,
        asset.poseKeypoints,
        0,
        true,
      );
      activePoseAdjRef.current = asset.poseKeypoints;
      activePoseFromRef.current = asset.poseKeypoints;
      currentUrlRef.current = nextUrl;
      currentCompositeKeyRef.current = nextCompositeKey;
      currentLookMetaRef.current = {
        compositeKey: nextCompositeKey,
        url: nextUrl,
        label: currentLookLabel,
        paletteHexes: currentPaletteHexes,
      };

      if (isNewComposite) {
        triggerCrossfadeVeil(u);
      }

      if (activeTurntableUrls.length <= 1) {
        turntableFramesRef.current = [];
        u.uHasAngles.value = 0.0;
      }

      // Keep inner-top, lower-layer & shoes splice alignments synced with updated upper pose keypoints
      const cachedTop = activeTopUrl ? assetCacheRef.current.get(activeTopUrl) : null;
      if (cachedTop) {
        syncInnerTopUniforms(u, asset, cachedTop);
      }
      const cachedLower = activeLowerUrl ? assetCacheRef.current.get(activeLowerUrl) : null;
      if (cachedLower) {
        syncLowerUniforms(u, asset.poseKeypoints, cachedLower.poseKeypoints);
      }
      const cachedShoes = activeShoesUrl ? assetCacheRef.current.get(activeShoesUrl) : null;
      if (cachedShoes) {
        syncShoesUniforms(u, cachedShoes, asset.poseKeypoints, cachedLower?.poseKeypoints ?? null);
      }
      requestRenderRef.current();
    });

    // Load & align independent Real-Photo Inner-Top cutout layer inside outerwear chest V-opening
    const topWasCached = activeTopUrl ? assetCacheRef.current.has(activeTopUrl) : true;
    if (activeTopUrl) {
      loadMirrorAsset(activeTopUrl, (topLoaded) => {
        if (cancelled) return;
        const u = uniformsRef.current;
        if (!u) return;
        const cachedUpper = assetCacheRef.current.get(nextUrl);
        if (cachedUpper) {
          syncInnerTopUniforms(u, cachedUpper, topLoaded);
        } else {
          u.uTexInnerTop.value = topLoaded.tex;
          (u.uInnerTopAlign.value as THREE.Vector4).set(
            0.5,
            topLoaded.headAnchor.centerX,
            resolvedLook.topSpliceBottomY,
            0.0,
          );
          (u.uInnerTopBounds.value as THREE.Vector4).set(
            resolvedLook.topSpliceBottomY,
            0.772,
            resolvedLook.topSpliceTopHalfW,
            resolvedLook.topSpliceBotHalfW,
          );
          (u.uInnerBaseTopCol.value as THREE.Color)
            .set(resolvedLook.topBaseColor ?? '#EEECE7')
            .convertLinearToSRGB();
          (u.uInnerBaseOuterCol.value as THREE.Color)
            .set(resolvedLook.topBaseOuterColor ?? '#36383B')
            .convertLinearToSRGB();
          u.uHasInnerTop.value = 1.0;
        }
        if (isNewComposite && !topWasCached) {
          triggerCrossfadeVeil(u);
        }
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasInnerTop.value = 0.0;
    }

    // Load & align independent Lower-Body cutout layer when mixing separates or outerwear+dress
    const lowerWasCached = activeLowerUrl ? assetCacheRef.current.has(activeLowerUrl) : true;
    if (activeLowerUrl) {
      (uniforms.uSpliceParams.value as THREE.Vector4).set(
        resolvedLook.lowerSpliceY,
        resolvedLook.lowerSleeveDrop,
        resolvedLook.lowerOpenTopWidth,
        resolvedLook.lowerUpperWaistY,
      );
      (uniforms.uSpliceTrapezoid.value as THREE.Vector4).set(
        resolvedLook.lowerCenterOpenWidth,
        resolvedLook.lowerOpenBiasX,
        targetPoseCurrRef.current.soleY,
        1.0,
      );
      loadMirrorAsset(activeLowerUrl, (lowerLoaded) => {
        if (cancelled) return;
        const u = uniformsRef.current;
        if (!u) return;
        u.uTexLower.value = lowerLoaded.tex;
        const upperPose =
          assetCacheRef.current.get(nextUrl)?.poseKeypoints ?? targetPoseCurrRef.current;
        const lowerPose = lowerLoaded.poseKeypoints;
        syncLowerUniforms(u, upperPose, lowerPose);
        u.uHasLowerLayer.value = 1.0;
        const cachedShoes = activeShoesUrl ? assetCacheRef.current.get(activeShoesUrl) : null;
        if (cachedShoes) {
          syncShoesUniforms(u, cachedShoes, upperPose, lowerPose);
        }
        if (isNewComposite && !lowerWasCached) {
          triggerCrossfadeVeil(u);
        }
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasLowerLayer.value = 0.0;
    }

    // Load & align independent 3rd-Layer Real-Photo Shoes cutout strictly below ankle/cuff seam
    const shoesWasCached = activeShoesUrl ? assetCacheRef.current.has(activeShoesUrl) : true;
    if (activeShoesUrl) {
      loadMirrorAsset(activeShoesUrl, (shoesLoaded) => {
        if (cancelled) return;
        const u = uniformsRef.current;
        if (!u) return;
        const upperPose =
          assetCacheRef.current.get(nextUrl)?.poseKeypoints ?? targetPoseCurrRef.current;
        const lowerPose = activeLowerUrl
          ? (assetCacheRef.current.get(activeLowerUrl)?.poseKeypoints ?? null)
          : null;
        syncShoesUniforms(u, shoesLoaded, upperPose, lowerPose);
        if (isNewComposite && !shoesWasCached) {
          triggerCrossfadeVeil(u);
        }
        requestRenderRef.current();
      });
    } else {
      uniforms.uHasShoesLayer.value = 0.0;
    }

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
        if (isNewPrimary) {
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

    // Single source of truth for outerwear hem boundary directly from wardrobeLogic
    const outerId = resolvedLook.asset.outerwearId;
    uniforms.uOuterBottomY.value = resolvedLook.lowerSpliceY;

    // Guard against bottom color tint bleeding onto matching-suit blazers/sleeves
    // (e.g. mocha suit blazer + indigo denim trousers, or ivory linen suit).
    const outerSrcHex = resolvedLook.asset.sourceColors.outerwear;
    const bottomSrcHex = (resolvedLook.lowerAsset ?? resolvedLook.asset).sourceColors.bottom;
    const isOuterUntinted =
      Boolean(outerId) &&
      resolvedLook.tintZone !== 'outerwear' &&
      resolvedLook.secondaryTintZone !== 'outerwear';
    const isBottomTinted =
      resolvedLook.tintZone === 'bottom' || resolvedLook.secondaryTintZone === 'bottom';
    let sameColorSuitGuard = 0.0;
    if (!resolvedLook.lowerAsset && isOuterUntinted && isBottomTinted && outerSrcHex && bottomSrcHex) {
      const cOuter = new THREE.Color(outerSrcHex);
      const cBot = new THREE.Color(bottomSrcHex);
      const rgbDist = Math.hypot(
        cOuter.r - cBot.r,
        cOuter.g - cBot.g,
        cOuter.b - cBot.b,
      );
      if (rgbDist < 0.28) {
        sameColorSuitGuard = 1.0;
      }
    }
    uniforms.uBottomSleeveGuard.value = sameColorSuitGuard;

    // Detect whether active footwear is light-colored (e.g. ivory sneakers) so residual beige plinth cleanup never touches white shoes
    const wornShoes = wornList.find((g) => g.category === 'shoes');
    let shoesAreLight = 0.0;
    if (wornShoes) {
      const sc = new THREE.Color(wornShoes.primaryColor);
      const shoeLum = sc.r * 0.299 + sc.g * 0.587 + sc.b * 0.114;
      if (shoeLum > 0.58) shoesAreLight = 1.0;
    } else if (resolvedLook.asset.id === 'cardigan-denim') {
      shoesAreLight = 1.0;
    }
    uniforms.uShoesAreLight.value = shoesAreLight;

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
        /织金|提花|盘扣|丝绒|天鹅绒|双排扣|皮衣|漆皮|机车|宋锦|金扣|粗花呢|鎏金|织锦|竹影|珍珠|香云纱|苏绣|褙子|旗装|祥云/.test(
          g.name,
        ) ||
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

    requestRenderRef.current();
    return () => {
      cancelled = true;
    };
  }, [
    resolvedLook,
    activePrimaryUrl,
    activeTopUrl,
    activeLowerUrl,
    activeShoesUrl,
    activeCompositeKey,
    activeTurntableUrls,
    wornList,
    currentLookLabel,
    currentPaletteHexes,
  ]);

  // 3. Sync Body Calibration Sliders, Skin/Hair Tone, Lighting Mood & Split Divider
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;

    const scales = computeBodyRigScales(profile);
    uniforms.uHeightScale.value = scales.heightScale;
    uniforms.uShoulderScale.value = scales.shoulderScale;
    uniforms.uChestScale.value = scales.chestScale;
    uniforms.uWaistScale.value = scales.waistScale;
    uniforms.uHipScale.value = scales.hipScale;
    uniforms.uSleeveScale.value = scales.sleeveScale;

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
    profile.chestCm,
    profile.waistCm,
    profile.hipCm,
    profile.sleeveCm,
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
  }, [
    profile.heightCm,
    profile.shoulderCm,
    profile.chestCm,
    profile.waistCm,
    profile.hipCm,
    profile.sleeveCm,
  ]);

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

  // 4.5 Sync Real-Time Analog Film Look Uniforms
  useEffect(() => {
    const uniforms = uniformsRef.current;
    if (!uniforms) return;
    const active = isFilmLookActive(activeFilmLook);
    uniforms.uFilmActive.value = active ? 1.0 : 0.0;
    const resolved = resolveFilmUniformData(activeFilmLook);
    (uniforms.uFilmParams.value as THREE.Vector4).set(
      resolved.params[0],
      resolved.params[1],
      resolved.params[2],
      resolved.params[3],
    );
    (uniforms.uFilmTone.value as THREE.Vector4).set(
      resolved.tone[0],
      resolved.tone[1],
      resolved.tone[2],
      resolved.tone[3],
    );
    (uniforms.uFilmShadowTint.value as THREE.Vector3).set(
      resolved.shadowTint[0],
      resolved.shadowTint[1],
      resolved.shadowTint[2],
    );
    (uniforms.uFilmHighlightTint.value as THREE.Vector3).set(
      resolved.highlightTint[0],
      resolved.highlightTint[1],
      resolved.highlightTint[2],
    );
    requestRenderRef.current();
  }, [activeFilmLook]);

  // 4.6 Trigger re-render immediately when user toggles Identity Head-Lock or studio plate mode
  useEffect(() => {
    headLockEnabledRef.current = headLockEnabled;
    requestRenderRef.current();
  }, [headLockEnabled, isStudioPlateActive]);

  // 4.7 Load & Smoothly Crossfade Independent Architectural Studio Scene (100% invariant when changing garments!)
  useEffect(() => {
    const u = uniformsRef.current;
    if (!u) return;

    let cancelled = false;
    const spec = activeSceneSpec;
    const isInitialScene = lastSceneIdRef.current === null;
    const sceneChanged = !isInitialScene && lastSceneIdRef.current !== spec.id;

    (u.uSceneAmbient.value as THREE.Vector3).set(...spec.ambientRgb);
    (u.uSceneFloorBounce.value as THREE.Vector3).set(...spec.floorBounceRgb);
    (u.uSceneMetrics.value as THREE.Vector4).set(
      spec.sceneDarkness,
      spec.shadowStrength,
      spec.floorPivotY,
      0.0,
    );

    const applySceneTexture = (tex: THREE.Texture | null) => {
      if (cancelled) return;
      const uniforms = uniformsRef.current;
      if (!uniforms) return;

      if (sceneChanged) {
        uniforms.uTexScenePrev.value = uniforms.uTexSceneCurr.value;
        uniforms.uHasScenePrev.value = uniforms.uHasSceneCurr.value;
        sceneMixRef.current = isSoftwareGlRef.current ? 1.0 : 0.0;
        uniforms.uSceneMix.value = sceneMixRef.current;
      } else {
        sceneMixRef.current = 1.0;
        uniforms.uSceneMix.value = 1.0;
      }

      if (tex) {
        uniforms.uTexSceneCurr.value = tex;
        uniforms.uHasSceneCurr.value = 1.0;
        if (isInitialScene) {
          uniforms.uTexScenePrev.value = tex;
          uniforms.uHasScenePrev.value = 1.0;
        }
      } else {
        uniforms.uHasSceneCurr.value = 0.0;
        if (isInitialScene) {
          uniforms.uHasScenePrev.value = 0.0;
        }
      }
      lastSceneIdRef.current = spec.id;
      requestRenderRef.current();
    };

    if (spec.imageUrl) {
      loadSceneTexture(spec.imageUrl, (loadedTex) => applySceneTexture(loadedTex));
    } else {
      applySceneTexture(null);
    }

    // Lazily pre-warm the remaining architectural scene plates for instant 0ms switching
    const prewarmTimer = window.setTimeout(() => {
      for (const sid of STUDIO_SCENE_ORDER) {
        const url = STUDIO_SCENES[sid].imageUrl;
        const resolved = resolveStudioSceneImageUrl(url);
        if (url && resolved && !sceneTexCacheRef.current.has(resolved)) {
          loadSceneTexture(url);
        }
      }
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(prewarmTimer);
    };
  }, [activeSceneSpec]);

  // Trigger brief editorial dressing whisper & affected callout pulse on wear / remove / swap
  useEffect(() => {
    if (!dressingEvent) return;
    setActiveWhisper(dressingEvent);
    if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
    whisperTimerRef.current = window.setTimeout(() => {
      setActiveWhisper((curr) => (curr?.id === dressingEvent.id ? null : curr));
    }, 1550);

    if (dressingEvent.category) {
      setPulsingCalloutCat(dressingEvent.category);
      if (calloutPulseTimerRef.current) window.clearTimeout(calloutPulseTimerRef.current);
      calloutPulseTimerRef.current = window.setTimeout(() => {
        setPulsingCalloutCat(null);
      }, 650);
    }

    return () => {
      if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
      if (calloutPulseTimerRef.current) window.clearTimeout(calloutPulseTimerRef.current);
    };
  }, [dressingEvent]);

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

      if (e.key === 'Escape') {
        setActiveCalloutCat(null);
        setFilmPanelOpen(false);
        setScenePanelOpen(false);
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (turntableFramesRef.current.length <= 1) return;
        autoTurnRef.current = false;
        setAutoTurn(false);
        presetJumpTargetIdxRef.current = null;
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        const step = is360LoopRef.current ? 0.4 : 0.25;
        const nextYaw = is360LoopRef.current
          ? wrapYaw360(targetViewRef.current.yaw - step)
          : Math.max(-1, targetViewRef.current.yaw - step);
        targetViewRef.current = {
          ...targetViewRef.current,
          yaw: nextYaw,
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
        const step = is360LoopRef.current ? 0.4 : 0.25;
        const nextYaw = is360LoopRef.current
          ? wrapYaw360(targetViewRef.current.yaw + step)
          : Math.min(1, targetViewRef.current.yaw + step);
        targetViewRef.current = {
          ...targetViewRef.current,
          yaw: nextYaw,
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
      } else if (e.key === ' ') {
        if (turntableFramesRef.current.length <= 1) return;
        e.preventDefault();
        const next = !autoTurnRef.current;
        autoTurnRef.current = next;
        setAutoTurn(next);
        presetJumpTargetIdxRef.current = null;
        momentumActiveRef.current = false;
        velocityRef.current = { yaw: 0, panX: 0, panY: 0 };
        if (next) {
          if (is360LoopRef.current) {
            autoTurnTimeRef.current = targetViewRef.current.yaw / 0.22;
          } else {
            const clamped = Math.max(-1, Math.min(1, targetViewRef.current.yaw / 0.96));
            autoTurnTimeRef.current = Math.asin(clamped) / 0.62;
          }
          requestRenderRef.current();
        } else {
          syncHudThrottled(true);
        }
      } else if (e.key === 'l' || e.key === 'L') {
        setLoupeEnabled((prev) => {
          const next = !prev;
          setLoupePos((pos) => ({
            x: pos.visible ? pos.x : 0.5,
            y: pos.visible ? pos.y : 0.46,
            visible: next,
          }));
          return next;
        });
      } else if (e.key === '+' || e.key === '=') {
        targetViewRef.current = applyWheelZoom(targetViewRef.current, -140);
        requestRenderRef.current();
        syncHudThrottled(true);
      } else if (e.key === '-' || e.key === '_') {
        targetViewRef.current = applyWheelZoom(targetViewRef.current, 140);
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
      if (is360Loop) {
        autoTurnTimeRef.current = targetViewRef.current.yaw / 0.22;
      } else {
        const clamped = Math.max(-1, Math.min(1, targetViewRef.current.yaw / 0.96));
        autoTurnTimeRef.current = Math.asin(clamped) / 0.62;
      }
      requestRenderRef.current();
    } else {
      syncHudThrottled(true);
    }
  };

  const handleResetView = () => {
    stopMotion();
    const frames = turntableFramesRef.current;
    presetJumpTargetIdxRef.current =
      frames.length > 1
        ? resolveTurntableSample(0, frames.length, 0, is360Loop).primaryIndex
        : null;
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
      yaw: is360Loop ? wrapYaw360(nextYaw) : nextYaw,
    };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handleAnglePreset = (nextYaw: number) => {
    if (!hasMultiAngle) return;
    stopMotion();
    const angleCount = Math.max(activeTurntableUrls.length, turntableFramesRef.current.length);
    if (angleCount > 1) {
      const destSample = resolveTurntableSample(nextYaw, angleCount, 0, is360Loop);
      presetJumpTargetIdxRef.current = destSample.primaryIndex;
    } else {
      presetJumpTargetIdxRef.current = null;
    }
    targetViewRef.current = {
      ...targetViewRef.current,
      yaw: is360Loop ? wrapYaw360(nextYaw) : nextYaw,
    };
    requestRenderRef.current();
    syncHudThrottled(true);
  };

  const handlePinCurrentAsBaselineA = () => {
    const u = uniformsRef.current;
    if (u) {
      u.uTexPrev.value = u.uTexCurr.value;
      u.uUseNativeAlphaPrev.value = u.uUseNativeAlpha.value;
      (u.uHeadPrevAnchor.value as THREE.Vector4).copy(
        u.uHeadCurrAnchor.value as THREE.Vector4,
      );
      (u.uHeadPrevSkin.value as THREE.Vector3).copy(
        u.uHeadCurrSkin.value as THREE.Vector3,
      );
      u.uTexInnerTopPrev.value = u.uTexInnerTop.value;
      u.uHasInnerTopPrev.value = u.uHasInnerTop.value;
      (u.uInnerTopAlignPrev.value as THREE.Vector4).copy(u.uInnerTopAlign.value as THREE.Vector4);
      (u.uInnerTopBoundsPrev.value as THREE.Vector4).copy(u.uInnerTopBounds.value as THREE.Vector4);
      (u.uInnerBaseTopColPrev.value as THREE.Color).copy(u.uInnerBaseTopCol.value as THREE.Color);
      (u.uInnerBaseOuterColPrev.value as THREE.Color).copy(u.uInnerBaseOuterCol.value as THREE.Color);
      u.uTexLowerPrev.value = u.uTexLower.value;
      u.uHasLowerLayerPrev.value = u.uHasLowerLayer.value;
      (u.uLowerAlignPrev.value as THREE.Vector4).copy(u.uLowerAlign.value as THREE.Vector4);
      (u.uSpliceParamsPrev.value as THREE.Vector4).copy(u.uSpliceParams.value as THREE.Vector4);
      (u.uSpliceTrapezoidPrev.value as THREE.Vector4).copy(u.uSpliceTrapezoid.value as THREE.Vector4);
      u.uTexShoesPrev.value = u.uTexShoes.value;
      u.uHasShoesLayerPrev.value = u.uHasShoesLayer.value;
      (u.uShoesAlignPrev.value as THREE.Vector4).copy(u.uShoesAlign.value as THREE.Vector4);
      u.uShoesScaleXPrev.value = u.uShoesScaleX.value;
      requestRenderRef.current();
    }
    const pinnedMeta: BaselineMeta = {
      compositeKey: activeCompositeKey,
      url: activePrimaryUrl,
      label: currentLookLabel,
      paletteHexes: currentPaletteHexes,
    };
    setBaselineA(pinnedMeta);
    setBaselinePinned(true);
    baselinePinnedRef.current = true;
  };

  const handleToggleSplitMode = () => {
    setSplitMode((prev) => {
      const next = !prev;
      if (next) {
        setActiveCalloutCat(null);
        // If Baseline A matches current multi-layer look (no previous switch yet), proactively lock current look as Baseline A
        if (!baselineA || baselineA.compositeKey === activeCompositeKey) {
          handlePinCurrentAsBaselineA();
        }
      }
      return next;
    });
  };

  const handleToggleLoupe = () => {
    setLoupeEnabled((prev) => {
      const next = !prev;
      if (next) {
        setActiveCalloutCat(null);
        setLoupePos((pos) => ({
          x: pos.visible ? pos.x : 0.5,
          y: pos.visible ? pos.y : 0.46,
          visible: true,
        }));
      } else {
        loupeDraggingRef.current = false;
        setLoupePos((pos) => ({ ...pos, visible: false }));
      }
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on buttons/inputs/callout popovers inside the dock or overlays
    if ((e.target as HTMLElement).closest('button, input, [data-callout-popover="true"]')) return;

    if (activeCalloutCat) {
      setActiveCalloutCat(null);
    }

    const rect = stageBoxRef.current?.getBoundingClientRect();
    if (!rect) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }

    // Two-finger pinch-to-zoom + midpoint pan (mobile multi-touch ergonomics)
    if (activePointersRef.current.size >= 2) {
      stopMotion();
      presetJumpTargetIdxRef.current = null;
      dragStateRef.current.active = false;
      dragStateRef.current.pointerId = null;
      loupeDraggingRef.current = false;
      setIsDragging(false);

      const pts = Array.from(activePointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      pinchStateRef.current = {
        active: true,
        lastDist: Math.max(10, Math.hypot(dx, dy)),
        lastMidX: (pts[0].x + pts[1].x) * 0.5,
        lastMidY: (pts[0].y + pts[1].y) * 0.5,
      };
      return;
    }

    stopMotion();
    presetJumpTargetIdxRef.current = null;

    const nx = Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.04, Math.min(0.96, (e.clientY - rect.top) / rect.height));

    // When 2.4x optical loupe is active, press/drag directly positions the loupe on both touch & mouse
    if (loupeEnabled && !splitMode) {
      loupeDraggingRef.current = true;
      setLoupePos({ x: nx, y: ny, visible: true });
      return;
    }

    if (splitMode) {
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
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageBoxRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Active two-finger pinch-to-zoom & pan
    if (pinchStateRef.current.active && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      const scaleRatio = dist / Math.max(10, pinchStateRef.current.lastDist);
      const midDxNorm = (midX - pinchStateRef.current.lastMidX) / rect.width;
      const midDyNorm = (midY - pinchStateRef.current.lastMidY) / rect.height;

      pinchStateRef.current = {
        active: true,
        lastDist: dist,
        lastMidX: midX,
        lastMidY: midY,
      };

      targetViewRef.current = applyPinchGesture(
        targetViewRef.current,
        scaleRatio,
        midDxNorm,
        midDyNorm,
      );
      requestRenderRef.current();
      syncHudThrottled(false);
      return;
    }

    const nx = Math.max(0.04, Math.min(0.96, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0.04, Math.min(0.96, (e.clientY - rect.top) / rect.height));

    // Direct touch/mouse loupe glide when 2.4x fabric loupe is active
    if (loupeEnabled && !splitMode && (loupeDraggingRef.current || e.pointerType === 'mouse')) {
      setLoupePos({ x: nx, y: ny, visible: true });
      if (loupeDraggingRef.current) return;
    }

    if (dragStateRef.current.active && dragStateRef.current.pointerId === e.pointerId) {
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
          is360Loop,
        );
        targetViewRef.current = next;

        // Smooth instantaneous drag velocity (shortest-arc across ±1 seam for 360° loops)
        const instYaw = shortestYawDelta(prev.yaw, next.yaw, is360Loop) / dtSec;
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
    } else if (e.pointerType === 'mouse') {
      // Subtle passive hover parallax on desktop mouse
      targetHoverRef.current = {
        x: (nx - 0.5) * 2,
        y: (ny - 0.5) * 2,
      };
      requestRenderRef.current();
    }
  };

  const endPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);

    if (pinchStateRef.current.active && activePointersRef.current.size < 2) {
      pinchStateRef.current.active = false;
      syncHudThrottled(true);
    }

    if (loupeDraggingRef.current) {
      loupeDraggingRef.current = false;
    }

    if (dragStateRef.current.active && dragStateRef.current.pointerId === e.pointerId) {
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
          is360Loop,
        );
        if (settledYaw !== targetViewRef.current.yaw) {
          targetViewRef.current = { ...targetViewRef.current, yaw: settledYaw };
          requestRenderRef.current();
        }
      }

      syncHudThrottled(true);
      dragStateRef.current.pointerId = null;
    }

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    endPointerDrag(e);
    targetHoverRef.current = { x: 0, y: 0 };
    requestRenderRef.current();
    if (e.pointerType === 'mouse') {
      setLoupePos((prev) => ({ ...prev, visible: false }));
    }
  };

  const isDarkStage = LIGHTING_META[lightingMood].isDarkStage || activeSceneSpec.isDarkScene;
  const turntable = computeTurntableWeights(
    hudView.yaw,
    hasMultiAngle,
    activeTurntableUrls.length,
    activeTurntableAngles,
    is360Loop,
  );
  const activeAngleSample = resolveTurntableSample(
    hudView.yaw,
    activeTurntableUrls.length,
    0,
    is360Loop,
  );
  const viewModified = isMirrorViewModified(hudView);
  const baselineMatchesCurrent = Boolean(
    baselineA && baselineA.compositeKey === activeCompositeKey,
  );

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

  const activeCalloutGarment = useMemo(
    () => (activeCalloutCat ? wornList.find((g) => g.category === activeCalloutCat) ?? null : null),
    [activeCalloutCat, wornList],
  );

  const activeCalloutAlternatives = useMemo(() => {
    if (!activeCalloutCat || !activeCalloutGarment) return [];
    return wardrobe.filter(
      (g) =>
        g.category === activeCalloutCat &&
        g.id !== activeCalloutGarment.id &&
        g.status !== 'stored',
    );
  }, [activeCalloutCat, activeCalloutGarment, wardrobe]);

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
      data-scene={activeSceneId}
      data-material-profile={garmentOpticalProfile.id}
      data-look={resolvedLook.asset.id}
      data-360-loop={is360Loop ? 'true' : 'false'}
      data-studio-plate={isStudioPlateActive ? 'true' : 'false'}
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
      <div
        ref={mountRef}
        className={`absolute inset-0 w-full h-full ${cursorClass} ${webglFallback ? 'hidden' : ''}`}
      />

      {/* Fixed-Scene Multi-Layer Cutout Fallback Compositor (guarantees 100% fixed scene + cutout splicing even if WebGL is unavailable or context-lost) */}
      {webglFallback && (() => {
        const sceneBgUrl = resolveStudioSceneImageUrl(activeSceneSpec.imageUrl);
        const primaryCutout = resolveStudioCutoutUrl(activePrimaryUrl);
        const lowerCutout = activeLowerUrl ? resolveStudioCutoutUrl(activeLowerUrl) : null;
        const shoesCutout = activeShoesUrl ? resolveStudioCutoutUrl(activeShoesUrl) : null;
        const lowerTopClipPct = Math.round((1 - resolvedLook.lowerSpliceY) * 100);
        const shoesTopClipPct = Math.round((1 - resolvedLook.shoesSpliceY) * 100);
        return (
          <div
            className="absolute inset-0 w-full h-full overflow-hidden"
            style={{ background: activeSceneSpec.fallbackGradient }}
          >
            {sceneBgUrl && (
              <img
                src={sceneBgUrl}
                alt={activeSceneSpec.label}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-bottom"
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 bottom-[8%] -translate-x-1/2 w-[34%] h-[5%] rounded-full bg-black/28 blur-[12px]"
            />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative h-full aspect-[3/4] max-w-full">
                <img
                  src={primaryCutout.url}
                  alt={resolvedLook.asset.label}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_14px_22px_rgba(18,16,12,0.18)]"
                />
                {lowerCutout && (
                  <img
                    src={lowerCutout.url}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ clipPath: `inset(${lowerTopClipPct}% 0 0 0)` }}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                )}
                {shoesCutout && (
                  <img
                    src={shoesCutout.url}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ clipPath: `inset(${shoesTopClipPct}% 0 0 0)` }}
                    className="absolute inset-0 w-full h-full object-contain"
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}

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
        className={`absolute top-3.5 left-3.5 z-10 flex items-center gap-2 px-3 py-2 rounded-lg border max-w-[calc(50%-98px)] ${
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
            className="w-8 h-8 rounded-full object-cover border border-black/15 shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide truncate">
            {profile.displayName}
            <span className="mx-1 opacity-40">·</span>
            <span className="opacity-80">
              {isStudioPlateActive
                ? '影棚精修成片'
                : hasMultiAngle
                  ? turntable.angleLabel
                  : '正面实拍'}
            </span>
            <span className="mx-1 opacity-40">·</span>
            <span
              className={
                isStudioPlateActive || hasMultiAngle
                  ? 'text-[#8E6F3E] font-medium'
                  : 'opacity-65'
              }
            >
              {isStudioPlateActive
                ? studioPlateOverride?.gradeLabel
                : is360Loop
                  ? '360° 环绕'
                  : hasMultiAngle
                    ? `${activeTurntableUrls.length} 视角`
                    : '单视角'}
            </span>
            <span className="mx-1 opacity-40">·</span>
            <span className="font-mono-num opacity-75">
              {Math.round(hudView.zoom * 100)}%
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-mono-num opacity-70 truncate">
            {profile.heightCm} cm / 肩 {profile.shoulderCm} / 腰 {profile.waistCm} / 臀{' '}
            {profile.hipCm}
            <span className="mx-1 opacity-40">·</span>
            <span className="font-sans">{garmentOpticalProfile.label}</span>
            <span className="mx-1 opacity-40">·</span>
            <span className="font-sans">{activeSceneSpec.shortLabel}</span>
          </p>
        </div>

        {viewModified && (
          <button
            type="button"
            onClick={handleResetView}
            title="复位视角与位置 (快捷键 R)"
            aria-label="复位视角与位置"
            className={`ml-0.5 shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              isDarkStage
                ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                : 'bg-[#ECEAE3] border-[#D4D0C6] text-[#161618] hover:bg-[#E2DFD6]'
            }`}
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>复位</span>
          </button>
        )}
      </div>

      {/* Top-Right Studio Plate Switchback OR Active Multi-Layer / Fabric Transfer Indicator */}
      {isStudioPlateActive && studioPlateOverride ? (
        <div
          className={`absolute top-3.5 right-3.5 z-10 flex items-center gap-2 px-3 py-2 rounded-lg border max-w-[calc(50%-98px)] ${
            isDarkStage
              ? 'bg-[#17181E]/94 border-[#C7A76C]/40 text-[#F4F4F2]'
              : 'bg-[#FAF9F6]/96 border-[#C7A76C]/55 text-[#161618]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#8E6F3E] shrink-0" />
          <div className="text-left min-w-0">
            <p className="text-[11px] font-medium truncate">L2 影棚成片实镜态</p>
            <p className="text-[10px] opacity-70 truncate">{studioPlateOverride.gradeLabel} · 支持调光/放大镜</p>
          </div>
          {onClearStudioPlate && (
            <button
              type="button"
              onClick={onClearStudioPlate}
              className={`ml-1 shrink-0 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isDarkStage
                  ? 'bg-white/14 text-white hover:bg-white/22'
                  : 'bg-[#18181B] text-[#F4F4F2] hover:bg-[#2F2E2C]'
              }`}
            >
              返回多视角
            </button>
          )}
        </div>
      ) : (
        wornList.length > 0 &&
        (resolvedLook.topAsset ||
          resolvedLook.lowerAsset ||
          resolvedLook.shoesAsset ||
          resolvedLook.tintGarmentName ||
          resolvedLook.secondaryGarmentName) && (() => {
          const outerGarment = wornList.find((g) => g.category === 'outerwear');
          const topGarment = wornList.find((g) => g.category === 'top');
          const upperGarment = outerGarment ?? topGarment ?? wornList.find((g) => g.category === 'dress');
          const lowerGarment = wornList.find(
            (g) => g.category === 'bottom' || g.category === 'dress',
          );
          const shoesGarment = wornList.find((g) => g.category === 'shoes');

          const activePhotoLayers =
            1 +
            (resolvedLook.topAsset ? 1 : 0) +
            (resolvedLook.lowerAsset ? 1 : 0) +
            (resolvedLook.shoesAsset ? 1 : 0);

          const badgeSwatches: string[] = [];
          if (activePhotoLayers > 1) {
            if (upperGarment) badgeSwatches.push(upperGarment.primaryColor);
            if (resolvedLook.topAsset && topGarment) badgeSwatches.push(topGarment.primaryColor);
            if (resolvedLook.lowerAsset && lowerGarment) badgeSwatches.push(lowerGarment.primaryColor);
            if (resolvedLook.shoesAsset && shoesGarment) badgeSwatches.push(shoesGarment.primaryColor);
          } else {
            if (resolvedLook.tintGarmentName) {
              badgeSwatches.push(resolvedLook.tintColor ?? '#5B252C');
            }
            if (resolvedLook.secondaryGarmentName) {
              badgeSwatches.push(resolvedLook.secondaryTintColor ?? '#C6BDAE');
            }
          }

          const layerTitle =
            activePhotoLayers >= 4
              ? '四层独立实拍拼合'
              : activePhotoLayers === 3
                ? '三层独立实拍拼合'
                : resolvedLook.topAsset
                  ? resolvedLook.isTopRemovedUnderOuterwear
                    ? '内搭已脱下 · 极简打底'
                    : '内外叠穿实拍拼合'
                  : resolvedLook.lowerAsset
                    ? '上下装独立实拍拼合'
                    : resolvedLook.shoesAsset
                      ? '鞋履独立实拍拼合'
                      : resolvedLook.tintGarmentName && resolvedLook.secondaryGarmentName
                        ? '双区实时织物贴合'
                        : '实时织物贴合';

          const layerSubtitle =
            activePhotoLayers > 1
              ? [
                  outerGarment?.name ?? topGarment?.name,
                  resolvedLook.topAsset
                    ? (topGarment?.name ?? '极简内搭')
                    : null,
                  resolvedLook.lowerAsset ? lowerGarment?.name : null,
                  resolvedLook.shoesAsset ? shoesGarment?.name : null,
                ]
                  .filter(Boolean)
                  .join(' × ')
              : [resolvedLook.tintGarmentName, resolvedLook.secondaryGarmentName]
                  .filter(Boolean)
                  .join(' + ');

          return (
            <div
              className={`pointer-events-none absolute top-3.5 right-3.5 z-10 flex items-center gap-2.5 px-3 py-2 rounded-lg border max-w-[calc(50%-98px)] ${
                isDarkStage
                  ? 'bg-[#17181E]/92 border-white/14 text-[#F4F4F2]'
                  : 'bg-[#FAF9F6]/94 border-[#DDDAD2] text-[#161618]'
              }`}
            >
              <div className="flex items-center -space-x-1.5 shrink-0">
                {badgeSwatches.slice(0, 4).map((hex, idx) => (
                  <span
                    key={`${hex}-${idx}`}
                    className="w-4 h-4 rounded-full border border-black/25 shadow-xs"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="text-left min-w-0">
                <p className="text-[11px] font-medium truncate">{layerTitle}</p>
                <p className="text-[11px] opacity-75 max-w-[196px] truncate">{layerSubtitle}</p>
              </div>
            </div>
          );
        })()
      )}

      {/* Clean Empty-Outfit State Overlay when user clears all garments */}
      {wornList.length === 0 && (
        <div
          data-testid="empty-outfit-overlay"
          className={`absolute inset-0 z-15 flex items-center justify-center p-6 pointer-events-none ${
            isDarkStage ? 'bg-[#141519]/68' : 'bg-[#EAE7E0]/72'
          }`}
        >
          <div
            className={`pointer-events-auto max-w-xs w-full rounded-xl border p-5 text-center space-y-3 shadow-sm ${
              isDarkStage
                ? 'bg-[#191A21]/96 border-white/15 text-[#F4F4F2]'
                : 'bg-[#FAF9F6]/98 border-[#D8D4CA] text-[#161618]'
            }`}
          >
            <p className="text-sm font-semibold">素坯试衣镜已清空</p>
            <p className="text-xs opacity-70 leading-relaxed">
              当前未穿戴单品。点击右侧衣橱任意单品重新搭配，或一键恢复默认穿搭方案。
            </p>
            {onRestoreDefaultOutfit && (
              <button
                type="button"
                onClick={onRestoreDefaultOutfit}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isDarkStage
                    ? 'bg-[#F4F4F2] text-[#161618] hover:bg-white'
                    : 'bg-[#18181B] text-[#F4F4F2] hover:bg-[#2F2E2C]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>一键恢复默认穿搭</span>
              </button>
            )}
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

          {/* Horizontal pose-keypoint anchored shoulder / chest / waist / hip / sleeve calibration ticks */}
          {(
            [
              { label: '肩宽', value: profile.shoulderCm, top: '24%' },
              { label: '胸围', value: profile.chestCm, top: '33%' },
              { label: '腰围', value: profile.waistCm, top: '43%' },
              { label: '臀围', value: profile.hipCm, top: '53%' },
              { label: '袖长', value: profile.sleeveCm, top: '62%' },
            ] as const
          ).map((metric) => (
            <div
              key={metric.label}
              style={{ top: metric.top }}
              className="absolute left-[18%] right-[14%] flex items-center"
            >
              <span
                className={`w-9 border-t border-dashed ${
                  isDarkStage ? 'border-[#E5C996]/50' : 'border-[#8D7448]/45'
                }`}
              />
              <span className="flex-1" />
              <span
                className={`w-10 border-t border-dashed ${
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

      {/* Editorial Dressing Transition Whisper (spring-animated 1.5s micro-cue on wear / remove / top-bottom swap) */}
      <AnimatePresence mode="wait">
        {activeWhisper && !splitMode && !activeCalloutGarment && (
          <motion.div
            key={activeWhisper.id}
            role="status"
            aria-live="polite"
            data-testid="dressing-transition-whisper"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: -10, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.01 } }
                : { opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.16 } }
            }
            transition={toMotionSpring(ATELIER_SPRINGS.microTactile, prefersReducedMotion)}
            className={`pointer-events-none absolute top-[54px] left-1/2 -translate-x-1/2 z-20 max-w-[min(360px,calc(100%-2rem))] px-3.5 py-2 rounded-lg border overflow-hidden shadow-sm ${
              isDarkStage
                ? 'bg-[#17181E]/94 border-white/16 text-[#F4F4F2]'
                : 'bg-[#FAF9F6]/96 border-[#DCD8CE] text-[#161618]'
            }`}
          >
            <div className="flex items-center gap-2 text-[11px] whitespace-nowrap">
              {activeWhisper.focusGarment && (
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                  style={{ backgroundColor: activeWhisper.focusGarment.primaryColor }}
                />
              )}
              <span className="font-semibold text-[#8A6D3B] shrink-0">
                {activeWhisper.actionLabel}
              </span>
              {activeWhisper.focusGarment && (
                <>
                  <span aria-hidden="true" className="opacity-35">
                    ·
                  </span>
                  <span className="font-medium truncate max-w-[150px]">
                    {activeWhisper.focusGarment.name}
                  </span>
                </>
              )}
              {activeWhisper.kind === 'swap' &&
                activeWhisper.replacedGarment &&
                activeWhisper.replacedGarment.id !== activeWhisper.focusGarment?.id && (
                  <span className="text-[10px] opacity-55 truncate max-w-[100px] hidden sm:inline">
                    ← {activeWhisper.replacedGarment.name}
                  </span>
                )}
            </div>
            <div
              aria-hidden="true"
              className="atelier-whisper-bar absolute bottom-0 left-0 right-0 h-[2px] origin-left bg-[#A68B5B]/75"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* P1-1: Interactive Editorial Garment Callout Pins on Left/Right Margins (Click to Swap or Remove In-Place) */}
      {showCallouts && !showRuler && !rulerFlash && !splitMode && !loupeEnabled && hudView.zoom <= 1.12 && Math.abs(hudView.panX) < 0.08 && (
        <div className="hidden xl:block pointer-events-none absolute inset-0 z-15">
          {calloutAnchors.map(({ garment, topPct, side }) => {
            const isSelected = activeCalloutCat === garment.category;
            const isPulsing = pulsingCalloutCat === garment.category;
            return (
              <div
                key={garment.id}
                style={{ top: topPct }}
                className={`atelier-callout-enter absolute flex items-center gap-2 pointer-events-auto ${
                  side === 'left' ? 'left-5' : 'right-5 flex-row-reverse text-right'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setActiveCalloutCat((prev) =>
                      prev === garment.category ? null : garment.category,
                    )
                  }
                  aria-expanded={isSelected}
                  aria-label={`更换或脱下${garment.name}`}
                  className={`group px-3 py-1.5 rounded-md border text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer ${
                    side === 'right' ? 'text-right' : 'text-left'
                  } ${
                    isPulsing ? 'atelier-slot-settle border-[#A68B5B]' : ''
                  } ${
                    isSelected
                      ? isDarkStage
                        ? 'bg-[#252730] border-[#C7A76C] text-[#F4F4F2]'
                        : 'bg-white border-[#18181B] text-[#161618] shadow-sm'
                      : isDarkStage
                        ? 'bg-[#17181E]/92 border-white/14 text-[#F4F4F2] hover:border-[#C7A76C]/70'
                        : 'bg-[#FAF9F6]/94 border-[#DFDCD4] text-[#161618] hover:border-[#18181B]/60'
                  }`}
                >
                  <div
                    className={`flex items-center gap-1.5 ${
                      side === 'right' ? 'flex-row-reverse' : ''
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0 transition-transform duration-200 group-hover:scale-110"
                      style={{ backgroundColor: garment.primaryColor }}
                    />
                    <p className="text-[11px] font-medium max-w-[144px] truncate">
                      {garment.name}
                    </p>
                  </div>
                  <p className="text-[10px] opacity-65 mt-0.5">
                    {CATEGORY_LABELS[garment.category]} · {FABRIC_LABELS[garment.fabric]}
                    {onToggleGarment && (
                      <span className="ml-1.5 text-[#8E6F3E] font-medium opacity-90 group-hover:underline">
                        换件
                      </span>
                    )}
                  </p>
                </button>
                <span
                  aria-hidden="true"
                  className={`w-7 h-px transition-all duration-200 ${
                    isSelected || isPulsing
                      ? 'bg-[#A68B5B] w-9'
                      : isDarkStage
                        ? 'bg-white/25'
                        : 'bg-[#18181B]/25'
                  }`}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Compact Worn-Garment Quick Swap Strip for Mobile & Tablet (< xl) */}
      {showCallouts && !splitMode && !loupeEnabled && onToggleGarment && wornList.length > 0 && (
        <div className="xl:hidden absolute top-[72px] left-4 right-4 z-15 flex items-center gap-1.5 overflow-x-auto atelier-scroll pointer-events-auto pb-1">
          {wornList.map((garment) => {
            const isSelected = activeCalloutCat === garment.category;
            return (
              <button
                key={garment.id}
                type="button"
                onClick={() =>
                  setActiveCalloutCat((prev) =>
                    prev === garment.category ? null : garment.category,
                  )
                }
                aria-expanded={isSelected}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#18181B] border-[#18181B] text-[#F4F4F2]'
                    : isDarkStage
                      ? 'bg-[#17181E]/92 border-white/14 text-[#E6E5E0]'
                      : 'bg-[#FAF9F6]/94 border-[#DDDAD2] text-[#2A2926]'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-black/20 shrink-0"
                  style={{ backgroundColor: garment.primaryColor }}
                />
                <span className="max-w-[92px] truncate">{CATEGORY_LABELS[garment.category]}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* P1-1: Anchored Inline Swap / Remove Popover (spring-driven entry/exit) */}
      <AnimatePresence>
        {activeCalloutGarment && onToggleGarment && !splitMode && (
          <motion.div
            key={`callout-pop-${activeCalloutGarment.category}`}
            data-callout-popover="true"
            role="dialog"
            aria-label={`更换${CATEGORY_LABELS[activeCalloutGarment.category]}`}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: -10, scale: 0.95 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.01 } }
                : { opacity: 0, y: -6, scale: 0.96, transition: { duration: 0.14 } }
            }
            transition={toMotionSpring(ATELIER_SPRINGS.microTactile, prefersReducedMotion)}
            className={`absolute left-1/2 -translate-x-1/2 top-24 xl:top-20 z-30 w-[min(320px,calc(100%-2rem))] rounded-xl border shadow-xl p-3.5 ${
              isDarkStage
                ? 'bg-[#191A21] border-white/16 text-[#F4F4F2]'
                : 'bg-[#FAF9F6] border-[#D8D4CA] text-[#161618]'
            }`}
          >
          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-current/10">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider opacity-60">
                原地换件 · {CATEGORY_LABELS[activeCalloutGarment.category]}
              </p>
              <p className="text-xs font-semibold truncate mt-0.5">
                {activeCalloutGarment.name}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onToggleGarment(activeCalloutGarment);
                  setActiveCalloutCat(null);
                }}
                className={`px-2 py-1 rounded text-[11px] font-medium border transition-all active:scale-95 cursor-pointer ${
                  isDarkStage
                    ? 'border-white/20 text-[#E5C996] hover:bg-white/10'
                    : 'border-[#D4CFC4] text-[#7A352E] hover:bg-[#F6E9E7]'
                }`}
              >
                脱下
              </button>
              <button
                type="button"
                onClick={() => setActiveCalloutCat(null)}
                aria-label="关闭换件浮层"
                className="p-1 rounded opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="mt-2.5 max-h-56 overflow-y-auto atelier-scroll space-y-1.5">
            {activeCalloutAlternatives.length === 0 ? (
              <p className="text-[11px] opacity-70 py-2">
                当前衣橱暂无其他同品类在柜单品，可先脱下或录入新衣。
              </p>
            ) : (
              activeCalloutAlternatives.map((alt) => (
                <button
                  key={alt.id}
                  type="button"
                  onClick={() => {
                    onToggleGarment(alt);
                    setActiveCalloutCat(null);
                  }}
                  className={`group w-full flex items-center gap-2.5 p-1.5 rounded-lg border text-left transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                    isDarkStage
                      ? 'border-white/10 hover:border-[#C7A76C] hover:bg-white/6'
                      : 'border-[#E6E3DB] bg-white hover:border-[#18181B]'
                  }`}
                >
                  <GarmentVisual
                    garment={alt}
                    className="w-9 h-11 rounded shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{alt.name}</p>
                    <p className="text-[10px] opacity-65 mt-0.5 truncate">
                      {FABRIC_LABELS[alt.fabric]} · {alt.season}
                      {alt.status === 'laundry' ? ' · 待洗' : ''}
                    </p>
                  </div>
                  <RefreshCw className="w-3.5 h-3.5 opacity-55 shrink-0 mr-1 transition-transform duration-200 group-hover:rotate-90 group-hover:opacity-100" />
                </button>
              ))
            )}
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* P1-2: Proactive A/B Split Comparison HUD + Drag Handle */}
      {splitMode && (
        <>
          {/* Flanking A / B Identity Cards below top controls */}
          <div className="pointer-events-none absolute top-[72px] left-4 right-4 z-20 flex items-start justify-between gap-3">
            <div
              className={`pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg border max-w-[46%] ${
                isDarkStage
                  ? 'bg-[#17181E]/94 border-white/16 text-[#F4F4F2]'
                  : 'bg-[#FAF9F6]/95 border-[#D8D4CA] text-[#161618]'
              }`}
            >
              <span className="px-1.5 py-0.5 rounded bg-[#8A6D3B] text-[#FAF9F6] text-[10px] font-semibold shrink-0">
                A 基准
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium truncate">
                  {baselineA?.label ?? currentLookLabel}
                </p>
                <div className="flex items-center gap-1 mt-0.5">
                  {(baselineA?.paletteHexes ?? currentPaletteHexes).map((hex) => (
                    <span
                      key={hex}
                      className="w-2.5 h-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <span className="text-[10px] opacity-65 ml-1">
                    {baselinePinned ? '已锁定' : '自动记录'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (baselinePinned) {
                    setBaselinePinned(false);
                    baselinePinnedRef.current = false;
                  } else {
                    handlePinCurrentAsBaselineA();
                  }
                }}
                title={baselinePinned ? '解锁基准 A（切装时自动更新）' : '锁定当前造型为基准 A'}
                className={`ml-1 inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                  baselinePinned
                    ? 'bg-[#8A6D3B] border-[#8A6D3B] text-white'
                    : isDarkStage
                      ? 'border-white/20 text-[#E4E3DE] hover:bg-white/10'
                      : 'border-[#CFCAC0] text-[#3F3E3B] hover:bg-black/5'
                }`}
              >
                {baselinePinned ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span>{baselinePinned ? '已锁 A' : '锁定 A'}</span>
              </button>
            </div>

            <div
              className={`pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg border max-w-[44%] ${
                isDarkStage
                  ? 'bg-[#17181E]/94 border-white/16 text-[#F4F4F2]'
                  : 'bg-[#FAF9F6]/95 border-[#D8D4CA] text-[#161618]'
              }`}
            >
              <div className="min-w-0 text-right">
                <p className="text-[11px] font-medium truncate">{currentLookLabel}</p>
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  {currentPaletteHexes.map((hex) => (
                    <span
                      key={hex}
                      className="w-2.5 h-2.5 rounded-full border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <span className="px-1.5 py-0.5 rounded bg-[#18181B] text-[#FAF9F6] text-[10px] font-semibold shrink-0">
                B 当前
              </span>
            </div>
          </div>

          {/* Helpful prompt when A and B are currently identical */}
          {baselineMatchesCurrent && (
            <div className="pointer-events-auto absolute top-[134px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#18181B]/92 text-[#F4F4F2] text-[11px] border border-white/15 max-w-[92%]">
              <span className="truncate">
                已定格当前造型为基准 A — 在右侧切换任意单品即可实时 A/B 分屏对比
              </span>
              <button
                type="button"
                onClick={handlePinCurrentAsBaselineA}
                className="px-2 py-0.5 rounded bg-white/14 hover:bg-white/24 text-[10px] font-medium whitespace-nowrap cursor-pointer shrink-0"
              >
                重定 A
              </button>
            </div>
          )}

          {/* Vertical Split Drag Handle */}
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
              aria-label="拖动对比基准 A 与当前 B 穿搭"
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => setSplitX((prev) => (prev > 0.5 ? 0.35 : 0.65))}
              aria-label="左右拖动对比基准 A 与当前 B 穿搭"
              className="px-2.5 py-1.5 rounded-full bg-[#18181B] text-[#F4F4F2] text-[11px] font-medium border border-white/30 shadow-md cursor-ew-resize whitespace-nowrap"
            >
              A 基准 ⇄ B 当前
            </button>
          </div>
        </>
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
          2.4× 织物检视 · 按住拖动镜片
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero viewport occlusion, NO backdrop-filter over WebGL) */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96%]">
        {/* Slim Interactive Multi-Angle Turntable Scrubber */}
        {!dockCollapsed && (
          <div
            className={`mb-1.5 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-lg border text-[11px] max-w-full overflow-x-auto atelier-scroll ${
              isDarkStage
                ? 'bg-[#17181E]/95 border-white/14 text-[#E4E3DE]'
                : 'bg-[#FAF9F6]/95 border-[#DDDAD2] text-[#3F3E3B]'
            }`}
          >
            {isStudioPlateActive ? (
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="opacity-80">
                  L2 影棚成片预览中（支持 4 档调光、2.4× 放大镜与 A/B 对比）
                </span>
                {onClearStudioPlate && (
                  <button
                    type="button"
                    onClick={onClearStudioPlate}
                    className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                      isDarkStage
                        ? 'bg-white/16 text-white hover:bg-white/24'
                        : 'bg-[#18181B] text-white hover:bg-[#2F2E2C]'
                    }`}
                  >
                    切回实时多视角
                  </button>
                )}
              </div>
            ) : hasMultiAngle ? (
              <>
                <button
                  type="button"
                  onClick={handleToggleAutoTurn}
                  aria-pressed={autoTurn}
                  title={
                    autoTurn
                      ? '暂停展厅巡航转身'
                      : is360Loop
                        ? '开启 360° 连续环绕巡航'
                        : '开启展厅自动巡航转身'
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                    autoTurn
                      ? 'bg-[#A68B5B] text-white'
                      : isDarkStage
                        ? 'opacity-85 hover:opacity-100 hover:bg-white/10'
                        : 'opacity-85 hover:opacity-100 hover:bg-black/5'
                  }`}
                >
                  {autoTurn ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{is360Loop ? '360°' : '巡航'}</span>
                </button>
                <span className="opacity-25">|</span>

                {/* Dynamic Per-Asset True Capture Angle Presets */}
                {(activeTurntableAngles ?? []).map((spec, idx) => {
                  const isActive = activeAngleSample.primaryIndex === idx;
                  const hideIntermediateOnNarrow = !is360Loop && (idx === 1 || idx === 3);
                  return (
                    <button
                      key={`${spec.deg}-${idx}`}
                      type="button"
                      onClick={() => handleAnglePreset(spec.yaw)}
                      aria-pressed={isActive}
                      title={`${spec.label} (${spec.deg > 0 ? `+${spec.deg}` : spec.deg}°)`}
                      className={`${
                        hideIntermediateOnNarrow ? 'hidden sm:inline-block' : 'inline-block'
                      } px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? isDarkStage
                            ? 'bg-white/18 text-white font-medium'
                            : 'bg-[#18181B] text-white font-medium'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      {spec.shortLabel}
                    </button>
                  );
                })}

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
                        is360Loop,
                      ),
                    )
                  }
                  aria-label="拖动旋转人物角度"
                  className="hidden md:inline-block w-24 accent-[#A68B5B] h-1 cursor-ew-resize"
                />
              </>
            ) : (
              <div className="flex items-center gap-2 whitespace-nowrap">
                <span className="opacity-75">
                  {resolvedLook.topAsset || resolvedLook.lowerAsset || resolvedLook.shoesAsset
                    ? '多图层独立拼合实拍（拖动可调光影）'
                    : '当前为单视角正面实拍（拖动可调光影）'}
                </span>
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
              onClick={() => setHeadLockEnabled((v) => !v)}
              aria-pressed={headLockEnabled}
              title={
                headLockEnabled
                  ? '已开启「锁头换衣」：正视角切换任意搭配保持同一张脸与发型不变，转身时自动平滑过渡'
                  : '开启「锁头换衣」以保持切换穿搭时脸型与发型一致'
              }
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                headLockEnabled
                  ? 'bg-[#8A6D3B] text-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <UserCheck className="w-3 h-3" />
              <span>锁头</span>
            </button>
            <span className="opacity-25">|</span>
            <button
              type="button"
              onClick={handlePinCurrentAsBaselineA}
              title="将当前造型定格为 A/B 分屏基准 A"
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                baselinePinned
                  ? 'bg-[#8A6D3B] text-white'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>定格A</span>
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
              onClick={() => {
                setDockCollapsed(true);
                setFilmPanelOpen(false);
                setScenePanelOpen(false);
              }}
              aria-expanded={true}
              aria-label="收起试衣镜控制栏"
              className="inline-flex items-center gap-0.5 opacity-75 hover:opacity-100 whitespace-nowrap cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <span>收起</span>
            </button>
          </div>
        )}

        {/* Collapsible Independent Studio Scene Switcher Drawer (Scene stays 100% locked across outfit swaps) */}
        {!dockCollapsed && scenePanelOpen && (
          <div
            data-callout-popover="true"
            data-testid="scene-switcher-panel"
            className={`mb-1.5 w-[min(92vw,580px)] px-3.5 py-3 rounded-xl border shadow-lg space-y-2.5 ${
              isDarkStage
                ? 'bg-[#17181E]/97 border-white/15 text-[#F4F4F2]'
                : 'bg-[#FAF9F6]/97 border-[#DDDAD2] text-[#161618]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-[#A68B5B] shrink-0" />
                <span className="text-xs font-semibold truncate">
                  固定试衣场景 · {activeSceneSpec.label}
                </span>
                <span className="hidden sm:inline text-[11px] opacity-60 whitespace-nowrap">
                  换衣背景不变
                </span>
              </div>
              <button
                type="button"
                onClick={() => setScenePanelOpen(false)}
                aria-label="收起场景切换面板"
                className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2" role="group" aria-label="选择固定试衣场景">
              {STUDIO_SCENE_ORDER.map((sid) => {
                const spec = STUDIO_SCENES[sid];
                const active = activeSceneId === sid;
                return (
                  <button
                    key={sid}
                    type="button"
                    onClick={() => updateStudioScene(sid)}
                    aria-pressed={active}
                    title={`${spec.label}：${spec.subtitle}`}
                    className={`group flex flex-col items-stretch rounded-lg border overflow-hidden text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#A68B5B] ring-1 ring-[#A68B5B]'
                        : isDarkStage
                          ? 'border-white/12 hover:border-white/35'
                          : 'border-[#E0DDD5] hover:border-[#18181B]/60'
                    }`}
                  >
                    <div
                      className="relative w-full aspect-[4/3] overflow-hidden"
                      style={{ background: spec.fallbackGradient }}
                    >
                      {spec.imageUrl ? (
                        <img
                          src={resolveStudioSceneImageUrl(spec.imageUrl) ?? spec.imageUrl}
                          alt={spec.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full flex items-end justify-center pb-2">
                          <span className="w-8 h-1.5 rounded-full bg-black/15" />
                        </div>
                      )}
                    </div>
                    <div
                      className={`px-1.5 py-1 text-center text-[11px] font-medium truncate ${
                        active
                          ? isDarkStage
                            ? 'bg-[#F4F4F2] text-[#161618]'
                            : 'bg-[#18181B] text-[#F4F4F2]'
                          : isDarkStage
                            ? 'bg-[#1E2028] text-[#D8D7D2]'
                            : 'bg-white text-[#2E2D2A]'
                      }`}
                    >
                      {spec.shortLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Collapsible Analog Film Look Micro-Tuning Drawer (anchored above dock, zero backdrop-filter over WebGL) */}
        {!dockCollapsed && filmPanelOpen && (
          <div
            data-callout-popover="true"
            className={`w-[min(92vw,540px)] px-3.5 py-3 rounded-xl border shadow-lg space-y-2.5 ${
              isDarkStage
                ? 'bg-[#17181E]/97 border-white/15 text-[#F4F4F2]'
                : 'bg-[#FAF9F6]/97 border-[#DDDAD2] text-[#161618]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Film className="w-3.5 h-3.5 text-[#A68B5B] shrink-0" />
                <span className="text-xs font-semibold truncate">
                  胶片质感微调 · {FILM_PRESETS[activeFilmLook.presetId].label}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {filmActive && (
                  <button
                    type="button"
                    onClick={() => updateFilmLook(DEFAULT_FILM_LOOK)}
                    className="text-[11px] opacity-75 hover:opacity-100 underline underline-offset-2 cursor-pointer"
                  >
                    重置原片
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilmPanelOpen(false)}
                  aria-label="收起胶片微调面板"
                  className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 6 One-Click Film Stock Presets */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5" role="group" aria-label="一键胶片色调">
              {FILM_PRESET_ORDER.map((pid) => {
                const spec = FILM_PRESETS[pid];
                const active = activeFilmLook.presetId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => updateFilmLook(applyFilmPreset(pid))}
                    aria-pressed={active}
                    title={spec.subtitle}
                    className={`flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? isDarkStage
                          ? 'bg-[#F4F4F2] text-[#161618] border-[#F4F4F2]'
                          : 'bg-[#18181B] text-[#F4F4F2] border-[#18181B]'
                        : isDarkStage
                          ? 'border-white/12 text-[#CFCED2] hover:border-white/30'
                          : 'border-[#E0DDD5] bg-white text-[#3F3E3B] hover:border-[#18181B]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${spec.swatchPrimary} 50%, ${spec.swatchSecondary} 50%)`,
                      }}
                    />
                    <span className="truncate">{spec.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            {/* 4 Precision Darkroom Sliders */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-2 pt-0.5">
              <label className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="opacity-75">胶片颗粒</span>
                  <span className="font-mono-num">{Math.round(activeFilmLook.grain * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeFilmLook.grain * 100)}
                  onChange={(e) =>
                    updateFilmLook({ ...activeFilmLook, grain: Number(e.target.value) / 100 })
                  }
                  aria-label="调节胶片颗粒强度"
                  className="w-full accent-[#A68B5B] h-1 cursor-ew-resize"
                />
              </label>

              <label className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="opacity-75">暗部褪色</span>
                  <span className="font-mono-num">{Math.round(activeFilmLook.fade * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeFilmLook.fade * 100)}
                  onChange={(e) =>
                    updateFilmLook({ ...activeFilmLook, fade: Number(e.target.value) / 100 })
                  }
                  aria-label="调节暗部褪色灰度"
                  className="w-full accent-[#A68B5B] h-1 cursor-ew-resize"
                />
              </label>

              <label className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="opacity-75">冷暖色温</span>
                  <span className="font-mono-num">
                    {activeFilmLook.warmth > 0 ? '+' : ''}
                    {Math.round(activeFilmLook.warmth * 100)}
                  </span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(activeFilmLook.warmth * 100)}
                  onChange={(e) =>
                    updateFilmLook({ ...activeFilmLook, warmth: Number(e.target.value) / 100 })
                  }
                  aria-label="调节复古色温偏移"
                  className="w-full accent-[#A68B5B] h-1 cursor-ew-resize"
                />
              </label>

              <label className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="opacity-75">柔晕暗角</span>
                  <span className="font-mono-num">
                    {Math.round(activeFilmLook.halation * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeFilmLook.halation * 100)}
                  onChange={(e) =>
                    updateFilmLook({ ...activeFilmLook, halation: Number(e.target.value) / 100 })
                  }
                  aria-label="调节高光柔晕与镜头暗角"
                  className="w-full accent-[#A68B5B] h-1 cursor-ew-resize"
                />
              </label>
            </div>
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

            {/* 4 Live Relighting Moods + Analog Film Look Toggle */}
            <div className="flex items-center gap-1.5" role="group" aria-label="实时场景光影与胶片滤镜">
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

              <button
                type="button"
                data-testid="scene-switcher-trigger"
                onClick={() => {
                  setScenePanelOpen((v) => !v);
                  setFilmPanelOpen(false);
                }}
                aria-expanded={scenePanelOpen}
                aria-pressed={scenePanelOpen}
                title={`切换固定试衣场景（当前：${activeSceneSpec.label}，换衣背景固定不变）`}
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scenePanelOpen
                    ? 'bg-[#8A6D3B] text-white'
                    : isDarkStage
                      ? 'text-[#E4E3DE] hover:text-white hover:bg-white/10'
                      : 'text-[#3F3E3B] hover:text-[#161618] hover:bg-black/5'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{activeSceneSpec.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFilmPanelOpen((v) => !v);
                  setScenePanelOpen(false);
                }}
                aria-expanded={filmPanelOpen}
                aria-pressed={filmPanelOpen || filmActive}
                title="胶片颗粒与复古胶片色调微调 (Film Look)"
                className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filmPanelOpen || filmActive
                    ? 'bg-[#8A6D3B] text-white'
                    : isDarkStage
                      ? 'text-[#B8B7B2] hover:text-white hover:bg-white/10'
                      : 'text-[#5A5955] hover:text-[#161618] hover:bg-black/5'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>{filmActive ? FILM_PRESETS[activeFilmLook.presetId].shortLabel : '胶片'}</span>
              </button>
            </div>

            <span
              aria-hidden="true"
              className={`hidden sm:inline-block w-px h-5 ${
                isDarkStage ? 'bg-white/15' : 'bg-black/10'
              }`}
            />

            {/* Inspection Tools: Loupe, Split Compare, Callouts, L2 Studio, Snapshot */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleLoupe}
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
                onClick={handleToggleSplitMode}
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
                onClick={() => {
                  setShowCallouts((v) => !v);
                  setActiveCalloutCat(null);
                }}
                aria-pressed={showCallouts}
                aria-label={showCallouts ? '隐藏单品标注' : '显示单品标注'}
                className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                <span className="hidden sm:inline">换件</span>
              </button>

              {onOpenL2Compare && (
                <button
                  type="button"
                  onClick={onOpenL2Compare}
                  title="打开 L2 影棚精修成片与 Gemini 视觉剪裁精评"
                  className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isStudioPlateActive
                      ? 'bg-[#8A6D3B] text-white'
                      : isDarkStage
                        ? 'text-[#E5C996] hover:bg-white/10'
                        : 'text-[#7A6136] hover:bg-[#EFEAE0]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>L2 成片</span>
                </button>
              )}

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
