import { markers, type Marker, type Filter } from './markers';
import { ids, type Id } from './parts';

type Point = { x: number; y: number };
export const numberOf = (id: Id) => ids.indexOf(id) + 1;

// Work in CSS pixels, with one stable catalogue number per component in both views.
export function labels(host: HTMLElement, open: (marker: Marker) => void) {
  const nodes = markers.map((marker) => {
    const { id, name, section } = marker;
    const badge = document.createElement('button');
    const leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    leader.classList.add('leader3d');
    leader.innerHTML = '<path fill="none"/><circle stroke="white" stroke-width="1"/>';
    const [line, dot] = leader.children;
    badge.className = 'label focus3d';
    badge.dataset.part = id;
    if (section) badge.dataset.section = section;
    badge.title = 'Выбрать · ' + name;
    badge.setAttribute('aria-label', badge.title);
    badge.onclick = () => open(marker);
    host.append(leader, badge);
    return { marker, badge, leader, line, dot, p: { x: 0, y: 0 } };
  });
  return (
    selected: Id | null,
    filter: Filter,
    point: (marker: Marker) => Point | null,
    selectedSection?: string,
  ) => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    const visible = nodes.filter((node) => {
      const { marker, badge, leader } = node;
      const { id, group, name, section, short } = marker;
      const active = selected === id && selectedSection === section;
      const p = filter === 'all' || (filter === 'off' ? active : filter === group) ? point(marker) : null;
      const show = !!p && p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
      if (badge.hidden === show) {
        badge.hidden = !show;
        leader.style.display = show ? '' : 'none';
      }
      if (!show || !p) return false;
      node.p = p;
      const numbered = filter === 'all' && !section;
      const text = numbered
        ? String(numberOf(id))
        : filter === 'off' || (filter === 'electric' && section)
          ? name
          : (short ?? (id === 'tail_lamp' ? 'Стоп' : id === 'axle_nut' ? 'Гайка' : name));
      if (badge.textContent !== text) badge.textContent = text;
      badge.classList.toggle('numbered', numbered);
      badge.classList.toggle('on', active);
      if (badge.getAttribute('aria-pressed') !== String(active)) {
        badge.setAttribute('aria-pressed', String(active));
        badge.title = (active ? 'Показать отдельно · ' : 'Выбрать · ') + name;
        badge.setAttribute('aria-label', badge.title);
      }
      return true;
    });
    if (!visible.length) return;
    const frame = host.getBoundingClientRect();
    const controls = Array.from(
      host.parentElement!.querySelectorAll('#caption,#picker,.rail,.spin-control,.player'),
    ).map((el) => el.getBoundingClientRect());
    // Reserve room for controls and place crowded anchors in adjacent free cells.

    const cells: Point[] = [];
    const taken: { x: number; y: number; width: number }[] = [];
    const sizes = visible.map((n) => n.badge.offsetWidth);
    const step = visible.length > 12 ? 32 : 36;
    for (let x = w / 2 - Math.floor((w / 2 - 18) / step) * step; x <= w - 18; x += step)
      for (let y = h / 2 - Math.floor((h / 2 - 18) / step) * step; y <= h - 18; y += step)
        cells.push({ x, y });
    for (const [index, { marker, line, dot, badge, p, leader }] of visible.entries()) {
      const { x, y } = p;
      const active = marker.id === selected && marker.section === selectedSection;
      const width = sizes[index];
      let best = Infinity,
        pos: Point | undefined;
      for (const cell of cells) {
        const dx = cell.x - x,
          dy = cell.y - y;
        const score = dx * dx + dy * dy + (Math.abs(dx) < width / 2 + 8 && Math.abs(dy) < 20 ? 5000 : 0);
        if (score >= best || cell.x < width / 2 + 3 || cell.x > w - width / 2 - 3) continue;
        const sx = frame.left + cell.x,
          sy = frame.top + cell.y;
        if (
          controls.some(
            (r) =>
              sx + width / 2 + 3 > r.left &&
              sx - width / 2 - 3 < r.right &&
              sy + 18 > r.top &&
              sy - 18 < r.bottom,
          )
        )
          continue;
        if (
          taken.some(
            (q) => Math.abs(cell.y - q.y) < 31 && Math.abs(cell.x - q.x) < (width + q.width) / 2 + 3,
          )
        )
          continue;
        best = score;
        pos = cell;
      }
      if (!pos) {
        badge.hidden = true;
        leader.style.display = 'none';
        continue;
      }
      taken.push({ ...pos, width });
      badge.style.left = pos.x + 'px';
      badge.style.top = pos.y + 'px';
      const color = active ? '#ff9348' : '#c3cad4';
      line.setAttribute('d', `M${x},${y} L${pos.x},${pos.y}`);
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', active ? '1.6' : '1');
      line.setAttribute('opacity', active ? '1' : '.65');
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('r', active ? '4' : '2.3');
      dot.setAttribute('fill', color);
    }
  };
}
