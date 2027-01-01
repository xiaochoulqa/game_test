/* 星海守卫战 · 音效 + BGM 循环（BGM 复用 bgm.mp3，音效全部 WebAudio 合成） */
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
      this.bgmDuck = 1;
      this.lastShoot = 0;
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
    duckBgm(on) {
      this.bgmDuck = on ? 0.35 : 1;
      if (this.bgm) this.bgm.volume = 0.5 * this.bgmDuck;
    }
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
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (opts.attack || 0.012));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
    noise(dur, vol, filterFreq, type, delay) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type || 'bandpass';
      filter.frequency.value = filterFreq || 900;
      filter.Q.value = 0.8;
      const gain = this.ctx.createGain();
      gain.gain.value = vol;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t);
    }
    arp(notes, step, dur, opts = {}) {
      notes.forEach((f, i) => this.tone(f, dur, Object.assign({ type: 'triangle', vol: 0.1, delay: i * step }, opts)));
    }
    click() { this.tone(660, 0.09, { type: 'sine', to: 880, vol: 0.1 }); }
    select() { this.arp([523.25, 659.25, 783.99, 1046.5], 0.055, 0.28, { vol: 0.11 }); this.noise(0.14, 0.03, 3200); }
    start() { this.arp([392.0, 523.25, 659.25, 783.99, 1046.5], 0.06, 0.32, { vol: 0.12 }); this.noise(0.14, 0.03, 2800); }
    pause() { this.tone(520, 0.14, { type: 'sine', to: 330, vol: 0.11 }); }
    resume() { this.tone(330, 0.16, { type: 'sine', to: 560, vol: 0.11 }); }
    shoot() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastShoot < 0.07) return;
      this.lastShoot = now;
      this.tone(760, 0.09, { type: 'triangle', to: 420, vol: 0.055 });
    }
    hit() { this.tone(340, 0.06, { type: 'square', to: 210, vol: 0.045 }); this.noise(0.05, 0.03, 1800); }
    crit() { this.tone(980, 0.1, { type: 'triangle', to: 1560, vol: 0.08 }); this.noise(0.06, 0.03, 3600); }
    enemyDie() {
      this.tone(300, 0.16, { type: 'sine', to: 110, vol: 0.09 });
      this.noise(0.14, 0.055, 700);
    }
    bossHit() { this.tone(160, 0.1, { type: 'square', to: 100, vol: 0.05 }); this.noise(0.08, 0.04, 500); }
    xp() {
      const scale = [783.99, 880.0, 987.77, 1174.66, 1318.5];
      this.tone(scale[Math.floor(Math.random() * scale.length)], 0.14, { type: 'sine', vol: 0.06 });
    }
    heal() { this.arp([523.25, 659.25, 783.99, 1046.5], 0.06, 0.35, { type: 'sine', vol: 0.1 }); }
    pickupBomb() { this.arp([440, 554.37, 659.25], 0.04, 0.2, { type: 'square', vol: 0.06 }); }
    hurt() {
      this.tone(220, 0.26, { type: 'sawtooth', to: 85, vol: 0.16 });
      this.noise(0.2, 0.08, 480);
    }
    shieldBreak() { this.tone(880, 0.2, { type: 'triangle', to: 220, vol: 0.1 }); this.noise(0.16, 0.05, 2400); }
    dash() {
      this.noise(0.22, 0.09, 1500, 'highpass');
      this.tone(300, 0.2, { type: 'sine', to: 900, vol: 0.1 });
    }
    explode() {
      this.noise(0.5, 0.15, 200);
      this.tone(120, 0.46, { type: 'sine', to: 40, vol: 0.22 });
      this.tone(240, 0.24, { type: 'sawtooth', to: 50, vol: 0.07, delay: 0.02 });
    }
    thunder() {
      this.noise(0.22, 0.1, 2800, 'highpass');
      this.tone(1200, 0.16, { type: 'sawtooth', to: 180, vol: 0.07 });
    }
    meteor() {
      this.tone(900, 0.55, { type: 'sine', to: 130, vol: 0.09, attack: 0.05 });
      this.noise(0.4, 0.05, 600, 'lowpass', 0.25);
    }
    frost() { this.tone(1320, 0.16, { type: 'sine', to: 1760, vol: 0.05 }); this.noise(0.1, 0.025, 4200, 'highpass'); }
    waveStart() { this.arp([392.0, 493.88, 587.33], 0.07, 0.3, { type: 'sine', vol: 0.1 }); }
    waveClear() { this.arp([523.25, 659.25, 783.99, 1046.5], 0.065, 0.34, { vol: 0.11 }); }
    levelUp() {
      this.arp([523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0], 0.06, 0.5, { type: 'sine', vol: 0.11 });
      this.noise(0.3, 0.03, 3600, 'highpass');
    }
    bossWarn() {
      [0, 0.32, 0.64].forEach((d) => {
        this.tone(146.83, 0.26, { type: 'sawtooth', to: 110, vol: 0.14, delay: d });
        this.tone(220, 0.26, { type: 'square', to: 164.81, vol: 0.05, delay: d });
      });
      this.noise(0.6, 0.06, 300, 'lowpass');
    }
    bossRoar() {
      this.tone(98, 0.8, { type: 'sawtooth', to: 46, vol: 0.2, attack: 0.05 });
      this.tone(147, 0.7, { type: 'square', to: 62, vol: 0.08, attack: 0.05, delay: 0.04 });
      this.noise(0.8, 0.1, 260, 'lowpass');
    }
    victory() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0, 2093.0].forEach((f, i) =>
        this.tone(f, 1.3, { type: 'sine', vol: 0.12, delay: i * 0.1, attack: 0.03 }));
      this.noise(0.4, 0.03, 3800, 'highpass');
    }
    gameOver() {
      [392.0, 329.63, 261.63, 196.0, 146.83].forEach((f, i) =>
        this.tone(f, 0.55, { type: 'triangle', vol: 0.12, delay: i * 0.16, attack: 0.03 }));
    }
  }
  window.gameSound = new Sound();
})();
