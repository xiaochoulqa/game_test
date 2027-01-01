/* 音效 + 自定义 BGM 循环播放 */
(function () {
  'use strict';

  class Sound {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.bgm = null;
      this.bgmUrl = 'assets/bgm.mp3';
      this.bgmState = 'idle'; // idle | loading | ready | error
      this.bgmListeners = [];
    }
    onBgmState(fn) {
      this.bgmListeners.push(fn);
      fn(this.bgmState);
    }
    emitBgmState(s) {
      this.bgmState = s;
      this.bgmListeners.forEach((fn) => fn(s));
    }
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
      } else {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : 0.55;
          this.master.connect(this.ctx.destination);
        }
      }
      this.startBgm();
    }
    startBgm() {
      if (!this.bgm) {
        const a = new Audio(this.bgmUrl);
        a.loop = true;
        a.volume = 0.5;
        a.muted = this.muted;
        a.preload = 'auto';
        this.bgm = a;
        this.emitBgmState('loading');
        a.addEventListener('canplay', () => { if (this.bgmState === 'loading') this.emitBgmState('ready'); });
        a.addEventListener('canplaythrough', () => { if (this.bgmState === 'loading') this.emitBgmState('ready'); });
        a.addEventListener('error', () => { this.emitBgmState('error'); });
      }
      this.bgm.muted = this.muted;
      if (this.bgm.paused) {
        const p = this.bgm.play();
        if (p && p.catch) p.catch(() => {});
      }
    }
    pauseBgm() { if (this.bgm) this.bgm.pause(); }
    resumeBgm() { if (this.bgm) this.startBgm(); }
    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
      if (this.bgm) this.bgm.muted = m;
    }
    tone(freq, dur, opts = {}) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + (opts.delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = opts.type || 'sine';
      osc.frequency.setValueAtTime(freq, t);
      if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
      const vol = opts.vol == null ? 0.16 : opts.vol;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + (opts.attack || 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
    noise(dur, vol, filterFreq) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq || 900;
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.value = vol;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
    }
    jump() { this.tone(300, 0.22, { type: 'sine', to: 620, vol: 0.2, attack: 0.01 }); this.tone(450, 0.14, { type: 'triangle', to: 780, vol: 0.06 }); }
    doubleJump() { this.tone(480, 0.24, { type: 'sine', to: 960, vol: 0.16 }); this.noise(0.12, 0.05, 1800); }
    land() { this.tone(150, 0.12, { type: 'sine', to: 70, vol: 0.16 }); this.noise(0.08, 0.04, 380); }
    spring() { this.tone(220, 0.5, { type: 'sine', to: 920, vol: 0.22 }); this.tone(330, 0.4, { type: 'triangle', to: 1200, vol: 0.08, delay: 0.05 }); }
    collect(combo) {
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
      const f = scale[Math.min(scale.length - 1, combo % scale.length)];
      this.tone(f, 0.34, { type: 'sine', vol: 0.17 });
      this.tone(f * 2, 0.22, { type: 'triangle', vol: 0.05, delay: 0.03 });
    }
    bloom() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        this.tone(f, 0.7, { type: 'sine', vol: 0.13, delay: i * 0.07, attack: 0.02 }));
      this.noise(0.25, 0.025, 2600);
    }
    checkpoint() {
      [392.0, 493.88, 587.33, 783.99].forEach((f, i) =>
        this.tone(f, 1.0, { type: 'triangle', vol: 0.09, delay: i * 0.09, attack: 0.03 }));
    }
    fall() { this.tone(420, 0.55, { type: 'sine', to: 110, vol: 0.14 }); this.noise(0.4, 0.04, 600); }
    win() {
      [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        this.tone(f, 1.8, { type: 'sine', vol: 0.13, delay: i * 0.11, attack: 0.04 }));
    }
    click() { this.tone(660, 0.09, { type: 'sine', to: 880, vol: 0.1 }); }
    // ===== 跑酷专属音效 =====
    start() {
      [440.0, 554.37, 659.25, 880.0].forEach((f, i) =>
        this.tone(f, 0.26, { type: 'triangle', vol: 0.11, delay: i * 0.055 }));
    }
    pause() { this.tone(520, 0.14, { type: 'sine', to: 330, vol: 0.11 }); }
    resume() { this.tone(330, 0.16, { type: 'sine', to: 560, vol: 0.11 }); }
    lane() {
      this.noise(0.1, 0.05, 1900);
      this.tone(520, 0.1, { type: 'sine', to: 780, vol: 0.08 });
    }
    crash() {
      this.noise(0.34, 0.14, 320);
      this.tone(150, 0.32, { type: 'sawtooth', to: 55, vol: 0.2 });
      this.tone(420, 0.18, { type: 'square', to: 120, vol: 0.06, delay: 0.02 });
    }
    speedUp(mile) {
      const base = 523.25 * Math.pow(1.122, Math.max(0, mile - 2) * 2);
      [1, 1.25, 1.5, 2].forEach((m, i) =>
        this.tone(base * m, 0.24, { type: 'triangle', vol: 0.1, delay: i * 0.055 }));
      this.noise(0.3, 0.05, 2600);
    }
    record() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0].forEach((f, i) =>
        this.tone(f, 1.2, { type: 'sine', vol: 0.13, delay: i * 0.09, attack: 0.03 }));
      this.noise(0.3, 0.03, 3600);
    }
    over() {
      [392.0, 329.63, 261.63, 196.0].forEach((f, i) =>
        this.tone(f, 0.5, { type: 'triangle', vol: 0.12, delay: i * 0.14, attack: 0.03 }));
    }
  }
  window.gameSound = new Sound();
})();
