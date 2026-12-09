// Bộ âm thanh tổng hợp bằng Web Audio API cho Làng chính Mindstead:
// - Âm thanh thiên nhiên theo vị trí & thời tiết (suối/hồ, lửa bập bùng, gió, mưa bão, chim/dế)
// - Nhạc nền làng quê nhẹ nhàng đổi sắc thái ngày & đêm
// - Hiệu ứng hành động & nuôi dạy (khen/nhắc, nhận xu, chặt gỗ, đào mỏ, lấy nước, xây nhà, thăng bậc...)
// Không cần file âm thanh ngoài; tự mở khoá khi người chơi bấm phím hoặc chuột đầu tiên.

const MUTE_KEY = 'mindstead_village_mute';
const MUSIC_KEY = 'mindstead_village_music';

// Tần số nốt nhạc (Hz) cho giai điệu đồng nội ấm áp
const N = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66,
};

// Hợp âm & câu nhạc ban ngày (C trưởng đồng nội êm dịu, nhiều khoảng thở)
const DAY_PHRASES = [
  { chord: [N.C3, N.G3, N.E4], melody: [N.E5, null, N.G5, N.E5, N.D5, null, N.C5, null] },
  { chord: [N.G3, N.D4, N.B4], melody: [N.D5, null, N.G5, null, N.A5, N.G5, N.E5, null] },
  { chord: [N.A3, N.E4, N.C5], melody: [N.E5, N.D5, N.C5, null, N.A4, null, N.C5, N.D5] },
  { chord: [N.F3, N.C4, N.A4], melody: [N.E5, null, N.D5, N.C5, null, null, null, null] },
  { chord: [N.D3, N.A3, N.F4], melody: [N.D5, N.E5, N.F5, null, N.E5, null, N.D5, null] },
  { chord: [N.G3, N.D4, N.B4], melody: [N.G5, null, N.E5, N.D5, N.B4, null, N.D5, null] },
  { chord: [N.E3, N.B3, N.G4], melody: [N.E5, null, N.G5, null, N.A5, null, N.G5, N.E5] },
  { chord: [N.C3, N.G3, N.E4], melody: [N.C5, null, N.D5, N.E5, N.C5, null, null, null] },
];

// Hợp âm & câu nhạc ban đêm (La thứ / trăng sương lắng dịu)
const NIGHT_PHRASES = [
  { chord: [N.A3, N.E4, N.C5], melody: [N.E5, null, null, N.C5, N.B4, null, null, null] },
  { chord: [N.F3, N.C4, N.A4], melody: [N.A4, null, N.C5, null, N.E5, null, null, null] },
  { chord: [N.C3, N.G3, N.E4], melody: [N.G5, null, N.E5, null, N.D5, null, N.C5, null] },
  { chord: [N.G3, N.D4, N.B4], melody: [N.D5, null, null, N.B4, N.A4, null, null, null] },
  { chord: [N.D3, N.A3, N.F4], melody: [N.F5, null, N.E5, null, N.D5, null, N.C5, null] },
  { chord: [N.A3, N.E4, N.C5], melody: [N.E5, null, N.C5, null, N.A4, null, null, null] },
];

export function createVillageAudio() {
  let ctx = null;
  let muted = false;
  let musicEnabled = true;
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
    const savedMusic = localStorage.getItem(MUSIC_KEY);
    if (savedMusic !== null) musicEnabled = savedMusic !== '0';
  } catch { /* ignore */ }

  let masterGain = null;
  let ambientGain = null;
  let musicGain = null;
  let sfxGain = null;

  // Các lớp âm thanh nền liên tục
  let waterGain = null;
  let fireGain = null;
  let rainGain = null;
  let windGain = null;
  let noiseBuf = null;
  let bedsStarted = false;

  const lastPlayed = new Map();
  let crackleTimer = 0.4;
  let natureTimer = 4.5;
  let musicTimer = 1.2;
  let musicBar = 0;
  let musicStep = 0;
  let musicWasNight = false;
  let unlocked = false;

  function makeNoiseBuffer(c, seconds = 2.4) {
    const len = Math.max(1, Math.floor(c.sampleRate * seconds));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    // Nhiễu hồng mềm (Paul Kellet) để tiếng nước/gió/mưa ấm, không chói gắt
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      ch[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
      b6 = white * 0.115926;
    }
    // Crossfade 2 đầu buffer cho vòng lặp mượt tuyệt đối
    const fade = Math.min(2048, Math.floor(len * 0.08));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      ch[len - fade + i] = ch[len - fade + i] * (1 - t) + ch[i] * t;
    }
    return buf;
  }

  function initGraph() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.18;

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 0.78;

    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.95;

    musicGain = ctx.createGain();
    musicGain.gain.value = musicEnabled ? 0.52 : 0;

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.95;

    ambientGain.connect(masterGain);
    musicGain.connect(masterGain);
    sfxGain.connect(masterGain);
    masterGain.connect(comp);
    comp.connect(ctx.destination);

    noiseBuf = makeNoiseBuffer(ctx, 2.6);
    startAmbientBeds();
    return ctx;
  }

  function startAmbientBeds() {
    if (!ctx || bedsStarted) return;
    bedsStarted = true;

    const makeLoop = () => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      src.start();
      return src;
    };

    // 1. Tiếng suối chảy / sóng hồ nhẹ
    const waterSrc = makeLoop();
    const waterBp = ctx.createBiquadFilter();
    waterBp.type = 'bandpass';
    waterBp.frequency.value = 780;
    waterBp.Q.value = 1.1;
    const waterLp = ctx.createBiquadFilter();
    waterLp.type = 'lowpass';
    waterLp.frequency.value = 1650;
    const waterLfo = ctx.createOscillator();
    const waterLfoGain = ctx.createGain();
    waterLfo.frequency.value = 0.27;
    waterLfoGain.gain.value = 210;
    waterLfo.connect(waterLfoGain);
    waterLfoGain.connect(waterBp.frequency);
    waterLfo.start();
    waterGain = ctx.createGain();
    waterGain.gain.value = 0;
    waterSrc.connect(waterBp);
    waterBp.connect(waterLp);
    waterLp.connect(waterGain);
    waterGain.connect(ambientGain);

    // 2. Tiếng lửa trại ấm (nền trầm + tiếng nổ tách nhẹ rời rạc)
    const fireSrc = makeLoop();
    const fireLp = ctx.createBiquadFilter();
    fireLp.type = 'lowpass';
    fireLp.frequency.value = 280;
    fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    fireSrc.connect(fireLp);
    fireLp.connect(fireGain);
    fireGain.connect(ambientGain);

    // 3. Tiếng mưa / bão
    const rainSrc = makeLoop();
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 720;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = 'lowpass';
    rainLp.frequency.value = 3400;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainHp);
    rainHp.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(ambientGain);

    // 4. Tiếng gió nhẹ qua thung lũng / rừng
    const windSrc = makeLoop();
    const windBp = ctx.createBiquadFilter();
    windBp.type = 'bandpass';
    windBp.frequency.value = 360;
    windBp.Q.value = 2.4;
    const windLfo = ctx.createOscillator();
    const windLfoGain = ctx.createGain();
    windLfo.frequency.value = 0.13;
    windLfoGain.gain.value = 120;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windBp.frequency);
    windLfo.start();
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSrc.connect(windBp);
    windBp.connect(windGain);
    windGain.connect(ambientGain);
  }

  function ensureRunning() {
    if (muted) return null;
    const c = initGraph();
    if (!c) return null;
    if (c.state === 'suspended' && unlocked) {
      c.resume().catch(() => {});
    }
    return c.state === 'running' ? c : null;
  }

  function unlock() {
    unlocked = true;
    const c = initGraph();
    if (c && c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    syncBuses();
  }

  function syncBuses() {
    if (!ctx || !masterGain || !musicGain) return;
    const now = ctx.currentTime;
    const active = !muted && !document.hidden;
    masterGain.gain.setTargetAtTime(active ? 0.78 : 0, now, 0.08);
    musicGain.gain.setTargetAtTime(musicEnabled ? 0.52 : 0, now, 0.18);
  }

  function canPlay(key, minGapMs = 100) {
    const now = performance.now();
    const prev = lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    lastPlayed.set(key, now);
    return true;
  }

  // ---- Các bộ tổng hợp âm cơ bản ----

  function playTone(freq, dur, {
    type = 'triangle', gain = 0.08, delay = 0, slideTo = null, attack = 0.01,
    filterFreq = 0, dest = null,
  } = {}) {
    const c = ensureRunning();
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
    const out = dest || sfxGain;
    if (filterFreq > 0) {
      const filt = c.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(filterFreq, t0);
      osc.connect(filt);
      filt.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function playNoise(dur, { gain = 0.04, delay = 0, filterFreq = 1000, filterType = 'bandpass', q = 1.2, dest = null } = {}) {
    const c = ensureRunning();
    if (!c || !noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const offset = Math.random() * Math.max(0.1, noiseBuf.duration - dur - 0.1);
    const filt = c.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(filterFreq, t0);
    filt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(dest || sfxGain);
    src.start(t0, offset, dur + 0.02);
  }

  // ---- Tiếng đàn gảy & pad ấm cho nhạc nền ----

  function playPluck(freq, { gain = 0.065, dur = 1.35, night = false } = {}) {
    const c = ensureRunning();
    if (!c || !musicGain) return;
    const t0 = c.currentTime;
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const filt = c.createBiquadFilter();
    const g = c.createGain();

    osc1.type = night ? 'sine' : 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2, t0);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(Math.min(3400, freq * (night ? 2.6 : 3.9)), t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.35), t0 + dur * 0.55);

    const g2 = c.createGain();
    g2.gain.value = night ? 0.16 : 0.24;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + (night ? 0.022 : 0.014));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc1.connect(filt);
    osc2.connect(g2);
    g2.connect(filt);
    filt.connect(g);
    g.connect(musicGain);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.04);
    osc2.stop(t0 + dur + 0.04);
  }

  function playPadChord(freqs, dur, { gain = 0.026, night = false } = {}) {
    const c = ensureRunning();
    if (!c || !musicGain) return;
    const t0 = c.currentTime;
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(night ? 520 : 720, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.85);
    g.gain.setValueAtTime(gain, t0 + Math.max(0.95, dur - 1.1));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.45);
    filt.connect(g);
    g.connect(musicGain);

    for (let i = 0; i < freqs.length; i++) {
      const osc = c.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freqs[i], t0);
      osc.detune.value = (i - 1) * 3.5;
      osc.connect(filt);
      osc.start(t0);
      osc.stop(t0 + dur + 0.5);
    }
  }

  function playFireCrackle(strength) {
    const freq = 2300 + Math.random() * 2600;
    playNoise(0.028 + Math.random() * 0.022, {
      gain: (0.012 + Math.random() * 0.018) * strength,
      filterFreq: freq,
      filterType: 'bandpass',
      q: 3.2,
      dest: ambientGain,
    });
  }

  function playBirdChirp() {
    const base = 1850 + Math.random() * 650;
    playTone(base, 0.11, { type: 'sine', gain: 0.016, slideTo: base * 1.24, attack: 0.018, dest: ambientGain });
    playTone(base * 1.15, 0.13, { type: 'sine', gain: 0.014, delay: 0.14, slideTo: base * 0.96, attack: 0.016, dest: ambientGain });
    if (Math.random() < 0.45) {
      playTone(base * 1.32, 0.1, { type: 'sine', gain: 0.011, delay: 0.3, slideTo: base * 1.48, attack: 0.015, dest: ambientGain });
    }
  }

  function playCricketPulse() {
    const f = 3400 + Math.random() * 420;
    for (let i = 0; i < 3; i++) {
      playTone(f, 0.045, { type: 'sine', gain: 0.007, delay: i * 0.065, attack: 0.008, dest: ambientGain });
    }
  }

  // ---- Vòng cập nhật mỗi khung hình ----

  function update(env, dt) {
    if (!ctx || !bedsStarted) return;
    const safeDt = Math.min(0.1, Math.max(0, dt || 0));
    const hidden = Boolean(env?.hidden || document.hidden);
    const now = ctx.currentTime;

    if (muted || hidden || ctx.state !== 'running') {
      masterGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    masterGain.gain.setTargetAtTime(0.78, now, 0.12);

    const daylight = env?.daylight ?? 0.8;
    const isStorm = Boolean(env?.isStorm);
    const isFlood = Boolean(env?.isFlood);
    const isWinter = Boolean(env?.isWinter);
    const isWildfire = Boolean(env?.isWildfire);
    const waterProx = Math.max(0, Math.min(1, env?.waterProx ?? 0));
    const fireProx = Math.max(0, Math.min(1, env?.fireProx ?? 0));
    const windLevel = Math.max(0, Math.min(1, env?.windLevel ?? 0.18));

    // Điều chỉnh mượt các lớp âm nền
    waterGain.gain.setTargetAtTime(waterProx * (isFlood ? 0.12 : 0.085), now, 0.25);
    fireGain.gain.setTargetAtTime(fireProx * (isWildfire ? 0.11 : 0.075), now, 0.25);
    rainGain.gain.setTargetAtTime(isStorm ? 0.105 : isFlood ? 0.055 : 0, now, 0.35);
    windGain.gain.setTargetAtTime(
      (isStorm ? 0.075 : isWinter ? 0.05 : 0.015 + windLevel * 0.028),
      now,
      0.35
    );

    // Giảm nhẹ âm lượng nhạc khi bão lớn để không gian tự nhiên nổi bật hơn
    const targetMusic = musicEnabled ? (isStorm ? 0.3 : 0.52) : 0;
    musicGain.gain.setTargetAtTime(targetMusic, now, 0.35);

    // Tiếng lửa nổ tách rời rạc khi đứng gần bếp lửa
    if (fireProx > 0.12) {
      crackleTimer -= safeDt;
      if (crackleTimer <= 0) {
        playFireCrackle(fireProx);
        crackleTimer = 0.16 + Math.random() * 0.45;
      }
    }

    // Chim hót ban ngày / dế kêu ban đêm (trời yên)
    if (!isStorm && !isFlood && !isWinter) {
      natureTimer -= safeDt;
      if (natureTimer <= 0) {
        if (daylight > 0.55) {
          playBirdChirp();
          natureTimer = 8.5 + Math.random() * 9;
        } else if (daylight < 0.32) {
          playCricketPulse();
          natureTimer = 6.5 + Math.random() * 7;
        } else {
          natureTimer = 4.5;
        }
      }
    }

    // Nhạc nền đồng nội tự sinh theo nhịp ngày / đêm
    if (musicEnabled) {
      const isNight = daylight < 0.36;
      if (isNight !== musicWasNight) {
        musicWasNight = isNight;
        musicStep = 0;
        musicBar = 0;
        musicTimer = 0.9;
      }
      musicTimer -= safeDt;
      if (musicTimer <= 0) {
        const phrases = isNight ? NIGHT_PHRASES : DAY_PHRASES;
        const phrase = phrases[musicBar % phrases.length];
        const stepDur = isNight ? 0.52 : 0.42; // 8 bước / nhịp

        // Đầu mỗi nhịp: gảy hợp âm trầm + trải pad êm
        if (musicStep === 0) {
          playPadChord(phrase.chord, stepDur * 8, { gain: isNight ? 0.022 : 0.026, night: isNight });
          playPluck(phrase.chord[0] * 2, { gain: isNight ? 0.036 : 0.044, dur: 1.5, night: isNight });
        } else if (musicStep === 4) {
          playPluck(phrase.chord[1] * 2, { gain: isNight ? 0.028 : 0.036, dur: 1.3, night: isNight });
        } else if (!isNight && musicStep === 2) {
          playPluck(phrase.chord[2], { gain: 0.026, dur: 1.0, night: false });
        }

        const note = phrase.melody[musicStep];
        if (note) {
          const vel = (isNight ? 0.044 : 0.056) * (0.88 + Math.random() * 0.22);
          playPluck(note, { gain: vel, dur: isNight ? 1.8 : 1.35, night: isNight });
        }

        musicStep++;
        if (musicStep >= 8) {
          musicStep = 0;
          musicBar = (musicBar + 1) % phrases.length;
          // Nghỉ một hơi nhẹ sau mỗi vòng giai điệu để nghe thư thái
          musicTimer = musicBar === 0 ? stepDur * 3.5 : stepDur;
        } else {
          musicTimer = stepDur;
        }
      }
    }
  }

  function setMuted(next) {
    muted = Boolean(next);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* ignore */ }
    if (!muted) unlock();
    syncBuses();
    return muted;
  }

  function setMusicEnabled(next) {
    musicEnabled = Boolean(next);
    try { localStorage.setItem(MUSIC_KEY, musicEnabled ? '1' : '0'); } catch { /* ignore */ }
    if (musicEnabled && !muted) unlock();
    syncBuses();
    return musicEnabled;
  }

  return {
    unlock,
    update,
    isMuted: () => muted,
    setMuted,
    toggleMute: () => setMuted(!muted),
    isMusicEnabled: () => musicEnabled,
    setMusicEnabled,
    toggleMusic: () => setMusicEnabled(!musicEnabled),

    // Khen nhân vật: hợp âm harp sáng ấm vui tai
    praise() {
      if (!canPlay('praise', 160)) return;
      playTone(N.D5, 0.18, { type: 'triangle', gain: 0.085, delay: 0, filterFreq: 2400 });
      playTone(659.25, 0.2, { type: 'triangle', gain: 0.085, delay: 0.065, filterFreq: 2600 });
      playTone(N.A5, 0.28, { type: 'sine', gain: 0.09, delay: 0.13 });
      playTone(N.D6, 0.34, { type: 'sine', gain: 0.055, delay: 0.19 });
    },

    // Nhắc nhân vật: gõ gỗ êm, trầm lắng nhẹ nhàng (không gây giật mình)
    warn() {
      if (!canPlay('warn', 160)) return;
      playTone(349.23, 0.12, { type: 'triangle', gain: 0.075, delay: 0, slideTo: 310, filterFreq: 1400 });
      playTone(277.18, 0.19, { type: 'triangle', gain: 0.075, delay: 0.1, slideTo: 246.94, filterFreq: 1200 });
    },

    // Leng keng nhận xu
    coins(amount = 1) {
      if (!canPlay('coins', 200)) return;
      const big = amount >= 8;
      playTone(1318.5, 0.14, { type: 'sine', gain: 0.062, delay: 0 });
      playTone(1760, 0.22, { type: 'sine', gain: 0.065, delay: 0.065 });
      if (big) playTone(2093, 0.32, { type: 'sine', gain: 0.06, delay: 0.13 });
    },

    // Tiếng làm việc (chặt cây, đào mỏ, múc nước, hái quả, xây dựng)
    work(kind, intensity = 1) {
      const vol = Math.max(0.18, Math.min(1, intensity));
      if (!canPlay(`work_${kind}`, 950)) return;
      if (kind === 'wood') {
        playTone(168, 0.085, { type: 'triangle', gain: 0.055 * vol, slideTo: 86, filterFreq: 680 });
        playNoise(0.06, { gain: 0.042 * vol, filterFreq: 760, q: 1.5 });
      } else if (kind === 'coal') {
        playTone(980, 0.07, { type: 'triangle', gain: 0.042 * vol, slideTo: 1240 });
        playNoise(0.05, { gain: 0.036 * vol, filterFreq: 1850, q: 2.2 });
      } else if (kind === 'water' || kind === 'marsh') {
        playTone(380, 0.11, { type: 'sine', gain: 0.042 * vol, slideTo: 650 });
        playNoise(0.09, { gain: 0.025 * vol, filterFreq: 1100, q: 1.4, delay: 0.03 });
      } else if (kind === 'food' || kind === 'herbs') {
        playNoise(0.075, { gain: 0.03 * vol, filterFreq: 1900, q: 1.6 });
        playTone(540, 0.08, { type: 'sine', gain: 0.03 * vol, slideTo: 680, delay: 0.02 });
      } else if (kind === 'build') {
        playTone(210, 0.07, { type: 'square', gain: 0.032 * vol, slideTo: 130, filterFreq: 720 });
        playTone(225, 0.07, { type: 'square', gain: 0.028 * vol, delay: 0.16, slideTo: 140, filterFreq: 720 });
      }
    },

    // Xây / nâng nhà, vườn, bếp, chế tạo
    build() {
      if (!canPlay('build_done', 450)) return;
      playTone(N.C4, 0.14, { type: 'triangle', gain: 0.075, delay: 0, filterFreq: 1800 });
      playTone(N.E4, 0.16, { type: 'triangle', gain: 0.075, delay: 0.09, filterFreq: 2000 });
      playTone(N.G4, 0.2, { type: 'triangle', gain: 0.08, delay: 0.18, filterFreq: 2200 });
      playTone(N.C5, 0.34, { type: 'sine', gain: 0.085, delay: 0.27 });
    },

    // Thăng bậc nghề / chuyển sinh
    rankUp() {
      if (!canPlay('rank_up', 900)) return;
      [N.C5, N.E5, N.G5, N.C6].forEach((f, idx) => {
        playTone(f, idx === 3 ? 0.52 : 0.18, { type: idx === 3 ? 'sine' : 'triangle', gain: 0.085, delay: idx * 0.1, filterFreq: 2800 });
      });
    },

    // Nhặt cổ vật
    relic() {
      if (!canPlay('relic', 500)) return;
      playTone(N.E5, 0.18, { type: 'sine', gain: 0.07, delay: 0 });
      playTone(N.B5, 0.24, { type: 'sine', gain: 0.07, delay: 0.08 });
      playTone(1318.5, 0.38, { type: 'sine', gain: 0.06, delay: 0.16 });
    },

    // Khỏi bệnh / được cứu
    cure() {
      if (!canPlay('cure', 600)) return;
      playTone(N.G4, 0.18, { type: 'sine', gain: 0.065, delay: 0 });
      playTone(N.B4, 0.2, { type: 'sine', gain: 0.065, delay: 0.09 });
      playTone(N.D5, 0.32, { type: 'sine', gain: 0.07, delay: 0.18 });
    },

    // Cảnh báo nhẹ (sói, bão, bệnh, mất mạng)
    alert(kind = 'storm') {
      if (!canPlay(`alert_${kind}`, 2800)) return;
      if (kind === 'wolf') {
        playTone(215, 0.42, { type: 'sawtooth', gain: 0.036, slideTo: 145, attack: 0.06, filterFreq: 540 });
      } else if (kind === 'storm') {
        playNoise(0.85, { gain: 0.065, filterFreq: 190, filterType: 'lowpass', q: 0.8 });
      } else if (kind === 'sick') {
        playTone(392, 0.16, { type: 'sine', gain: 0.055, slideTo: 311 });
        playTone(293.66, 0.24, { type: 'sine', gain: 0.05, delay: 0.14 });
      } else if (kind === 'death') {
        playTone(293.66, 0.3, { type: 'sine', gain: 0.06, delay: 0 });
        playTone(220, 0.55, { type: 'sine', gain: 0.055, delay: 0.22 });
      }
    },
  };
}
