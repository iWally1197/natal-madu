/* Análise da voz com Web Audio API.
   Nada é gravado: cada quadro de áudio é analisado e descartado.

   Para diferenciar canto de fala, mede:
   - quadros vozeados (com altura/pitch definida);
   - notas sustentadas (trechos em que a altura fica estável por um tempo);
   - movimento melódico (diferença entre as notas sustentadas, em semitons);
   - sílabas (picos de energia), usado quando não há reconhecimento de fala. */

const MIN_F = 75, MAX_F = 1100;

/* Detector de altura (YIN simplificado). Retorna { freq, clarity }. */
export function detectPitch(buf, sampleRate) {
  const n = buf.length, half = n >> 1;
  const minLag = Math.floor(sampleRate / MAX_F), maxLag = Math.min(half, Math.ceil(sampleRate / MIN_F));
  const d = new Float32Array(maxLag + 1);
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < half; i++) { const x = buf[i] - buf[i + lag]; sum += x * x; }
    d[lag] = sum;
  }
  // diferença normalizada acumulada
  let run = 0;
  const cmnd = new Float32Array(maxLag + 1).fill(1);
  for (let lag = 1; lag <= maxLag; lag++) {
    run += d[lag];
    cmnd[lag] = run ? (d[lag] * lag) / run : 1;
  }
  let lag = -1;
  for (let t = minLag; t <= maxLag; t++) {
    if (cmnd[t] < 0.35) {
      while (t + 1 <= maxLag && cmnd[t + 1] < cmnd[t]) t++;
      lag = t; break;
    }
  }
  if (lag < 0) return { freq: 0, clarity: 0 };
  // interpolação parabólica
  const a = cmnd[lag - 1] ?? cmnd[lag], b = cmnd[lag], c = cmnd[lag + 1] ?? cmnd[lag];
  const den = a + c - 2 * b;
  const shift = den ? (a - c) / (2 * den) : 0;
  return { freq: sampleRate / (lag + shift), clarity: 1 - b };
}

const semitone = (f) => 12 * Math.log2(f / 440);

/* Acumula estatísticas de canto a partir de quadros de áudio. */
export class SingingStats {
  constructor() { this.reset(); this.noiseFloor = 0.006; }

  reset() {
    this.voicedMs = 0; this.sustainedMs = 0; this.totalMs = 0;
    this.notes = []; this.run = null;
    this.syllables = 0; this.prevEnv = 0; this.envRising = false;
    this.lastVoicedAt = -1; this.firstVoicedAt = -1; this.contour = []; this.lastContourAt = -1e9; this.phraseMs = 0; this.phraseChecked = null;
  }

  /* Processa um quadro. `t` é o tempo atual em ms. Retorna o nível (0–1) e a nota. */
  push(buf, sampleRate, dtMs, t) {
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    this.totalMs += dtMs;
    const level = Math.min(1, rms / 0.12);
    // ruído de fundo: acompanha o mínimo (desce rápido, sobe devagar), assim
    // começar a cantar logo de cara não faz a voz virar "ruído de fundo"
    this.noiseFloor = rms < this.noiseFloor ? this.noiseFloor * 0.7 + rms * 0.3 : this.noiseFloor * 1.0008;
    this.noiseFloor = Math.min(0.015, Math.max(0.0005, this.noiseFloor));
    const loud = rms > Math.max(0.008, this.noiseFloor * 2.6);

    // sílabas: picos no envelope de energia
    const env = this.prevEnv * 0.6 + rms * 0.4;
    if (env > this.prevEnv * 1.25 && loud) this.envRising = true;
    else if (this.envRising && env < this.prevEnv * 0.92) { this.syllables++; this.envRising = false; }
    this.prevEnv = env;

    let freq = 0;
    if (loud) {
      const p = detectPitch(buf, sampleRate);
      if (p.freq > MIN_F && p.freq < MAX_F && p.clarity > 0.6) freq = p.freq;
    }

    if (freq) {
      this.voicedMs += dtMs;
      if (this.firstVoicedAt < 0) this.firstVoicedAt = t;
      this.lastVoicedAt = t; this.phraseMs += dtMs;
      const st = semitone(freq);
      if (t - this.lastContourAt >= 30 && this.contour.length < 600) { this.contour.push(st); this.lastContourAt = t; }
      if (this.run && Math.abs(st - this.run.mean) < 1.0) {
        this.run.ms += dtMs; this.run.n++;
        this.run.mean += (st - this.run.mean) / this.run.n;
      } else {
        this.closeRun();
        this.run = { mean: st, ms: dtMs, n: 1 };
      }
    } else {
      this.closeRun();
    }
    return { level, freq, loud };
  }

  closeRun() {
    if (this.run && this.run.ms >= 130) {
      this.sustainedMs += this.run.ms;
      this.notes.push(this.run.mean);
    }
    this.run = null;
  }

  /* Calibra o ruído ambiente com os primeiros quadros (sem cantar). */
  calibrate(buf) {
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    this.noiseFloor = Math.min(0.015, Math.min(this.noiseFloor, rms) * 0.5 + this.noiseFloor * 0.5);
  }

  /* Resumo para decidir se houve canto. */
  summary() {
    const live = this.run && this.run.ms >= 130 ? [...this.notes, this.run.mean] : this.notes;
    const sustained = this.sustainedMs + (this.run && this.run.ms >= 130 ? this.run.ms : 0);
    let moves = 0;
    for (let i = 1; i < live.length; i++) if (Math.abs(live[i] - live[i - 1]) >= 0.8) moves++;
    const range = live.length ? Math.max(...live) - Math.min(...live) : 0;
    return { voicedMs: this.voicedMs, sustainedMs: sustained, notes: live.length, moves, range, syllables: Math.max(this.syllables, live.length) };
  }
}

/* Critérios. `rigor` vai de 0.5 (bem tolerante) a 1.5 (rigoroso). */
export function looksSung(s, rigor = 1) {
  return s.voicedMs >= 400 * rigor
    && s.sustainedMs >= 260 * rigor
    && s.sustainedMs / Math.max(1, s.voicedMs) >= 0.18 * rigor
    && s.notes >= 2
    && (s.moves >= 1 || s.range >= 0.8);
}

/* Sem reconhecimento de fala: exige uma frase cantada inteira,
   com duração e quantidade de sílabas compatíveis com a linha. */
export function looksLikeSungLine(s, expectedSyllables, rigor = 1) {
  return looksSung(s, rigor * 1.15)
    && s.voicedMs >= 800 * rigor
    && s.syllables >= Math.max(3, expectedSyllables - 3)
    && s.syllables <= expectedSyllables + 8;
}

/* Sem reconhecimento de fala (alternativa): aceita uma frase de voz, cantada
   ou falada, com duração e quantidade de sílabas compatíveis com a linha.
   Ruídos curtos, uma palavra solta ou metade da frase não bastam. */
export function looksLikeVoiceLine(s, expectedSyllables, spanMs) {
  return s.voicedMs >= 450
    && spanMs >= 700
    && s.syllables >= Math.max(3, expectedSyllables - 2)
    && s.syllables <= expectedSyllables + 7;
}
