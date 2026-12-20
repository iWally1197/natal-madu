/* Cena da Rapunzel: ela apresenta a melodia e Madu precisa cantar
   as quatro frases no microfone para liberar o buquê.

   Verificação em duas camadas:
   1. Reconhecimento de fala (quando o navegador tem) confere as palavras de cada frase.
   2. Análise de áudio (Web Audio API) confere se as palavras foram CANTADAS:
      notas sustentadas e movimento melódico, com tolerância de afinação.
   Enquanto a melodia de referência toca, o microfone não está escutando,
   então o som do próprio computador nunca conta como resposta.
   Nenhum áudio é gravado ou guardado. */

import { LINES, tokenize, findLine } from './lyrics-match.js';
import { SingingStats } from './voice-analyzer.js';
import { SongFingerprint } from './fingerprint.js';
import { referenceContours, melodyMatches } from './melody.js';
import { progress } from './progress.js';

const $ = (s, r = document) => r.querySelector(s);

const WORDS = [
  ['Brilha', 'linda', 'flor'],
  ['Teu', 'poder', 'venceu'],
  ['Traz', 'de', 'volta', 'já'],
  ['O', 'que', 'uma', 'vez', 'foi', 'meu']
];
const SYLLABLES = [5, 5, 5, 7];
const SR_ERRORS = {
  'no-speech': 'Ainda não ouvi nenhuma fala. Fale ou cante mais perto do microfone.',
  'audio-capture': 'O reconhecimento de voz não conseguiu usar o microfone.',
  'not-allowed': 'O navegador bloqueou o reconhecimento de voz. Permita o microfone para este site.',
  'service-not-allowed': 'Este navegador não permite o reconhecimento de voz aqui. Use o Chrome ou o Edge, ou o Safari com o Ditado do sistema ligado.',
  network: 'O reconhecimento de voz precisa de internet e não conseguiu se conectar.',
  'language-not-supported': 'O reconhecimento de voz deste navegador não aceita português.'
};
// acima disso, o som do microfone é a gravação original (testado: gravação ~24–36; voz e cantarolar ≤ 17)
const MUSIC_SCORE = 20;

/* Melodia guia de reserva ( em caixinha de música + voz suave).
   [nota, tempos, índice da palavra] */
const SONG = [
  [['C#5', 1, 0], ['D5', 1, 0], ['E5', 1.5, 1], ['C#5', 0.5, 1], ['A4', 3, 2]],
  [['B4', 1, 0], ['C#5', 1, 1], ['D5', 1.5, 1], ['B4', 0.5, 2], ['G#4', 3, 2]],
  [['A4', 1, 0], ['B4', 1, 1], ['C#5', 1.5, 2], ['E5', 0.5, 2], ['F#5', 3, 3]],
  [['E5', 0.5, 0], ['D5', 0.5, 1], ['C#5', 1, 2], ['B4', 1, 2], ['C#5', 1, 3], ['B4', 1, 4], ['A4', 4, 5]]
];
const BEAT = 0.46;

/* Onde cada palavra é cantada em assets/musica/encanto-da-cura.mp3 (segundos).
   Medido pela análise do áudio (início de cada nota). */
const SONG_TIMING = [
  { words: [0.5, 1.6, 2.8], end: 3.7 },              // Brilha linda flor
  { words: [4.9, 5.7, 6.8], end: 8.2 },              // Teu poder venceu
  { words: [9.2, 9.9, 10.2, 11.2], end: 12.1 },      // Traz de volta já
  { words: [12.6, 13.0, 13.3, 13.9, 14.2, 14.6], end: 16.0 } // O que uma vez foi meu
];
const NOTE_IDX = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
const hz = (n) => { const m = n.match(/^([A-G]#?)(\d)$/); return 440 * 2 ** ((NOTE_IDX[m[1]] + (m[2] - 4) * 12) / 12); };

const HAIR_SPARKS = [[31, 41], [38, 37], [46, 40], [29, 47], [27, 53], [26, 60], [28, 66], [30, 72], [31, 78], [33, 84], [34, 90], [36, 96], [24, 57], [32, 62]];

const MSG = {
  challenge: 'Para a magia acontecer, você precisa cantar comigo!',
  listen: 'Escute a Rapunzel cantar…',
  yourTurn: 'Agora é a sua vez! Cante, cantarole ou fale o trecho.',
  privacy: 'Vou usar o microfone só agora, para ouvir você. O site não grava nem guarda a sua voz.',
  calibrating: 'Preparando a magia… um instantinho em silêncio.',
  sing: 'Microfone ativo. Pode cantar, cantarolar ou falar! 🎶',
  byMelody: 'Reconheci a melodia! 🎶',
  music: 'Parece que a música original está tocando perto do microfone. Pause a música: quem precisa cantar ou falar é você 🌸',
  micShared: 'Microfone ativo pelo reconhecimento de voz. Pode cantar ou falar! 🎶',
  offline: 'Sem conexão com o reconhecimento de voz. Vou ouvir a melodia: cante ou cantarole cada linha e faça uma pausa.',
  deaf: 'Estou ouvindo a sua voz, mas ainda não entendi as palavras. Fale ou cante um pouco mais perto e bem claro 🌸',
  fallbackMiss: 'Essa ainda não lembrou a melodia da frase. Tente de novo só ela, cantando 🌸',
  pause: 'Não tem problema! A magia é paciente. Vamos tentar de novo? Continue de onde parou 🌸',
  encourage: ['Isso! Continue…', 'Que voz linda! Mais uma…', 'Quase lá…', ''],
  noMic: 'Este navegador não permite usar o microfone aqui. Abra o site no Chrome, Edge ou Safari atualizado (endereço começando com https://) para cantar com a Rapunzel.',
  denied: 'O microfone foi bloqueado. Toque no cadeado ao lado do endereço do site, permita o microfone e tente de novo.',
  micSwitched: 'Ajustei o microfone para ouvir a sua voz. Pode cantar! 🎶',
  micDead: 'O microfone não está mandando som. Confira se o site tem permissão para o microfone, se outro app (chamada, gravador) não está usando ele e tente de novo.',
  micQuiet: 'Estou te ouvindo bem baixinho. Chegue mais perto do microfone e cante um pouco mais alto 🎤',
  fallback: 'Seu navegador não reconhece palavras, então vou ouvir a melodia: cante ou cantarole a linha destacada e faça uma pausa. Para poder falar, use o Chrome ou o Edge.'
};

export class RapunzelScene {
  constructor({ rigor = 1, song = null } = {}) {
    this.rigor = rigor;
    this.songUrl = song;
    this.el = $('#rapunzel');
    this.build();
    this.particles = new GoldParticles($('.rz-particles', this.el));
    this.active = false;
  }

  /* ---------- Montagem ---------- */
  build() {
    const lyrics = $('.rz-lyrics', this.el);
    lyrics.innerHTML = '';
    WORDS.forEach((ws, i) => {
      const p = document.createElement('p');
      p.className = 'rz-line'; p.dataset.i = i;
      ws.forEach((w) => { const s = document.createElement('span'); s.textContent = w; p.appendChild(s); p.append(' '); });
      lyrics.appendChild(p);
    });
    const sparks = $('.rz-hair-sparks', this.el);
    sparks.innerHTML = '';
    HAIR_SPARKS.forEach(([x, y], i) => {
      const s = document.createElement('i');
      s.style.left = x + '%'; s.style.top = y + '%'; s.style.animationDelay = (i * 0.37 % 2.2) + 's';
      sparks.appendChild(s);
    });
    $('#rz-btn-sing', this.el).addEventListener('click', () => this.startListening());
    $('#rz-btn-replay', this.el).addEventListener('click', () => this.replayGuide());
    $('#rz-btn-retry', this.el).addEventListener('click', () => this.startListening());
  }

  /* ---------- Início ---------- */
  start({ onDone, onAudioStart, onAudioEnd }) {
    this.onDone = onDone; this.onAudioStart = onAudioStart; this.onAudioEnd = onAudioEnd;
    this.active = true;
    this.current = 0; this.confirmed = [false, false, false, false];
    this.finalTokens = []; this.tokens = []; this.cursor = 0; this.pending = null; this.forceFallback = false;
    this.state = 'intro';
    this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
    this.ctx.resume();
    this.loadSong(this.songUrl);
    this.onAudioStart?.();

    this.setGlow(0.15); this.setLevel(0); this.setProgress(0);
    this.el.querySelectorAll('.rz-line').forEach((l) => l.classList.remove('done', 'current', 'shown'));
    this.el.querySelectorAll('.rz-line span').forEach((s) => s.classList.remove('shown', 'lit'));
    this.setButtons([]);
    this.status('');
    $('.rz-speech', this.el).textContent = '';
    gsap.set(this.el, { autoAlpha: 0 });
    gsap.set(['.rz-ui', '.rz-figure'], { autoAlpha: 1 });
    gsap.set('.rz-magic', { autoAlpha: 0 });
    gsap.set('.rz-light', { opacity: 0 });
    gsap.set('.rz-figure', { scale: 1.08, y: 0, filter: 'brightness(.75) saturate(.9)' });
    gsap.set(['.rz-progress', '.rz-orb'], { autoAlpha: 0 });
    this.particles.start();

    gsap.timeline()
      .to(this.el, { autoAlpha: 1, duration: 2, ease: 'power2.inOut' })
      .to('.rz-figure', { scale: 1, filter: 'brightness(1) saturate(1)', duration: 4, ease: 'power2.out' }, 0)
      .add(() => this.say(MSG.challenge), 1.6)
      .add(() => this.setGlow(0.35), 2)
      .add(() => this.say(MSG.listen, true), 6.2)
      .add(() => this.playGuide().then(() => this.afterGuide()), 7.6);

    this.loop();
  }

  abort() {
    this.active = false;
    this.stopListening();
    this.stopGuide();
    this.particles.stop();
    cancelAnimationFrame(this.raf);
    gsap.killTweensOf(this.el);
    gsap.set(this.el, { autoAlpha: 0 });
  }

  /* ---------- Textos e interface ---------- */
  say(text, soft = false) {
    const el = $('.rz-speech', this.el);
    el.classList.toggle('soft', soft);
    gsap.killTweensOf(el);
    const obj = { n: 0 };
    el.textContent = '';
    gsap.to(obj, {
      n: text.length, duration: text.length * 0.035, ease: 'none',
      onUpdate: () => { el.textContent = text.slice(0, Math.round(obj.n)); }
    });
  }

  status(text, tone = '') {
    const el = $('.rz-status', this.el);
    if (el.textContent === text) return;
    el.className = 'rz-status ' + tone;
    gsap.fromTo(el, { autoAlpha: 0, y: 6 }, { autoAlpha: text ? 1 : 0, y: 0, duration: 0.6 });
    el.textContent = text;
  }

  setButtons(ids) {
    this.el.querySelectorAll('.rz-actions .btn').forEach((b) => {
      const on = ids.includes(b.id);
      b.hidden = !on;
      if (on) gsap.fromTo(b, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.8 });
    });
  }

  setGlow(v) { this.glowBase = v; }
  setLevel(v) { this.level = v; }

  setProgress(p) {
    this.progressPct = p;
    $('.rz-pct', this.el).textContent = Math.round(p * 100) + '%';
    this.el.querySelectorAll('.rz-seg').forEach((s, i) => s.classList.toggle('on', p >= (i + 1) / 4 - 0.001));
  }

  highlightCurrent() {
    this.el.querySelectorAll('.rz-line').forEach((l, i) => l.classList.toggle('current', i === this.current && this.state === 'listening'));
  }

  /* ---------- Loop visual: partículas, cabelo e nível da voz ---------- */
  loop() {
    let last = performance.now();
    const tick = (now) => {
      if (!this.active) return;
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min(now - last, 100); last = now;
      if (this.state === 'listening') this.tick(dt, now);
      else this.setLevel(this.level * 0.9);
      if (this.guide?.analyser) {
        // a magia reage à voz da Rapunzel enquanto ela canta
        this.guide.analyser.getFloatTimeDomainData(this.guide.buf);
        let sum = 0;
        for (const v of this.guide.buf) sum += v * v;
        const lv = Math.min(1, Math.sqrt(sum / this.guide.buf.length) / 0.22);
        this.guideLevel = Math.max(lv, (this.guideLevel || 0) * 0.9);
      }
      const lvl = this.level || 0;
      const glow = Math.min(1, this.glowBase + this.progressPct * 0.4 + lvl * 0.55 + (this.guideLevel || 0) * 0.3);
      this.el.style.setProperty('--glow', glow.toFixed(3));
      this.el.style.setProperty('--level', lvl.toFixed(3));
      this.el.style.setProperty('--mic', Math.min(1, Math.sqrt(lvl) * 1.1).toFixed(3));
      this.particles.energy = 0.2 + lvl * 1.6 + this.progressPct * 0.6 + (this.guideLevel || 0) * 0.5;
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(tick);
  }

  /* ---------- Melodia de referência ---------- */
  /* A Rapunzel canta "Encanto da Cura" (os quatro primeiros versos).
     Se o arquivo não carregar, toca a melodia guia sintetizada. */
  loadSong(url) {
    if (!url) return Promise.resolve(null);
    this.songPromise = this.songPromise || fetch(url)
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then((b) => new Promise((res, rej) => this.ctx.decodeAudioData(b, res, rej)))
      .catch(() => null);
    return this.songPromise;
  }

  async playGuide() {
    this.state = 'demo';
    this.stopListening();
    const buffer = await this.loadSong(this.songUrl);
    if (!this.active) return;
    return buffer ? this.playSongGuide(buffer) : this.playSynthGuide();
  }

  playSongGuide(buffer) {
    const ctx = this.ctx;
    const master = ctx.createGain(); master.gain.value = 0.9;
    const analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    const src = ctx.createBufferSource(); src.buffer = buffer;
    src.connect(master); master.connect(analyser); master.connect(ctx.destination);
    this.guide = { master, source: src, analyser, buf: new Float32Array(1024), timers: [] };
    const t0 = ctx.currentTime + 0.3;
    src.start(t0);
    const lines = this.el.querySelectorAll('.rz-line');
    SONG_TIMING.forEach(({ words, end }, li) => {
      const at = (sec) => Math.max(0, (t0 - ctx.currentTime + sec) * 1000);
      this.guide.timers.push(setTimeout(() => lines[li].classList.add('shown'), at(words[0] - 0.4)));
      words.forEach((w, wi) => {
        const span = lines[li].children[wi];
        const next = wi + 1 < words.length ? words[wi + 1] : end;
        this.guide.timers.push(setTimeout(() => span.classList.add('shown', 'lit'), at(w)));
        this.guide.timers.push(setTimeout(() => span.classList.remove('lit'), at(next + 0.15)));
      });
    });
    gsap.to('.rz-figure', { y: -6, scale: 1.01, duration: 1.4, yoyo: true, repeat: Math.ceil(buffer.duration / 1.4), ease: 'sine.inOut' });
    return new Promise((res) => {
      this.guide.done = res;
      this.guide.timers.push(setTimeout(() => { this.guideLevel = 0; this.stopGuide(true); res(); }, (t0 - ctx.currentTime + buffer.duration + 0.3) * 1000));
    });
  }

  playSynthGuide() {
    this.stopListening();
    const ctx = this.ctx;
    const master = ctx.createGain(); master.gain.value = 0.0001;
    master.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.4);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.32;
    const fb = ctx.createGain(); fb.gain.value = 0.28;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    master.connect(ctx.destination); master.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(ctx.destination);
    this.guide = { master, timers: [] };

    const t0 = ctx.currentTime + 0.5;
    let beat = 0;
    const lines = this.el.querySelectorAll('.rz-line');
    SONG.forEach((notes, li) => {
      const lineStart = beat;
      this.guide.timers.push(setTimeout(() => lines[li].classList.add('shown'), (lineStart * BEAT + 0.3) * 1000));
      notes.forEach(([n, dur, wi]) => {
        const when = t0 + beat * BEAT, len = dur * BEAT;
        this.voiceNote(master, hz(n), when, len);
        const span = lines[li].children[wi];
        this.guide.timers.push(setTimeout(() => {
          span.classList.add('shown', 'lit');
          this.guideLevel = 1;
          gsap.to(this, { guideLevel: 0.3, duration: len * 0.9 });
        }, (when - ctx.currentTime) * 1000));
        this.guide.timers.push(setTimeout(() => span.classList.remove('lit'), (when - ctx.currentTime + len + 0.2) * 1000));
        beat += dur;
      });
      beat += 1.2;
    });
    gsap.to('.rz-figure', { y: -6, scale: 1.01, duration: BEAT * 3, yoyo: true, repeat: Math.ceil(beat / 3), ease: 'sine.inOut' });
    const total = (t0 - ctx.currentTime + beat * BEAT + 0.6) * 1000;
    return new Promise((res) => {
      this.guide.done = res;
      this.guide.timers.push(setTimeout(() => { this.guideLevel = 0; this.stopGuide(true); res(); }, total));
    });
  }

  voiceNote(out, f, when, len) {
    const ctx = this.ctx;
    // voz suave: triângulo filtrado com vibrato
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.22, when + 0.09);
    g.gain.setValueAtTime(0.22, when + Math.max(0.1, len - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, when + len + 0.25);
    const f1 = ctx.createBiquadFilter(); f1.type = 'lowpass'; f1.frequency.value = 1500; f1.Q.value = 2;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
    const lfoG = ctx.createGain(); lfoG.gain.setValueAtTime(0, when); lfoG.gain.linearRampToValueAtTime(f * 0.006, when + 0.35);
    lfo.connect(lfoG); lfoG.connect(o.frequency);
    o.connect(f1); f1.connect(g); g.connect(out);
    o.start(when); lfo.start(when); o.stop(when + len + 0.3); lfo.stop(when + len + 0.3);
    // brilho de caixinha de música
    const b = ctx.createGain();
    b.gain.setValueAtTime(0.0001, when); b.gain.exponentialRampToValueAtTime(0.12, when + 0.005); b.gain.exponentialRampToValueAtTime(0.0001, when + 1.6);
    const ob = ctx.createOscillator(); ob.frequency.value = f * 2;
    ob.connect(b); b.connect(out); ob.start(when); ob.stop(when + 1.7);
  }

  stopGuide(natural = false) {
    if (!this.guide) return;
    this.guide.timers.forEach(clearTimeout);
    const m = this.guide.master;
    const src = this.guide.source;
    if (src) setTimeout(() => { try { src.stop(); } catch { /* já parou */ } }, natural ? 0 : 300);
    m.gain.cancelScheduledValues(this.ctx.currentTime);
    m.gain.setTargetAtTime(0.0001, this.ctx.currentTime, natural ? 0.4 : 0.08);
    setTimeout(() => m.disconnect(), 1500);
    if (!natural) this.guide.done?.();
    this.guide = null;
    gsap.killTweensOf('.rz-figure', 'y,scale');
    gsap.to('.rz-figure', { y: 0, scale: 1, duration: 0.8 });
    this.el.querySelectorAll('.rz-line span.lit').forEach((s) => s.classList.remove('lit'));
  }

  afterGuide() {
    if (!this.active) return;
    this.el.querySelectorAll('.rz-line, .rz-line span').forEach((s) => s.classList.add('shown'));
    this.state = 'ready';
    if (this.confirmed.some(Boolean)) {
      this.say('Continue de onde parou. Você consegue!');
      this.status(MSG.privacy);
      this.setButtons(['rz-btn-retry', 'rz-btn-replay']);
      return;
    }
    this.say(MSG.yourTurn);
    this.status(MSG.privacy);
    this.setButtons(['rz-btn-sing', 'rz-btn-replay']);
  }

  async replayGuide() {
    this.stopListening();
    this.setButtons([]);
    this.status('');
    this.say(MSG.listen, true);
    await this.playGuide();
    this.afterGuide();
  }

  /* ---------- Microfone e reconhecimento ----------
     Cantar ou falar valem. Cada uma das 4 frases precisa ser reconhecida
     (quase) inteira e em sequência, numa mesma sessão do microfone.
     Não contam: metade da frase, palavras soltas, conversa ao redor e a
     gravação original da música tocando perto do microfone. */
  async startListening() {
    this.setButtons([]);
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) {
      this.state = 'unsupported';
      this.status(MSG.noMic, 'warn');
      return;
    }
    this.ctx.resume(); // ainda dentro do toque no botão (Safari exige)
    this.status('Aguardando a permissão do microfone…');
    const song = this.loadSong(this.songUrl);
    if (!(await this.openMic())) return;
    const buffer = await song;
    if (buffer && !this.fp) {
      this.fp = new SongFingerprint(2048); this.fp.build(buffer);
      this.refContours = referenceContours(buffer, SONG_TIMING);
    }
    this.fp?.reset();
    this.seg = new SingingStats();
    this.pending = null; this.phraseWait = null; this.wordLog = []; this.lastResultAt = 0; this.musicAt = -1e9; this.deafWarned = false; this.quietWarned = false;
    this.calibrateUntil = performance.now() + 700;
    this.lastProgressAt = performance.now();
    this.state = 'listening';
    this.highlightCurrent();
    gsap.to(['.rz-progress', '.rz-orb'], { autoAlpha: 1, duration: 0.8 });
    this.el.classList.add('listening');
    this.say(this.current ? 'Continue de onde parou…' : 'Cante ou fale comigo!');
    this.status(MSG.calibrating);

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.mode = SR && !this.forceFallback ? 'speech' : 'audio';
    if (this.mode === 'speech') this.startRecognition(SR);
  }

  /* Abre o microfone e liga o analisador. Retorna false se não conseguiu. */
  async openMic() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
    } catch (e) {
      this.state = 'denied';
      this.status(e && e.name === 'NotAllowedError' ? MSG.denied : MSG.noMic, 'warn');
      this.setButtons(['rz-btn-retry']);
      return false;
    }
    if (!this.active) { this.stream.getTracks().forEach((t) => t.stop()); return false; }
    await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    // tira o ronco grave (ventilador, trânsito) antes da análise
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90;
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0;
    // Alguns navegadores só processam o áudio se a cadeia chegar à saída:
    // ligamos com volume zero, então nada sai nos alto-falantes.
    const mute = this.ctx.createGain(); mute.gain.value = 0;
    src.connect(hp); hp.connect(this.analyser); this.analyser.connect(mute); mute.connect(this.ctx.destination);
    this.buf = new Float32Array(this.analyser.fftSize);
    this.freq = new Float32Array(this.analyser.frequencyBinCount);
    this.audioOK = true;
    this.micOpenedAt = performance.now(); this.micPeak = 0; this.micLoudAt = 0;
    const track = this.stream.getAudioTracks()[0];
    if (track) track.onended = () => { if (this.state === 'listening') this.micProblem(); };
    return true;
  }

  /* O microfone não está entregando som à análise. No celular isso costuma
     acontecer quando o reconhecimento de fala usa o microfone para si:
     nesse caso o reconhecimento continua valendo sozinho. */
  micProblem() {
    if (this.mode === 'speech' && this.rec) {
      this.audioOK = false;
      if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
      this.analyser = null;
      this.el.classList.add('shared-mic');
      this.status(MSG.micShared);
      // reinicia o reconhecimento para ele pegar o microfone liberado
      try { this.rec.abort(); } catch { /* reinicia no onend */ }
      return;
    }
    this.stopListening();
    this.say('Não estou te ouvindo…');
    this.status(MSG.micDead, 'warn');
    this.setButtons(['rz-btn-retry']);
  }

  startRecognition(SR) {
    const rec = new SR();
    rec.lang = 'pt-BR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
    let finalsSeen = 0;
    // Cada vez que o reconhecimento reinicia, a lista de resultados recomeça do zero.
    rec.onstart = () => { finalsSeen = 0; };
    rec.onsoundstart = rec.onspeechstart = () => { this.srHearing = performance.now(); };
    rec.onresult = (ev) => {
      this.lastResultAt = performance.now();
      const latest = ev.results[ev.results.length - 1];
      this.wordLog = (this.wordLog || []).slice(-40);
      this.wordLog.push({ at: this.lastResultAt, n: tokenize(latest[0].transcript).length });
      this.srHearing = this.lastResultAt;
      const interim = [];
      for (let i = finalsSeen; i < ev.results.length; i++) {
        const r = ev.results[i];
        const toks = tokenize(r[0].transcript);
        if (r.isFinal) { this.finalTokens.push(...toks); finalsSeen = i + 1; } else interim.push(...toks);
      }
      // alternativas do último trecho ajudam quando o reconhecimento se confunde
      const lastRes = ev.results[ev.results.length - 1];
      const alts = [];
      for (let a = 1; a < lastRes.length; a++) alts.push(tokenize(lastRes[a].transcript));
      this.tokens = this.finalTokens.concat(interim);
      this.checkTranscript(this.tokens, alts);
      this.showHeard(lastRes[0].transcript, lastRes.isFinal);
    };
    rec.onerror = (e) => {
      const why = SR_ERRORS[e.error];
      if (why) this.showError(why);
      if (['not-allowed', 'service-not-allowed', 'network', 'audio-capture', 'language-not-supported'].includes(e.error)) {
        this.rec = null;
        if (!this.audioOK) { this.micProblem(); return; }
        // sem reconhecimento de palavras: segue com a alternativa frase a frase
        this.forceFallback = true;
        this.mode = 'audio';
        this.seg.reset();
        this.status(e.error === 'network' ? MSG.offline : MSG.fallback);
      }
    };
    rec.onend = () => {
      if (this.state === 'listening' && this.mode === 'speech' && this.rec === rec) {
        try { rec.start(); } catch { /* já reiniciando */ }
      }
    };
    this.rec = rec;
    try { rec.start(); } catch { this.rec = null; this.forceFallback = true; this.mode = 'audio'; this.status(MSG.fallback); }
  }

  stopListening() {
    if (this.rec) { const r = this.rec; this.rec = null; try { r.abort(); } catch { /* nada */ } }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    this.analyser = null;
    if (this.state === 'listening') this.state = 'paused';
    this.el?.classList.remove('listening', 'shared-mic');
    this.highlightCurrent();
  }

  /* Chamado a cada quadro enquanto escuta. */
  tick(dt, now) {
    if (this.analyser) this.analyse(dt, now);
    else if (this.srHearing) this.setLevel(Math.max(now - this.srHearing < 400 ? 0.5 : 0, this.level * 0.9));
    if (this.state !== 'listening') return;
    if (this.mode === 'speech') this.resolvePending(now);
    if (this.mode === 'speech' && this.audioOK && !this.deafWarned && this.seg.voicedMs > 2500 && now - (this.lastResultAt || this.micOpenedAt) > 9000) {
      this.deafWarned = true; this.status(MSG.deaf, 'warn');
    }
    if (now - this.lastProgressAt > 30000) {
      this.stopListening();
      this.say('Vamos tentar mais uma vez?');
      this.status(MSG.pause);
      this.setButtons(['rz-btn-retry', 'rz-btn-replay']);
    }
  }

  /* Análise de cada quadro de áudio (nada é guardado). */
  analyse(dt, now) {
    this.analyser.getFloatTimeDomainData(this.buf);
    if (now < this.calibrateUntil) {
      this.seg.calibrate(this.buf);
      let m = 0; for (const v of this.buf) m = Math.max(m, Math.abs(v));
      this.micPeak = Math.max(this.micPeak, m * 0.3);
      return;
    }
    if (this.calibrateUntil) {
      this.calibrateUntil = 0;
      this.status(this.mode === 'audio' ? MSG.fallback : MSG.sing);
    }
    const r = this.seg.push(this.buf, this.ctx.sampleRate, dt, now);
    this.setLevel(Math.max(r.level, this.level * 0.86));
    const rms = r.level * 0.12;
    this.micPeak = Math.max(this.micPeak, rms);
    if (rms > 0.02) this.micLoudAt = now;
    const since = now - this.micOpenedAt;
    if (since > 3500 && this.micPeak < 0.0004) { this.micProblem(); return; }
    if (since > 9000 && !this.micLoudAt && !this.quietWarned) { this.quietWarned = true; this.status(MSG.micQuiet, 'warn'); }

    // a gravação original tocando perto do microfone não vale
    if (this.fp) {
      this.analyser.getFloatFrequencyData(this.freq);
      this.fp.push(this.freq, now);
      if (this.fp.score() >= MUSIC_SCORE) {
        if (now - this.musicAt > 4000) this.status(MSG.music, 'warn');
        this.musicAt = now;
      }
    }

    this.checkVoicePhrase(now);
  }

  musicPlaying(now) { return now - this.musicAt < 5000; }

  checkTranscript(tokens, alts) {
    if (this.state !== 'listening') return;
    const from = Math.max(0, this.cursor - 1);
    let r = findLine(tokens, this.current, from);
    if (!r.ok) {
      for (const alt of alts) {
        if (findLine(alt, this.current, 0).ok) { r = { ok: true, end: tokens.length }; break; }
      }
    }
    if (!r.ok) return;
    if (!this.pending || this.pending.line !== this.current) this.pending = { line: this.current, at: performance.now() };
    this.pending.end = r.end;
    this.pending.tokens = tokens;
    this.resolvePending(performance.now());
  }

  /* As palavras da frase foram reconhecidas: confirma, a não ser que a
     gravação original esteja tocando perto do microfone. */
  resolvePending(now) {
    const p = this.pending;
    if (!p || this.state !== 'listening') return;
    if (this.audioOK && this.musicPlaying(now)) {
      this.pending = null; this.cursor = p.end;
      this.status(MSG.music, 'warn');
      return;
    }
    this.pending = null;
    this.cursor = p.end;
    this.confirmLine();
    if (this.state === 'listening') this.checkTranscript(p.tokens, []); // mais de uma frase no mesmo trecho
  }

  showHeard(raw, isFinal) {
    const el = $('.rz-heard', this.el);
    if (!el) return;
    el.classList.remove('err');
    if (!raw) { el.textContent = ''; return; }
    let text = 'O navegador ouviu: “' + raw.trim() + '”';
    if (isFinal && this.state === 'listening' && this.current < 4) text += ' · agora: “' + LINES[this.current] + '”';
    el.textContent = text;
  }

  showError(text) {
    const el = $('.rz-heard', this.el);
    if (!el) return;
    el.classList.add('err');
    el.textContent = text;
  }

  /* Caminho da melodia, para quem cantarola: cada frase de voz (termina numa
     pausa curta) é comparada com a melodia da frase esperada (DTW, em
     qualquer tom e velocidade). Só vale se:
     - for voz com notas sustentadas, como canto ou cantarolar (fala não);
     - o desenho da melodia lembrar o da frase;
     - o reconhecimento de fala NÃO tiver ouvido outras palavras nesse
       trecho: se ouviu palavras, quem decide é a letra, então falar
       qualquer coisa não conta. */
  checkVoicePhrase(now) {
    const s = this.seg;
    if (this.phraseWait && now >= this.phraseWait.at) {
      const p = this.phraseWait; this.phraseWait = null;
      this.judgeMelody(p);
    }
    if (s.lastVoicedAt < 0 || now - s.lastVoicedAt < 800) return;
    const p = { sum: s.summary(), contour: s.contour.slice(), from: s.firstVoicedAt, line: this.current };
    s.reset();
    if (p.sum.voicedMs < 250 || this.musicPlaying(now)) return; // ruído curto ou música original
    // espera o reconhecimento de fala entregar o que ouviu nesse trecho
    p.at = now + (this.mode === 'speech' ? 1500 : 0);
    if (this.mode === 'speech') this.phraseWait = p; else this.judgeMelody(p);
  }

  judgeMelody(p) {
    if (this.state !== 'listening' || p.line !== this.current) return;
    if (this.mode === 'speech') {
      const words = (this.wordLog || []).filter((w) => w.at >= p.from - 300).reduce((m, w) => Math.max(m, w.n), 0);
      if (words >= 2) return; // eram palavras: a letra já foi conferida pelo texto
    }
    if (melodyMatches(p.sum, p.contour, this.refContours?.[this.current])) {
      this.status(MSG.byMelody);
      this.confirmLine();
    } else if (this.mode === 'audio') {
      this.status(MSG.fallbackMiss, 'warn');
    }
  }

  confirmLine() {
    const i = this.current;
    this.confirmed[i] = true;
    this.current++;
    this.lastProgressAt = performance.now();
    this.seg.reset();
    const line = this.el.querySelectorAll('.rz-line')[i];
    line.classList.add('done');
    gsap.fromTo(line, { scale: 1.08 }, { scale: 1, duration: 1.2, ease: 'elastic.out(1, .5)' });
    this.setProgress(this.current / 4);
    this.particles.burst(60 + i * 30);
    this.status(MSG.encourage[i]);
    this.highlightCurrent();
    if (this.current >= 4) this.complete();
  }

  /* ---------- Desbloqueio ---------- */
  complete() {
    const ok = progress.unlock({ lines: this.confirmed.filter(Boolean).length, verified: true });
    if (!ok) return;
    this.state = 'done';
    this.stopListening();
    this.setButtons([]);
    this.say('');
    this.el.querySelector('.rz-lyrics').classList.add('all-gold');
    const tl = gsap.timeline();
    tl.to('.rz-light', { opacity: 0.9, duration: 1.4, ease: 'power2.inOut' }, 0)
      .add(() => this.setGlow(1), 0)
      .to('.rz-ui', { autoAlpha: 0, duration: 1 }, 0.3)
      .to('.rz-figure', { filter: 'brightness(1.25) saturate(1.1)', duration: 1.2 }, 0)
      .to('.rz-figure', { y: -26, scale: 1.04, duration: 0.45, yoyo: true, repeat: 3, ease: 'power1.inOut' }, 0.6)
      .to('.rz-figure', { rotation: 1.5, duration: 0.3, yoyo: true, repeat: 5, ease: 'sine.inOut' }, 0.6)
      .add(() => this.particles.fill(), 0.8)
      .fromTo('.rz-magic', { autoAlpha: 0, scale: 0.8, filter: 'blur(14px)' }, { autoAlpha: 1, scale: 1, filter: 'blur(0px)', duration: 2, ease: 'power2.out' }, 1.2)
      .to('.rz-light', { opacity: 0.55, duration: 2 }, 2.6)
      .to(this.el, { autoAlpha: 0, duration: 2.4, ease: 'power2.inOut' }, 5.6)
      .add(() => {
        this.active = false;
        this.particles.stop();
        cancelAnimationFrame(this.raf);
        this.onAudioEnd?.();
        this.onDone?.();
      }, 8);
  }
}

/* ---------- Partículas douradas (canvas 2D) ---------- */
class GoldParticles {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.list = []; this.energy = 0.3;
    addEventListener('resize', () => this.resize());
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.c.width = innerWidth * this.dpr; this.c.height = innerHeight * this.dpr;
  }
  spawn(x, y, burst = false) {
    const a = Math.random() * Math.PI * 2, sp = burst ? 0.6 + Math.random() * 3.2 : 0;
    this.list.push({
      x, y, vx: Math.cos(a) * sp + (Math.random() - 0.5) * 0.2, vy: Math.sin(a) * sp - 0.15 - Math.random() * 0.3,
      r: (burst ? 1 + Math.random() * 2.6 : 0.6 + Math.random() * 2) * this.dpr, life: 1, decay: burst ? 0.004 + Math.random() * 0.006 : 0.0015 + Math.random() * 0.003,
      tw: Math.random() * 6, hue: 38 + Math.random() * 14
    });
  }
  start() {
    this.resize(); this.list = []; this.running = true;
    for (let i = 0; i < 90; i++) this.spawn(Math.random() * this.c.width, Math.random() * this.c.height);
    let last = performance.now();
    const draw = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(draw);
      const k = Math.min((now - last) / 16.7, 3); last = now;
      const { g, c } = this;
      g.clearRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'lighter';
      const e = this.energy;
      if (this.list.length < 140 + e * 80 && Math.random() < 0.6 + e * 0.4) this.spawn(Math.random() * c.width, c.height + 10);
      for (let i = this.list.length - 1; i >= 0; i--) {
        const p = this.list[i];
        p.x += (p.vx + Math.sin(now / 900 + p.tw) * 0.25) * k * this.dpr;
        p.y += (p.vy - 0.25 - e * 0.9) * k * this.dpr;
        p.vx *= 0.985; p.vy *= 0.985;
        p.life -= p.decay * k;
        if (p.life <= 0 || p.y < -20) { this.list.splice(i, 1); continue; }
        const tw = 0.55 + 0.45 * Math.sin(now / 260 + p.tw * 3);
        const a = Math.min(1, p.life * 1.4) * tw * Math.min(1, 0.45 + e * 0.5);
        const r = p.r * (1 + e * 0.35);
        const grd = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4);
        grd.addColorStop(0, `hsla(${p.hue},100%,85%,${a})`);
        grd.addColorStop(0.3, `hsla(${p.hue},95%,65%,${a * 0.45})`);
        grd.addColorStop(1, `hsla(${p.hue},90%,55%,0)`);
        g.fillStyle = grd;
        g.beginPath(); g.arc(p.x, p.y, r * 4, 0, 6.283); g.fill();
      }
    };
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(draw);
  }
  burst(n) {
    const cx = this.c.width * (0.3 + Math.random() * 0.4), cy = this.c.height * 0.5;
    for (let i = 0; i < n; i++) this.spawn(cx, cy, true);
  }
  fill() {
    for (let i = 0; i < 520; i++) this.spawn(Math.random() * this.c.width, Math.random() * this.c.height, true);
    for (let i = 0; i < 160; i++) this.spawn(this.c.width / 2, this.c.height / 2, true);
  }
  stop() {
    this.running = false; cancelAnimationFrame(this.raf);
    this.g.clearRect(0, 0, this.c.width, this.c.height);
  }
}
