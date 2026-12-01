(() => {
  'use strict';

  const player = document.querySelector('.reading-sounds');
  if (!player) return;
  const mode = document.getElementById('reading-sounds-mode');
  const toggle = document.getElementById('reading-sounds-toggle');
  const volume = document.getElementById('reading-sounds-volume');
  const status = document.getElementById('reading-sounds-status');
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const storageKey = 'reading-sounds-volume';
  let context;
  let gain;
  let source;
  let busy = false;

  player.hidden = false;
  if (!AudioContext) {
    mode.disabled = toggle.disabled = volume.disabled = true;
    status.textContent = '此瀏覽器不支援背景音。';
    return;
  }

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null && saved.trim() !== '' && Number.isFinite(Number(saved))) {
      volume.value = String(Math.min(100, Math.max(0, Number(saved))));
    }
  } catch (_) { /* Playback also works when storage is unavailable. */ }

  function isPlaying() {
    return Boolean(source && context && context.state === 'running');
  }

  function updateControls() {
    const playing = isPlaying();
    toggle.textContent = playing ? '暫停' : '播放';
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.disabled = mode.disabled = busy;
  }

  function makeNoise(kind) {
    const buffer = context.createBuffer(1, context.sampleRate * 8, context.sampleRate);
    const data = buffer.getChannelData(0);
    // Log-spaced low-pass bands approximate the 1/f spectrum of pink noise.
    const bands = new Float64Array(7);
    const coefficients = Array.from(bands, (_, i) =>
      1 - Math.exp(-2 * Math.PI * (40 * 2 ** i) / context.sampleRate));
    let brown = 0;
    let energy = 0;
    let peak = 0;
    const edge = Math.round(context.sampleRate * 0.01);
    for (let i = 0; i < data.length; i++) {
      let value = Math.random() * 2 - 1;
      if (kind === 'pink') {
        value = 0;
        for (let band = 0; band < bands.length; band++) {
          bands[band] += coefficients[band] * (Math.random() * 2 - 1 - bands[band]);
          value += bands[band] / Math.sqrt(coefficients[band]);
        }
      } else if (kind === 'brown') {
        brown = (brown + value * 0.02) / 1.002;
        value = brown;
      }
      // Bring both ends to zero to avoid clicks at the loop boundary.
      value *= Math.min(1, i / edge, (data.length - 1 - i) / edge);
      data[i] = value;
      energy += value * value;
      peak = Math.max(peak, Math.abs(value));
    }
    const scale = Math.min(0.14 / Math.sqrt(energy / data.length), 0.8 / peak);
    for (let i = 0; i < data.length; i++) data[i] *= scale;
    return buffer;
  }

  async function stopSound() {
    if (!source) return;
    if (context.state === 'running') {
      gain.gain.cancelScheduledValues(context.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, context.currentTime);
      gain.gain.linearRampToValueAtTime(0, context.currentTime + 0.03);
      await new Promise(resolve => setTimeout(resolve, 45));
    }
    source.stop();
    source.disconnect();
    source = null;
    await context.suspend();
  }

  async function startSound() {
    if (!context) {
      context = new AudioContext();
      gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      context.onstatechange = () => {
        updateControls();
        if (source && context.state !== 'running') {
          status.textContent = '背景音已中斷，按播放繼續。';
        }
      };
    }
    // Resume within the visitor's click handler for browser autoplay policies.
    await context.resume();
    if (context.state !== 'running') throw new Error('Audio unavailable');
    if (!source) {
      source = context.createBufferSource();
      source.buffer = makeNoise(mode.value);
      source.loop = true;
      source.connect(gain);
      source.start();
    }
    gain.gain.cancelScheduledValues(context.currentTime);
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(Number(volume.value) / 100, context.currentTime + 0.03);
    status.textContent = `播放中：${mode.options[mode.selectedIndex].text}。`;
  }

  async function act(action) {
    if (busy) return;
    busy = true;
    updateControls();
    try {
      await action();
    } catch (_) {
      if (source) {
        try { source.stop(); source.disconnect(); } catch (_) { /* Already stopped. */ }
        source = null;
      }
      if (context) {
        try { await context.close(); } catch (_) { /* Already closed. */ }
        context = null;
      }
      status.textContent = '無法播放背景音，請再按播放重試。';
    } finally {
      busy = false;
      updateControls();
    }
  }

  toggle.addEventListener('click', () => act(async () => {
    if (isPlaying()) {
      await stopSound();
      status.textContent = '已暫停。';
    } else {
      await startSound();
    }
  }));

  mode.addEventListener('change', () => act(async () => {
    const resume = isPlaying();
    await stopSound();
    if (resume) await startSound();
    else status.textContent = '已選擇聲音，按播放開始。';
  }));

  volume.addEventListener('input', () => {
    if (gain && context && isPlaying()) {
      gain.gain.setTargetAtTime(Number(volume.value) / 100, context.currentTime, 0.015);
    }
    try { localStorage.setItem(storageKey, volume.value); } catch (_) { /* Optional preference. */ }
  });

  window.addEventListener('pagehide', () => {
    if (source) { source.stop(); source.disconnect(); source = null; }
    if (context) {
      context.onstatechange = null;
      context.close().catch(() => {});
      context = null;
    }
    busy = false;
    updateControls();
    status.textContent = '按播放開始背景音。';
  });
})();
