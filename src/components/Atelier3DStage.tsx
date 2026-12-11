import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type {
  Garment,
  GarmentCategory,
  LightingMoodId,
  OutfitSelection,
  StudioSceneId,
  VirtualSelfProfile,
} from '../types/wardrobe';
import { LIGHTING_META } from '../utils/wardrobeLogic';
import { DEFAULT_STUDIO_SCENE, resolveStudioScene } from '../utils/studioScenes';
import type { DressingTransitionEvent } from '../utils/dressingTransition';
import {
  ATELIER_SPRINGS,
  createSpringState,
  resolveDressingSpringConfig,
  stepSpringInPlace,
  toMotionSpring,
  type SpringConfig,
  type SpringState,
} from '../utils/springPhysics';
import type { SpatialMirrorHandle } from './SpatialMirrorStage';
import {
  applyBodyMorphToGroup,
  buildCoutureMannequin,
  type MannequinFinishId,
  type MannequinHandles,
} from '../three/atelierMannequin';
import { build3DGarmentAssembly } from '../three/atelierGarments';
import {
  createSoftContactShadowTexture,
  createTravertineTexture,
} from '../three/fabricLibrary';
import { resolveGarment3DSpec } from '../three/garment3DSpecs';

interface Atelier3DStageProps {
  profile: VirtualSelfProfile;
  wardrobe: Garment[];
  outfit: OutfitSelection;
  wornList: Garment[];
  lightingMood: LightingMoodId;
  onLightingChange: (mood: LightingMoodId) => void;
  studioScene?: StudioSceneId;
  onStudioSceneChange?: (scene: StudioSceneId) => void;
  dressingEvent?: DressingTransitionEvent | null;
  onCaptureLook: (snapshotUrl: string) => void;
}

type CameraPresetId = 'front' | 'quarter' | 'back' | 'detail';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  front: { label: '正面', pos: [0.0, 0.96, 3.62], target: [0.0, 0.80, 0.0] },
  quarter: { label: '侧45°', pos: [2.36, 0.98, 2.66], target: [0.0, 0.80, 0.0] },
  back: { label: '背面', pos: [0.0, 0.96, -3.62], target: [0.0, 0.80, 0.0] },
  detail: { label: '半身', pos: [0.32, 1.24, 1.68], target: [0.0, 1.15, 0.0] },
};

const FINISH_META: Array<{ id: MannequinFinishId; label: string }> = [
  { id: 'atelier-stone', label: '石膏人台' },
  { id: 'paris-linen', label: '亚麻坯布' },
  { id: 'warm-skin', label: '暖玉分身' },
];

const LIGHTING_CONFIGS: Record<
  LightingMoodId,
  {
    bg: string;
    floorColor: string;
    fogDensity: number;
    keyColor: string;
    keyIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    rimColor: string;
    rimIntensity: number;
    envIntensity: number;
    exposure: number;
  }
> = {
  daylight: {
    bg: '#DDD7CC',
    floorColor: '#CFC8BC',
    fogDensity: 0.048,
    keyColor: '#FFF5E6',
    keyIntensity: 1.72,
    hemiSky: '#EFF3F8',
    hemiGround: '#7C7062',
    hemiIntensity: 0.46,
    rimColor: '#D6E4F7',
    rimIntensity: 0.95,
    envIntensity: 0.42,
    exposure: 0.95,
  },
  golden: {
    bg: '#D8C7B1',
    floorColor: '#C5B199',
    fogDensity: 0.052,
    keyColor: '#FFD096',
    keyIntensity: 2.05,
    hemiSky: '#FFE8C8',
    hemiGround: '#6C5642',
    hemiIntensity: 0.48,
    rimColor: '#FFAC5E',
    rimIntensity: 1.15,
    envIntensity: 0.44,
    exposure: 0.96,
  },
  'runway-dark': {
    bg: '#15171C',
    floorColor: '#1B1E25',
    fogDensity: 0.075,
    keyColor: '#F5F7FF',
    keyIntensity: 2.45,
    hemiSky: '#4B556B',
    hemiGround: '#12141A',
    hemiIntensity: 0.36,
    rimColor: '#B8D0FF',
    rimIntensity: 1.75,
    envIntensity: 0.48,
    exposure: 1.04,
  },
  'tokyo-night': {
    bg: '#131A28',
    floorColor: '#182131',
    fogDensity: 0.075,
    keyColor: '#D0E0FF',
    keyIntensity: 1.95,
    hemiSky: '#3E5E94',
    hemiGround: '#16141F',
    hemiIntensity: 0.45,
    rimColor: '#FF9858',
    rimIntensity: 1.65,
    envIntensity: 0.5,
    exposure: 1.04,
  },
};

// Module-scoped scratch vectors for zero-GC animation updates
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

export const Atelier3DStage = forwardRef<SpatialMirrorHandle, Atelier3DStageProps>(
  function Atelier3DStage(
    {
      profile,
      wornList,
      lightingMood,
      onLightingChange,
      studioScene = DEFAULT_STUDIO_SCENE,
      dressingEvent = null,
      onCaptureLook,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const glbInputRef = useRef<HTMLInputElement | null>(null);

    const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('front');
    const [mannequinFinish, setMannequinFinish] = useState<MannequinFinishId>('atelier-stone');
    const [autoSpin, setAutoSpin] = useState(false);
    const [explodedView, setExplodedView] = useState(false);
    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [customGlbName, setCustomGlbName] = useState<string | null>(null);
    const [glbStatus, setGlbStatus] = useState<string | null>(null);
    const [webglFallback, setWebglFallback] = useState(false);
    const [activeWhisper, setActiveWhisper] = useState<DressingTransitionEvent | null>(null);

    // Three.js persistent scene refs
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const mannequinRef = useRef<MannequinHandles | null>(null);
    const avatarRootRef = useRef<THREE.Group | null>(null);
    const garmentsRootRef = useRef<THREE.Group | null>(null);
    const customGlbRootRef = useRef<THREE.Group | null>(null);
    const prefersReducedMotion = Boolean(useReducedMotion());
    const activeMeshesRef = useRef<
      Map<
        string,
        {
          id: string;
          category: GarmentCategory;
          group: THREE.Group;
          dispose: () => void;
          enterSpring: SpringState;
          springConfig: SpringConfig;
          enterSettled: boolean;
          materials: THREE.Material[];
        }
      >
    >(new Map());
    const exitingMeshesRef = useRef<
      Array<{
        category: GarmentCategory;
        group: THREE.Group;
        dispose: () => void;
        exitSpring: SpringState;
        materials: THREE.Material[];
      }>
    >([]);
    const hasHydratedGarmentsRef = useRef(false);
    const whisperTimerRef = useRef<number | null>(null);
    const lightsRef = useRef<{
      key: THREE.DirectionalLight;
      hemi: THREE.HemisphereLight;
      rim: THREE.DirectionalLight;
      softbox?: THREE.RectAreaLight;
      floorMat: THREE.MeshStandardMaterial;
    } | null>(null);

    const requestRenderRef = useRef<() => void>(() => {});
    const isSoftwareGlRef = useRef(false);
    const autoSpinRef = useRef(false);
    const explodedTargetRef = useRef(0);
    const explodedSpringRef = useRef<SpringState>(createSpringState(0, 0));
    const camTransitionRef = useRef<{
      active: boolean;
      pos: [number, number, number];
      target: [number, number, number];
      posSprings: [SpringState, SpringState, SpringState];
      targetSprings: [SpringState, SpringState, SpringState];
    }>({
      active: false,
      pos: CAMERA_PRESETS.front.pos,
      target: CAMERA_PRESETS.front.target,
      posSprings: [
        createSpringState(CAMERA_PRESETS.front.pos[0]),
        createSpringState(CAMERA_PRESETS.front.pos[1]),
        createSpringState(CAMERA_PRESETS.front.pos[2]),
      ],
      targetSprings: [
        createSpringState(CAMERA_PRESETS.front.target[0]),
        createSpringState(CAMERA_PRESETS.front.target[1]),
        createSpringState(CAMERA_PRESETS.front.target[2]),
      ],
    });

    const wornSpecs = useMemo(
      () => wornList.map((g) => ({ garment: g, spec: resolveGarment3DSpec(g) })),
      [wornList],
    );

    const archetypeSummary = useMemo(
      () => wornSpecs.map((w) => w.spec.archetype).join(','),
      [wornSpecs],
    );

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

    // 1. Mount Three.js Studio Showroom ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();
      isSoftwareGlRef.current = isSoftwareGl;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglFallback(true);
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = LIGHTING_CONFIGS.daylight.exposure;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const initW = Math.max(container.clientWidth, 320);
      const initH = Math.max(container.clientHeight, 360);
      renderer.setSize(initW, initH);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(LIGHTING_CONFIGS.daylight.bg);
      scene.fog = new THREE.FogExp2(LIGHTING_CONFIGS.daylight.bg, LIGHTING_CONFIGS.daylight.fogDensity);
      sceneRef.current = scene;

      // Mandatory PMREM studio environment map on every device, balanced for rich fabric saturation
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = LIGHTING_CONFIGS.daylight.envIntensity;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 30);
      camera.position.set(...CAMERA_PRESETS.front.pos);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.front.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 1.05;
      controls.maxDistance = 4.6;
      controls.minPolarAngle = 0.25;
      controls.maxPolarAngle = Math.PI * 0.52;
      controls.enablePan = true;
      controls.panSpeed = 0.6;
      controls.update();
      controlsRef.current = controls;

      // 3-Point Atelier Lighting Rig + GPU Softbox
      const hemi = new THREE.HemisphereLight(
        LIGHTING_CONFIGS.daylight.hemiSky,
        LIGHTING_CONFIGS.daylight.hemiGround,
        LIGHTING_CONFIGS.daylight.hemiIntensity,
      );
      scene.add(hemi);

      const key = new THREE.DirectionalLight(
        LIGHTING_CONFIGS.daylight.keyColor,
        LIGHTING_CONFIGS.daylight.keyIntensity,
      );
      key.position.set(2.9, 3.2, 2.1);
      if (!isSoftwareGl) {
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.camera.near = 0.5;
        key.shadow.camera.far = 9;
        key.shadow.camera.left = -1.6;
        key.shadow.camera.right = 1.6;
        key.shadow.camera.top = 2.2;
        key.shadow.camera.bottom = -0.6;
        key.shadow.bias = -0.0005;
        key.shadow.normalBias = 0.02;
      }
      scene.add(key);

      const rim = new THREE.DirectionalLight(
        LIGHTING_CONFIGS.daylight.rimColor,
        LIGHTING_CONFIGS.daylight.rimIntensity,
      );
      rim.position.set(-2.5, 2.2, -2.1);
      scene.add(rim);

      let softbox: THREE.RectAreaLight | undefined;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        softbox = new THREE.RectAreaLight('#FFFBF2', 0.85, 1.8, 2.6);
        softbox.position.set(-2.2, 1.5, 1.6);
        softbox.lookAt(0, 1.0, 0);
        scene.add(softbox);
      }

      // Architectural Showroom Plinth & Floor Grounding
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const travertine = createTravertineTexture(maxAniso);
      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: travertine.map,
        bumpMap: travertine.bumpMap,
        bumpScale: 0.004,
        roughness: 0.78,
        metalness: 0.04,
      });

      const brassRingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#C9A86A'),
        metalness: 0.88,
        roughness: 0.24,
        clearcoat: 0.25,
      });

      const showroomFloorGeo = new THREE.CircleGeometry(9, 48);
      showroomFloorGeo.rotateX(-Math.PI / 2);
      const showroomFloorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(LIGHTING_CONFIGS.daylight.floorColor),
        roughness: 0.9,
        metalness: 0.02,
      });
      const showroomFloor = new THREE.Mesh(showroomFloorGeo, showroomFloorMat);
      showroomFloor.position.y = -0.102;
      showroomFloor.receiveShadow = true;
      scene.add(showroomFloor);
      lightsRef.current = { key, hemi, rim, softbox, floorMat: showroomFloorMat };

      // Tiered travertine plinth (top flush at y = 0)
      const plinthTopGeo = new THREE.CylinderGeometry(0.68, 0.71, 0.06, 56);
      const plinthTop = new THREE.Mesh(plinthTopGeo, plinthMat);
      plinthTop.position.y = -0.03;
      plinthTop.receiveShadow = true;
      scene.add(plinthTop);

      const plinthBaseGeo = new THREE.CylinderGeometry(0.84, 0.88, 0.042, 56);
      const plinthBase = new THREE.Mesh(plinthBaseGeo, plinthMat);
      plinthBase.position.y = -0.081;
      plinthBase.receiveShadow = true;
      scene.add(plinthBase);

      // Brushed brass perimeter ring on plinth edge
      const brassRingGeo = new THREE.TorusGeometry(0.682, 0.005, 10, 64);
      brassRingGeo.rotateX(Math.PI / 2);
      const brassRing = new THREE.Mesh(brassRingGeo, brassRingMat);
      brassRing.position.y = -0.002;
      scene.add(brassRing);

      // Soft contact shadow disc directly under mannequin feet
      const shadowTex = createSoftContactShadowTexture();
      const contactShadowGeo = new THREE.CircleGeometry(0.46, 36);
      contactShadowGeo.rotateX(-Math.PI / 2);
      const contactShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      });
      const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
      contactShadow.position.y = 0.003;
      scene.add(contactShadow);

      // Avatar & Garments Turntable Root (rotates cleanly during 360° runway spin)
      const avatarRoot = new THREE.Group();
      avatarRoot.name = 'atelier-turntable-root';
      scene.add(avatarRoot);
      avatarRootRef.current = avatarRoot;

      const mannequin = buildCoutureMannequin(profile, 'atelier-stone', maxAniso);
      avatarRoot.add(mannequin.group);
      mannequinRef.current = mannequin;

      const garmentsRoot = new THREE.Group();
      garmentsRoot.name = 'atelier-garments-root';
      avatarRoot.add(garmentsRoot);
      garmentsRootRef.current = garmentsRoot;

      const customGlbRoot = new THREE.Group();
      customGlbRoot.name = 'atelier-custom-glb-root';
      customGlbRoot.visible = false;
      avatarRoot.add(customGlbRoot);
      customGlbRootRef.current = customGlbRoot;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // On-demand render scheduler with Software-WebGL afterDraw pacing
      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();
      let unmounted = false;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 32);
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
            frameId = window.setTimeout(cb, 32);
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

          // Smooth spring-driven camera preset transition (auto-cancels on arrival or user drag)
          if (camTransitionRef.current.active) {
            const ct = camTransitionRef.current;
            _camGoalPos.set(...ct.pos);
            _camGoalTarget.set(...ct.target);
            if (isSoftwareGl) {
              camera.position.copy(_camGoalPos);
              controls.target.copy(_camGoalTarget);
              ct.active = false;
            } else {
              const p0 = stepSpringInPlace(ct.posSprings[0], ct.pos[0], ATELIER_SPRINGS.cameraGlide, dt);
              const p1 = stepSpringInPlace(ct.posSprings[1], ct.pos[1], ATELIER_SPRINGS.cameraGlide, dt);
              const p2 = stepSpringInPlace(ct.posSprings[2], ct.pos[2], ATELIER_SPRINGS.cameraGlide, dt);
              const t0 = stepSpringInPlace(ct.targetSprings[0], ct.target[0], ATELIER_SPRINGS.cameraGlide, dt);
              const t1 = stepSpringInPlace(ct.targetSprings[1], ct.target[1], ATELIER_SPRINGS.cameraGlide, dt);
              const t2 = stepSpringInPlace(ct.targetSprings[2], ct.target[2], ATELIER_SPRINGS.cameraGlide, dt);
              camera.position.set(ct.posSprings[0].value, ct.posSprings[1].value, ct.posSprings[2].value);
              controls.target.set(ct.targetSprings[0].value, ct.targetSprings[1].value, ct.targetSprings[2].value);
              if (p0 && p1 && p2 && t0 && t1 && t2) {
                camera.position.copy(_camGoalPos);
                controls.target.copy(_camGoalTarget);
                ct.active = false;
              } else {
                needsMore = true;
              }
            }
          }

          // Smooth spring-driven exploded-layer inspection + incremental garment wear/remove drape choreography
          const expTarget = explodedTargetRef.current;
          let expMoving = false;
          if (isSoftwareGl) {
            if (Math.abs(explodedSpringRef.current.value - expTarget) > 0.001) {
              explodedSpringRef.current.value = expTarget;
              explodedSpringRef.current.velocity = 0;
              expMoving = true;
            }
          } else {
            const expWasActive =
              Math.abs(explodedSpringRef.current.value - expTarget) > 0.001 ||
              Math.abs(explodedSpringRef.current.velocity) > 0.002;
            if (expWasActive) {
              const settled = stepSpringInPlace(
                explodedSpringRef.current,
                expTarget,
                ATELIER_SPRINGS.cameraGlide,
                dt,
              );
              expMoving = true;
              if (!settled) needsMore = true;
            }
          }
          const e = explodedSpringRef.current.value;

          // Step entering garment spring-drape transitions (weighted fabric drop onto shoulders / rise on lower/shoes)
          for (const entry of activeMeshesRef.current.values()) {
            const layer = (entry.group.userData.layerOrder as number | undefined) ?? 1;
            const basePosY = layer === 3 ? e * 0.02 : layer === 2 ? -e * 0.025 : 0;
            const basePosZ = layer === 3 ? e * 0.14 : layer === 2 ? e * 0.04 : -e * 0.03;
            const baseScaleXZ = layer === 3 ? 1 + e * 0.06 : layer === 2 ? 1 + e * 0.02 : 1;

            if (!entry.enterSettled) {
              if (isSoftwareGl) {
                entry.enterSpring.value = 1.0;
                entry.enterSpring.velocity = 0;
                entry.enterSettled = true;
              } else {
                entry.enterSettled = stepSpringInPlace(
                  entry.enterSpring,
                  1.0,
                  entry.springConfig,
                  dt,
                );
              }
              const sVal = entry.enterSpring.value;
              // Signed remainder preserves subtle ~2-3% tailored-fabric elastic cushion on landing
              const inv = 1.0 - sVal;
              const startDy =
                entry.category === 'shoes'
                  ? -0.042
                  : entry.category === 'bottom'
                    ? -0.058
                    : 0.076;
              entry.group.position.set(0, basePosY + startDy * inv, basePosZ + 0.026 * inv);
              const s = Math.max(0.92, baseScaleXZ + 0.038 * inv);
              const sy = Math.max(0.94, 1 - 0.022 * inv);
              entry.group.scale.set(s, sy, s);
              const alpha = entry.enterSettled ? 1.0 : Math.min(1.0, Math.max(0.0, sVal * 1.14));
              for (const mat of entry.materials) {
                mat.transparent = !entry.enterSettled && alpha < 0.995;
                mat.opacity = alpha;
              }
              if (!entry.enterSettled) {
                needsMore = true;
              }
            } else if (expMoving) {
              entry.group.position.set(0, basePosY, basePosZ);
              entry.group.scale.set(baseScaleXZ, 1, baseScaleXZ);
            }
          }

          // Step exiting garment spring lift-off & dissolve transitions, then cleanly dispose
          if (exitingMeshesRef.current.length > 0) {
            const remaining: typeof exitingMeshesRef.current = [];
            for (const ex of exitingMeshesRef.current) {
              const settled = isSoftwareGl
                ? true
                : stepSpringInPlace(ex.exitSpring, 1.0, ATELIER_SPRINGS.garmentRemove, dt);
              const p = Math.min(1.0, Math.max(0.0, ex.exitSpring.value));
              const liftDy = ex.category === 'shoes' ? -0.036 : 0.062;
              ex.group.position.set(0, liftDy * p, 0.048 * p);
              const s = 1 + 0.046 * p;
              ex.group.scale.set(s, 1, s);
              for (const mat of ex.materials) {
                mat.transparent = true;
                mat.opacity = Math.max(0, 1 - p * 1.08);
              }
              if (settled || p >= 0.995) {
                garmentsRoot.remove(ex.group);
                ex.dispose();
              } else {
                remaining.push(ex);
                needsMore = true;
              }
            }
            exitingMeshesRef.current = remaining;
          }

          // Smooth 360° runway auto-spin
          if (autoSpinRef.current && !isSoftwareGl) {
            avatarRoot.rotation.y += dt * 0.65;
            needsMore = true;
          }

          controls.update();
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

      const onControlStart = () => {
        camTransitionRef.current.active = false;
      };
      const onControlChange = () => {
        requestRender();
      };
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        const w = Math.max(240, Math.floor(entry.contentRect.width));
        const h = Math.max(280, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      resizeObserver.observe(container);

      requestRender();

      return () => {
        unmounted = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.dispose();
        mannequin.dispose();
        for (const entry of activeMeshesRef.current.values()) {
          entry.dispose();
        }
        activeMeshesRef.current.clear();
        for (const ex of exitingMeshesRef.current) {
          ex.dispose();
        }
        exitingMeshesRef.current = [];
        travertine.map.dispose();
        travertine.bumpMap.dispose();
        shadowTex.dispose();
        plinthMat.dispose();
        brassRingMat.dispose();
        showroomFloorMat.dispose();
        contactShadowMat.dispose();
        showroomFloorGeo.dispose();
        plinthTopGeo.dispose();
        plinthBaseGeo.dispose();
        brassRingGeo.dispose();
        contactShadowGeo.dispose();
        envTex.dispose();
        renderer.dispose();
      };
    }, []);

    // 2. Incrementally Diff & Animate 3D Garment Assemblies whenever wornList changes
    useEffect(() => {
      const garmentsRoot = garmentsRootRef.current;
      const renderer = rendererRef.current;
      if (!garmentsRoot || !renderer) return;

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const shouldAnimate =
        hasHydratedGarmentsRef.current && !isSoftwareGlRef.current && !reducedMotion;

      const nextIds = new Set(wornList.map((g) => g.id));

      // Move removed garments into smooth lift-and-dissolve exit queue
      for (const [id, entry] of activeMeshesRef.current.entries()) {
        if (nextIds.has(id)) continue;
        activeMeshesRef.current.delete(id);
        if (shouldAnimate) {
          exitingMeshesRef.current.push({
            category: entry.category,
            group: entry.group,
            dispose: entry.dispose,
            exitSpring: createSpringState(0, 0.55),
            materials: entry.materials,
          });
        } else {
          garmentsRoot.remove(entry.group);
          entry.dispose();
        }
      }

      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const sorted = [...wornList].sort(
        (a, b) => resolveGarment3DSpec(a).layerOrder - resolveGarment3DSpec(b).layerOrder,
      );

      for (const item of sorted) {
        if (activeMeshesRef.current.has(item.id)) continue;
        const built = build3DGarmentAssembly(item, maxAniso);
        applyBodyMorphToGroup(built.group, profile);

        const materials: THREE.Material[] = [];
        built.group.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh || !mesh.material) return;
          if (Array.isArray(mesh.material)) {
            for (const m of mesh.material) materials.push(m);
          } else {
            materials.push(mesh.material);
          }
        });

        const springCfg = resolveDressingSpringConfig('wear', item.category);
        if (shouldAnimate) {
          for (const mat of materials) {
            mat.transparent = true;
            mat.opacity = 0;
          }
        }

        garmentsRoot.add(built.group);
        activeMeshesRef.current.set(item.id, {
          id: item.id,
          category: item.category,
          group: built.group,
          dispose: built.dispose,
          enterSpring: shouldAnimate ? createSpringState(0.0, 0.45) : createSpringState(1.0, 0),
          springConfig: springCfg,
          enterSettled: !shouldAnimate,
          materials,
        });
      }

      hasHydratedGarmentsRef.current = true;

      // Re-apply exploded state on settled garments if active
      const e = explodedSpringRef.current.value;
      if (e > 0.002) {
        for (const entry of activeMeshesRef.current.values()) {
          if (!entry.enterSettled) continue;
          const layer = (entry.group.userData.layerOrder as number | undefined) ?? 1;
          if (layer === 3) {
            entry.group.position.set(0, e * 0.02, e * 0.14);
            entry.group.scale.set(1 + e * 0.06, 1, 1 + e * 0.06);
          } else if (layer === 2) {
            entry.group.position.set(0, -e * 0.025, e * 0.04);
            entry.group.scale.set(1 + e * 0.02, 1, 1 + e * 0.02);
          } else {
            entry.group.position.set(0, 0, -e * 0.03);
          }
        }
      }

      // Force immediate render after garment swap so rapid clicks always show the latest outfit
      if (isSoftwareGlRef.current && sceneRef.current && cameraRef.current) {
        controlsRef.current?.update();
        renderer.render(sceneRef.current, cameraRef.current);
      }
      requestRenderRef.current();
    }, [wornList]);

    // Brief editorial whisper feedback on 3D mannequin garment changes
    useEffect(() => {
      if (!dressingEvent) return;
      setActiveWhisper(dressingEvent);
      if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
      whisperTimerRef.current = window.setTimeout(() => {
        setActiveWhisper((curr) => (curr?.id === dressingEvent.id ? null : curr));
      }, 1550);
      return () => {
        if (whisperTimerRef.current) window.clearTimeout(whisperTimerRef.current);
      };
    }, [dressingEvent]);

    // 3. Live Body Calibration Morphing & Mannequin Surface Finish
    useEffect(() => {
      const mannequin = mannequinRef.current;
      const garmentsRoot = garmentsRootRef.current;
      if (mannequin) {
        mannequin.updateFinish(mannequinFinish, profile);
        applyBodyMorphToGroup(mannequin.group, profile);
      }
      if (garmentsRoot) {
        applyBodyMorphToGroup(garmentsRoot, profile);
      }
      requestRenderRef.current();
    }, [profile, mannequinFinish]);

    // 4. Sync Studio Lighting Mood + Independent Studio Scene Palette
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      const lights = lightsRef.current;
      if (!scene || !renderer || !lights) return;

      const cfg = LIGHTING_CONFIGS[lightingMood];
      const sceneSpec = resolveStudioScene(studioScene);
      const useSceneColors = lightingMood === 'daylight';
      const activeBg = useSceneColors ? sceneSpec.stage3dBgHex : cfg.bg;
      const activeFloor = useSceneColors ? sceneSpec.stage3dFloorHex : cfg.floorColor;

      scene.background = new THREE.Color(activeBg);
      scene.fog = new THREE.FogExp2(activeBg, cfg.fogDensity);
      scene.environmentIntensity = cfg.envIntensity;
      renderer.toneMappingExposure = cfg.exposure;

      lights.key.color.set(cfg.keyColor);
      lights.key.intensity = cfg.keyIntensity;
      lights.hemi.color.set(cfg.hemiSky);
      lights.hemi.groundColor.set(cfg.hemiGround);
      lights.hemi.intensity = cfg.hemiIntensity;
      lights.rim.color.set(cfg.rimColor);
      lights.rim.intensity = cfg.rimIntensity;
      lights.floorMat.color.set(activeFloor);

      if (lights.softbox) {
        lights.softbox.color.set(lightingMood === 'tokyo-night' ? '#9EC5FF' : '#FFF8EC');
        lights.softbox.intensity = lightingMood === 'runway-dark' ? 0.85 : 0.95;
      }
      requestRenderRef.current();
    }, [lightingMood, studioScene]);

    // 5. Sync Auto-Spin & Exploded Layer View
    useEffect(() => {
      autoSpinRef.current = autoSpin;
      if (autoSpin && isSoftwareGlRef.current && avatarRootRef.current) {
        avatarRootRef.current.rotation.y += Math.PI * 0.25;
      }
      requestRenderRef.current();
    }, [autoSpin]);

    useEffect(() => {
      explodedTargetRef.current = explodedView ? 1 : 0;
      requestRenderRef.current();
    }, [explodedView]);

    const handleSelectCameraPreset = (presetId: CameraPresetId) => {
      setCameraPreset(presetId);
      const p = CAMERA_PRESETS[presetId];
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      const prev = camTransitionRef.current;
      camTransitionRef.current = {
        active: true,
        pos: p.pos,
        target: p.target,
        posSprings: cam
          ? [
              createSpringState(cam.position.x, prev.active ? prev.posSprings[0].velocity : 0),
              createSpringState(cam.position.y, prev.active ? prev.posSprings[1].velocity : 0),
              createSpringState(cam.position.z, prev.active ? prev.posSprings[2].velocity : 0),
            ]
          : prev.posSprings,
        targetSprings: ctrl
          ? [
              createSpringState(ctrl.target.x, prev.active ? prev.targetSprings[0].velocity : 0),
              createSpringState(ctrl.target.y, prev.active ? prev.targetSprings[1].velocity : 0),
              createSpringState(ctrl.target.z, prev.active ? prev.targetSprings[2].velocity : 0),
            ]
          : prev.targetSprings,
      };
      requestRenderRef.current();
    };

    const handleResetView = () => {
      setAutoSpin(false);
      setExplodedView(false);
      if (avatarRootRef.current) {
        avatarRootRef.current.rotation.y = 0;
      }
      handleSelectCameraPreset('front');
    };

    const handleImportGlb = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!/\.(glb|gltf)$/i.test(file.name)) {
        setGlbStatus('请选择 Blender / CLO3D 导出的 .glb 或 .gltf 文件');
        return;
      }

      const customRoot = customGlbRootRef.current;
      const mannequin = mannequinRef.current;
      const garmentsRoot = garmentsRootRef.current;
      if (!customRoot || !mannequin || !garmentsRoot) return;

      setGlbStatus('正在载入 3D 模型…');
      const blobUrl = URL.createObjectURL(file);
      const loader = new GLTFLoader();
      loader.load(
        blobUrl,
        (gltf) => {
          URL.revokeObjectURL(blobUrl);
          while (customRoot.children.length > 0) {
            customRoot.remove(customRoot.children[0]);
          }
          const model = gltf.scene;
          model.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          // Auto-scale to 1.70m couture mannequin stature & ground flush at y = 0
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const scale = size.y > 0.001 ? 1.7 / size.y : 1;
          model.scale.setScalar(scale);
          model.position.set(
            -center.x * scale,
            -box.min.y * scale,
            -center.z * scale,
          );

          customRoot.add(model);
          customRoot.visible = true;
          mannequin.group.visible = false;
          garmentsRoot.visible = false;
          setCustomGlbName(file.name);
          setGlbStatus(null);
          requestRenderRef.current();
        },
        undefined,
        () => {
          URL.revokeObjectURL(blobUrl);
          setGlbStatus('模型解析失败，请确认导出为标准 GLB 格式');
        },
      );
    };

    const handleRestoreDefaultMannequin = () => {
      const customRoot = customGlbRootRef.current;
      const mannequin = mannequinRef.current;
      const garmentsRoot = garmentsRootRef.current;
      if (!customRoot || !mannequin || !garmentsRoot) return;

      while (customRoot.children.length > 0) {
        customRoot.remove(customRoot.children[0]);
      }
      customRoot.visible = false;
      mannequin.group.visible = true;
      garmentsRoot.visible = true;
      setCustomGlbName(null);
      setGlbStatus(null);
      requestRenderRef.current();
    };

    const handleCapture = () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return;
      renderer.render(scene, camera);
      onCaptureLook(renderer.domElement.toDataURL('image/png'));
    };

    const isDarkScene = lightingMood === 'runway-dark' || lightingMood === 'tokyo-night';

    return (
      <div
        data-testid="atelier-3d-stage"
        data-lighting={lightingMood}
        data-garment-count={wornList.length}
        data-archetypes={archetypeSummary}
        data-mannequin-finish={mannequinFinish}
        data-exploded={explodedView ? 'true' : 'false'}
        data-custom-glb={customGlbName ?? ''}
        className="relative w-full h-full select-none overflow-hidden"
        style={{ backgroundColor: LIGHTING_CONFIGS[lightingMood].bg }}
      >
        {/* Isolated Three.js WebGL Mount Container (zero React children inside) */}
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="衣序 3D 高定人台试衣画布，支持360度拖拽旋转与滚轮缩放"
        />

        {webglFallback && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#E8E4DC] text-[#1C1B19] p-6 text-center">
            <div className="max-w-xs space-y-2">
              <Box className="w-6 h-6 mx-auto text-[#7A756B]" />
              <p className="text-sm font-medium">当前环境未启用 WebGL 3D 渲染</p>
              <p className="text-xs text-[#6B665D]">可切换上方「2.5D 实拍」继续试穿体验。</p>
            </div>
          </div>
        )}

        {/* Minimal Top-Left Spec Badge (solid/rgba surface, zero backdrop-blur over WebGL) */}
        <div
          className={`pointer-events-none absolute top-3.5 left-3.5 z-10 px-3 py-2 rounded-lg border text-[11px] leading-snug ${
            isDarkScene
              ? 'bg-[#17191E]/90 border-white/15 text-[#F2EFE9]'
              : 'bg-[#F8F6F1]/92 border-[#1C1B19]/12 text-[#1C1B19]'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <span>3D 高定试衣台</span>
            <span className="opacity-40">·</span>
            <span className="opacity-75">
              {customGlbName ? `已载入 ${customGlbName}` : `已叠穿 ${wornList.length} 件真 3D 廓形`}
            </span>
          </div>
          <div className="mt-0.5 font-mono text-[10px] opacity-65">
            {profile.heightCm}cm / 肩{profile.shoulderCm} / 腰{profile.waistCm} / 臀{profile.hipCm} · 拖拽360°旋转
          </div>
        </div>

        {/* Quiet Editorial Dressing Whisper on 3D Stage (spring-animated) */}
        <AnimatePresence mode="wait">
          {activeWhisper && (
            <motion.div
              key={activeWhisper.id}
              role="status"
              aria-live="polite"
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
                isDarkScene
                  ? 'bg-[#17191E]/94 border-white/16 text-[#F2EFE9]'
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

        {/* Custom GLB Banner / Error Notice */}
        {(customGlbName || glbStatus) && (
          <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1A1918]/92 text-[#F7F5F0] text-xs border border-white/15">
            <span>{glbStatus ?? `Blender 模型：${customGlbName}`}</span>
            {customGlbName && (
              <button
                type="button"
                onClick={handleRestoreDefaultMannequin}
                className="underline underline-offset-2 text-[#E5C992] hover:text-white cursor-pointer"
              >
                恢复人台
              </button>
            )}
          </div>
        )}

        {/* Hidden GLB File Input for Blender / CLO3D Asset Import */}
        <input
          ref={glbInputRef}
          type="file"
          accept=".glb,.gltf"
          onChange={handleImportGlb}
          className="hidden"
          aria-label="导入 Blender 或 CLO3D 的 GLB 模型文件"
        />

        {/* Collapsible Single-Row Bottom Control Dock (Keeps Shoes & Travertine Plinth Unobstructed) */}
        <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[98%]">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            aria-label={dockCollapsed ? '展开 3D 试衣控制条' : '收起 3D 试衣控制条'}
            className={`mb-1 px-2 py-0.5 rounded-md border text-[10px] flex items-center gap-1 transition-colors cursor-pointer ${
              isDarkScene
                ? 'bg-[#181A20]/90 border-white/15 text-[#E8E4DC] hover:bg-[#23262F]'
                : 'bg-[#F8F6F1]/92 border-[#1C1B19]/15 text-[#3A3834] hover:bg-white'
            }`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" />
                <span>展开控制</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" />
                <span>收起</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div
              className={`flex flex-nowrap items-center justify-center gap-1 px-2 py-1.5 rounded-xl border shadow-sm overflow-x-auto max-w-full ${
                isDarkScene
                  ? 'bg-[#17191F]/94 border-white/15 text-[#F4F1EA]'
                  : 'bg-[#FAF8F4]/95 border-[#1C1B19]/14 text-[#1C1B19]'
              }`}
            >
              {/* Camera Angle Presets */}
              <div className="flex items-center gap-0.5 pr-1 border-r border-current/12 shrink-0">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectCameraPreset(id)}
                    className={`px-1.5 py-1 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      cameraPreset === id
                        ? isDarkScene
                          ? 'bg-[#F4F1EA] text-[#17191F]'
                          : 'bg-[#1C1B19] text-[#F9F7F3]'
                        : 'opacity-75 hover:opacity-100 hover:bg-current/8'
                    }`}
                  >
                    {CAMERA_PRESETS[id].label}
                  </button>
                ))}
              </div>

              {/* 360 Spin + Exploded Layer Inspection */}
              <div className="flex items-center gap-0.5 pr-1 border-r border-current/12 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoSpin((s) => !s)}
                  aria-pressed={autoSpin}
                  className={`px-1.5 py-1 rounded-md text-[10.5px] flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    autoSpin
                      ? 'bg-[#8F6F42] text-white'
                      : 'opacity-80 hover:opacity-100 hover:bg-current/8'
                  }`}
                >
                  {autoSpin ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>360°</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExplodedView((v) => !v)}
                  aria-pressed={explodedView}
                  className={`px-1.5 py-1 rounded-md text-[10.5px] flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                    explodedView
                      ? 'bg-[#8F6F42] text-white'
                      : 'opacity-80 hover:opacity-100 hover:bg-current/8'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>分层</span>
                </button>
              </div>

              {/* Mannequin Finish Selector */}
              <div className="flex items-center gap-0.5 pr-1 border-r border-current/12 shrink-0">
                {FINISH_META.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMannequinFinish(f.id)}
                    className={`px-1.5 py-1 rounded-md text-[10.5px] whitespace-nowrap transition-colors cursor-pointer ${
                      mannequinFinish === f.id
                        ? isDarkScene
                          ? 'bg-white/20 text-white font-medium'
                          : 'bg-[#1C1B19]/10 text-[#1C1B19] font-medium'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Lighting Mood Swatches */}
              <div className="flex items-center gap-1 pr-1 border-r border-current/12 shrink-0">
                {(Object.keys(LIGHTING_META) as LightingMoodId[]).map((mood) => {
                  const meta = LIGHTING_META[mood];
                  const active = lightingMood === mood;
                  return (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => onLightingChange(mood)}
                      aria-label={`切换灯效：${meta.label}`}
                      title={meta.label}
                      className={`w-4 h-4 rounded-full border transition-transform cursor-pointer ${
                        active ? 'scale-110 ring-2 ring-[#8F6F42]' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: meta.swatch,
                        borderColor: isDarkScene ? 'rgba(255,255,255,0.4)' : 'rgba(28,27,25,0.28)',
                      }}
                    />
                  );
                })}
              </div>

              {/* Blender GLB Import + Reset + Snapshot */}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => glbInputRef.current?.click()}
                  title="导入 Blender / CLO3D 导出的 .glb 3D 模型"
                  className="px-1.5 py-1 rounded-md text-[10.5px] flex items-center gap-1 whitespace-nowrap opacity-85 hover:opacity-100 hover:bg-current/8 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>GLB</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetView}
                  aria-label="重置 3D 视角"
                  title="重置视角"
                  className="p-1 rounded-md opacity-75 hover:opacity-100 hover:bg-current/8 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={handleCapture}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    isDarkScene
                      ? 'bg-[#F4F1EA] text-[#17191F] hover:bg-white'
                      : 'bg-[#1C1B19] text-[#F9F7F3] hover:bg-[#32302D]'
                  }`}
                >
                  <Camera className="w-3 h-3" />
                  <span>定格</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  },
);
