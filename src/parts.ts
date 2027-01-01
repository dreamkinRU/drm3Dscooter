/**
 * Карта деталей: ключ — нормализованное имя детали (id),
 * по которому находятся меши в модели (конвенция имён Blender).
 */
export interface PartInfo {
  id: string;
  name: string;
  description: string;
  /** Артикул запчасти, если каталог используется как магазин */
  articul?: string;
  /** Технические характеристики вида "ключ → значение" */
  specs?: Record<string, string>;
}

export type PartsCatalog = Record<string, PartInfo>;

/**
 * Приводит имя меша к каноническому виду:
 * 'Battery_Pack.001' -> 'battery_pack', 'front_wheel_1' -> 'front_wheel'.
 */
export function normalizeMeshName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.[0-9]{3}$/, '') // суффиксы копий Blender: Cube.001
    .replace(/[_-]?\d+$/, ''); // хвостовые индексы: battery_pack_1
}

/** Находит деталь в каталоге по имени меша (или узла) модели. */
export function resolvePart(catalog: PartsCatalog, meshName: string): PartInfo | null {
  const exact = catalog[normalizeMeshName(meshName)];
  if (exact) return exact;
  return resolvePartFuzzy(catalog, meshName);
}

/**
 * Нормализация для fuzzy-сопоставления: нижний регистр, без суффиксов .001 и конечных цифр,
 * все не-буквенно-цифровые символы (пробелы, подчёркивания, дефисы) убираются —
 * 'Front Wheel.002' -> 'frontwheel'.
 */
export function normalizeForMatch(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.[0-9]{3}$/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .replace(/\p{N}+$/u, '');
}

/** Ключевые слова (в нормализованном виде, см. normalizeForMatch) для fuzzy-распознавания деталей. */
export const PART_ALIASES: Record<string, string[]> = {
  deck: ['deck', 'platform', 'board', 'floor', 'дека', 'платформа', 'подножка'],
  battery_pack: ['batterypack', 'battery', 'batt', 'charger', 'аккумулятор', 'аккум', 'батарея'],
  stem: ['stem', 'frame', 'guide', 'column', 'post', 'стойка', 'колонка', 'fork', 'вилка'],
  handlebar: ['handlebar', 'handle', 'glass', 'screen', 'руль', 'grip', 'грип', 'gauge', 'throttle', 'display'],
  front_wheel: [
    'frontwheel',
    'fronttire',
    'fronttyre',
    'wheelf',
    'tiref',
    'tyref',
    'переднееколесо',
    'передняяпокрышка',
  ],
  rear_wheel: [
    'rearwheel',
    'reartire',
    'reartyre',
    'backwheel',
    'backtire',
    'wheelr',
    'tirer',
    'tyrer',
    'заднееколесо',
    'задняяпокрышка',
  ],
  front_light: ['frontlight', 'headlight', 'blinker', 'headlamp', 'фара', 'lamp', 'led', 'light'],
  rear_fender: ['rearfender', 'fender', 'mudguard', 'rearlight', 'redlight', 'red', 'backlight', 'крыло'],
  damper: ['damper', 'dampfer', 'steeringdamper', 'демпфер', 'демпферруля'],
  controller: ['controller', 'control', 'esc', 'контроллер', 'плата'],
  front_fender: ['frontfender', 'frontmudguard', 'переднеекрыло', 'переднийщиток'],
  front_suspension: ['frontsuspension', 'frontshock', 'амортизатор', 'передняявилка', 'подвеска'],
  rear_suspension: ['rearsuspension', 'rearshock', 'shock', 'заднийамортизатор', 'задняяподвеска'],
};

/** Пробует имена по очереди (меш, его родители, материал) и возвращает первую найденную деталь. */
export function resolvePartFromNames(catalog: PartsCatalog, names: string[]): PartInfo | null {
  for (const name of names) {
    const info = resolvePart(catalog, name);
    if (info) return info;
  }
  return null;
}

/**
 * Fuzzy-поиск детали: если точного совпадения нет, ищет ключевое слово каталога
 * в имени меша ('Front Wheel' -> front_wheel, 'Battery Pack.001' -> battery_pack).
 * Более длинные alias проверяются первыми, чтобы 'frontwheel' выиграл у 'wheel'.
 */
export function resolvePartFuzzy(catalog: PartsCatalog, meshName: string): PartInfo | null {
  const norm = normalizeForMatch(meshName);
  if (!norm) return null;
  const candidates: { id: string; alias: string }[] = [];
  for (const part of Object.values(catalog)) {
    const aliases = PART_ALIASES[part.id] ?? [part.id];
    for (const alias of aliases) {
      const normalized = normalizeForMatch(alias);
      if (normalized) candidates.push({ id: part.id, alias: normalized });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);
  for (const candidate of candidates) {
    if (norm.includes(candidate.alias)) return catalog[candidate.id];
  }
  return null;
}

/**
 * Демонстрационный каталог: самокат-плейсхолдер и отправная точка
 * для реальной модели. Ключи = имена деталей в Blender.
 */
export const demoCatalog: PartsCatalog = {
  footrest: { id: 'footrest', name: 'Задняя площадка', description: 'Опорная площадка над задней подвеской.' },
  tail_lamp: { id: 'tail_lamp', name: 'Задний фонарь', description: 'Расположен под задней площадкой.' },
  front_arm: { id: 'front_arm', name: 'Передний рычаг с суппортом', description: 'Сторона тормозного диска переднего колеса.' },
  front_drive_arm: { id: 'front_drive_arm', name: 'Передний рычаг с кабелем', description: 'Сторона кабеля переднего мотора.' },
  rear_drive_arm: { id: 'rear_drive_arm', name: 'Задний рычаг с кабелем', description: 'Сторона кабеля заднего мотора.' },
  swingarm: { id: 'swingarm', name: 'Рычаг подвески', description: 'Соединяет ось колеса с шарниром подвески.' },
  rotor: { id: 'rotor', name: 'Тормозной диск', description: 'Рабочая поверхность дискового тормоза.' },
  axle_nut: { id: 'axle_nut', name: 'Гайка оси', description: 'Фиксирует ось колеса на рычаге подвески.' },
  deck: {
    id: 'deck',
    name: 'Дека',
    description:
      'Опорная платформа самоката, на которой стоит райдер. От её жёсткости зависит управляемость и комфорт на неровностях.',
    articul: 'SC-DCK-01',
    specs: {
      Материал: 'Алюминий 6061',
      Покрытие: 'Противоскользящее',
    },
  },
  battery_pack: {
    id: 'battery_pack',
    name: 'Батарея',
    description:
      'Съёмная батарея в корпусе под декой. Отвечает за запас хода; снимается для зарядки дома.',
    articul: 'SC-BAT-01',
    specs: {
      Ёмкость: '184 Вт·ч',
      Напряжение: '36 В',
    },
  },
  stem: {
    id: 'stem',
    name: 'Рулевая стойка',
    description:
      'Соединяет руль с передним колесом. Чаще всего складная, с механизмом фиксации в двух положениях.',
    articul: 'SC-STM-01',
    specs: {
      Высота: '95 см',
      Складной: 'Да',
    },
  },
  handlebar: {
    id: 'handlebar',
    name: 'Руль',
    description:
      'Поперечина с грипсами, тормозной ручкой и кнопкой выбора режима. Определяет посадку и контроль.',
    articul: 'SC-HDL-01',
  },
  front_wheel: {
    id: 'front_wheel',
    name: 'Переднее колесо',
    description:
      'Ведущее колесо с мотор-колесом и шиной. Через него реализуется тяга и основной тормоз.',
    articul: 'SC-WHL-F01',
    specs: {
      Диаметр: '8.5"',
      Мотор: '350 Вт',
    },
  },
  rear_wheel: {
    id: 'rear_wheel',
    name: 'Заднее колесо',
    description: 'Ведомое колесо с дисковым тормозом. Отвечает за стабильность и торможение.',
    articul: 'SC-WHL-R01',
  },
  front_light: {
    id: 'front_light',
    name: 'Фара',
    description: 'Передняя LED-фара и габарит. Питается от основной батареи, включается с приборкой.',
    articul: 'SC-LGT-01',
  },
  rear_fender: {
    id: 'rear_fender',
    name: 'Заднее крыло',
    description: 'Крыло над задним колесом: закрывает от брызг и защищает одежду от грязи.',
    articul: 'SC-FND-01',
  },
  damper: {
    id: 'damper',
    name: 'Демпфер',
    description: 'Рулевой демпфер гасит рывки руля на неровностях и стабилизирует курс.',
    articul: 'SC-DMP-01',
  },
  controller: {
    id: 'controller',
    name: 'Контроллер',
    description: 'ESC-плата в деке: управляет мотором, рекуперацией и защитами.',
    articul: 'SC-ESC-01',
  },
  front_fender: {
    id: 'front_fender',
    name: 'Переднее крыло',
    description: 'Крыло над передним колесом: защита от брызг и песка.',
    articul: 'SC-FND-F01',
  },
  front_suspension: {
    id: 'front_suspension',
    name: 'Передний амортизатор',
    description: 'Передняя подвеска в вилке: сглаживает неровности асфальта.',
    articul: 'SC-SUS-F01',
    specs: { 'Ход': '~30 мм' },
  },
  rear_suspension: {
    id: 'rear_suspension',
    name: 'Задний амортизатор',
    description: 'Задняя подвеска: комфорт и сцепление на ямах.',
    articul: 'SC-SUS-R01',
    specs: { 'Ход': '~25 мм' },
  },
};
