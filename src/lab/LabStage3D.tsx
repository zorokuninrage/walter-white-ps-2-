import { useEffect, useImperativeHandle, useRef, forwardRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  PALETTES,
  stepClock,
  type CameraPresetKey,
  type GrabTargetKey,
  type LabSceneState,
} from './palettes';
import { createProceduralTextures } from './textures';
import { BENCH_Y, buildSuperlab3D } from './props3d';
import { buildWalter3D } from './walter3d';

export interface LabStageHandle {
  triggerGlint: () => void;
  exportPng: (subtitle?: string, includeSub?: boolean) => string | null;
  resetCamera: (preset: CameraPresetKey) => void;
}

interface LabStage3DProps {
  sceneState: LabSceneState;
  cameraRequestToken: number;
  onPropClick?: (target: GrabTargetKey) => void;
}

// Pre-allocated scratch vectors for zero-GC render loop
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const LabStage3D = forwardRef<LabStageHandle, LabStage3DProps>(function LabStage3D(
  { sceneState, cameraRequestToken, onPropClick },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<LabSceneState>(sceneState);
  stateRef.current = sceneState;

  const onPropClickRef = useRef(onPropClick);
  onPropClickRef.current = onPropClick;

  const [contextLost, setContextLost] = useState(false);

  // Mutable imperative handles updated inside useEffect
  const glintTimerRef = useRef(0);
  const transitionActiveRef = useRef(false);
  const desiredPresetRef = useRef<CameraPresetKey>(sceneState.cameraPreset);
  const exportFnRef = useRef<((subtitle?: string, includeSub?: boolean) => string | null) | null>(
    null,
  );
  const paletteSyncRef = useRef<((s: LabSceneState) => void) | null>(null);

  // Trigger camera transition whenever preset changes or explicit reset requested
  useEffect(() => {
    desiredPresetRef.current = sceneState.cameraPreset;
    transitionActiveRef.current = true;
  }, [sceneState.cameraPreset, cameraRequestToken]);

  // Sync palette, art style, glow, grabbed prop visibility & background without recreating renderer
  useEffect(() => {
    paletteSyncRef.current?.(sceneState);
  }, [
    sceneState.paletteKey,
    sceneState.artStyle,
    sceneState.glowStrength,
    sceneState.layers.bg,
    sceneState.layers.bloom,
    sceneState.grabTarget,
  ]);

  useImperativeHandle(
    ref,
    () => ({
      triggerGlint() {
        glintTimerRef.current = 0.55;
      },
      exportPng(subtitle?: string, includeSub?: boolean) {
        return exportFnRef.current ? exportFnRef.current(subtitle, includeSub) : null;
      },
      resetCamera(preset: CameraPresetKey) {
        desiredPresetRef.current = preset;
        transitionActiveRef.current = true;
      },
    }),
    [],
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    // 1. Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'lab-stage-canvas');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // 2. Scene, Studio RoomEnvironment & Fog (calibrated dark superlab reflections)
    const initPal = PALETTES[stateRef.current.paletteKey];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initPal.fogColor);
    scene.fog = new THREE.FogExp2(initPal.fogColor, 0.088);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.44;
    pmremGenerator.dispose();

    // 3. Camera & Damped OrbitControls (wide 3D orbit around seated Walter & bench)
    const initialPreset = CAMERA_PRESETS[stateRef.current.cameraPreset];
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(initialPreset.fov, width / height, 0.1, 40);
    camera.position.set(...initialPreset.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.25;
    controls.maxDistance = 6.2;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minAzimuthAngle = -Math.PI * 0.44;
    controls.maxAzimuthAngle = Math.PI * 0.44;
    controls.update();

    const onControlsStart = () => {
      // Cancel any scripted camera glide the instant the user grabs orbit controls
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', onControlsStart);

    // 4. Dramatic 80s OVA 3D Lighting Rig (Warm 3/4 Key, Cool Fill, Dual Opposing Rim Lights, Theatrical Spot & Chemical Bounce)
    const hemiLight = new THREE.HemisphereLight(initPal.hemiSky, initPal.hemiGround, 0.48);
    hemiLight.position.set(0, 6, 0);
    scene.add(hemiLight);

    // Warm 3/4 front-top key light sculpting dramatic Seinen light/shadow split across Walter's 3D face & jacket
    const keyLight = new THREE.DirectionalLight(initPal.keyLightColor, 1.32);
    keyLight.position.set(-1.9, 3.5, 2.9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 13;
    keyLight.shadow.camera.left = -3.4;
    keyLight.shadow.camera.right = 3.4;
    keyLight.shadow.camera.top = 3.0;
    keyLight.shadow.camera.bottom = -1.8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    // Opposing Left 80s Anime Rim Light (electric cyan/fluorescent contour on cranium, left cheek & shoulder)
    const leftRimLight = new THREE.DirectionalLight(initPal.jacketRim, 2.05);
    leftRimLight.position.set(-2.9, 2.7, -2.1);
    scene.add(leftRimLight);

    // Opposing Right 80s Anime Rim Light (warm amber/accent silhouette edge on right jaw, glasses & lapel)
    const rightRimLight = new THREE.DirectionalLight(initPal.jacketRimWarm, 1.55);
    rightRimLight.position.set(2.7, 2.3, -1.9);
    scene.add(rightRimLight);

    // Overhead Theatrical Superlab SpotLight pooling onto seated Walter & central blue crystals
    const overheadSpot = new THREE.SpotLight(initPal.lampCore, 4.8, 9.0, Math.PI * 0.25, 0.72, 2);
    overheadSpot.position.set(0, 3.35, 0.28);
    overheadSpot.target.position.set(0, 1.28, -0.22);
    scene.add(overheadSpot);
    scene.add(overheadSpot.target);

    // Chemical bench upward-bounce PointLights (4 unshadowed PointLights bathing chin, glasses & hands)
    const cyanBenchLight = new THREE.PointLight('#00dcff', 2.8, 3.8, 2);
    cyanBenchLight.position.set(-1.12, BENCH_Y + 0.34, 0.38);
    scene.add(cyanBenchLight);

    const crystalBenchLight = new THREE.PointLight('#22e8ff', 2.6, 3.3, 2);
    crystalBenchLight.position.set(0.0, BENCH_Y + 0.26, 0.42);
    scene.add(crystalBenchLight);

    const amberSconceLight = new THREE.PointLight(initPal.ambientAccent, 1.9, 5.2, 2);
    amberSconceLight.position.set(-3.1, 2.35, -1.9);
    scene.add(amberSconceLight);

    const violetBenchLight = new THREE.PointLight('#8b5cf6', 2.2, 3.4, 2);
    violetBenchLight.position.set(1.22, BENCH_Y + 0.34, 0.38);
    scene.add(violetBenchLight);

    // 5. Procedural Textures & 3D Superlab Props
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(initPal, maxAniso);
    const labRig = buildSuperlab3D(initPal, textures, isSoftwareGl);
    scene.add(labRig.roomGroup);
    scene.add(labRig.propsGroup);
    scene.add(labRig.vaporGroup);

    // 6. LIFELIKE SCULPTED 3D SEATED WALTER WHITE (Heisenberg Hat, Black Nitrile Gloves, Articulated Hands & Arm IK)
    const walter3D = buildWalter3D(initPal, textures.starGlint, textures.contactShadow, maxAniso);
    scene.add(walter3D.group);

    // Interactive 3D click proxy on Walter's Heisenberg pork pie hat
    const hatProxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 8, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hatProxy.position.set(0, 0.06, 0.02);
    hatProxy.userData = { grabTarget: 'hat' as GrabTargetKey };
    walter3D.hatGroup.add(hatProxy);

    const clickTargets: THREE.Object3D[] = [...labRig.clickProxies, hatProxy];
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const pickGrabTarget = (clientX: number, clientY: number): GrabTargetKey | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      for (const hit of hits) {
        let hiddenAncestor = false;
        let anc = hit.object.parent;
        while (anc) {
          if (!anc.visible) {
            hiddenAncestor = true;
            break;
          }
          anc = anc.parent;
        }
        if (hiddenAncestor) continue;
        const target = hit.object.userData?.grabTarget as GrabTargetKey | undefined;
        if (!target) continue;
        if (target === 'hat' && !stateRef.current.hatOn) continue;
        return target;
      }
      return null;
    };

    let downX = 0;
    let downY = 0;
    let lastHoverCheck = 0;
    renderer.domElement.style.cursor = 'grab';

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) return;
      const target = pickGrabTarget(e.clientX, e.clientY);
      if (target) {
        onPropClickRef.current?.(target);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 65) return;
      lastHoverCheck = now;
      const target = pickGrabTarget(e.clientX, e.clientY);
      renderer.domElement.style.cursor = target ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // Sync helper for palette, PS2 vs OVA lighting, grabbed prop visibility & background
    paletteSyncRef.current = (s: LabSceneState) => {
      const p = PALETTES[s.paletteKey];
      const isPs2 = s.artStyle === 'ps2' || s.paletteKey === 'ps2';
      scene.background = new THREE.Color(s.layers.bg ? p.fogColor : '#090d16');
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(s.layers.bg ? p.fogColor : '#090d16');
        scene.fog.density = isPs2 ? 0.016 : 0.088;
      }
      hemiLight.color.set(p.hemiSky);
      hemiLight.groundColor.set(p.hemiGround);
      keyLight.color.set(p.keyLightColor);
      leftRimLight.color.set(p.jacketRim);
      rightRimLight.color.set(p.jacketRimWarm);
      overheadSpot.color.set(p.lampCore);
      amberSconceLight.color.set(p.ambientAccent);

      if (isPs2) {
        // Authentic grounded PS2 office daylight-through-blinds lighting (zero neon color washes)
        renderer.toneMappingExposure = 1.05;
        scene.environmentIntensity = 0.16;
        hemiLight.intensity = 0.96;
        keyLight.intensity = 1.52;
        keyLight.position.set(0.45, 2.75, 3.25);
        leftRimLight.intensity = 0.30;
        rightRimLight.intensity = 0.26;
        overheadSpot.intensity = 0.55;
        cyanBenchLight.intensity = 0;
        crystalBenchLight.intensity = 0;
        violetBenchLight.intensity = 0;
        amberSconceLight.intensity = 0;
      } else {
        renderer.toneMappingExposure = 0.98;
        scene.environmentIntensity = 0.44;
        hemiLight.intensity = 0.48;
        keyLight.intensity = 1.32;
        keyLight.position.set(-1.9, 3.5, 2.9);
        const glowMult = s.layers.bloom ? Math.max(0.25, s.glowStrength) : 0.35;
        cyanBenchLight.intensity = 2.6 * glowMult;
        crystalBenchLight.intensity = 2.3 * glowMult;
        violetBenchLight.intensity = 1.9 * glowMult;
        amberSconceLight.intensity = 1.75 * glowMult;
        leftRimLight.intensity = 1.95 * (0.75 + 0.35 * glowMult);
        rightRimLight.intensity = 1.48 * (0.75 + 0.35 * glowMult);
        overheadSpot.intensity = 4.6 * (0.8 + 0.25 * glowMult);
      }

      labRig.setPs2Mode(isPs2);
      labRig.roomGroup.visible = s.layers.bg;
      labRig.updatePalette(p, s.glowStrength);
      labRig.updateGlow(s.glowStrength, s.layers.bloom);
      labRig.setGrabbedProp(s.grabTarget);
      walter3D.updatePalette(p);
      walter3D.setArtStyle(s.artStyle);
    };
    paletteSyncRef.current(stateRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Export current 3D frame as PNG
    exportFnRef.current = (subtitle?: string, includeSub?: boolean) => {
      renderer.render(scene, camera);
      const glCanvas = renderer.domElement;
      const out = document.createElement('canvas');
      out.width = glCanvas.width;
      out.height = glCanvas.height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(glCanvas, 0, 0);
      if (includeSub && subtitle && subtitle.trim()) {
        const clean = subtitle.trim();
        const fontSize = Math.round(Math.max(22, out.height * 0.044));
        ctx.font = `600 ${fontSize}px "Barlow Semi Condensed", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(5, fontSize * 0.18);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#120f17';
        ctx.strokeText(clean, out.width / 2, out.height - fontSize * 1.45);
        ctx.fillStyle = '#fff0a0';
        ctx.fillText(clean, out.width / 2, out.height - fontSize * 1.45);
      }
      return out.toDataURL('image/png');
    };

    // 7. Resize Handling
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // 8. Animation Loop (GPU 60fps rAF / Software-WebGL afterDraw paced!)
    let frameId = 0;
    let disposed = false;
    let simTime = 0;
    let lastTs = performance.now();
    let blinkTimer = 0;
    let nextBlink = 2.6;
    let glintCooldown = 3.4;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const s = stateRef.current;

      if (s.playing) {
        simTime += dt;

        nextBlink -= dt;
        if (nextBlink <= 0) {
          blinkTimer = 0.14;
          nextBlink = 2.6 + ((Math.sin(simTime * 13.7) * 0.5 + 0.5) * 2.6);
        }
        if (blinkTimer > 0) blinkTimer = Math.max(0, blinkTimer - dt);

        if (s.expression === 'heisenberg') {
          glintCooldown -= dt;
          if (glintCooldown <= 0) {
            glintTimerRef.current = 0.55;
            glintCooldown = 3.8;
          }
        }
        if (glintTimerRef.current > 0) {
          glintTimerRef.current = Math.max(0, glintTimerRef.current - dt);
        }
      }

      // Smooth damped camera preset transitions
      if (transitionActiveRef.current) {
        const preset = CAMERA_PRESETS[desiredPresetRef.current];
        _targetCamPos.set(...preset.position);
        _targetLookAt.set(...preset.target);
        const alpha = isSoftwareGl ? 1 : 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_targetCamPos, alpha);
        controls.target.lerp(_targetLookAt, alpha);
        camera.fov = THREE.MathUtils.lerp(camera.fov, preset.fov, alpha);
        camera.updateProjectionMatrix();

        if (
          camera.position.distanceToSquared(_targetCamPos) < 0.0004 &&
          controls.target.distanceToSquared(_targetLookAt) < 0.0004
        ) {
          camera.position.copy(_targetCamPos);
          controls.target.copy(_targetLookAt);
          camera.fov = preset.fov;
          camera.updateProjectionMatrix();
          transitionActiveRef.current = false;
        }
      }

      controls.update();

      // Stepped cel clocks (24fps FX, 12fps Cel, 8fps Beats)
      const celTime = stepClock(simTime, 12, s.layers.step);
      const beatTime = stepClock(simTime, 8, s.layers.step);
      const fxTime = stepClock(simTime, 24, s.layers.step);

      // Animate seated 3D Walter White (IK hand grabbing, articulated fingers, hat, black gloves, expression)
      walter3D.animate({
        expression: s.expression,
        gestureMode: s.gestureMode,
        grabTarget: s.grabTarget,
        hatOn: s.hatOn,
        glovesOn: s.glovesOn,
        celTime,
        beatTime,
        blinkTimer,
        glintTimer: glintTimerRef.current,
        cameraPos: camera.position,
        dt,
      });

      // Subtle dynamic flicker on chemical bounce light in non-PS2 lab modes
      const isPs2Now = s.artStyle === 'ps2' || s.paletteKey === 'ps2';
      if (!isPs2Now && s.playing && s.layers.bloom) {
        const glowMult = Math.max(0.25, s.glowStrength);
        const pulse = 1 + Math.sin(fxTime * 3.1) * 0.06;
        crystalBenchLight.intensity = 2.3 * glowMult * pulse;
      }

      // Animate 3D bubbles, Bunsen flame, crystal star glint & chemical vapor
      labRig.animate(fxTime, s.layers.vapor);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      labRig.dispose();
      walter3D.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full bg-[#070a12]">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#070a12]/95 text-slate-200 z-30">
          <div className="text-center px-6 py-4 rounded-xl bg-[#0e1422] border border-slate-700/80">
            <p className="text-sm font-semibold">WebGL context paused</p>
            <p className="text-xs text-slate-400 mt-1">Restoring the 3D lab viewport automatically…</p>
          </div>
        </div>
      )}
    </div>
  );
});
