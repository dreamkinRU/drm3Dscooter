import { describe, expect, it } from 'vitest';
import { ktx2TranscoderPath } from '../../src/ktx2';

describe('ktx2TranscoderPath', () => {
  it('указывает на vendor/basis с учётом base URL', () => {
    const path = ktx2TranscoderPath();
    expect(path.endsWith('vendor/basis/')).toBe(true);
    // vite base = '/drm3Dscooter/' (Pages), в тестах подхватывается из vite.config
    expect(path.startsWith('/')).toBe(true);
  });
});
