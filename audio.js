// ============================================================
// audio.js - Web Audio API 8-bit チップチューン効果音ジェネレーター
// 外部音声ファイル不要・ミュート・音量設定対応
// ============================================================
window.SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let volume = 0.25;
  let lastCoinAt = 0;
  let lastHitAt = 0;

  function ensureCtx() {
    if (!enabled) return null;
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
    const c = ensureCtx();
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

  return {
    setEnabled(val) { enabled = !!val; },
    isEnabled() { return enabled; },
    setVolume(val) { volume = Math.max(0, Math.min(1, val)); },
    getVolume() { return volume; },
    unlock() { ensureCtx(); },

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
      // 優しいが達成感のあるファンファーレ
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
