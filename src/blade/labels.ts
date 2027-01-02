import { ids, parts, type Id } from './parts';

type Point = { x: number; y: number };
export const numberOf = (id: Id) => ids.indexOf(id) + 1;

// Work in CSS pixels, with one stable catalogue number per component in both views.
export function labels(host: HTMLElement, pick: (id: Id) => void, focus?: () => void) {
  const nodes = ids.map((id) => {
    const badge = document.createElement('button');
    const leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    leader.classList.add('leader3d');
    leader.innerHTML = '<path fill="none"/><circle stroke="white" stroke-width="1"/>';
    const [line, dot] = leader.children;
    badge.className = 'label focus3d';
    badge.dataset.part = id;
    badge.title = parts[id].name;
    badge.setAttribute('aria-label', numberOf(id) + ' · ' + parts[id].name);
    badge.onclick = () => pick(id);
    if (focus) badge.ondblclick = focus;
    host.append(leader, badge);
    return { id, badge, leader, line, dot };
  });
  return (selected: Id | null, all: boolean, point: (id: Id) => Point) => {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    const clamp = (n: number, max: number) => Math.min(max, Math.max(0, Number.isFinite(n) ? n : 0));
    const visible = nodes.filter(({ id, badge, leader }) => {
      const active = selected === id,
        show = all || active;
      badge.hidden = !show;
      leader.style.display = show ? '' : 'none';
      if (show) {
        const text = all ? String(numberOf(id)) : parts[id].name;
        if (badge.textContent !== text) badge.textContent = text;
        badge.classList.toggle('numbered', all);
        badge.classList.toggle('on', active);
        badge.setAttribute('aria-pressed', String(active));
      }
      return show;
    });
    if (!visible.length) return;
    const frame = host.getBoundingClientRect();
    const controls = Array.from(
      host.parentElement!.querySelectorAll('#caption,#picker,.rail,.player,#cameras:not([hidden])'),
    ).map((el) => el.getBoundingClientRect());
    // Reserve room for controls and place crowded anchors in adjacent free cells.
    // Zoomed-out and off-screen parts keep their buttons at the nearest free edge.
    const cells: Point[] = [];
    const width = all ? 28 : visible[0].badge.offsetWidth;
    for (const step of [34, 29, 25, 20]) {
      cells.length = 0;
      const cols = Math.max(1, Math.floor((w - width - 8) / step) + 1);
      const rows = Math.max(1, Math.floor((h - 36) / step) + 1);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const x = (w + (2 * i - cols + 1) * step) / 2,
            y = (h + (2 * j - rows + 1) * step) / 2;
          const sx = frame.left + x,
            sy = frame.top + y;
          if (
            controls.some(
              (r) =>
                sx + width / 2 + 4 > r.left &&
                sx - width / 2 - 4 < r.right &&
                sy + 19 > r.top &&
                sy - 19 < r.bottom,
            )
          )
            continue;
          cells.push({ x, y });
        }
      if (cells.length >= visible.length) break;
    }
    for (const { id, line, dot, badge } of visible) {
      const p = point(id),
        x = clamp(p.x, w),
        y = clamp(p.y, h);
      const active = id === selected;
      let best = Infinity,
        index = 0;
      for (let i = 0; i < cells.length; i++) {
        const dx = cells[i].x - x,
          dy = cells[i].y - y;
        const score = dx * dx + dy * dy + (Math.abs(dx) < width / 2 + 8 && Math.abs(dy) < 20 ? 5000 : 0);
        if (score < best) {
          best = score;
          index = i;
        }
      }
      const pos = cells.splice(index, 1)[0] ?? { x: w / 2, y: h / 2 };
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
