import type { PaletteConfig } from '../lab/palettes';

interface CrtOverlayProps {
  pal: PaletteConfig;
  crtEnabled: boolean;
  crtStrength: number;
  bloomEnabled: boolean;
  glowStrength: number;
  subEnabled: boolean;
  subtitle: string;
  glitchActive: boolean;
  dockCollapsed: boolean;
}

/**
 * Pure compositor optical pass (zero backdrop-filter over WebGL!):
 * - Warm 80s backlit halation veil
 * - Crisp 3px CRT scanlines & aperture grille
 * - Darkened CRT corner vignette (no curved fake TV borders)
 * - Optional VHS tracking burst slice
 * - Authentic cream-yellow (#fff0a0) outlined 80s OVA subtitles
 */
export function CrtOverlay({
  pal,
  crtEnabled,
  crtStrength,
  bloomEnabled,
  glowStrength,
  subEnabled,
  subtitle,
  glitchActive,
  dockCollapsed,
}: CrtOverlayProps) {
  const safeCrt = crtEnabled ? Math.max(0, Math.min(1, crtStrength)) : 0;
  const safeGlow = bloomEnabled ? Math.max(0, Math.min(1.2, glowStrength)) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
      {/* Subtle 80s film halation tint synced to colour model */}
      {safeGlow > 0.02 && (
        <div
          className="absolute inset-0 mix-blend-screen transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at 50% 44%, ${pal.halation} 0%, rgba(0,0,0,0) 72%)`,
            opacity: Math.min(0.85, 0.55 * safeGlow),
          }}
        />
      )}

      {/* 3px CRT Scanlines + subtle RGB grille */}
      {safeCrt > 0.01 && (
        <div
          className="absolute inset-0 crt-scanlines"
          style={{ opacity: 0.58 * safeCrt }}
        />
      )}

      {/* Darkened CRT corner vignette */}
      {safeCrt > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(4, 6, 12, ${(0.52 * safeCrt).toFixed(3)}) 100%)`,
          }}
        />
      )}

      {/* VHS Tracking glitch burst overlay */}
      {glitchActive && (
        <div
          className="absolute inset-x-0 top-[34%] h-10 opacity-80"
          style={{
            background:
              'repeating-linear-gradient(to bottom, rgba(220,248,255,0.28) 0px, rgba(56,232,255,0.16) 2px, rgba(0,0,0,0.45) 4px, transparent 6px)',
            transform: 'skewX(-12deg)',
          }}
        />
      )}

      {/* PS2 / OVA Cutscene Subtitles — positioned cleanly above the collapsible bottom dock */}
      {subEnabled && subtitle.trim().length > 0 && (
        <div
          data-testid="ova-subtitle"
          className={`absolute inset-x-4 flex justify-center transition-all duration-200 ${
            dockCollapsed ? 'bottom-11' : 'bottom-[238px] sm:bottom-[224px]'
          }`}
        >
          <p className="ova-subtitle-text text-center text-xl sm:text-2xl md:text-[32px] font-bold tracking-normal leading-tight max-w-4xl px-2">
            {subtitle.trim()}
          </p>
        </div>
      )}
    </div>
  );
}
