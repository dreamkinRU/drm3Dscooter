import * as T from 'three';
import { ids, parts, type Id } from './parts';

const overview: Id[] = ['handlebar', 'front_light', 'stem', 'deck', 'front_wheel', 'rear_wheel'];
const exploded: Id[] = [
  'rear_wheel',
  'tail_lamp',
  'footrest',
  'rear_fender',
  'rotor',
  'swingarm',
  'rear_suspension',
  'rear_drive_arm',
  'axle_nut',
];
const placements: Partial<Record<Id, [number, number]>> = {
  handlebar: [-1, 52],
  stem: [1, -52],
  front_light: [1, -32],
  front_wheel: [1, -96],
  rear_wheel: [-1, -85],
  deck: [-1, -118],
  rear_fender: [1, -116],
  footrest: [1, 44],
  tail_lamp: [1, -30],
  rotor: [1, -126],
  rear_drive_arm: [-1, -80],
  swingarm: [1, -92],
  rear_suspension: [-1, -62],
  axle_nut: [1, -36],
};
type Rect = { x: number; y: number; w: number; h: number };
export function labels(host: HTMLElement, pick: (id: Id) => void, focus: () => void) {
  const nodes = ids.map((id) => {
    const badge = document.createElement('button');
    const leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    leader.classList.add('leader3d');
    leader.innerHTML =
      '<path fill="none" stroke-width="1.25"/><circle stroke="white" stroke-width="1.3"/>';
    badge.textContent = parts[id].name;
    badge.className = 'label focus3d';
    badge.title = 'Вращать вокруг детали';
    badge.onclick = () => pick(id);
    badge.ondblclick = focus;
    host.append(leader, badge);
    return { id, badge, leader };
  });
  return (
    selected: Id,
    solo: boolean,
    rear: boolean,
    editing: boolean,
    spread: number,
    project: (id: Id) => T.Vector3,
  ) => {
    const w = host.clientWidth,
      h = host.clientHeight;
    const compact = w < 710 || h < 450;
    const shown = new Set<Id>([selected]);
    if (!compact && !solo) {
      const group = rear ? exploded : overview;
      if (!rear || spread > 0.27) group.forEach((id) => shown.add(id));
    }
    const anchors = new Map<Id, T.Vector2>();
    for (const id of shown) {
      const point = project(id),
        x = ((1 + point.x) * w) / 2,
        y = ((1 - point.y) * h) / 2;
      if (!solo && x > 0 && y > 0 && x < w && y < h && Math.abs(point.z) < 1 && h > 185)
        anchors.set(id, new T.Vector2(x, y));
    }
    const boxes: Rect[] = [];
    for (const { id, badge, leader } of nodes) {
      const visible = anchors.has(id);
      badge.hidden = !visible;
      leader.style.visibility = visible ? '' : 'hidden';
      if (!visible) continue;
      const active = id === selected;
      badge.classList.toggle('on', active);
    }
    for (const [id, { x, y }] of anchors) {
      const { badge, leader } = nodes[ids.indexOf(id)];
      const active = id === selected;
      const bw = badge.offsetWidth,
        bh = badge.offsetHeight;
      const margin = w < 650 ? (!editing && y < 380 ? 61 : 8) : 86,
        limit = w - bw - (w < 650 ? 54 : 15);
      let [direction, dy] = placements[id] ?? [x < w / 2 ? -1 : 1, -70];
      if (rear && id === 'rear_wheel') {
        direction = spread > 0.3 ? -1 : 1;
        dy = spread > 0.3 ? 70 : -80;
      }
      if (compact) {
        direction = x < w / 2 ? -1 : 1;
        dy = y > h * 0.5 ? -65 : 55;
      }
      const gap = compact ? 43 : rear && spread < 0.3 ? w * 0.35 : Math.min(170, w * 0.17);
      let best = Infinity,
        px = 0,
        py = 0;
      for (const sign of [direction, -direction])
        for (const offset of [dy, dy * 0.54, -dy, dy + 47, dy - 47, -dy * 0.5, 0]) {
          const l = T.MathUtils.clamp(x + sign * gap - (sign === 1 ? 0 : bw), margin, limit);
          const t = T.MathUtils.clamp(y + offset, w < 650 ? 65 : 45, h - (editing ? 80 : 58));
          const rect = { x: l, y: t - bh / 2, w: bw, h: bh };
          const overlap = boxes.some(
            (b) =>
              rect.x < b.x + b.w + 10 &&
              rect.x + bw + 10 > b.x &&
              Math.abs(t - (b.y + b.h / 2)) < bh + 10,
          );
          const obscures = [...anchors.values()].some(
            (p) => p.x > l - 20 && p.x < l + bw + 20 && Math.abs(t - p.y) < bh + 12,
          );
          const cost =
            (overlap ? 5000 : 0) +
            (obscures ? 950 : 0) +
            (sign === direction ? 0 : 150) +
            Math.abs(dy - offset) +
            (l < 270 && t < 103 && !compact ? 1000 : 0) +
            (x >= l && x <= l + bw ? 200 : 0);
          if (cost < best) {
            best = cost;
            px = l;
            py = t;
          }
        }
      if (!active && best >= 950) {
        badge.hidden = true;
        leader.style.visibility = 'hidden';
        continue;
      }
      boxes.push({ x: px, y: py - bh / 2, w: bw, h: bh });
      const lx = x < px + bw / 2 ? px : px + bw;
      badge.style.left = px + 'px';
      badge.style.top = py + 'px';
      const color = active ? '#ff9950' : '#b7c1ce';
      const [line, dot] = leader.children;
      line.setAttribute('d', `M${x},${y} L${x + (lx - x) * 0.58},${py} H${lx}`);
      line.setAttribute('stroke', color);
      dot.setAttribute('cx', String(x));
      dot.setAttribute('cy', String(y));
      dot.setAttribute('r', active ? '5' : '3.5');
      dot.setAttribute('fill', color);
    }
  };
}
