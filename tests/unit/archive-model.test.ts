import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import {
  buildResourceLookup,
  findMaterialEntry,
  findModelEntry,
  flattenArchives,
  resolveArchiveResource,
  unpackZip,
} from '../../src/archive-model';

const text = (s: string): Uint8Array => strToU8(s);

describe('unpackZip + flattenArchives', () => {
  it('распаковывает zip и рекурсивно вкладывает вложенные архивы', () => {
    const inner = zipSync({ 'model.obj': text('o Deck\nv 0 0 0\n') });
    const outer = zipSync({
      'source/model_obj.zip': inner,
      'textures/texture.jpeg': text('jpeg-bytes'),
    });
    const flat = flattenArchives(unpackZip(new Uint8Array(outer)));
    expect(Object.keys(flat).sort()).toEqual([
      'source/model_obj/model.obj',
      'textures/texture.jpeg',
    ]);
    expect(new TextDecoder().decode(flat['textures/texture.jpeg'])).toBe('jpeg-bytes');
  });

  it('битый вложенный zip пропускается, остальное остаётся', () => {
    const outer = zipSync({
      'source/broken.zip': text('не zip'),
      'source/scooter.glb': text('glb-bytes'),
    });
    const flat = flattenArchives(unpackZip(new Uint8Array(outer)));
    expect(Object.keys(flat)).toEqual(['source/scooter.glb']);
  });
});

describe('findModelEntry', () => {
  it('предпочитает .glb, затем .gltf, .fbx, .obj; игнорирует текстуры', () => {
    expect(
      findModelEntry(['textures/a.png', 'source/model.obj', 'source/model.glb']),
    ).toBe('source/model.glb');
    expect(findModelEntry(['a.fbx', 'b.obj'])).toBe('a.fbx');
    expect(findModelEntry(['textures/a.png', 'readme.txt'])).toBeNull();
  });
});

describe('buildResourceLookup + resolveArchiveResource', () => {
  const paths = ['source/scooter.gltf', 'source/scene.bin', 'textures/tex.png'];
  const lookup = buildResourceLookup(paths);

  it('находит ресурс по относительному пути рядом с blob-URL модели', () => {
    expect(
      resolveArchiveResource('blob:https://app/uuid/source/scene.bin', lookup),
    ).toBe('source/scene.bin');
    expect(resolveArchiveResource('blob:https://app/uuid/textures/tex.png', lookup)).toBe(
      'textures/tex.png',
    );
  });

  it('находит ресурс по имени файла (как в map_Kd tex.png)', () => {
    expect(resolveArchiveResource('tex.png', lookup)).toBe('textures/tex.png');
  });

  it('возвращает null для внешних и data:-URL и для отсутствующих файлов', () => {
    expect(resolveArchiveResource('https://cdn.example.com/tex.png', lookup)).toBeNull();
    expect(resolveArchiveResource('data:image/png;base64,AAAA', lookup)).toBeNull();
    expect(resolveArchiveResource('missing.bin', lookup)).toBeNull();
  });

  it('нормализует обратные слеши и регистр', () => {
    const l = buildResourceLookup(['Textures\\Tex.PNG']);
    expect(resolveArchiveResource('tex.png', l)).toBe('Textures\\Tex.PNG');
  });
});

describe('findMaterialEntry', () => {
  it('предпочитает .mtl в той же директории, что и модель', () => {
    const paths = ['other/model.mtl', 'source/scooter.mtl', 'source/scooter.obj'];
    expect(findMaterialEntry(paths, 'source/scooter.obj')).toBe('source/scooter.mtl');
  });

  it('берёт любой .mtl, если рядом нет; null если .mtl нет вовсе', () => {
    expect(findMaterialEntry(['a/model.mtl', 'b/model.obj'], 'b/model.obj')).toBe(
      'a/model.mtl',
    );
    expect(findMaterialEntry(['b/model.obj'], 'b/model.obj')).toBeNull();
  });
});

describe('flattenArchives: глубокая вложенность (как e-scooter.zip -> e-scooter.zip -> xiaomi...zip -> fbx)', () => {
  it('находит модель на глубине 3 и .mtl рядом', () => {
    const innermost = zipSync({ 'source/model.fbx': text('fbx'), 'textures/t.png': text('png') });
    const middle = zipSync({ 'source/xiaomi.zip': innermost, 'textures/t.png': text('png2') });
    const outer = zipSync({ 'source/e-scooter.zip': middle, 'textures/a.jpeg': text('j') });
    const flat = flattenArchives(unpackZip(new Uint8Array(outer)));
    const paths = Object.keys(flat);
    expect(findModelEntry(paths)).toBe('source/e-scooter/source/xiaomi/source/model.fbx');
    expect(paths.some((p) => p.endsWith('textures/t.png'))).toBe(true);
  });
});
