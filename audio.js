// ============================================================
// audio.js - Web Audio API 8-bit チップチューン効果音 + 集中用環境音ミキサー
// 外部音声ファイル不要・ミュート・音量設定・環境音4ch対応
// ============================================================
window.SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let volume = 0.25;
  let lastCoinAt = 0;
  let lastHitAt = 0;

  // 環境音ミキサー状態
  let ambActive = false;
  let ambConfig = { enabled: true, noise: 0, rain: 0, fire: 0, bgm: 0 };
  let ambNodes = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let fireTimer = null;

  function ensureCtx(force = false) {
    if (!force && !enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'square', gainScale = 1, slideTo = null, delay = 0) {
    const c = ensureCtx(false);
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    }
    const peak = Math.max(0.001, volume * gainScale);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // ===== 環境音ノード生成 =====
  function createNoiseBuffer(c, seconds = 2, pink = false) {
    const len = c.sampleRate * seconds;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
    }
    return buf;
  }

  function ensureAmbientNodes() {
    if (ambNodes) return ambNodes;
    const c = ensureCtx(true);
    if (!c) return null;

    // 1. ホワイトノイズ（耳に優しいローパス）
    const whiteSrc = c.createBufferSource();
    whiteSrc.buffer = createNoiseBuffer(c, 2, false);
    whiteSrc.loop = true;
    const whiteFilter = c.createBiquadFilter();
    whiteFilter.type = 'lowpass';
    whiteFilter.frequency.value = 1800;
    const whiteGain = c.createGain();
    whiteGain.gain.value = 0;
    whiteSrc.connect(whiteFilter);
    whiteFilter.connect(whiteGain);
    whiteGain.connect(c.destination);
    whiteSrc.start();

    // 2. 雨音（ピンクノイズ + バンドパス）
    const rainSrc = c.createBufferSource();
    rainSrc.buffer = createNoiseBuffer(c, 3, true);
    rainSrc.loop = true;
    const rainFilter = c.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 950;
    rainFilter.Q.value = 0.55;
    const rainGain = c.createGain();
    rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(c.destination);
    rainSrc.start();

    // 3. 焚き火（低域のゴーッという音 + パチパチは別タイマー）
    const fireSrc = c.createBufferSource();
    fireSrc.buffer = createNoiseBuffer(c, 3, true);
    fireSrc.loop = true;
    const fireFilter = c.createBiquadFilter();
    fireFilter.type = 'lowpass';
    fireFilter.frequency.value = 280;
    const fireGain = c.createGain();
    fireGain.gain.value = 0;
    fireSrc.connect(fireFilter);
    fireFilter.connect(fireGain);
    fireGain.connect(c.destination);
    fireSrc.start();

    ambNodes = { whiteGain, rainGain, fireGain };
    return ambNodes;
  }

  function applyAmbientLevels() {
    const play = ambActive && ambConfig.enabled;
    const hasAny = (ambConfig.noise > 0 || ambConfig.rain > 0 || ambConfig.fire > 0 || ambConfig.bgm > 0);
    if (!play || !hasAny) {
      if (ambNodes && ctx) {
        const now = ctx.currentTime;
        ambNodes.whiteGain.gain.setTargetAtTime(0, now, 0.08);
        ambNodes.rainGain.gain.setTargetAtTime(0, now, 0.08);
        ambNodes.fireGain.gain.setTargetAtTime(0, now, 0.08);
      }
      stopBgmLoop();
      stopFireCrackle();
      return;
    }

    const c = ensureCtx(true);
    const nodes = ensureAmbientNodes();
    if (!c || !nodes) return;
    const now = c.currentTime;
    nodes.whiteGain.gain.setTargetAtTime((ambConfig.noise || 0) * 0.14, now, 0.12);
    nodes.rainGain.gain.setTargetAtTime((ambConfig.rain || 0) * 0.35, now, 0.12);
    nodes.fireGain.gain.setTargetAtTime((ambConfig.fire || 0) * 0.42, now, 0.12);

    if (ambConfig.fire > 0) startFireCrackle();
    else stopFireCrackle();

    if (ambConfig.bgm > 0) startBgmLoop();
    else stopBgmLoop();
  }

  function startFireCrackle() {
    if (fireTimer) return;
    fireTimer = setInterval(() => {
      if (!ambActive || !ambConfig.enabled || ambConfig.fire <= 0 || !ctx || ctx.state !== 'running') return;
      if (Math.random() > 0.52) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400 + Math.random() * 1900, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.025);
      const peak = Math.max(0.001, ambConfig.fire * 0.045 * (0.5 + Math.random() * 0.8));
      g.gain.setValueAtTime(peak, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.032);
    }, 210);
  }

  function stopFireCrackle() {
    if (fireTimer) {
      clearInterval(fireTimer);
      fireTimer = null;
    }
  }

  // 控えめなチップチューンBGM（穏やかなペンタトニック・アルペジオ）
  const BGM_NOTES = [
    261.63, 329.63, 392.00, 329.63, 293.66, 392.00, 440.00, 392.00,
    220.00, 261.63, 329.63, 261.63, 196.00, 261.63, 329.63, 293.66
  ];
  const BGM_BASS = [130.81, 146.83, 110.00, 98.00];

  function startBgmLoop() {
    if (bgmTimer) return;
    bgmTimer = setInterval(() => {
      if (!ambActive || !ambConfig.enabled || ambConfig.bgm <= 0 || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      const freq = BGM_NOTES[bgmStep % BGM_NOTES.length];
      const vol = ambConfig.bgm * 0.055;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);

      if (bgmStep % 4 === 0) {
        const bf = BGM_BASS[Math.floor(bgmStep / 4) % BGM_BASS.length];
        const bOsc = ctx.createOscillator();
        const bG = ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(bf, t);
        bG.gain.setValueAtTime(0.0001, t);
        bG.gain.linearRampToValueAtTime(vol * 0.75, t + 0.03);
        bG.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
        bOsc.connect(bG);
        bG.connect(ctx.destination);
        bOsc.start(t);
        bOsc.stop(t + 0.88);
      }

      bgmStep = (bgmStep + 1) % 64;
    }, 390);
  }

  function stopBgmLoop() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  return {
    setEnabled(val) { enabled = !!val; },
    isEnabled() { return enabled; },
    setVolume(val) { volume = Math.max(0, Math.min(1, val)); },
    getVolume() { return volume; },
    unlock() { ensureCtx(true); },

    // 環境音ミキサーAPI
    setAmbientConfig(cfg) {
      if (!cfg || typeof cfg !== 'object') return;
      ambConfig = {
        enabled: cfg.enabled !== undefined ? Boolean(cfg.enabled) : true,
        noise: Math.max(0, Math.min(1, Number(cfg.noise) || 0)),
        rain: Math.max(0, Math.min(1, Number(cfg.rain) || 0)),
        fire: Math.max(0, Math.min(1, Number(cfg.fire) || 0)),
        bgm: Math.max(0, Math.min(1, Number(cfg.bgm) || 0))
      };
      applyAmbientLevels();
    },
    setAmbientActive(val) {
      const next = Boolean(val);
      if (ambActive === next) return;
      ambActive = next;
      applyAmbientLevels();
    },

    click() {
      tone(520, 0.045, 'square', 0.25, 680);
    },
    hit() {
      const now = performance.now();
      if (now - lastHitAt < 95) return;
      lastHitAt = now;
      tone(220, 0.055, 'triangle', 0.35, 95);
    },
    crit() {
      const now = performance.now();
      if (now - lastHitAt < 90) return;
      lastHitAt = now;
      tone(580, 0.07, 'square', 0.35, 980);
      tone(320, 0.09, 'sawtooth', 0.22, 120, 0.02);
    },
    coin() {
      const now = performance.now();
      if (now - lastCoinAt < 110) return;
      lastCoinAt = now;
      tone(988, 0.05, 'square', 0.22);
      tone(1319, 0.09, 'square', 0.22, null, 0.045);
    },
    upgrade() {
      tone(440, 0.06, 'square', 0.32);
      tone(660, 0.08, 'square', 0.32, null, 0.045);
    },
    levelUp() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(f, 0.11, 'square', 0.35, null, i * 0.065));
    },
    bossWarn() {
      tone(196, 0.22, 'sawtooth', 0.4, 146);
      tone(196, 0.22, 'sawtooth', 0.4, 146, 0.26);
    },
    clear() {
      const melody = [523, 659, 784, 659, 784, 1047];
      const times  = [0, 0.09, 0.18, 0.27, 0.35, 0.44];
      const durs   = [0.09, 0.09, 0.09, 0.08, 0.09, 0.38];
      melody.forEach((f, i) => tone(f, durs[i], 'square', 0.38, null, times[i]));
    },
    defeat() {
      tone(330, 0.15, 'triangle', 0.35, 220);
      tone(247, 0.25, 'triangle', 0.35, 130, 0.16);
    },
    timerStart() {
      tone(440, 0.08, 'triangle', 0.35);
      tone(587, 0.12, 'triangle', 0.35, null, 0.08);
    },
    timerComplete() {
      const notes = [523, 659, 784, 1047, 1319];
      notes.forEach((f, i) => tone(f, i === 4 ? 0.48 : 0.12, 'triangle', 0.55, null, i * 0.09));
      tone(523, 0.55, 'square', 0.16, null, 0.36);
    },
    gachaOpen() {
      tone(392, 0.08, 'square', 0.3);
      tone(523, 0.08, 'square', 0.3, null, 0.07);
      tone(784, 0.18, 'triangle', 0.4, 1047, 0.14);
    },
    gachaRare() {
      const notes = [587, 740, 880, 1175, 1480];
      notes.forEach((f, i) => tone(f, 0.16, 'square', 0.34, null, i * 0.06));
    }
  };
})();
