import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_STUDIO_SCENE,
  isValidStudioSceneId,
  resolveStudioScene,
  STUDIO_SCENE_ORDER,
  STUDIO_SCENES,
} from './studioScenes';

test('STUDIO_SCENES defines 6 selectable fitting-room scenes with valid assets and optical calibration', () => {
  assert.equal(STUDIO_SCENE_ORDER.length, 6);
  assert.equal(isValidStudioSceneId(DEFAULT_STUDIO_SCENE), true);
  assert.equal(isValidStudioSceneId('unknown-room'), false);

  for (const id of STUDIO_SCENE_ORDER) {
    const spec = STUDIO_SCENES[id];
    assert.ok(spec, `Missing scene spec for ${id}`);
    assert.equal(spec.id, id);
    assert.ok(spec.label.length >= 2);
    assert.ok(spec.shortLabel.length >= 2);
    assert.equal(spec.ambientRgb.length, 3);
    assert.equal(spec.floorBounceRgb.length, 3);
    assert.ok(spec.floorPivotY >= 0.1 && spec.floorPivotY <= 0.25);

    if (spec.imageUrl) {
      const diskPath = path.join(process.cwd(), spec.imageUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(diskPath), `Scene plate missing on disk: ${diskPath}`);
    }
  }

  // Invalid scene ID falls back safely to default architectural gallery
  assert.equal(resolveStudioScene(null).id, DEFAULT_STUDIO_SCENE);
  assert.equal(resolveStudioScene(undefined).id, DEFAULT_STUDIO_SCENE);
});
