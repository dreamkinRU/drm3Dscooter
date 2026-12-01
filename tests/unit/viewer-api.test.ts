import { describe, expect, it } from 'vitest';
import { DEFAULT_LIGHTING, Viewer } from '../../src/viewer';

describe('src/viewer.ts реэкспорт публичного API', () => {
  it('Viewer и DEFAULT_LIGHTING доступны из прежней точки входа', () => {
    expect(typeof Viewer).toBe('function');
    expect(DEFAULT_LIGHTING).toEqual({ key: 2.6, fill: 0.9, hemi: 1.1, ambient: 0.35, exposure: 1.15 });
  });

  it('у фасада есть все публичные методы, которые использует main.ts/e2e', () => {
    const proto = Viewer.prototype as unknown as Record<string, unknown>;
    const methods = [
      'requestRender', 'setLighting', 'getLighting', 'resetCamera', 'setAutoRotate', 'isAutoRotate',
      'setLabelsVisible', 'captureSnapshot', 'captureThumbnail', 'exportGLB', 'addObject',
      'setModel', 'clearModel',
      'setCompareMode', 'isCompareMode', 'getCompareSplit', 'setCompareSplit',
      'setCompareModel', 'clearCompareModel', 'hasCompareModel', 'getCompareMeshCount',
      'loadGLB', 'loadModelFile', 'loadCompareFile',
      'getRegisteredPartIds', 'getMeshNames', 'getMeshList', 'applyPartMapping', 'registerParts', 'getPartMapping',
      'setExploded', 'getExploded', 'setExplodeSettings', 'getExplodeSettings', 'getExplodeMode',
      'setPartExplodeOverride', 'getPartExplodeOverrides', 'setPartExplodeOverrides',
      'setClipping', 'getClipping', 'setPartClipOverride', 'getPartClipOverrides', 'setPartClipOverrides',
      'setMeasureMode', 'isMeasureMode', 'getMeasurements', 'clearMeasurements',
      'addHotspotsForParts', 'addHotspot', 'setHotspotEditMode', 'isHotspotEditMode',
      'setAnchorOverrides', 'getAnchorOverrides', 'clearAnchorOverride',
      'selectPart', 'startAR', 'stopAR', 'isArActive', 'dispose',
    ];
    for (const name of methods) {
      expect(typeof proto[name], name).toBe('function');
    }
  });
});
