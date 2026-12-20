import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Footprints,
  Grid3x3,
  Images,
  Layers,
  MessageSquare,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PRESET_DIALOGUE_LINES } from '../bust/lipSync';
import {
  CAMERA_PRESETS,
  type BustStats,
  type BustViewerState,
  type CameraPresetKey,
  type TextureFilterMode,
} from '../bust/types';

interface ViewerHudProps {
  state: BustViewerState;
  stats: BustStats | null;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onPatchState: (patch: Partial<BustViewerState>) => void;
  onSelectCamera: (preset: CameraPresetKey) => void;
}

const REFERENCE_SHEETS = [
  {
    title: 'Turnaround Reference',
    src: '/assets/aistudio/image_fb08c165.png',
    caption: 'Scale, alignment, and modular fit across Front, Side, Back, and 3/4 views.',
  },
  {
    title: 'Bare-Head Wireframe',
    src: '/assets/aistudio/image_d00fd481.png',
    caption: 'Unobstructed skull topology, brow ridge, nose bridge, cheekbones, ears, and jaw.',
  },
  {
    title: 'UV Atlas & 5 Material Swatches',
    src: '/assets/aistudio/image_8367095f.png',
    caption: 'Top face UV map plus felt, ribbon, olive pinstripe shirt, white tee, and brown suede swatches.',
  },
  {
    title: 'Modular Parts Breakdown',
    src: '/assets/aistudio/image_e35d88bf.png',
    caption: 'Four separate parts: Pork Pie Hat, Wire-Rim Glasses, Bare Head, and Jacket Bust.',
  },
];

const CAMERA_ORDER: CameraPresetKey[] = ['fullBody', 'threeQuarter', 'front', 'side', 'back'];

const SCENERY_OPTIONS: ReadonlyArray<{ key: BustViewerState['sceneryMode']; label: string }> = [
  { key: 'lab', label: 'PS2 Lab' },
  { key: 'superlab', label: 'Superlab' },
  { key: 'studio', label: 'Studio' },
];

export function ViewerHud({
  state,
  stats,
  dockCollapsed,
  onToggleDock,
  onPatchState,
  onSelectCamera,
}: ViewerHudProps) {
  const [refModalOpen, setRefModalOpen] = useState(false);

  const toggleBtnClass = (active: boolean) =>
    `px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
      active
        ? 'bg-amber-600/90 border-amber-400/80 text-white'
        : 'bg-[#1f2429] border-white/12 text-slate-200 hover:bg-[#2a3138] hover:text-white'
    }`;

  const setFilter = (mode: TextureFilterMode) => onPatchState({ filterMode: mode });
  const isWalkAndTalk = state.walking && state.talking;

  return (
    <>
      {/* Top Bar: Minimal Title + Poly Budget + Reference Sheet Button (Zero Viewport Occlusion) */}
      <header className="pointer-events-none fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-4 px-5 py-4">
        <div className="pointer-events-auto bg-[#15181c]/90 border border-white/12 rounded-lg px-3.5 py-2">
          <h1 className="font-display text-base font-bold tracking-tight text-slate-100 leading-tight whitespace-nowrap">
            Heisenberg — PS2 Character
          </h1>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono-tabular mt-0.5 whitespace-nowrap">
            <span>Head {stats ? `${stats.headTriangles} tris` : '—'}</span>
            <span aria-hidden="true">·</span>
            <span>Character {stats ? `${stats.totalTriangles} tris` : '—'}</span>
            <span aria-hidden="true">·</span>
            <span>{state.filterMode === 'nearest' ? '256px Nearest' : '512px Bilinear'}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setRefModalOpen(true)}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#15181c]/90 border border-white/12 text-slate-200 hover:bg-[#22272e] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <Images className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reference Sheets</span>
        </button>
      </header>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="pointer-events-none fixed bottom-3.5 inset-x-0 z-20 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show Controls' : 'Hide Controls'}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium rounded-md bg-[#15181c]/92 border border-white/12 text-slate-300 hover:text-white hover:bg-[#22272e] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <section
            aria-label="Character Inspector Controls"
            className="pointer-events-auto w-fit max-w-[96vw] bg-[#15181c]/95 border border-white/14 rounded-xl px-3.5 py-2.5 shadow-xl flex flex-col gap-2"
          >
            {/* Compact Dialogue Script Bar shown only while Lip-Sync Talking is active */}
            {state.talking && (
              <div
                className="flex flex-wrap items-center justify-center gap-2 pb-2 border-b border-white/10"
                role="group"
                aria-label="Lip-Sync Dialogue"
              >
                <div className="flex items-center gap-1">
                  {PRESET_DIALOGUE_LINES.map((line) => (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onPatchState({ dialogueText: line.text, manualMouth: null })}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                        state.dialogueText === line.text
                          ? 'bg-amber-600/85 border-amber-400/70 text-white'
                          : 'bg-[#1c2126] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      {line.label}
                    </button>
                  ))}
                </div>
                <label className="sr-only" htmlFor="dialogue-line-input">
                  Spoken line for lip-sync
                </label>
                <input
                  id="dialogue-line-input"
                  type="text"
                  value={state.dialogueText}
                  onChange={(e) => onPatchState({ dialogueText: e.target.value, manualMouth: null })}
                  placeholder="Type a line to lip-sync..."
                  className="w-56 sm:w-72 px-2.5 py-1 text-xs rounded bg-[#0e1114] border border-white/14 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  aria-pressed={state.voiceEnabled}
                  aria-label={state.voiceEnabled ? 'Mute Voice' : 'Enable Voice'}
                  onClick={() => onPatchState({ voiceEnabled: !state.voiceEnabled })}
                  className={`${toggleBtnClass(state.voiceEnabled)} inline-flex items-center gap-1 !py-1`}
                >
                  {state.voiceEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{state.voiceEnabled ? 'Voice On' : 'Muted'}</span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
              {/* Walk & Lip-Sync Controls */}
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Walk and Lip-Sync">
                <button
                  type="button"
                  aria-pressed={isWalkAndTalk}
                  onClick={() =>
                    onPatchState(
                      isWalkAndTalk
                        ? { walking: false, talking: false, manualMouth: null }
                        : { walking: true, talking: true, manualMouth: null },
                    )
                  }
                  className={`${toggleBtnClass(isWalkAndTalk)} inline-flex items-center gap-1`}
                >
                  <Footprints className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Walk &amp; Talk</span>
                </button>
                <button
                  type="button"
                  aria-pressed={state.talking}
                  onClick={() => onPatchState({ talking: !state.talking, manualMouth: null })}
                  className={`${toggleBtnClass(state.talking)} inline-flex items-center gap-1`}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Lip-Sync</span>
                </button>
              </div>

              {/* Scenery Selector */}
              <div
                className="inline-flex items-center p-0.5 rounded-md bg-[#0e1114] border border-white/10"
                role="group"
                aria-label="Scenery Environment"
              >
                {SCENERY_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={state.sceneryMode === opt.key}
                    onClick={() => onPatchState({ sceneryMode: opt.key })}
                    className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      state.sceneryMode === opt.key
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Modular Parts Toggles */}
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Modular Parts">
                <button
                  type="button"
                  aria-pressed={state.showHat}
                  onClick={() => onPatchState({ showHat: !state.showHat })}
                  className={toggleBtnClass(state.showHat)}
                >
                  Hat: {state.showHat ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  aria-pressed={state.showGlasses}
                  onClick={() => onPatchState({ showGlasses: !state.showGlasses })}
                  className={toggleBtnClass(state.showGlasses)}
                >
                  Glasses: {state.showGlasses ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  aria-pressed={state.showJacket}
                  onClick={() => onPatchState({ showJacket: !state.showJacket })}
                  className={toggleBtnClass(state.showJacket)}
                >
                  Body: {state.showJacket ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  aria-pressed={state.exploded}
                  onClick={() => onPatchState({ exploded: !state.exploded })}
                  className={`${toggleBtnClass(state.exploded)} inline-flex items-center gap-1`}
                >
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Explode</span>
                </button>
              </div>

              {/* Display & PS2 Texture Filtering */}
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="PS2 Rendering">
                <button
                  type="button"
                  aria-pressed={state.wireframe}
                  onClick={() => onPatchState({ wireframe: !state.wireframe })}
                  className={`${toggleBtnClass(state.wireframe)} inline-flex items-center gap-1`}
                >
                  <Grid3x3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Wireframe</span>
                </button>

                <div
                  className="inline-flex items-center p-0.5 rounded-md bg-[#0e1114] border border-white/10"
                  role="group"
                  aria-label="Texture Filtering"
                >
                  <button
                    type="button"
                    aria-pressed={state.filterMode === 'nearest'}
                    onClick={() => setFilter('nearest')}
                    className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      state.filterMode === 'nearest'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    PS2 Nearest
                  </button>
                  <button
                    type="button"
                    aria-pressed={state.filterMode === 'bilinear'}
                    onClick={() => setFilter('bilinear')}
                    className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      state.filterMode === 'bilinear'
                        ? 'bg-amber-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Bilinear
                  </button>
                </div>
              </div>

              {/* Camera Turnaround Angles */}
              <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Camera Views">
                {CAMERA_ORDER.map((key) => {
                  const preset = CAMERA_PRESETS[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={state.cameraPreset === key}
                      onClick={() => onSelectCamera(key)}
                      className={toggleBtnClass(state.cameraPreset === key)}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={state.turntable}
                  aria-label="Toggle Turntable"
                  onClick={() => onPatchState({ turntable: !state.turntable })}
                  className={`${toggleBtnClass(state.turntable)} inline-flex items-center gap-1`}
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Spin</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Reference Sheets Modal */}
      {refModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reference Sheets"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRefModalOpen(false);
          }}
        >
          <div className="w-full max-w-5xl max-h-[88vh] bg-[#161a1f] border border-white/15 rounded-xl overflow-hidden flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <h2 className="font-display text-base font-bold text-slate-100">
                Character Reference Sheets
              </h2>
              <button
                type="button"
                aria-label="Close Reference Sheets"
                onClick={() => setRefModalOpen(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md bg-[#232930] border border-white/12 text-slate-200 hover:bg-[#2f3640] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Close</span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
              {REFERENCE_SHEETS.map((sheet) => (
                <figure
                  key={sheet.title}
                  className="bg-[#101317] border border-white/10 rounded-lg overflow-hidden flex flex-col"
                >
                  <img
                    src={sheet.src}
                    alt={sheet.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-contain bg-[#20242a]"
                  />
                  <figcaption className="px-3.5 py-2.5">
                    <div className="text-xs font-semibold text-slate-100">{sheet.title}</div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                      {sheet.caption}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
