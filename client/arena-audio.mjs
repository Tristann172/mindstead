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

    hit({ heavy = false, combo = false, finisher = false, swap = false, skill = false, art = false } = {}) {
      if (finisher) return; // finisher() handles heavy impact audio
      if (!canPlay(heavy || skill || art ? 'hit_h' : 'hit_l', 40)) return;
      if (art) {
        tone(120, 0.26, { type: 'sine', gain: 0.15, slideTo: 38 });
        tone(340, 0.2, { type: 'triangle', gain: 0.1, slideTo: 110 });
        noise(0.18, { gain: 0.12, filterFreq: 520, filterType: 'lowpass' });
      } else if (heavy || skill) {
        tone(155, 0.17, { type: 'sawtooth', gain: 0.11, slideTo: 48 });
        tone(95, 0.21, { type: 'sine', gain: 0.13, slideTo: 38 });
        noise(0.12, { gain: 0.11, filterFreq: 720 });
        if (swap) tone(784, 0.16, { type: 'sine', gain: 0.08, delay: 0.015, slideTo: 1046 });
      } else if (combo || swap) {
        tone(220, 0.14, { type: 'triangle', gain: 0.11, slideTo: 95 });
        tone(660, 0.16, { type: 'sine', gain: 0.08, delay: 0.02, slideTo: 920 });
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

    parry(gold = false) {
      if (!canPlay('parry', 110)) return;
      // Tiếng gạt binh khí kim loại ngân vang (đòn vàng: vang dội & sắc hơn)
      tone(gold ? 1320 : 1180, gold ? 0.34 : 0.24, { type: 'sine', gain: gold ? 0.13 : 0.11, slideTo: gold ? 1760 : 1480 });
      tone(gold ? 2093 : 1760, gold ? 0.44 : 0.34, { type: 'triangle', gain: gold ? 0.105 : 0.085, delay: 0.02, slideTo: gold ? 1860 : 1620 });
      if (gold) tone(660, 0.26, { type: 'triangle', gain: 0.09, slideTo: 880 });
      noise(0.08, { gain: gold ? 0.1 : 0.08, filterFreq: 3400, filterType: 'highpass' });
    },

    guardBreak() {
      if (!canPlay('guardbreak', 150)) return;
      // Vỡ thế: tiếng vỡ thanh thế + chấn động trầm
      tone(310, 0.28, { type: 'sawtooth', gain: 0.105, slideTo: 82 });
      tone(140, 0.32, { type: 'sine', gain: 0.12, slideTo: 48 });
      noise(0.22, { gain: 0.12, filterFreq: 2100 });
      tone(780, 0.16, { type: 'square', gain: 0.065, delay: 0.03, slideTo: 240 });
    },

    finisher() {
      if (!canPlay('finisher', 220)) return;
      // Kết liễu võ hiệp: tiếng chiêng trầm vang + cú đánh xé gió cực nặng
      tone(98, 0.55, { type: 'sine', gain: 0.18, slideTo: 34 });
      tone(196, 0.42, { type: 'sawtooth', gain: 0.11, slideTo: 58 });
      tone(587.33, 0.52, { type: 'triangle', gain: 0.1, delay: 0.03, slideTo: 440 });
      tone(1174.66, 0.38, { type: 'sine', gain: 0.075, delay: 0.05, slideTo: 880 });
      noise(0.28, { gain: 0.14, filterFreq: 900 });
    },

    swap(combo = false) {
      if (!canPlay('swap', 80)) return;
      // Tiếng rút / đổi binh khí sắc gọn; nếu đang liên chiêu thêm nốt kim vang
      noise(0.11, { gain: 0.07, filterFreq: 2600, filterType: 'highpass' });
      tone(520, 0.11, { type: 'triangle', gain: 0.065, slideTo: 820 });
      if (combo) {
        tone(880, 0.2, { type: 'sine', gain: 0.09, delay: 0.03, slideTo: 1320 });
        tone(1320, 0.24, { type: 'triangle', gain: 0.07, delay: 0.07, slideTo: 1180 });
      }
    },

    skill(weapon = 'sword') {
      if (!canPlay('skill', 130)) return;
      if (weapon === 'sword') {
        // Kiếm Khí: ngân vang sắc lẹm
        tone(620, 0.26, { type: 'sine', gain: 0.09, slideTo: 1080 });
        noise(0.18, { gain: 0.08, filterFreq: 2400 });
      } else if (weapon === 'spear' || weapon === 'dao') {
        // Thương / Song đao: gió rít kim loại
        tone(420, 0.22, { type: 'triangle', gain: 0.085, slideTo: 740 });
        noise(0.18, { gain: 0.085, filterFreq: 1800 });
      } else {
        tone(280, 0.22, { type: 'sawtooth', gain: 0.075, slideTo: 490 });
        noise(0.16, { gain: 0.075, filterFreq: 1200 });
      }
    },

    art() {
      if (!canPlay('art', 160)) return;
      // Thái Cực Chưởng: trầm hùng + vang nội lực đỏ không thể đỡ
      tone(150, 0.36, { type: 'sine', gain: 0.13, slideTo: 240 });
      tone(300, 0.28, { type: 'triangle', gain: 0.085, delay: 0.03, slideTo: 460 });
      tone(600, 0.22, { type: 'sine', gain: 0.06, delay: 0.08, slideTo: 380 });
      noise(0.22, { gain: 0.08, filterFreq: 750 });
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

    charge({ unblockable = false, gold = false, ranged = false } = {}) {
      if (!canPlay('charge', 120)) return;
      if (unblockable) {
        // Cảnh báo đỏ: đòn không thể đỡ / gạt (Ôm quật, Thái Cực Chưởng)
        tone(175, 0.24, { type: 'sawtooth', gain: 0.075, slideTo: 310 });
        tone(370, 0.16, { type: 'triangle', gain: 0.055, delay: 0.04, slideTo: 540 });
      } else if (gold) {
        // Cảnh báo vàng: đòn nặng cận chiến, gạt được để phá thế
        tone(360, 0.18, { type: 'triangle', gain: 0.065, slideTo: 720 });
        tone(720, 0.15, { type: 'sine', gain: 0.05, delay: 0.04, slideTo: 940 });
      } else if (ranged) {
        // Tiếng kéo căng dây cung
        tone(240, 0.28, { type: 'triangle', gain: 0.045, slideTo: 420 });
      } else {
        tone(280, 0.16, { type: 'sine', gain: 0.05, slideTo: 520 });
      }
    },

    shot(heavy = false, { skill = false, weapon = 'archer' } = {}) {
      if (!canPlay('shot', 70)) return;
      if (weapon === 'sword' && skill) {
        // Luồng Kiếm Khí xé không khí
        tone(740, 0.24, { type: 'sine', gain: 0.1, slideTo: 320 });
        tone(1120, 0.18, { type: 'triangle', gain: 0.075, delay: 0.02, slideTo: 540 });
        noise(0.16, { gain: 0.09, filterFreq: 2600 });
        return;
      }
      if (skill) {
        // Tam Liên Tiễn: 3 mũi bắn xoè liên tiếp
        tone(460, 0.12, { type: 'triangle', gain: 0.08, slideTo: 220 });
        tone(540, 0.12, { type: 'triangle', gain: 0.07, delay: 0.03, slideTo: 250 });
        noise(0.1, { gain: 0.07, filterFreq: 2200 });
        return;
      }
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
