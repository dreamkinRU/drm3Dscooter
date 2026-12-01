import { describe, expect, it } from 'vitest';
import { parsePartHash, partHash } from '../../src/share-link';

describe('share-хеш #part=', () => {
  it('парсит валидный хеш', () => {
    expect(parsePartHash('#part=deck')).toBe('deck');
    expect(parsePartHash('#part=front_wheel')).toBe('front_wheel');
    expect(parsePartHash('  #part=Handlebar ')).toBe('Handlebar');
  });
  it('отсекает мусор', () => {
    expect(parsePartHash('')).toBeNull();
    expect(parsePartHash('#')).toBeNull();
    expect(parsePartHash('#part=')).toBeNull();
    expect(parsePartHash('#foo=deck')).toBeNull();
    expect(parsePartHash('#part=deck&x=1')).toBeNull();
    expect(parsePartHash('#part=a b')).toBeNull();
  });
  it('partHash — обратная функция', () => {
    expect(partHash('deck')).toBe('#part=deck');
    expect(parsePartHash(partHash('rear_fender'))).toBe('rear_fender');
  });
});
