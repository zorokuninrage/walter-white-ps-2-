import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ART_STYLES,
  INITIAL_LAB_STATE,
  PALETTES,
  CAMERA_PRESETS,
  stepClock,
  clampCelBillboardYaw,
  getExpressionPose,
  getGrabPose,
  clampHeadLook,
  extractSearchCitations,
  normalizeDirectorResponse,
} from './palettes';

test('ART_STYLES defines PS2 Cutscene default alongside Matte, Faceted, and Cel styles', () => {
  assert.equal(INITIAL_LAB_STATE.artStyle, 'ps2');
  assert.equal(INITIAL_LAB_STATE.paletteKey, 'ps2');
  assert.equal(INITIAL_LAB_STATE.glovesOn, false);
  assert.equal(INITIAL_LAB_STATE.subtitle, 'HEISENBERG: We have a lot of work to do.');
  assert.deepEqual(
    ART_STYLES.map((s) => s.key),
    ['ps2', 'matte', 'faceted', 'cel'],
  );
});

test('stepClock quantizes to 12fps and 8fps when stepping is enabled', () => {
  assert.equal(stepClock(1.07, 12, true), 12 / 12);
  assert.equal(stepClock(1.09, 12, true), 13 / 12);
  assert.equal(stepClock(0.30, 8, true), 2 / 8);
  assert.equal(stepClock(1.234, 12, false), 1.234);
});

test('clampCelBillboardYaw stays within natural 2.5D tabletop limits', () => {
  assert.equal(clampCelBillboardYaw(0, 5), 0);
  const leftYaw = clampCelBillboardYaw(-10, 1, 0.34);
  const rightYaw = clampCelBillboardYaw(10, 1, 0.34);
  assert.ok(leftYaw <= 0 && leftYaw >= -0.34);
  assert.ok(rightYaw >= 0 && rightYaw <= 0.34);
  assert.equal(rightYaw, 0.34);
  assert.equal(leftYaw, -0.34);
});

test('getExpressionPose returns distinct brow and shadow values per expression', () => {
  const h = getExpressionPose('heisenberg');
  const s = getExpressionPose('smirk');
  assert.ok(h.browTilt > s.browTilt);
  assert.ok(h.heisenbergShadow > 0.4);
  assert.ok(s.smileCurve > 0.2);
});

test('getGrabPose returns valid articulated arm targets and grip curls', () => {
  const rest = getGrabPose('none');
  const crystal = getGrabPose('crystal');
  const beaker = getGrabPose('beaker');
  const hat = getGrabPose('hat');

  assert.equal(rest.activeArm, 'none');
  assert.equal(crystal.activeArm, 'right');
  assert.equal(beaker.activeArm, 'left');
  assert.equal(hat.activeArm, 'right');
  assert.ok(crystal.fingerCurl > 0.7 && crystal.fingerCurl <= 1);
  assert.ok(hat.wristTarget[1] > crystal.wristTarget[1]);
});

test('clampHeadLook keeps seated head yaw and pitch within anatomical limits', () => {
  const center = clampHeadLook(0, 1.66, 4.95, 1.66);
  assert.equal(center.yaw, 0);
  assert.equal(center.pitch, 0);

  const extreme = clampHeadLook(20, 8, 1, 1.66);
  assert.ok(extreme.yaw <= 0.42 && extreme.yaw >= -0.42);
  assert.ok(extreme.pitch <= 0.22 && extreme.pitch >= -0.18);
});

test('extractSearchCitations extracts and deduplicates valid url_citation links', () => {
  const citations = extractSearchCitations([
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: 'Blue crystals absorb red light.',
          annotations: [
            { type: 'url_citation', url: 'https://chem.libretexts.org/crystal', title: 'LibreTexts Chemistry' },
            { type: 'url_citation', url: 'https://chem.libretexts.org/crystal', title: 'Duplicate' },
            { type: 'url_citation', url: 'https://www.britannica.com/science/distillation' },
            { type: 'other_annotation', url: 'javascript:alert(1)' },
          ],
        },
      ],
    },
  ]);

  assert.equal(citations.length, 2);
  assert.equal(citations[0].title, 'LibreTexts Chemistry');
  assert.equal(citations[1].title, 'britannica.com');
});

test('all 5 colour models preserve required skin, jacket, and 3D lighting tokens', () => {
  const keys = Object.keys(PALETTES) as Array<keyof typeof PALETTES>;
  assert.deepEqual(keys.sort(), ['dusk', 'fluorescent', 'night', 'ps2', 'reaction']);
  for (const k of keys) {
    const p = PALETTES[k];
    assert.match(p.skinBase, /^#[0-9a-f]{6}$/i);
    assert.match(p.lampGlow, /^#[0-9a-f]{6}$/i);
    assert.match(p.fogColor, /^#[0-9a-f]{6}$/i);
    assert.ok(p.name.length > 0);
  }
});

test('camera presets define valid 3D vectors and reasonable FOVs', () => {
  for (const preset of Object.values(CAMERA_PRESETS)) {
    assert.equal(preset.position.length, 3);
    assert.equal(preset.target.length, 3);
    assert.ok(preset.fov >= 28 && preset.fov <= 60);
  }
});

test('normalizeDirectorResponse sanitizes valid and malformed Gemini outputs', () => {
  const valid = normalizeDirectorResponse({
    subtitle: 'Observe the yield. Ninety-nine point one percent.',
    paletteKey: 'reaction',
    expression: 'heisenberg',
    gestureMode: 'tap',
    grabTarget: 'crystal',
    hatOn: true,
    glovesOn: true,
    cameraPreset: 'macro',
    triggerGlint: true,
    triggerGlitch: false,
    directorNote: 'Low macro push toward the blue crystals with sharp lens glint.',
  });
  assert.equal(valid.paletteKey, 'reaction');
  assert.equal(valid.expression, 'heisenberg');
  assert.equal(valid.grabTarget, 'crystal');
  assert.equal(valid.hatOn, true);
  assert.equal(valid.glovesOn, true);
  assert.equal(valid.cameraPreset, 'macro');
  assert.equal(valid.triggerGlint, true);

  const fallback = normalizeDirectorResponse({
    subtitle: '   ',
    paletteKey: 'invalid_palette',
    expression: 'angry_nonexistent',
    gestureMode: 'wave',
    grabTarget: 'rocket',
    cameraPreset: 'mars',
  });
  assert.equal(fallback.paletteKey, 'night');
  assert.equal(fallback.expression, 'speaking');
  assert.equal(fallback.gestureMode, 'rest');
  assert.equal(fallback.grabTarget, 'none');
  assert.equal(fallback.hatOn, true);
  assert.equal(fallback.glovesOn, true);
  assert.equal(fallback.cameraPreset, 'stage');
  assert.ok(fallback.subtitle.length > 0);
});
