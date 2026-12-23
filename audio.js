class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  init() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (e) {}
  }

  playTone(freq, duration = 0.12, type = 'sine', vol = 0.12, slide = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  pickup() { this.playTone(340, 0.09, 'triangle', 0.12, 160); }
  restock() { this.playTone(520, 0.1, 'sine', 0.1, 140); }
  cash() {
    this.playTone(784, 0.1, 'sine', 0.12);
    setTimeout(() => this.playTone(1046, 0.22, 'sine', 0.14), 70);
  }
  upgrade() {
    this.playTone(523, 0.1, 'triangle', 0.12);
    setTimeout(() => this.playTone(659, 0.1, 'triangle', 0.12), 80);
    setTimeout(() => this.playTone(784, 0.18, 'triangle', 0.14), 160);
  }
  door() { this.playTone(660, 0.14, 'sine', 0.06, -40); }
}

const sfx = new SoundFX();

class LofiMusic {
  constructor() {
    this.enabled = true;
    this.timer = null;
    this.step = 0;
    this.chords = [
      [261.63, 329.63, 392.00, 493.88],
      [220.00, 261.63, 329.63, 392.00],
      [174.61, 220.00, 261.63, 349.23],
      [196.00, 246.94, 293.66, 392.00]
    ];
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (!this.enabled || !sfx.ctx || !window.gameState?.started || window.gameState?.dayPaused) return;
      const chord = this.chords[Math.floor(this.step / 4) % this.chords.length];
      sfx.playTone(chord[this.step % chord.length], 0.85, 'sine', 0.025);
      this.step += 1;
    }, 550);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      sfx.init();
      this.start();
    }
    return this.enabled;
  }
}

const lofiMusic = new LofiMusic();
