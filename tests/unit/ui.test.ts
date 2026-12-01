// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { icon, iconSvg, type IconName } from '../../src/ui/icons';
import {
  badge,
  button,
  emptyState,
  modal,
  section,
  setStatus,
  sliderRow,
  statusLine,
  toast,
} from '../../src/ui/components';

const ALL_ICONS: IconName[] = [
  'light',
  'snapshot',
  'target',
  'rotate',
  'labels',
  'search',
  'upload',
  'ruler',
  'compare',
  'catalog',
  'download',
  'close',
  'lock',
  'edit',
  'phone',
];

afterEach(() => {
  document.body.textContent = '';
  vi.useRealTimers();
});

describe('icon()', () => {
  it('все иконки: svg с единым стилем (viewBox 24, stroke 1.5, currentColor)', () => {
    for (const name of ALL_ICONS) {
      const svg = icon(name);
      expect(svg.tagName.toLowerCase()).toBe('svg');
      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('stroke')).toBe('currentColor');
      expect(svg.getAttribute('stroke-width')).toBe('1.5');
      expect(svg.getAttribute('fill')).toBe('none');
      expect(svg.querySelector('path, circle, rect')).not.toBeNull();
      expect(svg.classList.contains('btn-icon')).toBe(true);
    }
  });

  it('iconSvg возвращает валидную svg-разметку, кастомный class', () => {
    const markup = iconSvg('close');
    expect(markup).toContain('<svg');
    expect(markup).toContain('stroke-width="1.5"');
    const el = icon('close', 'empty-state-icon');
    expect(el.classList.contains('empty-state-icon')).toBe(true);
    expect(el.classList.contains('btn-icon')).toBe(false);
  });
});

describe('button()', () => {
  it('рендерит id, data-testid, title, class, label и type=button по умолчанию', () => {
    const el = button({ id: 'btn-x', testid: 'btn-x', label: 'Снимок', title: 'hint', className: 'icon-btn' });
    expect(el.tagName).toBe('BUTTON');
    expect(el.type).toBe('button');
    expect(el.id).toBe('btn-x');
    expect(el.dataset.testid).toBe('btn-x');
    expect(el.title).toBe('hint');
    expect(el.className).toBe('icon-btn');
    expect(el.textContent).toBe('Снимок');
    expect(el.disabled).toBe(false);
  });

  it('вставляет иконку перед текстом и поддерживает disabled/onClick', () => {
    const onClick = vi.fn();
    const el = button({ testid: 'b', icon: 'upload', label: 'Загрузить', disabled: true, onClick });
    const svg = el.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(el.textContent).toContain('Загрузить');
    expect(el.disabled).toBe(true);
    el.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('клик срабатывает, когда кнопка не disabled', () => {
    const onClick = vi.fn();
    const el = button({ onClick });
    el.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('sliderRow()', () => {
  it('рендерит label.hint[for] + span[data-testid=…-value] + input[type=range]', () => {
    const { label, input, valueEl } = sliderRow({
      label: 'Взрыв-схема',
      value: '0%',
      min: 0,
      max: 100,
      testid: 'explode-range',
      valueTestid: 'explode-value',
      inputValue: 0,
    });
    expect(label.className).toBe('hint');
    expect(label.htmlFor).toBe('explode-range');
    expect(label.textContent).toContain('Взрыв-схема');
    expect(valueEl.id).toBe('explode-value');
    expect(valueEl.dataset.testid).toBe('explode-value');
    expect(valueEl.textContent).toBe('0%');
    expect(input.type).toBe('range');
    expect(input.id).toBe('explode-range');
    expect(input.dataset.testid).toBe('explode-range');
    expect(input.min).toBe('0');
    expect(input.max).toBe('100');
    expect(input.value).toBe('0');
  });

  it('valueTestid по умолчанию = `${testid}-value`, step проставляется', () => {
    const { input, valueEl } = sliderRow({
      label: 'Скорость',
      value: '600 мс',
      min: 100,
      max: 2000,
      step: 50,
      testid: 'explode-duration',
      inputValue: 600,
    });
    expect(input.step).toBe('50');
    expect(input.value).toBe('600');
    expect(valueEl.dataset.testid).toBe('explode-duration-value');
    expect(valueEl.id).toBe('explode-duration-value');
  });

  it('onInput срабатывает на input и передаёт элемент', () => {
    const onInput = vi.fn();
    const { input } = sliderRow({ label: 'X', value: '0', min: 0, max: 10, testid: 's', onInput });
    input.value = '7';
    input.dispatchEvent(new Event('input'));
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(onInput.mock.calls[0][0]).toBe(input);
  });
});

describe('section()', () => {
  it('рендерит details#id[open] + summary[data-testid=`${id}-summary`]', () => {
    const { details, summary } = section({ id: 'acc-explode', title: 'Взрыв-схема', open: true });
    expect(details.tagName).toBe('DETAILS');
    expect(details.id).toBe('acc-explode');
    expect(details.open).toBe(true);
    expect(summary.tagName).toBe('SUMMARY');
    expect(summary.dataset.testid).toBe('acc-explode-summary');
    expect(summary.textContent).toBe('Взрыв-схема');
    expect(details.firstElementChild).toBe(summary);
  });

  it('без open — закрыта, кастомный testid у summary', () => {
    const { details, summary } = section({ id: 'acc-parts', title: 'Редактор', testid: 'custom-summary' });
    expect(details.open).toBe(false);
    expect(summary.dataset.testid).toBe('custom-summary');
  });
});

describe('modal()', () => {
  it('рендерит <dialog> с .modal-head (заголовок + close) и .modal-body', () => {
    const body = document.createElement('div');
    body.id = 'catalog-block';
    const dialog = modal('Каталог', body, { id: 'catalog-modal', testid: 'catalog-modal', closeTestid: 'catalog-close' });
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.id).toBe('catalog-modal');
    expect(dialog.dataset.testid).toBe('catalog-modal');
    const head = dialog.querySelector('.modal-head');
    expect(head).not.toBeNull();
    expect(head?.querySelector('.hint')?.textContent).toBe('Каталог');
    const close = head?.querySelector<HTMLButtonElement>('button.modal-close');
    expect(close?.dataset.testid).toBe('catalog-close');
    expect(close?.querySelector('svg')).not.toBeNull();
    expect(dialog.querySelector('.modal-body')?.firstElementChild).toBe(body);
  });

  it('onClose срабатывает по клику на кнопку закрытия', () => {
    const onClose = vi.fn();
    const dialog = modal('Освещение', 'текст', { onClose });
    dialog.querySelector<HTMLButtonElement>('button.modal-close')?.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('statusLine()/setStatus()', () => {
  it('создаёт <p class="hint" data-testid> и пишет текст + data-kind', () => {
    const el = statusLine('upload-status');
    expect(el.tagName).toBe('P');
    expect(el.className).toBe('hint');
    expect(el.dataset.testid).toBe('upload-status');
    setStatus(el, 'Готово', 'ok');
    expect(el.textContent).toBe('Готово');
    expect(el.dataset.kind).toBe('ok');
    setStatus(el, 'plain');
    expect(el.dataset.kind).toBe('info');
  });
});

describe('toast()', () => {
  it('добавляет .toast в body и удаляет после timeout', () => {
    vi.useFakeTimers();
    const el = toast('Сохранено', 'ok', 1000);
    expect(el.className).toBe('toast');
    expect(el.dataset.kind).toBe('ok');
    expect(el.getAttribute('role')).toBe('status');
    expect(el.textContent).toBe('Сохранено');
    expect(document.body.contains(el)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(document.body.contains(el)).toBe(false);
  });
});

describe('badge()/emptyState()', () => {
  it('badge — span.badge с текстом', () => {
    const el = badge('Артикулы: A2');
    expect(el.tagName).toBe('SPAN');
    expect(el.className).toBe('badge');
    expect(el.textContent).toBe('Артикулы: A2');
  });

  it('emptyState — иконка + h3 + p', () => {
    const el = emptyState('catalog', 'Пока пусто', 'Загрузите модель');
    expect(el.className).toBe('empty-state');
    expect(el.querySelector('svg.empty-state-icon')).not.toBeNull();
    expect(el.querySelector('h3')?.textContent).toBe('Пока пусто');
    expect(el.querySelector('p')?.textContent).toBe('Загрузите модель');
  });
});
