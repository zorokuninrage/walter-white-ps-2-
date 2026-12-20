import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  buildFullBodyRig,
  createPs2BodyTextures,
  type FullBodyRig,
} from '../bust/bodyGeometry';
import { buildWireGlasses } from '../bust/glassesGeometry';
import { buildPorkPieHat } from '../bust/hatGeometry';
import { buildBareHeadGeometry, countGeometryTriangles } from '../bust/headGeometry';
import { buildJacketBust } from '../bust/jacketGeometry';
import { buildLabScenery } from '../bust/labScenery';
import { evaluateWalkAndTalkPose, textToVisemeTrack, type VisemeTrack } from '../bust/lipSync';
import { loadPs2AtlasTextures, type Ps2AtlasTextures } from '../bust/textureAtlas';
import {
  CAMERA_PRESETS,
  type BustStats,
  type BustViewerState,
  type CameraPresetKey,
  type SceneryMode,
  type TextureFilterMode,
} from '../bust/types';

interface BustViewportProps {
  state: BustViewerState;
  cameraRequestToken: number;
  onStatsReady: (stats: BustStats) => void;
  onAtlasError: (msg: string) => void;
}

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _neckPivot = new THREE.Vector3(0, 0.036, -0.014);
const _headEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _headQuat = new THREE.Quaternion();
const _restQuat = new THREE.Quaternion();
const _offsetVec = new THREE.Vector3();
const _xAxis = new THREE.Vector3(1, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function countGroupTriangles(obj: THREE.Object3D): number {
  let tris = 0;
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && !child.userData.isWireOverlay) {
      tris += countGeometryTriangles((child as THREE.Mesh).geometry);
    }
  });
  return tris;
}

export function BustViewport({
  state,
  cameraRequestToken,
  onStatsReady,
  onAtlasError,
}: BustViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<BustViewerState>(state);
  stateRef.current = state;

  const callbacksRef = useRef({ onStatsReady, onAtlasError });
  callbacksRef.current = { onStatsReady, onAtlasError };

  const controlsApiRef = useRef<{
    applyState: (s: BustViewerState) => void;
    jumpToCamera: (preset: CameraPresetKey, immediate?: boolean) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Authentic 1998-2002 PS2 tone pipeline (no modern cinematic bloom or PBR gloss)
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x3a3830);

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.05,
      36,
    );
    const initPreset = CAMERA_PRESETS[stateRef.current.cameraPreset];
    camera.position.set(...initPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.34;
    controls.maxDistance = 5.4;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();

    // -------------------------------------------------------------------------
    // AUTHENTIC 1998-2002 PS2 LIGHTING RIG (Adapts cleanly to Lab / Superlab / Studio)
    // -------------------------------------------------------------------------
    const keyLight = new THREE.DirectionalLight(0xfff2e0, 1.55);
    keyLight.position.set(1.5, 2.2, 2.5);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight(0xc8d8ea, 0x3b3532, 0.92);
    scene.add(fillLight);

    const subtleBackFill = new THREE.DirectionalLight(0xb8cbe0, 0.42);
    subtleBackFill.position.set(-1.5, 1.1, -2.0);
    scene.add(subtleBackFill);

    // -------------------------------------------------------------------------
    // RESTORED PS2 SECRET LAB & SUPERLAB SCENERY (Grounded at y = -1.36)
    // -------------------------------------------------------------------------
    const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const labScenery = buildLabScenery(maxAniso);
    scene.add(labScenery.root);

    // -------------------------------------------------------------------------
    // CHARACTER MATERIALS (Pure Matte PS2 Lambert Lighting)
    // -------------------------------------------------------------------------
    const bodyTextures = createPs2BodyTextures();

    const headMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
    });
    const mouthCavityMat = new THREE.MeshBasicMaterial({
      color: 0x19090a,
      side: THREE.BackSide,
    });
    const teethMat = new THREE.MeshLambertMaterial({
      color: 0xc2b8a6,
      flatShading: true,
    });

    const hatFeltMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    });
    const hatRibbonMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      flatShading: true,
    });
    const hatUnderMat = new THREE.MeshLambertMaterial({
      color: 0x161618,
      flatShading: true,
      side: THREE.DoubleSide,
    });

    const glassesWireMat = new THREE.MeshLambertMaterial({
      color: 0x8e9296,
      flatShading: true,
    });
    const glassesTipMat = new THREE.MeshLambertMaterial({
      color: 0x3a2b22,
      flatShading: true,
    });
    const glassesPadMat = new THREE.MeshLambertMaterial({
      color: 0xd6d2c9,
      transparent: true,
      opacity: 0.55,
    });
    const glassesLensMat = new THREE.MeshLambertMaterial({
      color: 0xdbe4ec,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const suedeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const cuffMat = new THREE.MeshLambertMaterial({
      color: 0x3d2c1e,
      vertexColors: true,
    });
    const oliveShirtMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const whiteTeeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    const zipperMat = new THREE.MeshLambertMaterial({
      color: 0x625a52,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const khakiMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: bodyTextures.khakiBilinear,
      vertexColors: true,
    });
    const beltMat = new THREE.MeshLambertMaterial({
      color: 0x342216,
      vertexColors: true,
    });
    const buckleMat = new THREE.MeshLambertMaterial({
      color: 0x8c7a56,
      vertexColors: true,
    });
    const handSkinMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: bodyTextures.handBilinear,
      vertexColors: true,
    });
    const bootSuedeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: bodyTextures.bootBilinear,
      vertexColors: true,
    });
    const bootSoleMat = new THREE.MeshLambertMaterial({
      color: 0x3a332b,
      vertexColors: true,
    });

    const wireOverlayMat = new THREE.MeshBasicMaterial({
      color: 0xd6eef8,
      wireframe: true,
      transparent: true,
      opacity: 0.52,
      depthTest: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // -------------------------------------------------------------------------
    // ASSEMBLE MODULAR CHARACTER GROUP (Head, Hat, Glasses, Jacket, Articulated Full Body)
    // -------------------------------------------------------------------------
    const bustGroup = new THREE.Group();
    bustGroup.name = 'heisenbergBust';
    scene.add(bustGroup);

    // Child 1: Bare Bald Head & Neck (<= 800 tris + 5 lip-sync morph targets + smooth anatomical ears)
    const bareHeadGeo = buildBareHeadGeometry();
    const bareHeadMesh = new THREE.Mesh(bareHeadGeo, headMat);
    bareHeadMesh.name = 'bareHead';
    bareHeadMesh.updateMorphTargets();
    bustGroup.add(bareHeadMesh);

    const mouthCavityGeo = new THREE.CylinderGeometry(0.024, 0.022, 0.032, 6, 1, false);
    mouthCavityGeo.scale(1.55, 1.0, 1.0);
    const mouthCavityMesh = new THREE.Mesh(mouthCavityGeo, mouthCavityMat);
    mouthCavityMesh.name = 'mouthOralCavity';
    mouthCavityMesh.position.set(0, 0.095, 0.068);
    mouthCavityMesh.visible = false;
    bareHeadMesh.add(mouthCavityMesh);

    const teethGeo = new THREE.CylinderGeometry(0.0215, 0.021, 0.0044, 5, 1, true, -0.76, 1.52);
    const upperTeethMesh = new THREE.Mesh(teethGeo, teethMat);
    upperTeethMesh.name = 'upperTeethRidge';
    upperTeethMesh.position.set(0, 0.1008, 0.0672);
    upperTeethMesh.visible = false;
    bareHeadMesh.add(upperTeethMesh);

    // Child 2: Pork Pie Hat
    const porkPieHat = buildPorkPieHat({
      feltMat: hatFeltMat,
      ribbonMat: hatRibbonMat,
      brimUnderMat: hatUnderMat,
    });
    bustGroup.add(porkPieHat);

    // Child 3: Thin Wire-Rim Glasses
    const wireGlasses = buildWireGlasses({
      wireMat: glassesWireMat,
      tipMat: glassesTipMat,
      lensMat: glassesLensMat,
      padMat: glassesPadMat,
    });
    bustGroup.add(wireGlasses);

    // Child 4: Full-Torso Brown Suede Jacket + Striped Olive Shirt + White Tee
    const jacketBust = buildJacketBust({
      suedeMat,
      oliveShirtMat,
      whiteTeeMat,
      zipperMat,
    });
    bustGroup.add(jacketBust);

    // Child 5: Articulated Full-Body Arms, Hands, Pelvis, Khaki Trousers & Wallabee Boots
    const bodyRig: FullBodyRig = buildFullBodyRig({
      suedeMat,
      cuffMat,
      khakiMat,
      beltMat,
      buckleMat,
      handSkinMat,
      bootSuedeMat,
      bootSoleMat,
    });
    bustGroup.add(bodyRig.root);

    // Base rest offsets for clean exploded-view & neck-pivoted head animation
    const baseOffsets = {
      hatPos: porkPieHat.position.clone(),
      hatRotX: porkPieHat.rotation.x,
      glassesPos: wireGlasses.position.clone(),
      jacketY: jacketBust.position.y,
      pelvisY: bodyRig.pelvisGroup.position.y,
    };

    // Attach wireframe overlays to every mesh in the modular character
    const wireOverlays: THREE.Mesh[] = [];
    let headWireOverlay: THREE.Mesh | null = null;
    bustGroup.traverse((obj) => {
      if (
        (obj as THREE.Mesh).isMesh &&
        !obj.userData.isWireOverlay &&
        obj !== upperTeethMesh &&
        obj !== mouthCavityMesh
      ) {
        const mesh = obj as THREE.Mesh;
        const overlay = new THREE.Mesh(mesh.geometry, wireOverlayMat);
        overlay.userData.isWireOverlay = true;
        overlay.visible = stateRef.current.wireframe;
        overlay.renderOrder = 6;
        if (mesh === bareHeadMesh) {
          overlay.updateMorphTargets();
          headWireOverlay = overlay;
        }
        mesh.add(overlay);
        wireOverlays.push(overlay);
      }
    });

    // Report exact modular triangle counts (head + teeth stays cleanly inside 500-800 budget!)
    const headTriangles = countGroupTriangles(bareHeadMesh);
    const hatTriangles = countGroupTriangles(porkPieHat);
    const glassesTriangles = countGroupTriangles(wireGlasses);
    const jacketTriangles = countGroupTriangles(jacketBust);
    const bodyTriangles = countGroupTriangles(bodyRig.root);
    callbacksRef.current.onStatsReady({
      headTriangles,
      hatTriangles,
      glassesTriangles,
      jacketTriangles,
      bodyTriangles,
      totalTriangles:
        headTriangles + hatTriangles + glassesTriangles + jacketTriangles + bodyTriangles,
    });

    // -------------------------------------------------------------------------
    // LIP-SYNC TRACK & OPTIONAL SPEECH SYNTHESIS
    // -------------------------------------------------------------------------
    let activeTrackText = stateRef.current.dialogueText;
    let activeTrack: VisemeTrack = textToVisemeTrack(activeTrackText);
    let animClockSec = 0;
    let turntableYaw = 0;

    const smoothMorph = [0, 0, 0, 0, 0];

    function syncSpeechSynthesis(s: BustViewerState) {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        if (s.talking && s.voiceEnabled && s.dialogueText.trim()) {
          const utter = new SpeechSynthesisUtterance(s.dialogueText);
          utter.rate = 0.94;
          utter.pitch = 0.78;
          utter.volume = 0.85;
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Ignore speech synthesis failures in headless environments
      }
    }

    // -------------------------------------------------------------------------
    // RENDER SCHEDULER (On-demand + Software WebGL afterDraw pacing)
    // -------------------------------------------------------------------------
    let disposed = false;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let transitioningCamera = false;
    let explodeAlpha = stateRef.current.exploded ? 1 : 0;
    let lastTickMs = performance.now();

    function applyNeckPivotZeroGC(
      obj: THREE.Object3D,
      restX: number,
      restY: number,
      restZ: number,
      restRotX: number,
      headQuat: THREE.Quaternion,
    ) {
      _offsetVec.set(restX - _neckPivot.x, restY - _neckPivot.y, restZ - _neckPivot.z);
      _offsetVec.applyQuaternion(headQuat);
      obj.position.set(
        _offsetVec.x + _neckPivot.x,
        _offsetVec.y + _neckPivot.y,
        _offsetVec.z + _neckPivot.z,
      );
      _restQuat.setFromAxisAngle(_xAxis, restRotX);
      obj.quaternion.copy(headQuat).multiply(_restQuat);
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 65);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 65);
      }
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame((now) => {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTickMs) / 1000));
        lastTickMs = now;
        renderDirty = false;

        let needsMoreFrames = false;
        const curState = stateRef.current;

        if (curState.dialogueText !== activeTrackText) {
          activeTrackText = curState.dialogueText;
          activeTrack = textToVisemeTrack(activeTrackText);
          animClockSec = 0;
        }

        // Smooth camera preset transition
        if (transitioningCamera) {
          if (isSoftwareGl) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            transitioningCamera = false;
          } else {
            const k = 1 - Math.exp(-8 * dt);
            camera.position.lerp(_camGoalPos, k);
            controls.target.lerp(_camGoalTarget, k);
            if (
              camera.position.distanceToSquared(_camGoalPos) < 1e-5 &&
              controls.target.distanceToSquared(_camGoalTarget) < 1e-5
            ) {
              camera.position.copy(_camGoalPos);
              controls.target.copy(_camGoalTarget);
              transitioningCamera = false;
            } else {
              needsMoreFrames = true;
            }
          }
        }

        // Smooth exploded modular separation
        const explodeTarget = curState.exploded ? 1 : 0;
        if (Math.abs(explodeAlpha - explodeTarget) > 0.002) {
          explodeAlpha = isSoftwareGl
            ? explodeTarget
            : THREE.MathUtils.damp(explodeAlpha, explodeTarget, 8, dt);
          if (Math.abs(explodeAlpha - explodeTarget) <= 0.002) explodeAlpha = explodeTarget;
          else needsMoreFrames = true;
        }

        // Advance Walk & Talk animation clock
        const isAnimatingPose = curState.walking || curState.talking;
        if (isAnimatingPose) {
          animClockSec += dt;
          needsMoreFrames = true;
        }

        const pose = evaluateWalkAndTalkPose(animClockSec, {
          walking: curState.walking,
          talking: curState.talking,
          track: activeTrack,
          manualMouthOverride: curState.manualMouth,
        });

        // Smooth facial morph influences (jawOpen, lipRound, lipWide, upperLipLift, browRaise)
        const targetMorphs = [
          pose.viseme.jawOpen,
          pose.viseme.lipRound,
          pose.viseme.lipWide,
          pose.viseme.upperLipLift,
          pose.viseme.browRaise,
        ];
        const dampRate = isSoftwareGl ? 60 : 18;
        for (let m = 0; m < 5; m++) {
          const nextVal = isSoftwareGl
            ? targetMorphs[m]
            : THREE.MathUtils.damp(smoothMorph[m], targetMorphs[m], dampRate, dt);
          if (Math.abs(nextVal - targetMorphs[m]) > 0.003) needsMoreFrames = true;
          smoothMorph[m] = nextVal;
          if (bareHeadMesh.morphTargetInfluences) {
            bareHeadMesh.morphTargetInfluences[m] = nextVal;
          }
          if (headWireOverlay?.morphTargetInfluences) {
            headWireOverlay.morphTargetInfluences[m] = nextVal;
          }
        }

        mouthCavityMesh.visible = smoothMorph[0] > 0.015;
        upperTeethMesh.visible = smoothMorph[0] > 0.16;

        // Optional turntable rotation
        if (curState.turntable) {
          turntableYaw += dt * 0.65;
          needsMoreFrames = true;
        }

        // Apply walking grounded translation & torso sway to whole character group
        bustGroup.position.set(pose.bustOffsetX, pose.bustOffsetY, pose.bustOffsetZ);
        bustGroup.rotation.set(pose.torsoPitchX, turntableYaw + pose.torsoYawY, pose.torsoRollZ);

        // Keep floor contact shadow smoothly locked under Heisenberg's feet
        labScenery.characterShadow.position.x = pose.bustOffsetX;
        labScenery.characterShadow.position.z = 0.02 + pose.bustOffsetZ;

        // Apply full-body articulated walking & conversational limb rotations
        bodyRig.leftHip.rotation.set(pose.leftHipX, 0, 0);
        bodyRig.rightHip.rotation.set(pose.rightHipX, 0, 0);
        bodyRig.leftKnee.rotation.set(pose.leftKneeX, 0, 0);
        bodyRig.rightKnee.rotation.set(pose.rightKneeX, 0, 0);
        bodyRig.leftAnkle.rotation.set(pose.leftAnkleX, -0.085, 0);
        bodyRig.rightAnkle.rotation.set(pose.rightAnkleX, 0.085, 0);

        bodyRig.leftShoulder.rotation.set(pose.leftShoulderX, 0, pose.leftShoulderZ);
        bodyRig.rightShoulder.rotation.set(pose.rightShoulderX, 0, pose.rightShoulderZ);
        bodyRig.leftElbow.rotation.set(pose.leftElbowX, 0, 0);
        bodyRig.rightElbow.rotation.set(pose.rightElbowX, 0, 0);

        // Apply coordinated neck-pivoted head gestures to bareHead, porkPieHat, and wireGlasses together
        _headEuler.set(pose.headPitchX, pose.headYawY, pose.headRollZ, 'YXZ');
        _headQuat.setFromEuler(_headEuler);

        applyNeckPivotZeroGC(bareHeadMesh, 0, 0, 0, 0, _headQuat);
        applyNeckPivotZeroGC(
          porkPieHat,
          baseOffsets.hatPos.x,
          baseOffsets.hatPos.y + explodeAlpha * 0.095,
          baseOffsets.hatPos.z,
          baseOffsets.hatRotX,
          _headQuat,
        );
        applyNeckPivotZeroGC(
          wireGlasses,
          baseOffsets.glassesPos.x,
          baseOffsets.glassesPos.y,
          baseOffsets.glassesPos.z + explodeAlpha * 0.075,
          0,
          _headQuat,
        );
        jacketBust.position.y = baseOffsets.jacketY - explodeAlpha * 0.085;
        bodyRig.armsGroup.position.y = -explodeAlpha * 0.085;
        bodyRig.pelvisGroup.position.y = baseOffsets.pelvisY - explodeAlpha * 0.16;

        // Subtle Bunsen burner flicker when lab scenery is active & animating
        if (curState.sceneryMode !== 'studio') {
          labScenery.animate(animClockSec);
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const onControlStart = () => {
      transitioningCamera = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // -------------------------------------------------------------------------
    // LOAD UV ATLAS + 5 SWATCHES, APPLY FILTERING & SCENERY LIGHTING
    // -------------------------------------------------------------------------
    let loadedAtlas: Ps2AtlasTextures | null = null;
    let prevTalking = stateRef.current.talking;
    let prevVoice = stateRef.current.voiceEnabled;
    let prevDialogue = stateRef.current.dialogueText;

    function applyLightingForScenery(mode: SceneryMode, isBareWireframe: boolean) {
      labScenery.setMode(mode);

      if (mode === 'studio') {
        scene.fog = null;
        (scene.background as THREE.Color).setHex(isBareWireframe ? 0x28323c : 0x555b62);
        keyLight.color.setHex(0xfff4e6);
        keyLight.intensity = 1.55;
        keyLight.position.set(1.35, 1.75, 2.2);
        fillLight.color.setHex(0xc8d8ea);
        fillLight.groundColor.setHex(0x3b3532);
        fillLight.intensity = 0.92;
        subtleBackFill.color.setHex(0xb8cbe0);
        subtleBackFill.intensity = 0.38;
      } else if (mode === 'superlab') {
        (scene.background as THREE.Color).setHex(0x0d1524);
        scene.fog = new THREE.FogExp2(0x0d1524, 0.055);
        keyLight.color.setHex(0xffe9cf);
        keyLight.intensity = 1.52;
        keyLight.position.set(1.2, 2.3, 2.4);
        fillLight.color.setHex(0x7ac8e6);
        fillLight.groundColor.setHex(0x162234);
        fillLight.intensity = 0.85;
        subtleBackFill.color.setHex(0x46c8e8);
        subtleBackFill.intensity = 0.72;
      } else {
        // Authentic PS2 Office Secret Lab daylight-through-blinds lighting
        (scene.background as THREE.Color).setHex(0x3a3931);
        scene.fog = new THREE.FogExp2(0x3a3931, 0.032);
        keyLight.color.setHex(0xfff1dc);
        keyLight.intensity = 1.58;
        keyLight.position.set(1.4, 2.35, 2.5);
        fillLight.color.setHex(0xc8cfc4);
        fillLight.groundColor.setHex(0x463a2e);
        fillLight.intensity = 0.94;
        subtleBackFill.color.setHex(0xb5beb4);
        subtleBackFill.intensity = 0.42;
      }
    }

    function applyFilterMode(mode: TextureFilterMode) {
      khakiMat.map = mode === 'nearest' ? bodyTextures.khakiNearest : bodyTextures.khakiBilinear;
      khakiMat.needsUpdate = true;
      bootSuedeMat.map = mode === 'nearest' ? bodyTextures.bootNearest : bodyTextures.bootBilinear;
      bootSuedeMat.needsUpdate = true;
      handSkinMat.map = mode === 'nearest' ? bodyTextures.handNearest : bodyTextures.handBilinear;
      handSkinMat.needsUpdate = true;
      labScenery.setFilterMode(mode);

      if (!loadedAtlas) return;
      const headTex = mode === 'nearest' ? loadedAtlas.headNearest : loadedAtlas.headBilinear;
      const swatches =
        mode === 'nearest' ? loadedAtlas.swatchesNearest : loadedAtlas.swatchesBilinear;

      headMat.map = headTex;
      headMat.needsUpdate = true;
      hatFeltMat.map = swatches.hatFelt;
      hatFeltMat.needsUpdate = true;
      hatRibbonMat.map = swatches.hatRibbon;
      hatRibbonMat.needsUpdate = true;
      oliveShirtMat.map = swatches.oliveShirt;
      oliveShirtMat.needsUpdate = true;
      whiteTeeMat.map = swatches.whiteTee;
      whiteTeeMat.needsUpdate = true;
      suedeMat.map = swatches.brownSuede;
      suedeMat.needsUpdate = true;
    }

    function applyState(s: BustViewerState) {
      porkPieHat.visible = s.showHat;
      wireGlasses.visible = s.showGlasses;
      jacketBust.visible = s.showJacket;
      bodyRig.root.visible = s.showJacket;

      for (let i = 0; i < wireOverlays.length; i++) {
        wireOverlays[i].visible = s.wireframe;
      }

      const isBareWireframe = s.wireframe && !s.showHat && !s.showGlasses && !s.showJacket;
      applyLightingForScenery(isBareWireframe ? 'studio' : s.sceneryMode, isBareWireframe);

      if (
        s.talking !== prevTalking ||
        s.voiceEnabled !== prevVoice ||
        s.dialogueText !== prevDialogue
      ) {
        if (s.talking && !prevTalking) animClockSec = 0;
        prevTalking = s.talking;
        prevVoice = s.voiceEnabled;
        prevDialogue = s.dialogueText;
        syncSpeechSynthesis(s);
      }

      applyFilterMode(s.filterMode);
      requestRender();
    }

    function jumpToCamera(preset: CameraPresetKey, immediate = false) {
      const cfg = CAMERA_PRESETS[preset];
      _camGoalPos.set(...cfg.position);
      _camGoalTarget.set(...cfg.target);
      turntableYaw = 0;
      if (immediate || isSoftwareGl) {
        camera.position.copy(_camGoalPos);
        controls.target.copy(_camGoalTarget);
        transitioningCamera = false;
      } else {
        transitioningCamera = true;
      }
      requestRender();
    }

    controlsApiRef.current = { applyState, jumpToCamera, requestRender };

    loadPs2AtlasTextures()
      .then((atlas) => {
        if (disposed) {
          atlas.dispose();
          return;
        }
        loadedAtlas = atlas;
        applyState(stateRef.current);
      })
      .catch((err) => {
        if (!disposed) {
          callbacksRef.current.onAtlasError(
            err instanceof Error ? err.message : 'Unable to load UV texture atlas.',
          );
        }
      });

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    applyState(stateRef.current);

    return () => {
      disposed = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      controlsApiRef.current = null;

      loadedAtlas?.dispose();
      bodyTextures.dispose();
      labScenery.dispose();
      bustGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !o.userData.isWireOverlay) {
          (o as THREE.Mesh).geometry.dispose();
        }
      });
      [
        headMat,
        mouthCavityMat,
        teethMat,
        hatFeltMat,
        hatRibbonMat,
        hatUnderMat,
        glassesWireMat,
        glassesTipMat,
        glassesPadMat,
        glassesLensMat,
        suedeMat,
        cuffMat,
        oliveShirtMat,
        whiteTeeMat,
        zipperMat,
        khakiMat,
        beltMat,
        buckleMat,
        handSkinMat,
        bootSuedeMat,
        bootSoleMat,
        wireOverlayMat,
      ].forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    controlsApiRef.current?.applyState(state);
  }, [state]);

  useEffect(() => {
    if (cameraRequestToken > 0) {
      controlsApiRef.current?.jumpToCamera(state.cameraPreset);
    }
  }, [cameraRequestToken, state.cameraPreset]);

  return (
    <div
      ref={mountRef}
      data-testid="bust-viewport"
      className="w-full h-full cursor-grab active:cursor-grabbing"
    />
  );
}
