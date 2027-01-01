import { renderSVG } from 'uqr';

export function showAR(dialog: HTMLDialogElement, adjustable: boolean) {
  const page = new URL('./', location.href);
  page.searchParams.set('v', __APP_VERSION__);
  const model = (ext: string) => {
    const url = new URL((adjustable ? 'blade-rebound.' : 'blade.') + ext, page);
    url.search = page.search;
    return url.href;
  };
  const ios =
    document.createElement('a').relList.supports?.('ar') ||
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(navigator.userAgent);
  const fallback = new URL(page);
  fallback.hash = 'ar=unsupported';
  const intent =
    'intent://arvr.google.com/scene-viewer/1.0?file=' +
    encodeURIComponent(model('glb')) +
    '&mode=ar_preferred&title=Teverun%20Blade%20GT%20II#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=' +
    encodeURIComponent(fallback.href) +
    ';end;';
  page.hash = 'ar=1&kit=' + (adjustable ? 'rebound' : 'standard');
  const instructions = ios
    ? 'Откройте модель в Safari и выберите AR. Наведите камеру на пол.'
    : android
      ? 'Откройте модель в Chrome, разрешите доступ к камере и наведите её на пол. Для AR нужен телефон с поддержкой ARCore.'
      : 'Наведите камеру телефона на QR-код. Откройте страницу в Safari на iPhone или в Chrome на Android.';
  dialog.innerHTML = `<form method="dialog" class="ar-view">
    <div class="row heading">Самокат в AR<div class="grow"></div><button aria-label="Закрыть" class="tool">×</button></div>
    ${!ios && !android ? '<div class="qr">' + renderSVG(page.href, { border: 4 }) + '</div>' : ''}
    <div>${instructions}</div>
    <div class="soft small">В AR откроется собранный Teverun Blade GT II. Подвеска — ${adjustable ? 'сменная REBOUND' : 'базовая'}. Размеры ориентировочные. Для просмотра потребуется свободное место.</div>
    ${
      ios
        ? '<a class="btn pri" rel="ar" href="' +
          model('usdz') +
          '"><img alt="" width="1" height="1" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=">Открыть в Quick Look</a>'
        : android
          ? '<a class="btn pri" href="' + intent + '">Открыть в Scene Viewer</a>'
          : ''
    }
    <div class="row ar-files"><a download href="${model('glb')}">Скачать GLB</a><a download href="${model('usdz')}">Скачать USDZ</a></div>
  </form>`;
  dialog.showModal();
}
