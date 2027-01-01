export const backgrounds = {
  studio: 'Студия',
  pearl: 'Светлый',
  night: 'Графит',
  sand: 'Песок',
};
export type Background = keyof typeof backgrounds;
export function isBackground(id: string | null | undefined): id is Background {
  return !!id && Object.hasOwn(backgrounds, id);
}
