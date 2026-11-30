import * as fflate from 'three/examples/jsm/libs/fflate.module.js';

/** Расширения файлов моделей в порядке приоритета при поиске в архиве. */
export const MODEL_EXTENSIONS = ['.glb', '.gltf', '.fbx', '.obj'] as const;

const MAX_ARCHIVE_DEPTH = 3;

/** Распаковывает zip-архив в карту «путь -> содержимое». */
export function unpackZip(data: Uint8Array): Record<string, Uint8Array> {
  return fflate.unzipSync(data);
}

/**
 * Рекурсивно распаковывает вложенные .zip (например, source/model_obj.zip)
 * и складывает их содержимое под путём архива: 'source/model_obj.zip' -> 'source/model_obj/...'
 */
export function flattenArchives(
  entries: Record<string, Uint8Array>,
  depth = 0,
): Record<string, Uint8Array> {
  if (depth >= MAX_ARCHIVE_DEPTH) return entries;
  const out: Record<string, Uint8Array> = {};
  for (const [path, data] of Object.entries(entries)) {
    if (/\.zip$/i.test(path)) {
      let inner: Record<string, Uint8Array>;
      try {
        inner = fflate.unzipSync(data);
      } catch {
        continue; // битый вложенный архив — пропускаем
      }
      const prefix = path.replace(/\.zip$/i, '');
      for (const [innerPath, innerData] of Object.entries(flattenArchives(inner, depth + 1))) {
        out[`${prefix}/${innerPath}`] = innerData;
      }
    } else {
      out[path] = data;
    }
  }
  return out;
}

/** Ищет файл модели в архиве: приоритет .glb > .gltf > .fbx > .obj, при равенстве — более короткий путь. */
export function findModelEntry(paths: string[]): string | null {
  let best: string | null = null;
  let bestRank = Infinity;
  for (const path of paths) {
    const lower = path.toLowerCase();
    const ext = MODEL_EXTENSIONS.find((e) => lower.endsWith(e));
    if (!ext) continue;
    const rank = MODEL_EXTENSIONS.indexOf(ext) * 1000 + path.length;
    if (rank < bestRank) {
      bestRank = rank;
      best = path;
    }
  }
  return best;
}

export interface ResourceLookup {
  byPath: Map<string, string>;
  byBasename: Map<string, string>;
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase();
}

/** Индекс путей архива: по нормализованному пути и по имени файла (для относительных ссылок из .gltf/.mtl). */
export function buildResourceLookup(paths: string[]): ResourceLookup {
  const byPath = new Map<string, string>();
  const byBasename = new Map<string, string>();
  for (const path of paths) {
    const norm = normalizePath(path);
    byPath.set(norm, path);
    const base = norm.slice(norm.lastIndexOf('/') + 1);
    if (!byBasename.has(base)) byBasename.set(base, path);
  }
  return { byPath, byBasename };
}

/**
 * Превращает URL, запрошенный загрузчиком (относительный ресурс рядом с blob-URL модели,
 * вида 'blob:.../uuid/textures/tex.png' или 'tex.png'), в путь файла внутри архива.
 * Возвращает null для внешних/data:-URL — их грузим как есть.
 */
export function resolveArchiveResource(url: string, lookup: ResourceLookup): string | null {
  const clean = url.split(/[?#]/, 1)[0];
  if (/^[a-z][a-z0-9+.-]*:/i.test(clean) && !/^blob:/i.test(clean)) return null;
  const norm = normalizePath(clean);
  const segments = norm.split('/').filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    const candidate = segments.slice(i).join('/');
    const hit = lookup.byPath.get(candidate);
    if (hit) return hit;
  }
  const basename = segments[segments.length - 1];
  if (basename) {
    const hit = lookup.byBasename.get(basename);
    if (hit) return hit;
  }
  return null;
}

/** Ищет .mtl рядом с моделью (та же директория), иначе — любой .mtl в архиве. */
export function findMaterialEntry(paths: string[], modelPath: string): string | null {
  const modelDir = modelPath.slice(0, modelPath.lastIndexOf('/'));
  const mtlPaths = paths.filter((p) => p.toLowerCase().endsWith('.mtl'));
  return (
    mtlPaths.find((p) => p.slice(0, p.lastIndexOf('/')) === modelDir) ?? mtlPaths[0] ?? null
  );
}
