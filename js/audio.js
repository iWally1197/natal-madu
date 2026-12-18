/* Música instrumental com ativação manual.
   Usa o arquivo definido em config.js; se ele não existir,
   toca "Noite Feliz" em timbre de caixinha de música (Web Audio). */

const N = { C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46 };
const MELODY = [
  'G4 3', 'A4 1', 'G4 2', 'E4 6', 'G4 3', 'A4 1', 'G4 2', 'E4 6', 'D5 4', 'D5 2', 'B4 6', 'C5 4', 'C5 2', 'G4 6',
  'A4 4', 'A4 2', 'C5 3', 'B4 1', 'A4 2', 'G4 3', 'A4 1', 'G4 2', 'E4 6',
  'A4 4', 'A4 2', 'C5 3', 'B4 1', 'A4 2', 'G4 3', 'A4 1', 'G4 2', 'E4 6',
  'D5 4', 'D5 2', 'F5 3', 'D5 1', 'B4 2', 'C5 6', 'E5 6', 'C5 3', 'G4 1', 'E4 2', 'G4 3', 'F4 1', 'D4 2', 'C4 12'
].map((s) => { const [n, d] = s.split(' '); return [N[n], +d]; });
const CHORDS = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split(' ');
const ROOT = { C: 130.81, G: 98, F: 87.31 };
const EIGHTH = 0.3;

export class Music {
  constructor(src) {
    this.src = src; this.on = false; this.mode = null;
  }

  async toggle() {
    this.on ? this.stop() : await this.start();
    return this.on;
  }

  async start() {
    this.on = true;
    if (this.mode !== 'synth') {
      try {
        if (!this.audio) { this.audio = new Audio(this.src); this.audio.loop = true; this.audio.volume = 0; }
        await this.audio.play();
        this.mode = 'file';
        gsap.to(this.audio, { volume: 0.6, duration: 2 });
        return;
      } catch (e) { this.mode = 'synth'; }
    }
    this.startSynth();
  }

  stop() {
    this.on = false;
    if (this.mode === 'file' && this.audio) gsap.to(this.audio, { volume: 0, duration: 0.8, onComplete: () => this.audio.pause() });
    if (this.mode === 'synth' && this.ctx) {
      clearInterval(this.timer);
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    }
  }

  startSynth() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      const delay = this.ctx.createDelay(); delay.delayTime.value = 0.36;
      const fb = this.ctx.createGain(); fb.gain.value = 0.32;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      this.master.connect(this.ctx.destination);
      this.master.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(this.ctx.destination);
    }
    this.ctx.resume();
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.setValueAtTime(0, this.ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(0.22, this.ctx.currentTime + 1.5);
    this.step = 0; this.next = this.ctx.currentTime + 0.2;
    this.events = [];
    let t = 0;
    MELODY.forEach(([f, d]) => { this.events.push({ t, f, kind: 'm' }); t += d; });
    CHORDS.forEach((c, bar) => { this.events.push({ t: bar * 6, f: ROOT[c], kind: 'b' }); this.events.push({ t: bar * 6 + 3, f: ROOT[c] * 1.5, kind: 'b' }); });
    this.events.sort((a, b) => a.t - b.t);
    this.length = t + 6;
    this.cycleStart = this.next; this.ei = 0;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 100);
  }

  schedule() {
    const ahead = this.ctx.currentTime + 0.4;
    while (true) {
      if (this.ei >= this.events.length) { this.ei = 0; this.cycleStart += this.length * EIGHTH; }
      const ev = this.events[this.ei], when = this.cycleStart + ev.t * EIGHTH;
      if (when > ahead) break;
      this.note(ev.f, when, ev.kind);
      this.ei++;
    }
  }

  note(f, t, kind) {
    const ctx = this.ctx, g = ctx.createGain();
    const peak = kind === 'm' ? 0.5 : 0.18, dur = kind === 'm' ? 2.2 : 2.8;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + (kind === 'm' ? 0.006 : 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    const parts = kind === 'm' ? [[1, 1], [2, 0.18], [3.01, 0.06]] : [[1, 1], [2, 0.1]];
    parts.forEach(([m, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * (kind === 'm' ? 2 : 1) * m; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + 0.05);
    });
  }
}
