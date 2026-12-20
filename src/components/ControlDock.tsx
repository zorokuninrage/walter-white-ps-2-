import { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Film,
  Hand,
  Pause,
  Play,
  Search,
  SlidersHorizontal,
  Sparkles,
  User,
  Wand2,
} from 'lucide-react';
import {
  ART_STYLES,
  CAMERA_PRESETS,
  DIRECTOR_PROMPTS,
  GRAB_TARGETS,
  PALETTES,
  QUOTES,
  RESEARCH_PROMPTS,
  type CameraPresetKey,
  type ChemistrySearchResponse,
  type ExpressionKey,
  type GrabTargetKey,
  type LabSceneState,
  type LayerState,
  type PaletteKey,
} from '../lab/palettes';

type DockTab = 'scene' | 'character' | 'pipeline' | 'director';
type DirectorSubMode = 'director' | 'search';

interface ControlDockProps {
  sceneState: LabSceneState;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onUpdateState: (patch: Partial<LabSceneState>) => void;
  onToggleLayer: (key: keyof LayerState) => void;
  onSelectCamera: (preset: CameraPresetKey) => void;
  onSelectGrab: (target: GrabTargetKey) => void;
  onTriggerGlint: () => void;
  onTriggerGlitch: () => void;
  onExportPng: () => void;
  onRunDirector: (prompt: string) => Promise<void>;
  directorLoading: boolean;
  directorNote: string | null;
  directorError: string | null;
  onRunSearch: (query: string) => Promise<void>;
  searchLoading: boolean;
  searchResult: ChemistrySearchResponse | null;
  searchError: string | null;
}

const EXPRESSIONS: Array<{ key: ExpressionKey; label: string }> = [
  { key: 'calculating', label: 'Calculating' },
  { key: 'heisenberg', label: 'Heisenberg' },
  { key: 'smirk', label: 'Subtle Smirk' },
  { key: 'speaking', label: 'Speaking' },
];

const LAYERS: Array<{ key: keyof LayerState; label: string }> = [
  { key: 'bg', label: '3D Lab Room' },
  { key: 'bloom', label: 'Backlit Glow' },
  { key: 'crt', label: 'VHS / CRT Pass' },
  { key: 'sub', label: 'OVA Subtitles' },
  { key: 'vapor', label: 'Chemical Vapor' },
  { key: 'step', label: '12/8 fps Stepping' },
];

export function ControlDock({
  sceneState,
  dockCollapsed,
  onToggleDock,
  onUpdateState,
  onToggleLayer,
  onSelectCamera,
  onSelectGrab,
  onTriggerGlint,
  onTriggerGlitch,
  onExportPng,
  onRunDirector,
  directorLoading,
  directorNote,
  directorError,
  onRunSearch,
  searchLoading,
  searchResult,
  searchError,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('scene');
  const [directorSubMode, setDirectorSubMode] = useState<DirectorSubMode>('director');
  const [directorPrompt, setDirectorPrompt] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [quoteIndex, setQuoteIndex] = useState(0);

  const pal = PALETTES[sceneState.paletteKey];

  const handleCycleQuote = () => {
    const nextIdx = (quoteIndex + 1) % QUOTES.length;
    setQuoteIndex(nextIdx);
    onUpdateState({ subtitle: QUOTES[nextIdx] });
  };

  const handleDirectorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = directorPrompt.trim();
    if (!trimmed || directorLoading) return;
    void onRunDirector(trimmed);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed || searchLoading) return;
    void onRunSearch(trimmed);
  };

  return (
    <>
      {/* Minimal Top Bar — Solid dark rgba (no backdrop-filter over WebGL) */}
      <header className="fixed top-0 inset-x-0 z-20 pointer-events-none px-2.5 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Clean single-line brand lockup */}
        <div className="pointer-events-auto min-w-0 flex items-baseline gap-2.5 bg-[#0a0f1c]/90 border border-slate-700/60 rounded-lg px-2.5 sm:px-3.5 py-1.5 sm:py-2">
          <h1 className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap truncate">
            Walter White · Chemistry Lab
          </h1>
          <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
            {pal.name}
          </span>
        </div>

        {/* Zone 2: Compact single-line stage actions */}
        <div className="pointer-events-auto shrink-0 flex items-center gap-0.5 sm:gap-1.5 bg-[#0a0f1c]/90 border border-slate-700/60 rounded-lg p-1">
          <button
            type="button"
            onClick={() => onUpdateState({ playing: !sceneState.playing })}
            aria-label={sceneState.playing ? 'Pause animation' : 'Play animation'}
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sceneState.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{sceneState.playing ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={onTriggerGlint}
            aria-label="Lens Glint"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lens Glint</span>
          </button>

          <button
            type="button"
            onClick={onTriggerGlitch}
            aria-label="VHS Track"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">VHS Track</span>
          </button>

          <button
            type="button"
            onClick={onExportPng}
            aria-label="Save PNG"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Save PNG</span>
          </button>
        </div>
      </header>

      {/* Collapsible Unified Bottom Control Dock (Zero Mid-Viewport Occlusion) */}
      <aside
        aria-label="Workbench controls"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(920px,95vw)] flex flex-col items-center pointer-events-none"
      >
        {/* Collapse / Expand Toggle Tab */}
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={!dockCollapsed}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0b1120]/95 border border-b-0 border-slate-700/70 text-[11px] font-medium text-slate-300 hover:text-cyan-200 transition-colors cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {/* Main Compact Dock Surface (solid rgba, zero backdrop-filter) */}
        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#0b1120]/94 border border-slate-700/75 shadow-2xl overflow-hidden">
            {/* Compact Tab Bar */}
            <div
              role="tablist"
              aria-label="Control categories"
              className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/90 bg-[#080d18]"
            >
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'scene', label: 'Scene & Camera', icon: Camera },
                    { id: 'character', label: 'Walter & Hands', icon: User },
                    { id: 'pipeline', label: 'Pipeline & CRT', icon: SlidersHorizontal },
                    { id: 'director', label: 'Director & Search', icon: Wand2 },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setActiveTab(id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-cyan-400/15 text-cyan-200 border border-cyan-400/45'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden md:inline text-[11px] text-slate-400 whitespace-nowrap">
                Drag to orbit · Click hat or lab props to grab
              </span>
            </div>

            {/* Tab Panel Body — Fixed compact height (~86px) */}
            <div className="px-3.5 py-2.5">
              {activeTab === 'scene' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-slate-300">Colour Model</span>
                      <span className="text-[11px] text-cyan-300 truncate">{pal.name}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(Object.keys(PALETTES) as PaletteKey[]).map((key, idx) => {
                        const p = PALETTES[key];
                        const active = sceneState.paletteKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onUpdateState({ paletteKey: key })}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                              idx === 0 ? 'col-span-2' : ''
                            } ${
                              active
                                ? 'bg-cyan-400/15 border-cyan-400/65 text-cyan-100'
                                : 'bg-[#0f172a]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-sm shrink-0"
                              style={{ backgroundColor: p.swatch }}
                            />
                            <span className="truncate">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-slate-300">3D Art Style</span>
                      <span className="text-[11px] text-amber-300 truncate">
                        {ART_STYLES.find((st) => st.key === sceneState.artStyle)?.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {ART_STYLES.map((style) => {
                        const active = sceneState.artStyle === style.key;
                        return (
                          <button
                            key={style.key}
                            type="button"
                            title={style.note}
                            onClick={() => onUpdateState({ artStyle: style.key })}
                            className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                              active
                                ? 'bg-amber-400/15 border-amber-400/65 text-amber-100'
                                : 'bg-[#0f172a]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <span className="truncate">{style.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-slate-300">3D Camera Angle</span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {CAMERA_PRESETS[sceneState.cameraPreset].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => {
                        const preset = CAMERA_PRESETS[key];
                        const active = sceneState.cameraPreset === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => onSelectCamera(key)}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                              active
                                ? 'bg-cyan-400/15 border-cyan-400/65 text-cyan-100'
                                : 'bg-[#0f172a]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'character' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  {/* Expression + Heisenberg Gear */}
                  <div className="md:col-span-6 flex flex-col gap-2">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-slate-300">Expression</span>
                        <span className="text-[11px] text-amber-300">Heisenberg 3D</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {EXPRESSIONS.map((item) => {
                          const active = sceneState.expression === item.key;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                onUpdateState({ expression: item.key });
                                if (item.key === 'heisenberg') onTriggerGlint();
                              }}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                                active
                                  ? 'bg-cyan-400/15 border-cyan-400/65 text-cyan-100'
                                  : 'bg-[#0f172a]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        aria-pressed={sceneState.hatOn}
                        onClick={() =>
                          onUpdateState({
                            hatOn: !sceneState.hatOn,
                            grabTarget:
                              sceneState.hatOn && sceneState.grabTarget === 'hat'
                                ? 'none'
                                : sceneState.grabTarget,
                          })
                        }
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          sceneState.hatOn
                            ? 'bg-amber-400/15 border-amber-400/60 text-amber-100'
                            : 'bg-[#0f172a]/80 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Heisenberg Hat: {sceneState.hatOn ? 'On' : 'Off'}
                      </button>

                      <button
                        type="button"
                        aria-pressed={sceneState.glovesOn}
                        onClick={() => onUpdateState({ glovesOn: !sceneState.glovesOn })}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          sceneState.glovesOn
                            ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-[#0f172a]/80 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Black Gloves: {sceneState.glovesOn ? 'On' : 'Off'}
                      </button>

                      <button
                        type="button"
                        aria-pressed={sceneState.gestureMode === 'tap'}
                        onClick={() =>
                          onUpdateState({
                            gestureMode: sceneState.gestureMode === 'tap' ? 'rest' : 'tap',
                          })
                        }
                        className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                          sceneState.gestureMode === 'tap'
                            ? 'bg-cyan-400/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-[#0f172a]/80 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Bench Tap: {sceneState.gestureMode === 'tap' ? 'On' : 'Off'}
                      </button>
                    </div>
                  </div>

                  {/* Articulated Hands — Interactive Object Grabbing */}
                  <div className="md:col-span-6 flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-1">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                        <Hand className="w-3.5 h-3.5 text-cyan-300" />
                        <span>Grab &amp; Hold Lab Props</span>
                      </span>
                      <span className="text-[11px] text-slate-400">Or click directly in 3D</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {GRAB_TARGETS.map((item) => {
                        const active = sceneState.grabTarget === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => onSelectGrab(item.key)}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                              active
                                ? 'bg-cyan-400/15 border-cyan-400/65 text-cyan-100'
                                : 'bg-[#0f172a]/85 border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'pipeline' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                  <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {LAYERS.map((layer) => {
                      const on = sceneState.layers[layer.key];
                      return (
                        <button
                          key={layer.key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => onToggleLayer(layer.key)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium text-left transition-colors whitespace-nowrap truncate cursor-pointer ${
                            on
                              ? 'bg-cyan-400/15 border-cyan-400/55 text-cyan-100'
                              : 'bg-[#0f172a]/70 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {layer.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="md:col-span-5 grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>CRT Scanlines</span>
                        <span className="font-mono-tabular text-cyan-300">
                          {Math.round(sceneState.crtStrength * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(sceneState.crtStrength * 100)}
                        onChange={(e) =>
                          onUpdateState({ crtStrength: Number(e.target.value) / 100 })
                        }
                        className="lab-slider w-full"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="flex justify-between text-xs text-slate-300">
                        <span>Chemical Glow</span>
                        <span className="font-mono-tabular text-cyan-300">
                          {Math.round(sceneState.glowStrength * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={130}
                        value={Math.round(sceneState.glowStrength * 100)}
                        onChange={(e) =>
                          onUpdateState({ glowStrength: Number(e.target.value) / 100 })
                        }
                        className="lab-slider w-full"
                      />
                    </label>
                  </div>
                </div>
              )}

              {activeTab === 'director' && (
                <div className="flex flex-col gap-2">
                  {/* Compact Sub-Mode Switcher: OVA Director vs Live Google Search Reference */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#070b14] border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setDirectorSubMode('director')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          directorSubMode === 'director'
                            ? 'bg-cyan-400/15 text-cyan-100 border border-cyan-400/45'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>OVA Scene Director</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDirectorSubMode('search')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                          directorSubMode === 'search'
                            ? 'bg-cyan-400/15 text-cyan-100 border border-cyan-400/45'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <Search className="w-3 h-3" />
                        <span>Lab Reference (Google Search)</span>
                      </button>
                    </div>

                    {directorSubMode === 'director' ? (
                      <div className="hidden sm:flex items-center gap-2">
                        {DIRECTOR_PROMPTS.slice(0, 2).map((dp) => (
                          <button
                            key={dp.label}
                            type="button"
                            disabled={directorLoading}
                            onClick={() => {
                              setDirectorPrompt(dp.prompt);
                              void onRunDirector(dp.prompt);
                            }}
                            className="text-[11px] text-slate-400 hover:text-cyan-200 underline underline-offset-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            {dp.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="hidden sm:flex items-center gap-2 overflow-x-auto">
                        {RESEARCH_PROMPTS.map((rp) => (
                          <button
                            key={rp.label}
                            type="button"
                            disabled={searchLoading}
                            onClick={() => {
                              setSearchQuery(rp.prompt);
                              void onRunSearch(rp.prompt);
                            }}
                            className="text-[11px] text-slate-400 hover:text-cyan-200 underline underline-offset-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
                          >
                            {rp.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {directorSubMode === 'director' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {/* Direct Subtitle Editing */}
                      <div className="flex items-center gap-1.5">
                        <input
                          id="ova-sub-input"
                          type="text"
                          aria-label="OVA Subtitle Line"
                          value={sceneState.subtitle}
                          onChange={(e) => onUpdateState({ subtitle: e.target.value })}
                          placeholder="Type an 80s OVA subtitle line..."
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#070b14] border border-slate-700 text-xs text-amber-100 focus:outline-none focus:border-cyan-400"
                        />
                        <button
                          type="button"
                          onClick={handleCycleQuote}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0f172a] border border-slate-700 text-xs text-cyan-300 hover:border-cyan-400/60 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Next Quote
                        </button>
                      </div>

                      {/* Gemini OVA Scene Director */}
                      <div className="flex flex-col gap-1">
                        <form onSubmit={handleDirectorSubmit} className="flex items-center gap-1.5">
                          <input
                            id="director-prompt"
                            type="text"
                            aria-label="Scene Director prompt"
                            value={directorPrompt}
                            onChange={(e) => setDirectorPrompt(e.target.value)}
                            placeholder="Direct lighting, hat, gloves & action..."
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#070b14] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                          />
                          <button
                            type="submit"
                            disabled={directorLoading || directorPrompt.trim().length === 0}
                            className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-xs font-medium text-cyan-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {directorLoading ? 'Directing…' : 'Direct Scene'}
                          </button>
                        </form>
                        {directorError && (
                          <p className="text-[11px] text-rose-300 truncate" role="alert">
                            {directorError}
                          </p>
                        )}
                        {!directorError && directorNote && (
                          <p className="text-[11px] text-cyan-200/90 truncate">{directorNote}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
                      <form
                        onSubmit={handleSearchSubmit}
                        className="md:col-span-5 flex items-center gap-1.5"
                      >
                        <input
                          id="chemistry-search-input"
                          type="text"
                          aria-label="Chemistry reference search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Ask about lab glassware, distillation, crystals..."
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#070b14] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                        />
                        <button
                          type="submit"
                          disabled={searchLoading || searchQuery.trim().length === 0}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-xs font-medium text-cyan-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {searchLoading ? 'Searching…' : 'Search'}
                        </button>
                      </form>

                      <div className="md:col-span-7 min-h-[34px] max-h-[68px] overflow-y-auto rounded-lg bg-[#070b14] border border-slate-800 px-2.5 py-1.5 text-[11px] leading-snug text-slate-300">
                        {searchError ? (
                          <p className="text-rose-300" role="alert">
                            {searchError}
                          </p>
                        ) : searchResult ? (
                          <div className="flex flex-col gap-1">
                            <p className="text-slate-200">{searchResult.answer}</p>
                            {searchResult.sources.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5">
                                <span className="text-slate-500">Sources:</span>
                                {searchResult.sources.slice(0, 3).map((src) => (
                                  <a
                                    key={src.url}
                                    href={src.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 underline underline-offset-2 max-w-[190px] truncate"
                                  >
                                    <span className="truncate">{src.title}</span>
                                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-400">
                            Grounded via live Google Search. Try a quick topic above or ask about glassware &amp; chemistry apparatus.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
