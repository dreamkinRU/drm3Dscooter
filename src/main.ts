import './style.css';
import { Viewer } from './viewer';
import { demoCatalog, type PartInfo } from './parts';
import { buildPlaceholderScooter } from './placeholder-scooter';

const container = document.querySelector<HTMLElement>('#viewer-container');
const listEl = document.querySelector<HTMLUListElement>('#parts-list');
const detailsEl = document.querySelector<HTMLElement>('#part-details');

if (!container || !listEl || !detailsEl) {
  throw new Error(
    'Нарушена структура DOM: требуются #viewer-container, #parts-list, #part-details',
  );
}

// Ненулевые алиасы: тип, суженный проверкой выше, фиксируется в объявлении
// и корректно работает внутри замыканий и function-деклараций.
const listView = listEl;
const detailsView = detailsEl;

const viewer = new Viewer(container, {
  onPartSelect: (partId) => {
    for (const li of Array.from(listView.children) as HTMLElement[]) {
      li.classList.toggle('active', li.dataset.partId === partId);
    }
    renderDetails(partId);
  },
});

buildPartsList();
void loadModel();

function buildPartsList(): void {
  listView.textContent = '';
  const seen = new Set<string>();
  for (const part of Object.values(demoCatalog) as PartInfo[]) {
    if (seen.has(part.id)) continue;
    seen.add(part.id);
    const li = document.createElement('li');
    li.dataset.partId = part.id;
    li.textContent = part.name;
    li.addEventListener('click', () => viewer.selectPart(part.id, { focus: true }));
    listView.appendChild(li);
  }
}

async function loadModel(): Promise<void> {
  const modelUrl = 'models/scooter.glb';
  try {
    const probe = await fetch(modelUrl, { method: 'HEAD' });
    if (probe.ok) {
      const model = await viewer.loadGLB(modelUrl);
      viewer.registerParts(demoCatalog, model);
    } else {
      showPlaceholder();
    }
  } catch {
    showPlaceholder();
  }

  // Хотспоты: имя детали над каждой частью
  const labels: Record<string, string> = {};
  for (const part of Object.values(demoCatalog) as PartInfo[]) {
    labels[part.id] = part.name;
  }
  viewer.addHotspotsForParts(labels);
  viewer.requestRender();
}

function showPlaceholder(): void {
  const placeholder = buildPlaceholderScooter();
  viewer.addObject(placeholder);
  viewer.registerParts(demoCatalog, placeholder);
}

function renderDetails(partId: string | null): void {
  detailsView.textContent = '';
  if (!partId) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Выберите деталь в списке или кликните по ней на модели';
    detailsView.appendChild(hint);
    return;
  }

  const part = demoCatalog[partId];
  if (!part) return;

  const title = document.createElement('h2');
  title.textContent = part.name;
  detailsView.appendChild(title);

  const description = document.createElement('p');
  description.textContent = part.description;
  detailsView.appendChild(description);

  if (part.specs) {
    const dl = document.createElement('dl');
    for (const [key, value] of Object.entries(part.specs)) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = value;
      dl.append(dt, dd);
    }
    detailsView.appendChild(dl);
  }

  if (part.articul) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = `Артикул: ${part.articul}`;
    detailsView.appendChild(badge);
  }
}
