/** Минимальный интерфейс WebXR, чтобы checkArSupport был тестируемым без браузера. */
export interface XrLike {
  isSessionSupported?: (mode: XRSessionMode) => Promise<boolean>;
  requestSession?: (mode: XRSessionMode, init?: XRSessionInit) => Promise<XRSession>;
}

/** Проверка поддержки immersive-ar. По умолчанию берём navigator.xr; параметр — для unit-тестов. */
export async function checkArSupport(
  xr: XrLike | null | undefined = (navigator as Navigator & { xr?: XrLike }).xr,
): Promise<boolean> {
  if (!xr?.isSessionSupported) return false;
  try {
    return await xr.isSessionSupported('immersive-ar');
  } catch {
    return false;
  }
}
