import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { detectModelFormat } from '../model-format';
import { createKTX2Loader } from '../ktx2';
import {
  buildResourceLookup,
  findMaterialEntry,
  findModelEntry,
  flattenArchives,
  resolveArchiveResource,
  unpackZip,
} from '../archive-model';
import type { Viewer } from './index';

/** Загрузка моделей: loadGLB / parseModelFile / parseArchiveFile, ktx2, персистентные blob-URL архивов. */
export class ModelLoadModule {
  constructor(private readonly v: Viewer) {}

  /** Загружает GLB (meshopt-сжатие поддерживается из коробки) и наводит камеру. */
  async loadGLB(url: string): Promise<THREE.Group> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.setKTX2Loader(this.getKTX2Loader());
    const gltf = await loader.loadAsync(url);
    this.v.setModel(gltf.scene);
    return gltf.scene;
  }

  /** KTX2Loader (basis-транскодер из public/vendor/basis) — для сжатых KTX2-текстур в GLB, ленивая инициализация. */
  getKTX2Loader(): KTX2Loader {
    const s = this.v.state;
    s.ktx2Loader ??= createKTX2Loader(this.v.renderer);
    return s.ktx2Loader;
  }

  /**
   * Загружает модель из локального файла (File API) и заменяет текущую: .glb/.gltf (meshopt),
   * .fbx и .obj. Старая модель остаётся на месте, если файл не распарсился.
   */
  async loadModelFile(file: File): Promise<THREE.Object3D> {
    const root = await this.parseModelFile(file);
    this.v.setModel(root);
    return root;
  }

  /** Загружает вторую модель (B) для режима сравнения — основная сцена при этом не меняется. */
  async loadCompareFile(file: File): Promise<THREE.Object3D> {
    const root = await this.parseModelFile(file, this.v.state.compareUrls);
    this.v.setCompareModel(root);
    return root;
  }

  /** Парсит файл модели (.glb/.gltf/.fbx/.obj/.zip) без подмены сцены; blob-URL архивов складываем в urlBucket. */
  async parseModelFile(file: File, urlBucket: string[] = this.v.state.archiveUrls): Promise<THREE.Object3D> {
    const format = detectModelFormat(file.name);
    if (format === 'zip') return this.parseArchiveFile(file, urlBucket);
    this.revokeUrls(urlBucket);
    const objectUrl = URL.createObjectURL(file);
    try {
      let root: THREE.Object3D;
      if (format === 'fbx') {
        root = await new FBXLoader().loadAsync(objectUrl);
      } else if (format === 'obj') {
        root = await new OBJLoader().loadAsync(objectUrl);
      } else if (format === 'gltf') {
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        loader.setKTX2Loader(this.getKTX2Loader());
        root = (await loader.loadAsync(objectUrl)).scene;
      } else {
        throw new Error(`Неподдерживаемый формат файла: ${file.name}`);
      }
      return root;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  /**
   * Загружает zip-архив со составом (source/ + textures/, вкл. вложенные zip):
   * распаковывает, ищет модель (.glb/.gltf/.fbx/.obj) и отдаёт ресурсы архиву
   * загрузчикам через LoadingManager, чтобы .gltf/.obj+MTL находили .bin и текстуры.
   */
  async parseArchiveFile(file: File, urlBucket: string[] = this.v.state.archiveUrls): Promise<THREE.Object3D> {
    this.revokeUrls(urlBucket);
    const data = new Uint8Array(await file.arrayBuffer());
    let flat: Record<string, Uint8Array>;
    try {
      flat = flattenArchives(unpackZip(data));
    } catch {
      throw new Error(`Не удалось распаковать архив: ${file.name}`);
    }
    const paths = Object.keys(flat);
    const modelPath = findModelEntry(paths);
    if (!modelPath) {
      const sample = paths.slice(0, 5).join(', ');
      throw new Error(
        `В архиве нет модели (.glb/.gltf/.fbx/.obj); файлы: ${sample}${paths.length > 5 ? ` и ещё ${paths.length - 5}` : ''}`,
      );
    }
    const lookup = buildResourceLookup(paths);
    const blobUrls = new Map<string, string>();
    for (const path of paths) {
      const url = URL.createObjectURL(new Blob([flat[path] as BlobPart]));
      blobUrls.set(path, url);
      urlBucket.push(url);
    }
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => {
      const hit = resolveArchiveResource(url, lookup);
      return hit ? (blobUrls.get(hit) ?? url) : url;
    });

    const modelUrl = blobUrls.get(modelPath)!;
    const format = detectModelFormat(modelPath);
    let root: THREE.Object3D;
    if (format === 'fbx') {
      root = await new FBXLoader(manager).loadAsync(modelUrl);
    } else if (format === 'gltf') {
      const loader = new GLTFLoader(manager);
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.setKTX2Loader(this.getKTX2Loader());
      root = (await loader.loadAsync(modelUrl)).scene;
    } else if (format === 'obj') {
      const objLoader = new OBJLoader(manager);
      const mtlPath = findMaterialEntry(paths, modelPath);
      if (mtlPath) {
        const materials = await new MTLLoader(manager).loadAsync(blobUrls.get(mtlPath)!);
        materials.preload();
        objLoader.setMaterials(materials);
      }
      root = await objLoader.loadAsync(modelUrl);
    } else {
      throw new Error(`В архиве не найдена модель: ${modelPath}`);
    }
    return root;
  }

  revokeArchiveUrls(): void {
    this.revokeUrls(this.v.state.archiveUrls);
  }

  revokeUrls(urls: string[]): void {
    for (const url of urls) URL.revokeObjectURL(url);
    urls.length = 0;
  }
}
