import { ids, parts, type Id } from './parts';

export const filters = {
  off: 'Без меток',
  all: 'Все метки',
  main: 'Основные узлы',
  detail: 'Детали',
  electric: 'Электрика',
};
export type Filter = keyof typeof filters;
export type Marker = {
  id: Id;
  name: string;
  section?: string;
  short?: string;
  group: Filter;
  offset?: [number, number];
};
const main: Id[] = ['front_wheel', 'rear_wheel', 'handlebar', 'deck'];
const electric: Id[] = ['front_light', 'tail_lamp'];
export const markers: Marker[] = ids.map((id) => ({
  id,
  name: parts[id].name,
  group: main.includes(id)
    ? 'main'
    : electric.includes(id)
      ? 'electric'
      : id === 'axle_nut'
        ? 'detail'
        : 'all',
}));
for (const id of ['front_wheel', 'rear_wheel'] as const) {
  const where = id === 'front_wheel' ? 'переднего' : 'заднего';
  markers.push(
    {
      id,
      group: 'detail',
      section: 'tire',
      name: 'Шина ' + where + ' колеса',
      short: 'Шина',
      offset: [0, 48],
    },
    {
      id,
      group: 'detail',
      section: 'motor',
      name: 'Мотор ' + where + ' колеса',
      short: 'Мотор',
      offset: [0, -15],
    },
    {
      id,
      group: 'detail',
      section: 'bolts',
      name: 'Болты ' + where + ' колеса',
      short: 'Болты',
      offset: [-24, -22],
    },
  );
}
markers.push(
  { id: 'front_arm', group: 'detail', section: 'nut', name: 'Гайка передней оси', short: 'Гайка' },
  {
    id: 'deck',
    group: 'electric',
    section: 'front_signal',
    name: 'Передний поворотник',
    short: 'Передний',
    offset: [86, 24],
  },
  {
    id: 'deck',
    group: 'electric',
    section: 'rear_signal',
    name: 'Задний поворотник',
    short: 'Задний',
    offset: [-82, -20],
  },
);
