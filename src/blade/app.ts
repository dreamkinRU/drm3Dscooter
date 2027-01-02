import '@fontsource-variable/inter';
import './style.css';
import {
  Box,
  Focus,
  Maximize,
  Minimize,
  Cuboid,
  ScanLine,
  ArrowLeftRight,
  BoxSelect,
  Layers,
  Wrench,
  Search,
  ChevronDown,
  ChevronRight,
  Link2,
  Download,
  RotateCcw,
  Tags,
  Plus,
  Minus,
  Scan,
  NotebookPen,
  CircleHelp,
  ArrowUpRight,
  Orbit,
  Image,
  FileText,
  createElement,
  type IconNode,
} from 'lucide';
import { backgrounds, isBackground, type Background } from './background';
import { arControl, android, showQR } from './ar';
import { checkArSupport } from '../ar-support';
import scooter from './blade-gt-ii.webp';
import { parts, ids, groups, rear, normalMotion, type Id, type Settings, type Motion } from './parts';
import type { createScene } from './scene';
const get = (s: string) => document.querySelector<HTMLElement>(s)!;
const stage = get('#stage'),
  photo = get('#photo'),
  scene = get('#scene'),
  panel = get('#panel'),
  dialog = document.querySelector('dialog')!;
const icon = (i: IconNode, size = 18) =>
  createElement(i, { width: size, height: size, 'stroke-width': 1.75, 'aria-hidden': 'true' }).outerHTML;
const grow = '<div class="grow"></div>';
const logo =
  '<div class="row logo"><svg width="32" height="32" viewBox="0 0 32 32"><path fill="#ff893d" d="M16 1 30 9 16 17 2 9Z M2 13 16 21 30 13V18L16 26 2 18Z M2 21 16 29 30 21V24L16 32 2 24Z"/></svg><span>drm<em>3D</em>scooter</span></div>';
const source = 'https://teverun.com/product/blade-gt-ii/';
const modes = ['Обзор 3D', 'Взрыв-схема', 'Сервис'];
const key = 'drm.blade-gt-ii.v1';
type RecordBook = {
  adjustable?: boolean;
  background?: Background;
  settings: Settings;
  notes: Partial<Record<Id, string>>;
  checks: Partial<Record<Id, boolean[]>>;
};
let book: RecordBook = { settings: {}, notes: {}, checks: {} };
let noticeTimer = 0;
function notice(text: string) {
  const box = get('#notice');
  box.textContent = text;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => (box.textContent = ''), 3600);
}
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (saved?.notes && saved?.checks && saved?.settings) book = saved;
} catch {
  notice('Локальные данные недоступны');
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(book));
    return true;
  } catch {
    notice('Браузер не смог сохранить изменения. Скачайте отчёт.');
    return false;
  }
}
const hash = new URLSearchParams(location.hash.slice(1));
const bg = hash.get('bg') ?? book.background;
let background: Background = isBackground(bg) ? bg : 'studio';
let webXR = false;
let startingAR = false;
let pendingPivot = false;
function arButton() {
  const useXR = webXR && !photoMode;
  return arControl(adjustable, icon(ScanLine, 18), useXR, startingAR || (useXR && !engine));
}
function refreshAR() {
  const control = document.querySelector('.ar-toggle');
  if (control) control.outerHTML = arButton();
}
async function startAR() {
  palette(false);
  if (!webXR || photoMode) {
    showQR(dialog, adjustable);
    return;
  }
  if (!engine || startingAR) return;
  startingAR = true;
  refreshAR();
  try {
    await engine.startAR((error) => {
      if (error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)) {
        notice('Для AR разрешите доступ к камере и дополненной реальности в настройках сайта.');
      } else if (android) {
        webXR = false;
        notice('WebXR недоступен. Нажмите AR ещё раз для запуска Scene Viewer.');
      } else notice('Не удалось запустить AR. Проверьте поддержку WebXR и доступ к камере.');
    });
  } finally {
    startingAR = false;
    refreshAR();
  }
}
function sceneTools() {
  const picker = get('#picker');
  const menu = document.createElement('div');
  menu.className = 'palette';
  menu.innerHTML = Object.entries(backgrounds)
    .map(([id, title]) =>
      button('bg:' + id, '<i class="swatch ' + id + '"></i>' + title, background === id ? 'on' : ''),
    )
    .join('');
  picker.innerHTML =
    button(
      'background',
      '<i class="swatch ' + background + '"></i><span>Фон</span>' + icon(ChevronDown, 14),
      'bg-toggle',
      'Фон и освещение',
    ) + (mode === 1 ? '' : arButton());
  picker.classList.toggle('editing', mode === 1);
  picker.append(menu);
  menu.hidden = true;
  get('.bg-toggle').setAttribute('aria-expanded', 'false');
  stage.dataset.bg = background;
  engine?.lighting(background);
}
function palette(open: boolean) {
  get('.palette').hidden = !open;
  get('.bg-toggle').setAttribute('aria-expanded', String(open));
}
let current: Id = ids.find((i) => i === hash.get('part')) ?? 'rear_wheel';
let mode = hash.get('view') === 'service' ? 2 : hash.get('view') === '3d' ? 1 : 0;
let photoMode = hash.get('view') === 'photo',
  solo = hash.get('solo') === '1' && !photoMode,
  spin = false;
let adjustable = hash.has('kit') ? hash.get('kit') === 'rebound' : book.adjustable === true;
let shot =
  mode === 0 && !photoMode && !solo && ['tail', 'damper'].includes(hash.get('shot') ?? '')
    ? hash.get('shot')!
    : 'all';
if (shot !== 'all' && !hash.has('part')) current = shot === 'tail' ? 'rear_suspension' : 'damper';
let isolated = hash.get('scope') === 'all' ? false : rear(current),
  factor =
    Math.min(100, Math.max(0, Number(hash.get('spread') ?? 75))) || (hash.get('spread') === '0' ? 0 : 75),
  labels = shot === 'all',
  zoom = 1,
  query = '',
  activeGroup = parts[current].group as number;
let engine: ReturnType<typeof createScene> | undefined,
  loading = false;
const button = (action: string, text: string, css = 'btn', title = '') =>
  `<button data-action="${action}" class="${css}" ${title ? 'title="' + title + '" aria-label="' + title + '"' : ''}>${text}</button>`;
const tool = (a: string, i: IconNode, t: string, on = false) =>
  button(a, icon(i, 20), 'tool' + (on ? ' on' : ''), t);
const selectPart = (list: Id[]) =>
  `<select aria-label="Деталь" id="part">${list.map((id) => `<option value="${id}" ${id === current ? 'selected' : ''}>${parts[id].name}</option>`).join('')}</select>`;
function updateScene(animate = false) {
  const editor = mode === 1;
  engine?.display(
    current,
    editor && isolated,
    editor ? factor / 100 : 0,
    book.settings,
    animate,
    editor,
    solo,
    shot,
    adjustable,
  );
}
async function load3D() {
  if (engine) {
    updateScene();
    return;
  }
  if (loading) return;
  loading = true;
  scene.textContent = 'Подготовка 3D-схемы…';
  try {
    const lib = await import('./scene');
    scene.replaceChildren();
    engine = lib.createScene(scene, choose);
    engine.lighting(background);
    updateScene();
    if (pendingPivot) engine.pivot();
    pendingPivot = false;
    engine.spin(spin);
    refreshAR();
  } catch (error) {
    console.error(error);
    if (mode !== 1) {
      clearShot();
      photoMode = true;
      draw();
      notice('Недоступен WebGL 2. Включено фото.');
      return;
    }
    scene.innerHTML =
      '<div>Для вращения схемы нужен WebGL 2.<br>Включите аппаратное ускорение браузера.<br><br>' +
      button('fallback', 'Открыть фотографию') +
      '</div>';
  } finally {
    loading = false;
  }
}
function drawPhoto() {
  const w = photo.clientWidth,
    h = photo.clientHeight;
  if (!w || !h) return;
  const compact = w < 620;
  const space = compact ? 58 : 0;
  const scale = Math.min((w - (compact ? 0 : 112)) / 512, (h - space) / 640) * zoom;
  const [cx, cy] = parts[current].point;
  const left = (w - scale * 512) / 2 + (256 - cx) * scale * (1 - 1 / zoom);
  const top = space * 0.78 + (h - space - scale * 640) / 2 + (320 - cy) * scale * (1 - 1 / zoom);
  const marks: Id[] = ['handlebar', 'front_light', 'stem', 'deck', 'rear_wheel', 'front_wheel'];
  const points =
    labels && zoom === 1
      ? [
          ...marks.filter(
            (k) => parts[k].group !== parts[current].group || k === current || marks.includes(current),
          ),
          current,
        ]
      : [current];
  photo.innerHTML = `<img draggable="false" alt="Teverun Blade GT II" src="${scooter}" style="width:${512 * scale}px;left:${left}px;top:${top}px">`;
  const spots = [...new Set(points)].filter(
    (k) => !compact || k === current || ['stem', 'deck', 'front_wheel'].includes(k),
  );
  // Keep the text within the viewport while anchoring the line to the actual photo.
  for (const id of spots) {
    const [px, py] = parts[id].point,
      x = left + scale * px,
      y = top + scale * py;
    const selected = id === current,
      dir = px < 300 ? -1 : 1;
    const label = document.createElement('button');
    label.className = 'label' + (selected ? ' on' : '') + (labels ? '' : ' pin');
    label.dataset.action = 'part:' + id;
    label.setAttribute('aria-label', parts[id].name);
    if (labels) label.textContent = parts[id].name;
    photo.append(label);
    const gap = compact ? 22 : Math.min(96, w * 0.12);
    const lx = labels
      ? Math.max(
          compact ? 8 : 76,
          Math.min(w - label.offsetWidth - 10, x + dir * gap - (dir < 0 ? label.offsetWidth : 0)),
        )
      : x - label.offsetWidth / 2;
    const ly = labels
      ? Math.max(
          compact ? 60 : 34,
          Math.min(h - 40, y + (id === 'handlebar' ? 1 : -1) * scale * (id === 'deck' ? 85 : 54)),
        )
      : y;
    label.style.left = lx + 'px';
    label.style.top = ly + 'px';
    if (!labels) continue;
    const end = lx + (dir < 0 ? label.offsetWidth : 0);
    const color = selected ? '#ff8b3c' : '#b4beca';
    photo.insertAdjacentHTML(
      'afterbegin',
      `<svg width="${w}" height="${h}"><path d="M${x} ${y} L${x + (end - x) * 0.6} ${ly} H${end}" fill="none" stroke="${color}" stroke-width="${selected ? 1.8 : 1.15}"/><circle cx="${x}" cy="${y}" r="${selected ? 11 : 7}" fill="${color}" fill-opacity=".26" stroke="${color}"/><circle cx="${x}" cy="${y}" r="${selected ? 5 : 3}" fill="${selected ? color : 'white'}" stroke="white"/></svg>`,
    );
  }
  photo.onclick = (e) => {
    if ((e.target as Element).closest('button')) return;
    const b = photo.getBoundingClientRect();
    const dist = (id: Id) =>
      Math.hypot(
        (e.clientX - b.left - left) / scale - parts[id].point[0],
        (e.clientY - b.top - top) / scale - parts[id].point[1],
      );
    const nearest = [...ids].sort((a, b) => dist(a) - dist(b))[0];
    if (dist(nearest) < 59) choose(nearest);
  };
}
function list() {
  const q = query.toLowerCase().trim();
  const result = groups
    .map((name, g) => {
      const matches = ids.filter(
        (id) =>
          parts[id].group === g &&
          [parts[id].name, id, name, ...Object.values(parts[id].specs)]
            .join(' ')
            .toLowerCase()
            .includes(q),
      );
      const open = !!q || g === activeGroup;
      return !matches.length
        ? ''
        : button(
            'group:' + g,
            icon(open ? ChevronDown : ChevronRight, 16) +
              name +
              grow +
              '<span class="num">' +
              matches.length +
              '</span>',
            'group',
          ) +
            (open
              ? matches
                  .map((id) =>
                    button(
                      'part:' + id,
                      icon(Box, 16) +
                        parts[id].name +
                        grow +
                        (book.notes[id] ? icon(NotebookPen, 14) : ''),
                      'item' + (id === current ? ' on' : ''),
                    ),
                  )
                  .join('')
              : '');
    })
    .join('');
  get('#list').innerHTML = result || '<p class="soft">Совпадений нет. Попробуйте «колесо».</p>';
  const list = get('#list'),
    selected = list.querySelector<HTMLElement>('.item.on');
  if (selected && !q) {
    const row = selected.offsetHeight || 40;
    const visible = Math.max(1, Math.floor(list.clientHeight / row));
    list.scrollTop = Math.max(0, selected.offsetTop - (visible - 1) * row);
  }
}
function heading(name: string) {
  return '<div class="row heading">' + name + grow + tool('link', Link2, 'Скопировать ссылку') + '</div>';
}
function overview() {
  const p = parts[current];
  panel.innerHTML = `<div class="row heading">Детали <div class="badge">${ids.length}</div>${grow}${tool('link', Link2, 'Скопировать ссылку')}</div>
 <div class="looks"><div class="seg shots">
  ${button('shot:all', 'Общий вид', shot === 'all' ? 'on' : '')}
  ${button('shot:damper', 'Демпфер', shot === 'damper' ? 'on' : '')}
  ${button('shot:tail', 'Сзади', shot === 'tail' ? 'on' : '')}
 </div>
 <div class="row config">Подвеска${grow}<div class="seg">
 ${button('kit:standard', 'Базовая', adjustable ? '' : 'on')}
 ${button('kit:rebound', 'REBOUND', adjustable ? 'on' : '', 'Сменная подвеска с регулировкой отбоя')}</div></div></div>
 <label class="field">${icon(Search, 17)}<input type="search" placeholder="Найти деталь" aria-label="Найти деталь"></label>
 <div id="list"></div><div class="card">${heading(p.name)}
 <div class="data">${Object.entries(
   current.endsWith('_suspension')
     ? { Тип: 'Пружинная', Комплект: adjustable ? 'Сменный · REBOUND' : 'Базовый' }
     : p.specs,
 )
   .map(([k, v]) => '<div><div>' + k + '</div>' + v + '</div>')
   .join('')}</div>
 ${button('mode2', icon(NotebookPen, 17) + 'Осмотр и заметки' + grow + icon(ChevronRight, 16), 'sub')}
 ${button('mode1', icon(Layers) + 'Разобрать ' + (rear(current) ? 'узел' : 'модель'), 'btn pri big')}</div>`;
  const input = panel.querySelector('input')!;
  input.value = query;
  input.oninput = () => {
    query = input.value;
    panel.classList.toggle('searching', !!query);
    list();
  };
  list();
}
function editor() {
  const motion = book.settings[current] ?? normalMotion;
  function slider(
    k: keyof Omit<Motion, 'mode'>,
    label: string,
    min: number,
    max: number,
    suffix: string,
    step = 1,
  ) {
    return `<label class="slider"><span class="row">${label}${grow}<output class="value">${motion[k]}${suffix}</output></span><input type="range" min="${min}" max="${max}" step="${step}" value="${motion[k]}" data-setting="${k}" data-unit="${suffix}"></label>`;
  }
  panel.innerHTML =
    heading('Взрыв-схема') +
    `
 <div class="seg">${button('all', 'Весь самокат', isolated ? '' : 'on')}${button('rear', 'Задний узел', isolated ? 'on' : '')}</div>
 ${selectPart(isolated ? ids.filter(rear) : ids)}
 <div class="card"><div class="h2">Движение детали</div>
 <label>Направление<select id="direction">${[
   ['axis', 'По оси сборки'],
   ['radial', 'От центра модели'],
   ['vertical', 'По вертикали'],
 ]
   .map(
     ([key, title]) =>
       '<option value="' +
       key +
       '" ' +
       (motion.mode === key ? 'selected' : '') +
       '>' +
       title +
       '</option>',
   )
   .join('')}</select></label>
 ${slider('strength', 'Сила разведения', 0, 200, ' %')}
 ${slider('yaw', 'Угол отлёта', -180, 180, '°')}
 ${slider('spin', 'Поворот детали', -180, 180, '°')}
 ${slider('duration', 'Длительность', 100, 2000, ' мс', 50)}
 ${button('defaults', icon(RotateCcw, 15) + 'Сбросить параметры детали', 'sub')}</div>
 <div class="small soft">Условная геометрия. Для подбора запчастей и ремонта сверяйтесь с документацией Teverun.</div>
 ${button('export', icon(Download) + (solo ? 'Экспорт детали в GLB' : 'Экспорт схемы в GLB'), 'btn pri big')}`;
}
function service() {
  const p = parts[current],
    checks = book.checks[current] ?? [];
  panel.innerHTML =
    heading('Сервисный справочник') +
    selectPart(ids) +
    `
 <div class="card"><div class="row h2">Внешний осмотр${grow}<span id="count" class="badge">${checks.filter(Boolean).length} / ${p.checks.length}</span></div>
 <div class="small soft">Выключите самокат и отсоедините зарядное устройство. При повреждении прекратите поездки до проверки в сервисе.</div>
 ${p.checks.map((text, j) => '<label class="check"><input type="checkbox" data-index="' + j + '" ' + (checks[j] ? 'checked' : '') + '>' + text + '</label>').join('')}
 ${button('clear', icon(RotateCcw, 14) + 'Начать осмотр заново', 'sub')}</div>
 <label>Заметка к детали<textarea rows="4" maxlength="4000" placeholder="Пробег, дата, что нужно проверить…"></textarea></label>
 <div class="soft small">Отметки и заметки хранятся в этом браузере.</div>
 ${button('report', icon(FileText) + 'Скачать отчёт по самокату', 'btn pri big')}
 <a class="sub" href="${source}" target="_blank" rel="noopener">Характеристики Teverun ${icon(ArrowUpRight, 16)}</a>`;
  panel.querySelector('textarea')!.value = book.notes[current] ?? '';
}
function updateLink() {
  const editing = mode === 1;
  const url = new URL(location.href);
  url.hash = new URLSearchParams({
    part: current,
    bg: background,
    kit: adjustable ? 'rebound' : 'standard',
    ...(shot !== 'all' ? { shot } : {}),
    view: mode === 0 && photoMode ? 'photo' : ['overview', '3d', 'service'][mode],
    ...(editing ? { scope: isolated ? 'rear' : 'all', spread: String(factor) } : {}),
    ...(solo ? { solo: '1' } : {}),
  }).toString();
  history.replaceState(null, '', url);
}
function draw() {
  panel.classList.remove('searching');
  const editing = mode === 1,
    three = editing || !photoMode;
  updateLink();
  get('header').innerHTML =
    logo +
    '<div class="tabs">' +
    modes
      .map((n, i) =>
        button('mode' + i, icon([Box, Layers, Wrench][i], 17) + n, 'tab' + (i === mode ? ' on' : '')),
      )
      .join('') +
    '</div>' +
    grow +
    tool('help', CircleHelp, 'О программе') +
    '<a class="btn" href="../">3D-редактор ' +
    icon(ArrowUpRight, 16) +
    '</a>';
  get('footer').innerHTML =
    '<div class="row"><i class="dot"></i>Blade GT II</div><span>' +
    parts[current].name +
    '</span>' +
    grow +
    (three
      ? 'Щелчок задаёт центр вращения · Двойной приближает'
      : 'Выберите деталь на фото или в списке') +
    '<span>v' +
    __APP_VERSION__ +
    '</span>';
  get('#caption').innerHTML =
    '<h1>' +
    (solo ? parts[current].name : editing && isolated ? 'Задний узел' : 'Teverun Blade GT II') +
    '</h1><div class="soft small">' +
    (solo
      ? 'Отдельная деталь'
      : editing
        ? 'Teverun Blade GT II &nbsp; / &nbsp; Схема'
        : three
          ? '60 В &nbsp; / &nbsp; 30 А·ч &nbsp; / &nbsp; 11″'
          : 'Фото Teverun') +
    '</div>';
  photo.hidden = three;
  scene.hidden = !three;
  stage.classList.toggle('macro', shot !== 'all');
  stage.classList.toggle('three', three);
  stage.classList.toggle('no-labels', !labels);
  get('#tools').innerHTML =
    '<div class="rail">' +
    (three
      ? tool('focus', Focus, 'Приблизить деталь') +
        tool('solo', BoxSelect, solo ? 'Показать сборку' : 'Показать только деталь', solo) +
        tool('spin', Orbit, 'Автовращение', spin) +
        tool('side', ArrowLeftRight, 'Вид сбоку · нажмите ещё раз для смены стороны')
      : '') +
    tool('labels', Tags, 'Подписи', labels) +
    tool('reset', Scan, 'Сбросить вид') +
    '</div><div class="zoom-tools">' +
    tool('minus', Minus, 'Отдалить') +
    tool('plus', Plus, 'Приблизить') +
    tool(
      'wide',
      document.body.classList.contains('wide') ? Minimize : Maximize,
      'Развернуть или свернуть область просмотра',
    ) +
    '</div>';
  get('#player').innerHTML = editing
    ? `<div class="player row">${button('animate', factor ? 'Собрать' : 'Разобрать', 'sub')}<input type="range" min="0" max="100" aria-label="Разведение" value="${factor}" id="factor"><output>${factor} %</output></div>`
    : '<div class="switch">' +
      button('model', icon(Cuboid, 16) + '3D', three ? 'on' : '') +
      button('photo', icon(Image, 16) + 'Фото', three ? '' : 'on') +
      '</div>';
  sceneTools();
  [overview, editor, service][mode]();
  if (three) void load3D();
  else {
    engine?.spin(false);
    spin = false;
    drawPhoto();
  }
}
function clearShot() {
  if (shot !== 'all') labels = true;
  shot = 'all';
}
function choose(id: Id) {
  current = id;
  activeGroup = parts[id].group;
  zoom = 1;
  if (mode === 0) query = '';
  if (!rear(id)) isolated = false;
  if (mode === 0 && !photoMode && ['controller', 'battery_pack'].includes(id)) {
    clearShot();
    solo = true;
  }
  draw();
  if (!scene.hidden) {
    if (engine) engine.pivot();
    else pendingPivot = true;
  }
  if (mode === 0 && innerWidth <= 800) panel.scrollTop = 0;
}
function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Blade-GT-II-' + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function report() {
  const text = ids
    .map((id) =>
      [
        parts[id].name,
        ...parts[id].checks.map((c, i) => (book.checks[id]?.[i] ? '[x] ' : '[ ] ') + c),
        book.notes[id] ?? '',
      ].join('\n'),
    )
    .join('\n\n');
  download(
    new Blob(
      [
        'Teverun Blade GT II · ' +
          (adjustable ? 'REBOUND' : 'Базовая подвеска') +
          ' · ' +
          new Date().toLocaleDateString('ru') +
          '\n\n' +
          text,
      ],
      {
        type: 'text/plain;charset=utf-8',
      },
    ),
    'осмотр.txt',
  );
}

document.addEventListener('click', async (e) => {
  const target = (e.target as Element).closest<HTMLElement>('[data-action]');
  if (!(e.target as Element).closest('#picker')) palette(false);
  if (!target) return;
  const [action, arg] = target.dataset.action!.split(':');
  if (/^mode[012]$/.test(action)) {
    clearShot();
    mode = Number(action.at(-1));
    solo = false;
    photoMode = false;
    spin = false;
    engine?.spin(false);
    if (mode === 1) {
      isolated = rear(current);
      if (!factor) factor = 75;
    }
    if (mode === 0) activeGroup = parts[current].group;
    query = '';
    zoom = 1;
    document.body.classList.remove('collapsed', 'wide');
    panel.scrollTop = 0;
    draw();

    return;
  }
  switch (action) {
    case 'kit':
      adjustable = book.adjustable = arg === 'rebound';
      save();
      if (photoMode) {
        photoMode = false;
        zoom = 1;
      }
      draw();
      break;
    case 'shot':
      shot = arg;
      photoMode = solo = spin = false;
      engine?.spin(false);
      labels = shot === 'all';
      query = '';
      if (shot !== 'all') current = shot === 'tail' ? 'rear_suspension' : 'damper';
      activeGroup = parts[current].group;
      draw();
      if (shot === 'all') engine?.reset();
      break;
    case 'background':
      palette(get('.palette').hidden);
      break;
    case 'bg':
      if (isBackground(arg)) {
        background = book.background = arg;
        save();
        sceneTools();
        updateLink();
        get('.bg-toggle').focus();
      }
      break;
    case 'ar':
      await startAR();
      break;
    case 'focus':
      engine?.focus();
      break;
    case 'side':
      if (shot !== 'all') {
        clearShot();
        draw();
      }
      spin = false;
      engine?.spin(false);
      get('[data-action=spin]')?.classList.remove('on');
      engine?.side();
      break;
    case 'spin':
      spin = !spin;
      engine?.spin(spin);
      target.classList.toggle('on', spin);
      break;
    case 'solo':
      clearShot();
      solo = !solo;
      draw();
      break;
    case 'wide':
      document.body.classList.toggle('wide');
      draw();
      if (shot === 'all') requestAnimationFrame(() => engine?.reset());
      break;
    case 'fallback':
      mode = 0;
      photoMode = true;
      solo = false;
      draw();
      break;
    case 'photo':
    case 'model':
      clearShot();
      photoMode = action === 'photo';
      solo = false;
      zoom = 1;
      draw();
      break;
    case 'part':
      clearShot();
      solo = false;
      choose(arg as Id);
      break;
    case 'group':
      activeGroup = activeGroup === +arg ? -1 : +arg;
      query = '';
      overview();
      break;
    case 'labels':
      labels = !labels;
      draw();
      break;
    case 'reset':
      if (shot !== 'all') {
        clearShot();
        draw();
      }
      zoom = 1;
      if (!scene.hidden) {
        engine?.reset();
        spin = false;
        engine?.spin(false);
        get('[data-action=spin]')?.classList.remove('on');
      } else drawPhoto();
      break;
    case 'plus':
    case 'minus': {
      const n = action === 'plus' ? 1.25 : 0.8;
      if (!scene.hidden) engine?.zoom(1 / n);
      else {
        zoom = Math.min(3, Math.max(1, zoom * n));
        drawPhoto();
      }
      break;
    }
    case 'all':
    case 'rear':
      solo = false;
      isolated = action === 'rear';
      if (isolated && !rear(current)) current = 'rear_wheel';
      draw();
      engine?.reset();
      break;
    case 'defaults':
      delete book.settings[current];
      save();
      editor();
      updateScene();
      break;
    case 'animate': {
      factor = factor ? 0 : 75;
      get('#player output').textContent = factor + ' %';
      document.querySelector<HTMLInputElement>('#factor')!.value = String(factor);
      target.textContent = factor ? 'Собрать' : 'Разобрать';
      updateLink();
      updateScene(true);
      break;
    }
    case 'export':
      if (!engine) {
        notice('3D-схема недоступна');
        break;
      }
      if (target.hasAttribute('disabled')) break;
      target.setAttribute('disabled', '');
      try {
        updateScene();
        download(
          await engine.exportGLB(),
          (solo ? current : isolated ? 'rear' : 'model') + '-preview.glb',
        );
      } catch {
        notice('Не удалось создать файл GLB.');
      } finally {
        target.removeAttribute('disabled');
      }
      break;
    case 'link':
      try {
        await navigator.clipboard.writeText(location.href);
        notice('Ссылка на деталь скопирована');
      } catch {
        window.prompt('Ссылка на деталь', location.href);
      }
      break;
    case 'clear':
      book.checks[current] = [];
      save();
      service();
      break;
    case 'report':
      report();
      break;
    case 'help':
      dialog.innerHTML = `<h2>Teverun Blade GT II</h2><p>Вращайте модель мышью или пальцем, меняйте масштаб колесом или двумя пальцами. Одно нажатие задаёт центр вращения, двойное приближает деталь. В WebXR направьте камеру на пол и коснитесь экрана, чтобы поставить самокат. Повторное касание переносит его. В режиме «Фото» можно сверить внешний вид с изображением Teverun. Нажмите на компонент, чтобы настроить его движение.</p>
 <p>REBOUND — вариант сменной передней и задней подвески с регулировкой отбоя. Для сравнения откройте «Сзади» и переключите подвеску. Отдельный ракурс «Демпфер» показывает рулевой узел.</p><p>Схема иллюстративная. Положение внутренних узлов условное. Не используйте размеры и порядок раздвижения для ремонта.</p>
 <p>В разделе «Сервис» можно отметить проверки и записать наблюдения. Для переноса записей скачайте текстовый отчёт.</p>
 <p>Свои модели можно открыть в <a href="../">3D-редакторе</a>.</p>
 <p class="soft small">Фото и характеристики — <a href="${source}" target="_blank" rel="noopener">Teverun</a>. Проверьте комплектацию своей версии. drm3Dscooter v${__APP_VERSION__}.</p>
 <form method="dialog"><button class="btn pri">Закрыть</button></form>`;
      dialog.showModal();
      break;
  }
});
panel.addEventListener('input', (e) => {
  const field = e.target as HTMLInputElement;
  if (field.tagName === 'TEXTAREA') {
    book.notes[current] = field.value;
    save();
    return;
  }
  if (field.type === 'checkbox') {
    const checks = (book.checks[current] ??= []);
    checks[Number(field.dataset.index)] = field.checked;
    get('#count').textContent = checks.filter(Boolean).length + ' / ' + parts[current].checks.length;
    save();
    return;
  }
  const k = field.dataset.setting as keyof Omit<Motion, 'mode'>;
  if (k) {
    const m = (book.settings[current] ??= { ...normalMotion });
    m[k] = +field.value;
    field.closest('label')!.querySelector('output')!.textContent = field.value + field.dataset.unit;
    updateScene();
    save();
  }
});
panel.addEventListener('change', (e) => {
  const field = e.target as HTMLSelectElement;
  if (field.id === 'part') choose(field.value as Id);
  if (field.id === 'direction') {
    const m = (book.settings[current] ??= { ...normalMotion });
    m.mode = field.value;
    save();
    updateScene();
  }
});
get('#player').onchange = updateLink;
get('#player').oninput = (e) => {
  if ((e.target as HTMLElement).id !== 'factor') return;
  factor = Number((e.target as HTMLInputElement).value);
  get('#player output').textContent = factor + ' %';
  get('#player button').textContent = factor ? 'Собрать' : 'Разобрать';
  updateScene();
};
document.addEventListener('keydown', (e) => {
  if (
    dialog.open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    /INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName)
  )
    return;
  if (e.key === 'Escape') {
    if (!get('.palette').hidden) {
      palette(false);
      get('.bg-toggle').focus();
      return;
    }
    clearShot();
    solo = false;
    document.body.classList.remove('wide', 'collapsed');
    spin = false;
    engine?.spin(false);
    draw();
    engine?.reset();
  }
  if (e.code === 'KeyF') engine?.focus();
  if (e.code === 'KeyR') get('[data-action=reset]').click();
});
get('#grip').onclick = () => document.body.classList.toggle('collapsed');
new ResizeObserver(drawPhoto).observe(photo);
document.fonts.ready.then(drawPhoto);
draw();
void checkArSupport().then((supported) => {
  webXR = supported && !!navigator.xr?.requestSession;
  refreshAR();
});
if (hash.get('ar') === '1') notice('Нажмите AR и направьте камеру на пол.');
function sceneViewerUnavailable() {
  notice('Для AR откройте страницу в Chrome на устройстве с поддержкой сервисов Google Play для AR.');
}
if (hash.get('ar') === 'unsupported') sceneViewerUnavailable();
window.addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).get('ar') === 'unsupported') {
    updateLink();
    sceneViewerUnavailable();
  }
});
