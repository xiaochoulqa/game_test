/* 程序化氛围音效：无需外部音频文件 */
(function () {
  'use strict';

  class Sound {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.padTimer = null;
      this.chordIndex = 0;
    }
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      this.startAmbient();
    }
    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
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
    startAmbient() {
      // 柔和的黄昏氛围铺底，每 7 秒换一个和弦
      const chords = [
        [261.63, 329.63, 392.0, 493.88],
        [220.0, 261.63, 329.63, 440.0],
        [174.61, 220.0, 261.63, 349.23],
        [196.0, 246.94, 293.66, 392.0],
      ];
      const playChord = () => {
        if (!this.ctx || this.muted) return;
        const notes = chords[this.chordIndex % chords.length];
        this.chordIndex++;
        notes.forEach((f, i) => {
          this.tone(f, 6.8, { type: 'sine', vol: 0.022, attack: 1.4, delay: i * 0.12 });
          this.tone(f * 2, 5.0, { type: 'triangle', vol: 0.006, attack: 1.8, delay: i * 0.12 + 0.3 });
        });
      };
      playChord();
      this.padTimer = setInterval(playChord, 6800);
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
    // ===== 机关与界面音效 =====
    start() {
      [392.0, 523.25, 659.25, 783.99].forEach((f, i) =>
        this.tone(f, 0.3, { type: 'triangle', vol: 0.11, delay: i * 0.06 }));
      this.noise(0.12, 0.025, 3200);
    }
    pause() { this.tone(520, 0.14, { type: 'sine', to: 330, vol: 0.11 }); }
    resume() { this.tone(330, 0.16, { type: 'sine', to: 560, vol: 0.11 }); }
    boost() {
      this.tone(260, 0.34, { type: 'sawtooth', to: 1040, vol: 0.1, attack: 0.01 });
      this.tone(520, 0.3, { type: 'triangle', to: 1560, vol: 0.08, delay: 0.03 });
      this.noise(0.24, 0.06, 2400);
    }
    bouncer() {
      this.tone(170, 0.52, { type: 'sine', to: 780, vol: 0.24 });
      this.tone(340, 0.36, { type: 'triangle', to: 520, vol: 0.1, delay: 0.09 });
      this.noise(0.1, 0.05, 900);
    }
    windUp() {
      this.noise(0.5, 0.045, 1500);
      this.tone(280, 0.55, { type: 'sine', to: 920, vol: 0.09, attack: 0.16 });
      this.tone(420, 0.5, { type: 'triangle', to: 1260, vol: 0.04, attack: 0.2, delay: 0.06 });
    }
    windring() {
      [659.25, 880.0, 1174.66].forEach((f, i) => this.tone(f, 0.5, { type: 'sine', vol: 0.1, delay: i * 0.05 }));
      this.tone(240, 0.44, { type: 'sine', to: 980, vol: 0.15 });
      this.noise(0.42, 0.06, 2800);
    }
    spinnerHit() {
      this.tone(190, 0.2, { type: 'square', to: 92, vol: 0.09 });
      this.tone(760, 0.18, { type: 'triangle', to: 360, vol: 0.07, delay: 0.02 });
      this.noise(0.16, 0.08, 520);
    }
    crumble() {
      this.noise(0.36, 0.07, 260);
      this.tone(115, 0.32, { type: 'sawtooth', to: 58, vol: 0.1 });
      this.tone(560, 0.12, { type: 'square', to: 360, vol: 0.03, delay: 0.07 });
    }
  }
  window.gameSound = new Sound();
})();
