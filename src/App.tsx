import { useCallback, useEffect, useState } from 'react';
import { BustViewport } from './components/BustViewport';
import { ViewerHud } from './components/ViewerHud';
import {
  INITIAL_VIEWER_STATE,
  type BustStats,
  type BustViewerState,
  type CameraPresetKey,
  type TextureFilterMode,
} from './bust/types';

function readInitialStateFromUrl(): BustViewerState {
  if (typeof window === 'undefined') return INITIAL_VIEWER_STATE;
  const params = new URLSearchParams(window.location.search);
  const next: BustViewerState = { ...INITIAL_VIEWER_STATE };

  const view = params.get('view');
  if (
    view === 'fullBody' ||
    view === 'front' ||
    view === 'side' ||
    view === 'back' ||
    view === 'threeQuarter' ||
    view === 'bareFront'
  ) {
    next.cameraPreset = view;
  }
  const scenery = params.get('scenery');
  if (scenery === 'lab' || scenery === 'superlab' || scenery === 'studio') {
    next.sceneryMode = scenery;
  }
  const filter = params.get('filter');
  if (filter === 'nearest' || filter === 'bilinear') {
    next.filterMode = filter as TextureFilterMode;
  }
  if (params.get('wire') === '1') next.wireframe = true;
  if (params.get('hat') === '0') next.showHat = false;
  if (params.get('glasses') === '0') next.showGlasses = false;
  if (params.get('jacket') === '0') next.showJacket = false;
  if (params.get('explode') === '1') next.exploded = true;
  if (params.get('walk') === '1') next.walking = true;
  if (params.get('talk') === '1') next.talking = true;
  const mouth = params.get('mouth');
  if (mouth !== null) {
    const parsed = Number(mouth);
    if (Number.isFinite(parsed)) next.manualMouth = Math.max(0, Math.min(1, parsed));
  }
  return next;
}

export default function App() {
  const [viewerState, setViewerState] = useState<BustViewerState>(readInitialStateFromUrl);
  const [cameraRequestToken, setCameraRequestToken] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [stats, setStats] = useState<BustStats | null>(null);
  const [atlasError, setAtlasError] = useState<string | null>(null);

  const handlePatchState = useCallback((patch: Partial<BustViewerState>) => {
    setViewerState((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPresetKey) => {
    setViewerState((prev) => ({ ...prev, cameraPreset: preset, turntable: false }));
    setCameraRequestToken((t) => t + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'h' || e.key === 'H') setDockCollapsed((c) => !c);
      else if (e.key === 'w' || e.key === 'W') {
        setViewerState((prev) => ({ ...prev, wireframe: !prev.wireframe }));
      } else if (e.key === '1') handleSelectCamera('fullBody');
      else if (e.key === '2') handleSelectCamera('threeQuarter');
      else if (e.key === '3') handleSelectCamera('front');
      else if (e.key === '4') handleSelectCamera('side');
      else if (e.key === '5') handleSelectCamera('back');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelectCamera]);

  return (
    <main
      className="relative w-screen h-screen overflow-hidden bg-[#3a3931]"
      data-camera={viewerState.cameraPreset}
      data-scenery={viewerState.sceneryMode}
      data-filter={viewerState.filterMode}
      data-wireframe={String(viewerState.wireframe)}
      data-hat={String(viewerState.showHat)}
      data-glasses={String(viewerState.showGlasses)}
      data-jacket={String(viewerState.showJacket)}
      data-head-tris={stats ? String(stats.headTriangles) : ''}
    >
      <BustViewport
        state={viewerState}
        cameraRequestToken={cameraRequestToken}
        onStatsReady={setStats}
        onAtlasError={setAtlasError}
      />

      <ViewerHud
        state={viewerState}
        stats={stats}
        dockCollapsed={dockCollapsed}
        onToggleDock={() => setDockCollapsed((c) => !c)}
        onPatchState={handlePatchState}
        onSelectCamera={handleSelectCamera}
      />

      {atlasError && (
        <div
          role="alert"
          className="fixed top-20 left-5 z-30 max-w-sm rounded-lg bg-red-950/95 border border-red-400/50 px-3.5 py-2.5 text-xs text-red-100"
        >
          {atlasError}
        </div>
      )}
    </main>
  );
}
