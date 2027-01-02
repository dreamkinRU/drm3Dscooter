import { renderSVG } from 'uqr';

const ios =
  document.createElement('a').relList.supports?.('ar') ||
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const android = /Android/i.test(navigator.userAgent);

function pageURL(adjustable: boolean, action = '1') {
  const page = new URL('./', location.href);
  page.searchParams.set('v', __APP_VERSION__);
  page.hash = 'ar=' + action + '&kit=' + (adjustable ? 'rebound' : 'standard');
  return page;
}

export function arControl(adjustable: boolean, icon: string, webXR: boolean, busy: boolean) {
  const attrs = 'class="ar-toggle" aria-label="Посмотреть в AR" title="Посмотреть в AR"';
  if (!webXR && (ios || android)) {
    const page = pageURL(adjustable, 'unsupported');
    const model = new URL((adjustable ? 'blade-rebound.' : 'blade.') + (ios ? 'usdz' : 'glb'), page);
    model.search = page.search;
    if (ios) {
      // Quick Look recognises a direct image child of an anchor with rel="ar".
      const image = encodeURIComponent(icon.replace('currentColor', '#ff893d'));
      return `<a ${attrs} rel="ar" href="${model.href}"><img width="18" height="18" alt="AR" src="data:image/svg+xml,${image}"></a>`;
    }
    const intent =
      'intent://arvr.google.com/scene-viewer/1.0?file=' +
      encodeURIComponent(model.href) +
      '&mode=ar_only&title=Teverun%20Blade%20GT%20II#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;S.browser_fallback_url=' +
      encodeURIComponent(page.href) +
      ';end;';
    return `<a ${attrs} href="${intent}">${icon}AR</a>`;
  }
  return `<button ${attrs} data-action="ar" ${busy ? 'disabled aria-busy="true"' : ''}>${icon}AR</button>`;
}

export function showQR(dialog: HTMLDialogElement, adjustable: boolean) {
  dialog.innerHTML = `<form method="dialog" class="ar-view">
    <div class="row heading">Самокат в AR<div class="grow"></div><button aria-label="Закрыть" class="tool">×</button></div>
    <div class="qr">${renderSVG(pageURL(adjustable).href, { border: 4 })}</div>
    <div>Отсканируйте код телефоном и нажмите AR в Chrome на Android или в Safari на iPhone.</div>
    <div class="soft small">Blade GT II · ${adjustable ? 'Сменная подвеска REBOUND' : 'Базовая подвеска'} · Масштаб приблизительный</div>
  </form>`;
  dialog.showModal();
}
