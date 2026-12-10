// Bộ tạo âm thanh hiệu ứng tổng hợp bằng Web Audio API cho Đấu Làng 1v1.
// Không cần file âm thanh ngoài, tự mở khoá khi người chơi bấm phím/chuột đầu tiên.

const MUTE_KEY = 'mindstead_duel_mute';

export function createDuelAudio() {
  let ctx = null;
  let muted = false;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch { /* ignore */ }

  const lastPlayed = new Map();

  function ensureCtx() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx.state === 'running' || ctx.state === 'suspended' ? ctx : null;
  }

  function unlock() {
    if (muted) return;
    const c = ensureCtx();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function canPlay(key, minGapMs = 70) {
    const now = performance.now();
    const prev = lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    lastPlayed.set(key, now);
    return true;
  }

  function tone(freq, dur, { type = 'triangle', gain = 0.08, delay = 0, slideTo = null, attack = 0.008 } = {}) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, { gain = 0.05, delay = 0, filterFreq = 900 } = {}) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(c.destination);
    src.start(t0);
  }

  function setMuted(next) {
    muted = Boolean(next);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
    return muted;
  }

  return {
    unlock,
    isMuted: () => muted,
    setMuted,
    toggleMute: () => setMuted(!muted),

    matchStart() {
      if (!canPlay('start', 500)) return;
      tone(392, 0.16, { type: 'triangle', gain: 0.09, delay: 0 });
      tone(523.25, 0.16, { type: 'triangle', gain: 0.09, delay: 0.11 });
      tone(659.25, 0.28, { type: 'triangle', gain: 0.11, delay: 0.22 });
    },

    gather(kind = 'wood') {
      if (!canPlay(`gather_${kind}`, 140)) return;
      if (kind === 'relic') {
        tone(740, 0.14, { type: 'sine', gain: 0.08 });
        tone(1108, 0.2, { type: 'sine', gain: 0.07, delay: 0.07 });
      } else if (kind === 'water') {
        tone(420, 0.11, { type: 'sine', gain: 0.06, slideTo: 690 });
      } else if (kind === 'wood') {
        tone(175, 0.08, { type: 'square', gain: 0.045, slideTo: 95 });
        noiseBurst(0.06, { gain: 0.04, filterFreq: 700 });
      } else if (kind === 'food') {
        tone(560, 0.08, { type: 'sine', gain: 0.055, slideTo: 720 });
      } else {
        tone(340, 0.08, { type: 'triangle', gain: 0.05, slideTo: 480 });
      }
    },

    deposit(isRelic = false) {
      if (!canPlay('deposit', 180)) return;
      if (isRelic) {
        tone(587.33, 0.14, { type: 'triangle', gain: 0.1, delay: 0 });
        tone(880, 0.16, { type: 'triangle', gain: 0.1, delay: 0.09 });
        tone(1174.66, 0.3, { type: 'sine', gain: 0.1, delay: 0.18 });
      } else {
        tone(523.25, 0.1, { type: 'sine', gain: 0.07, delay: 0 });
        tone(659.25, 0.14, { type: 'sine', gain: 0.07, delay: 0.07 });
      }
    },

    build(level = 1) {
      if (!canPlay('build', 400)) return;
      const base = level >= 3 ? 330 : level === 2 ? 293.66 : 261.63;
      tone(base, 0.14, { type: 'triangle', gain: 0.1, delay: 0 });
      tone(base * 1.25, 0.16, { type: 'triangle', gain: 0.1, delay: 0.1 });
      tone(base * 1.5, 0.18, { type: 'triangle', gain: 0.11, delay: 0.2 });
      tone(base * 2, 0.36, { type: 'sine', gain: 0.11, delay: 0.3 });
    },

    towerCapture(isMine = true) {
      if (!canPlay('tower', 500)) return;
      if (isMine) {
        tone(440, 0.16, { type: 'triangle', gain: 0.09, delay: 0 });
        tone(659.25, 0.24, { type: 'triangle', gain: 0.1, delay: 0.12 });
      } else {
        tone(311.13, 0.2, { type: 'sawtooth', gain: 0.055, delay: 0, slideTo: 246.94 });
        tone(233.08, 0.28, { type: 'sawtooth', gain: 0.055, delay: 0.16 });
      }
    },

    raidAlert() {
      if (!canPlay('raid', 1600)) return;
      tone(620, 0.12, { type: 'sawtooth', gain: 0.06, delay: 0, slideTo: 480 });
      tone(620, 0.14, { type: 'sawtooth', gain: 0.06, delay: 0.18, slideTo: 460 });
    },

    trapPlace() {
      if (!canPlay('trap_place', 160)) return;
      tone(220, 0.09, { type: 'square', gain: 0.045, slideTo: 320 });
    },

    trapSnap() {
      if (!canPlay('trap_snap', 250)) return;
      noiseBurst(0.11, { gain: 0.08, filterFreq: 1400 });
      tone(190, 0.14, { type: 'sawtooth', gain: 0.07, slideTo: 95 });
    },

    barricade() {
      if (!canPlay('barricade', 250)) return;
      tone(130, 0.16, { type: 'square', gain: 0.06, slideTo: 78 });
      noiseBurst(0.12, { gain: 0.06, filterFreq: 520 });
    },

    wolfBite() {
      if (!canPlay('wolf', 350)) return;
      tone(155, 0.2, { type: 'sawtooth', gain: 0.08, slideTo: 72 });
      noiseBurst(0.14, { gain: 0.07, filterFreq: 640 });
    },

    nightFall() {
      if (!canPlay('night', 2000)) return;
      tone(329.63, 0.28, { type: 'sine', gain: 0.07, delay: 0, slideTo: 261.63 });
      tone(220, 0.42, { type: 'sine', gain: 0.06, delay: 0.24 });
    },

    weatherEvent() {
      if (!canPlay('event', 1500)) return;
      noiseBurst(0.32, { gain: 0.055, filterFreq: 480 });
      tone(261.63, 0.34, { type: 'triangle', gain: 0.07, slideTo: 392 });
    },

    feedback(positive = true) {
      if (!canPlay('fb', 120)) return;
      if (positive) {
        tone(587.33, 0.09, { type: 'sine', gain: 0.07, delay: 0 });
        tone(880, 0.14, { type: 'sine', gain: 0.075, delay: 0.07 });
      } else {
        tone(349.23, 0.1, { type: 'triangle', gain: 0.065, delay: 0 });
        tone(277.18, 0.15, { type: 'triangle', gain: 0.065, delay: 0.08 });
      }
    },

    victory() {
      if (!canPlay('end', 1000)) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        tone(f, idx === 3 ? 0.48 : 0.18, { type: 'triangle', gain: 0.1, delay: idx * 0.12 });
      });
    },

    defeat() {
      if (!canPlay('end', 1000)) return;
      [392, 349.23, 311.13, 261.63].forEach((f, idx) => {
        tone(f, idx === 3 ? 0.5 : 0.2, { type: 'sine', gain: 0.08, delay: idx * 0.14 });
      });
    },
  };
}
