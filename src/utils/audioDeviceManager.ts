export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
  isDefault: boolean;
  isBluetooth: boolean;
}

const AUDIO_SINK_STORAGE_KEY = 'gendev_worship_audio_sink_id_v1';

type SinkAwareMediaElement = HTMLMediaElement & {
  sinkId?: string;
  setSinkId?: (sinkId: string) => Promise<void>;
};

const BLUETOOTH_LABEL_RE =
  /bluetooth|bth|hands-free|handsfree|headset|airpods|buds|earbuds|tws|jbl|sony wh|sony wf|bose|marshall|anker|soundcore|bt audio|wireless/i;

export function isBluetoothAudioLabel(label: string): boolean {
  return BLUETOOTH_LABEL_RE.test(label || '');
}

export function isSetSinkIdSupported(el?: HTMLMediaElement | null): boolean {
  if (el) {
    return typeof (el as SinkAwareMediaElement).setSinkId === 'function';
  }
  if (typeof window === 'undefined') return false;
  return (
    typeof HTMLMediaElement !== 'undefined' &&
    typeof (HTMLMediaElement.prototype as unknown as SinkAwareMediaElement).setSinkId === 'function'
  );
}

export function getSavedAudioSinkId(): string {
  if (typeof window === 'undefined') return 'default';
  try {
    const val = window.localStorage.getItem(AUDIO_SINK_STORAGE_KEY);
    return val && val.trim() ? val.trim() : 'default';
  } catch {
    return 'default';
  }
}

export function saveAudioSinkId(deviceId: string): string {
  const normalized = deviceId && deviceId.trim() ? deviceId.trim() : 'default';
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AUDIO_SINK_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return normalized;
}

export async function listAudioOutputDevices(): Promise<AudioOutputDeviceInfo[]> {
  const defaultEntry: AudioOutputDeviceInfo = {
    deviceId: 'default',
    label: 'Speaker Sistem / Bluetooth Aktif (Default)',
    isDefault: true,
    isBluetooth: false,
  };

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return [defaultEntry];
  }

  try {
    const raw = await navigator.mediaDevices.enumerateDevices();
    const outputs = raw.filter((d) => d.kind === 'audiooutput');
    if (outputs.length === 0) return [defaultEntry];

    const seen = new Set<string>();
    const results: AudioOutputDeviceInfo[] = [];

    for (let i = 0; i < outputs.length; i++) {
      const dev = outputs[i];
      const id = dev.deviceId || 'default';
      if (seen.has(id)) continue;
      seen.add(id);

      const rawLabel = (dev.label || '').trim();
      const label =
        rawLabel ||
        (id === 'default'
          ? 'Speaker Sistem / Bluetooth Aktif (Default)'
          : id === 'communications'
          ? 'Perangkat Komunikasi Sistem'
          : `Output Audio #${i + 1}`);

      results.push({
        deviceId: id,
        label,
        isDefault: id === 'default',
        isBluetooth: isBluetoothAudioLabel(label),
      });
    }

    if (!seen.has('default')) {
      results.unshift(defaultEntry);
    }
    return results;
  } catch {
    return [defaultEntry];
  }
}

export async function applyAudioSinkSafe(
  el: HTMLMediaElement | null | undefined,
  sinkId?: string | null
): Promise<{ appliedSinkId: string; fellBackToDefault: boolean; supported: boolean }> {
  if (!el || !isSetSinkIdSupported(el)) {
    return { appliedSinkId: 'default', fellBackToDefault: false, supported: false };
  }

  const sinkEl = el as SinkAwareMediaElement;
  const target = sinkId && sinkId.trim() ? sinkId.trim() : 'default';

  // Skip redundant setSinkId if already bound to the exact same device (avoids Bluetooth re-init pops)
  if ((sinkEl.sinkId || 'default') === target) {
    return { appliedSinkId: target, fellBackToDefault: false, supported: true };
  }

  try {
    await sinkEl.setSinkId!(target);
    return { appliedSinkId: target, fellBackToDefault: false, supported: true };
  } catch {
    // Bluetooth device may have disconnected or slept — immediately fall back to OS default sink
    if (target !== 'default') {
      try {
        await sinkEl.setSinkId!('default');
        return { appliedSinkId: 'default', fellBackToDefault: true, supported: true };
      } catch {
        // Ignore if browser restricts fallback sink
      }
    }
    return { appliedSinkId: sinkEl.sinkId || 'default', fellBackToDefault: target !== 'default', supported: true };
  }
}

export type AudioRecoveryResult = 'ok' | 'recovered_reload' | 'autoplay_blocked' | 'error';

/**
 * Recovers an HTMLMediaElement (<video> or <audio>) after a Bluetooth speaker
 * connects, disconnects, switches A2DP/HFP profile, or stalls the OS audio sink.
 */
export async function recoverMediaElementAudio(
  el: HTMLMediaElement | null | undefined,
  opts: {
    shouldPlay: boolean;
    volume: number;
    muted: boolean;
    preferredSinkId?: string | null;
    forceResetSink?: boolean;
  }
): Promise<AudioRecoveryResult> {
  if (!el) return 'error';

  const safeVol = Math.min(1, Math.max(0, Number.isFinite(opts.volume) ? opts.volume : 0.9));
  el.volume = safeVol;
  el.muted = opts.muted || safeVol <= 0.005;

  // Re-bind audio output sink (falling back safely to default if Bluetooth disconnected)
  if (isSetSinkIdSupported(el)) {
    const targetSink = opts.preferredSinkId || getSavedAudioSinkId();
    if (opts.forceResetSink && targetSink !== 'default') {
      await applyAudioSinkSafe(el, 'default');
    }
    await applyAudioSinkSafe(el, targetSink);
  }

  // If the media pipeline threw a decode/audio-renderer error after a Bluetooth switch, reload at exact timecode
  if (el.error && el.currentSrc) {
    const resumeAt = Number.isFinite(el.currentTime) ? Math.max(0, el.currentTime) : 0;
    const savedRate = el.playbackRate || 1;
    try {
      el.load();
      await new Promise<void>((resolve) => {
        const done = () => {
          el.removeEventListener('loadedmetadata', done);
          el.removeEventListener('error', done);
          resolve();
        };
        el.addEventListener('loadedmetadata', done, { once: true });
        el.addEventListener('error', done, { once: true });
        window.setTimeout(done, 1500);
      });
      if (resumeAt > 0.1) {
        try {
          el.currentTime = resumeAt;
        } catch {
          // ignore pre-seek
        }
      }
      el.playbackRate = savedRate;
      el.volume = safeVol;
      el.muted = opts.muted || safeVol <= 0.005;
      if (opts.shouldPlay) {
        await el.play();
      }
      return 'recovered_reload';
    } catch (err) {
      if ((err as { name?: string })?.name === 'NotAllowedError') {
        return 'autoplay_blocked';
      }
      return 'error';
    }
  }

  if (!opts.shouldPlay) {
    if (!el.paused) el.pause();
    return 'ok';
  }

  try {
    // If Bluetooth changed while element claims to be playing, a soft nudge re-attaches the OS audio pipeline
    if (opts.forceResetSink && !el.paused && el.readyState >= 2) {
      const t = el.currentTime;
      el.pause();
      if (Number.isFinite(t) && t >= 0) {
        try {
          el.currentTime = t;
        } catch {
          // ignore
        }
      }
    }
    await el.play();
    return 'ok';
  } catch (err) {
    if ((err as { name?: string })?.name === 'NotAllowedError') {
      return 'autoplay_blocked';
    }
    return 'error';
  }
}

/**
 * Subscribes to OS audio device changes (Bluetooth speaker connect/disconnect/wake).
 * Debounced so Windows Bluetooth profile handshakes settle before recovery fires.
 */
export function subscribeAudioDeviceChanges(
  handler: () => void,
  debounceMs = 400
): () => void {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.addEventListener !== 'function'
  ) {
    return () => {};
  }

  let timer: number | null = null;
  const onChange = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = null;
      handler();
    }, debounceMs);
  };

  navigator.mediaDevices.addEventListener('devicechange', onChange);
  return () => {
    if (timer !== null) window.clearTimeout(timer);
    navigator.mediaDevices.removeEventListener('devicechange', onChange);
  };
}
