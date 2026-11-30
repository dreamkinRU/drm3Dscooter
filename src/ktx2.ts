import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import type * as THREE from 'three';

/** Путь к basis-транскодеру (public/vendor/basis/) с учётом base URL (GitHub Pages). */
export function ktx2TranscoderPath(): string {
  return `${import.meta.env.BASE_URL}vendor/basis/`;
}

/** KTX2Loader с подключённым транскодером и detectSupport под текущий renderer. */
export function createKTX2Loader(renderer: THREE.WebGLRenderer): KTX2Loader {
  const loader = new KTX2Loader();
  loader.setTranscoderPath(ktx2TranscoderPath());
  loader.detectSupport(renderer);
  return loader;
}
