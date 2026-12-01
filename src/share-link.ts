/** Share-хеш вида #part=deck — открывает модель с выбранной деталью. */

export function parsePartHash(hash: string): string | null {
  const match = /^#part=([a-z0-9_-]+)$/i.exec(hash.trim());
  return match ? match[1] : null;
}

export function partHash(partId: string): string {
  return `#part=${partId}`;
}
