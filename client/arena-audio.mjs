// Bộ âm thanh chiến đấu tổng hợp bằng Web Audio API cho Đấu Trường Cổ Vật.
// Không cần file âm thanh ngoài, tự mở khoá khi người chơi tương tác đầu tiên.

const MUTE_KEY = 'mindstead_arena_mute';

export function createArenaAudio() {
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
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function unlock() {
    if (muted) return;
    const c = ensureCtx();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function canPlay(key, minGapMs = 55) {
    const now = performance.now();
    const prev = lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    lastPlayed.set(key, now);
    return true;
  }

  function tone(freq, dur, { type = 'triangle', gain = 0.08, delay = 0, slideTo = null, attack = 0.006 } = {}) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(28, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(28, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, { gain = 0.07, delay = 0, filterFreq = 900, filterType = 'bandpass', q = 1.2 } = {}) {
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
    filt.type = filterType;
    filt.frequency.setValueAtTime(filterFreq, t0);
    filt.Q.value = q;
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
      if (!canPlay('start', 400)) return;
      // Tiếng chiêng khai cuộc
      tone(196, 0.55, { type: 'triangle', gain: 0.12, slideTo: 185 });
      tone(392, 0.35, { type: 'sine', gain: 0.08, delay: 0.03 });
      tone(587.33, 0.42, { type: 'triangle', gain: 0.07, delay: 0.14 });
    },

    hit({ heavy = false, combo = false } = {}) {
      if (!canPlay(heavy ? 'hit_h' : 'hit_l', 45)) return;
      if (heavy) {
        tone(150, 0.16, { type: 'sawtooth', gain: 0.11, slideTo: 48 });
        tone(92, 0.2, { type: 'sine', gain: 0.13, slideTo: 38 });
        noise(0.12, { gain: 0.11, filterFreq: 680 });
      } else if (combo) {
        tone(220, 0.14, { type: 'triangle', gain: 0.11, slideTo: 95 });
        tone(660, 0.16, { type: 'sine', gain: 0.08, delay: 0.02, slideTo: 880 });
        noise(0.09, { gain: 0.09, filterFreq: 1350 });
      } else {
        tone(185, 0.09, { type: 'triangle', gain: 0.085, slideTo: 78 });
        noise(0.065, { gain: 0.075, filterFreq: 1100 });
      }
    },

    throwSlam() {
      if (!canPlay('throw', 120)) return;
      tone(110, 0.28, { type: 'sine', gain: 0.16, slideTo: 34 });
      tone(170, 0.2, { type: 'sawtooth', gain: 0.08, slideTo: 55 });
      noise(0.22, { gain: 0.12, filterFreq: 420, filterType: 'lowpass' });
    },

    block() {
      if (!canPlay('block', 55)) return;
      tone(540, 0.09, { type: 'square', gain: 0.05, slideTo: 360 });
      noise(0.06, { gain: 0.06, filterFreq: 2100 });
    },

    parry() {
      if (!canPlay('parry', 120)) return;
      // Tiếng gạt kiếm kim loại ngân vang
      tone(1180, 0.24, { type: 'sine', gain: 0.11, slideTo: 1480 });
      tone(1760, 0.34, { type: 'triangle', gain: 0.085, delay: 0.02, slideTo: 1620 });
      noise(0.07, { gain: 0.08, filterFreq: 3200, filterType: 'highpass' });
    },

    guardBreak() {
      if (!canPlay('guardbreak', 160)) return;
      tone(310, 0.24, { type: 'sawtooth', gain: 0.09, slideTo: 92 });
      noise(0.18, { gain: 0.11, filterFreq: 1900 });
      tone(620, 0.12, { type: 'square', gain: 0.06, delay: 0.04, slideTo: 220 });
    },

    dodge() {
      if (!canPlay('dodge', 90)) return;
      noise(0.14, { gain: 0.065, filterFreq: 1200, q: 0.8 });
      tone(320, 0.1, { type: 'sine', gain: 0.04, slideTo: 540 });
    },

    evade() {
      if (!canPlay('evade', 100)) return;
      tone(740, 0.1, { type: 'sine', gain: 0.065, slideTo: 1040 });
      noise(0.09, { gain: 0.045, filterFreq: 2200 });
    },

    whiff() {
      if (!canPlay('whiff', 80)) return;
      noise(0.085, { gain: 0.04, filterFreq: 950, q: 1.5 });
    },

    charge({ unblockable = false, ranged = false } = {}) {
      if (!canPlay('charge', 140)) return;
      if (unblockable) {
        // Cảnh báo tụ đòn không thể đỡ (Ôm quật)
        tone(175, 0.22, { type: 'sawtooth', gain: 0.065, slideTo: 295 });
        tone(350, 0.14, { type: 'triangle', gain: 0.045, delay: 0.04, slideTo: 490 });
      } else if (ranged) {
        // Tiếng kéo căng dây cung
        tone(240, 0.28, { type: 'triangle', gain: 0.045, slideTo: 420 });
      } else {
        // Tiếng tụ đòn mạnh (Đấm móc / Đâm thẳng)
        tone(280, 0.16, { type: 'sine', gain: 0.05, slideTo: 520 });
      }
    },

    shot(heavy = false) {
      if (!canPlay('shot', 75)) return;
      tone(heavy ? 360 : 480, heavy ? 0.14 : 0.09, { type: 'triangle', gain: 0.075, slideTo: heavy ? 140 : 210 });
      noise(0.08, { gain: 0.055, filterFreq: heavy ? 1700 : 2400 });
    },

    thud() {
      if (!canPlay('thud', 70)) return;
      tone(140, 0.09, { type: 'triangle', gain: 0.07, slideTo: 65 });
      noise(0.07, { gain: 0.06, filterFreq: 560 });
    },

    pickup(count = 1) {
      if (!canPlay('pickup', 65)) return;
      const base = 520 + Math.min(7, count) * 68;
      tone(base, 0.11, { type: 'sine', gain: 0.08 });
      tone(base * 1.25, 0.16, { type: 'triangle', gain: 0.085, delay: 0.06 });
      if (count >= 7) {
        tone(base * 1.5, 0.3, { type: 'sine', gain: 0.1, delay: 0.12 });
      }
    },

    drop() {
      if (!canPlay('drop', 90)) return;
      tone(440, 0.11, { type: 'triangle', gain: 0.07, slideTo: 250 });
      tone(310, 0.14, { type: 'sine', gain: 0.065, delay: 0.06, slideTo: 190 });
    },

    ko() {
      if (!canPlay('ko', 250)) return;
      tone(130, 0.38, { type: 'sawtooth', gain: 0.12, slideTo: 42 });
      tone(220, 0.3, { type: 'triangle', gain: 0.09, delay: 0.04, slideTo: 72 });
      noise(0.24, { gain: 0.11, filterFreq: 520, filterType: 'lowpass' });
    },

    respawn() {
      if (!canPlay('respawn', 250)) return;
      tone(392, 0.14, { type: 'sine', gain: 0.07, delay: 0 });
      tone(587.33, 0.18, { type: 'sine', gain: 0.075, delay: 0.08 });
      tone(783.99, 0.24, { type: 'triangle', gain: 0.08, delay: 0.16 });
    },

    holdTick(urgent = false) {
      if (!canPlay('holdtick', 450)) return;
      tone(urgent ? 988 : 740, 0.07, { type: 'sine', gain: urgent ? 0.07 : 0.045 });
    },

    rally() {
      if (!canPlay('rally', 700)) return;
      // Tiếng gió rít tăng tốc + nốt sáng gượng dậy
      noise(0.24, { gain: 0.075, filterFreq: 1650, q: 0.9 });
      tone(440, 0.14, { type: 'triangle', gain: 0.075, slideTo: 660 });
      tone(660, 0.22, { type: 'sine', gain: 0.085, delay: 0.07, slideTo: 990 });
    },

    victory() {
      if (!canPlay('end', 800)) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        tone(f, idx === 3 ? 0.5 : 0.16, { type: 'triangle', gain: 0.1, delay: idx * 0.11 });
      });
    },

    defeat() {
      if (!canPlay('end', 800)) return;
      [392, 349.23, 311.13, 261.63].forEach((f, idx) => {
        tone(f, idx === 3 ? 0.48 : 0.18, { type: 'sine', gain: 0.085, delay: idx * 0.13 });
      });
    },
  };
}
