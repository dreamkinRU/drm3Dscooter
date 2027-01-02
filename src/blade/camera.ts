// Device labels are often only available after the first permission grant.
export function wideRank(label: string) {
  if (/front|user|selfie|передн|фронт/i.test(label)) return -1;
  if (/ultra[ -]?wide|сверхшир|0[.,][456]\s*[×xх]/i.test(label)) return 2;
  return /wide|широкоугол/i.test(label) ? 1 : 0;
}

export function createCameraView(notice: (text: string) => void) {
  const feed = document.querySelector<HTMLVideoElement>('#feed')!;
  const bar = document.querySelector<HTMLElement>('#cameras')!;
  const select = bar.querySelector('select')!;
  let stream: MediaStream | undefined;
  let generation = 0;
  const release = (source?: MediaStream) => source?.getTracks().forEach((track) => track.stop());
  function close() {
    generation++;
    release(stream);
    stream = undefined;
    feed.srcObject = null;
    feed.hidden = bar.hidden = true;
    document.body.classList.remove('camera-open');
  }

  async function open(id?: string) {
    close();
    const token = generation;
    const valid = () => token === generation;
    const request = async (deviceId?: string) => {
      const next = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
        },
      });
      if (!valid()) {
        release(next);
        return false;
      }
      stream = next;
      return true;
    };
    bar.hidden = false;
    select.disabled = true;
    select.replaceChildren(new Option('Открываю камеру…'));
    try {
      if (!(await request(id))) return;
      const devices = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(
        (d) => d.kind === 'videoinput' && d.deviceId,
      );
      if (!valid()) return;
      const current = () => stream!.getVideoTracks()[0];
      const original = current().getSettings().deviceId;
      const best = [...devices].sort((a, b) => wideRank(b.label) - wideRank(a.label))[0];
      if (
        !id &&
        best &&
        best.deviceId !== original &&
        wideRank(best.label) > Math.max(0, wideRank(current().label))
      ) {
        release(stream);
        try {
          if (!(await request(best.deviceId))) return;
        } catch {
          if (!valid() || !(await request(original))) return;
        }
      }
      const track = current();
      const caps = track.getCapabilities?.() as { zoom?: { min: number } } | undefined;
      if (!id && caps?.zoom && caps.zoom.min < 1) {
        await track
          .applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] })
          .catch(() => {});
      }
      if (!valid()) return;
      feed.srcObject = stream!;
      feed.hidden = false;
      await feed.play();
      if (!valid()) return;
      document.body.classList.add('camera-open');
      track.onended = () => {
        if (valid()) close();
      };
      select.replaceChildren(
        ...devices.map((d, i) => new Option(d.label || 'Камера ' + (i + 1), d.deviceId)),
      );
      if (!devices.length) select.add(new Option(track.label || 'Камера'));
      const selected = track.getSettings().deviceId;
      if (devices.some(device => device.deviceId === selected)) select.value = selected!;
      select.disabled = devices.length < 2;
      if (!id) notice('Модель поверх видео · без привязки к полу');
    } catch (error) {
      if (!valid()) return;
      close();
      if (id) {
        notice('Выбранная камера недоступна. Возвращаю заднюю камеру.');
        await open();
      } else
        notice(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'Разрешите камеру в настройках сайта.'
            : 'Камера недоступна. Проверьте доступ и закройте другие приложения камеры.',
        );
    }
  }
  select.onchange = () => void open(select.value);
  bar.querySelector('button')!.onclick = close;
  window.addEventListener('pagehide', close);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) close();
  });
  return { open, close, active: () => !bar.hidden };
}
