import { describe, expect, it } from 'vitest';
import { detectModelFormat } from '../../src/model-format';

describe('detectModelFormat', () => {
  it('glb и gltf -> gltf', () => {
    expect(detectModelFormat('scooter.glb')).toBe('gltf');
    expect(detectModelFormat('scooter.gltf')).toBe('gltf');
  });

  it('fbx -> fbx, obj -> obj, zip -> zip', () => {
    expect(detectModelFormat('scooter.fbx')).toBe('fbx');
    expect(detectModelFormat('scooter.obj')).toBe('obj');
    expect(detectModelFormat('electric-scooter (1).zip')).toBe('zip');
  });

  it('не зависит от регистра и пробелов вокруг имени', () => {
    expect(detectModelFormat('Scooter.GLB')).toBe('gltf');
    expect(detectModelFormat(' Model.FBX ')).toBe('fbx');
    expect(detectModelFormat('part.OBJ')).toBe('obj');
  });

  it('неподдерживаемые расширения и имена без расширения -> null', () => {
    expect(detectModelFormat('notes.txt')).toBeNull();
    expect(detectModelFormat('archive.tar.gz')).toBeNull();
    expect(detectModelFormat('noextension')).toBeNull();
    expect(detectModelFormat('')).toBeNull();
  });
});
