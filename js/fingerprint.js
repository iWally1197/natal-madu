/* Detecta se a gravação original de "Encanto da Cura" está tocando perto do
   microfone (de outro celular, caixa de som, TV...).

   Funciona como os apps que reconhecem músicas: guarda "impressões digitais"
   da gravação (pares de picos no espectro) e compara com o que o microfone
   ouve. Uma pessoa cantando ou falando não reproduz esses picos exatos;
   a gravação tocando, sim. Nada é gravado: só números do espectro de cada
   instante, descartados logo depois. */

const HOP_MS = 32;          // um quadro a cada 32 ms
const MIN_HZ = 250, MAX_HZ = 5000;
const PEAKS = 4;            // picos por quadro
const FAN = 3;              // pares por pico
const MAX_DT = 6;           // distância máxima entre os pares (quadros)
const QF = 1;               // agrupa bins vizinhos (tolerância de frequência)

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

function blackman(n) {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / n) + 0.08 * Math.cos(4 * Math.PI * i / n);
  return w;
}

/* Picos de um quadro do espectro (em dB). */
function framePeaks(db, lo, hi) {
  const vals = [];
  for (let i = lo; i <= hi; i++) vals.push(db[i]);
  vals.sort((a, b) => a - b);
  const floor = vals[vals.length >> 1] + 10;
  const cand = [];
  for (let i = lo + 2; i <= hi - 2; i++) {
    const v = db[i];
    if (v > floor && v >= db[i - 1] && v >= db[i + 1] && v >= db[i - 2] && v >= db[i + 2]) cand.push([v, i]);
  }
  cand.sort((a, b) => b[0] - a[0]);
  return cand.slice(0, PEAKS).map((c) => Math.round(c[1] / QF));
}

const hashOf = (f1, f2, dt) => (f1 * 4096 + f2) * 16 + dt;

export class SongFingerprint {
  constructor(fftSize = 2048) { this.fftSize = fftSize; this.ready = false; this.reset(); }

  reset() { this.recent = []; this.hits = []; this.lastFrame = -1; this.t0 = 0; }

  /* Monta as impressões digitais da gravação de referência. */
  build(buffer) {
    const sr = buffer.sampleRate, n = this.fftSize;
    const data = buffer.getChannelData(0);
    const hop = Math.round(sr * HOP_MS / 1000);
    this.lo = Math.floor(MIN_HZ * n / sr); this.hi = Math.ceil(MAX_HZ * n / sr);
    const win = blackman(n), re = new Float32Array(n), im = new Float32Array(n), db = new Float32Array(n / 2);
    const frames = [];
    for (let start = 0; start + n <= data.length; start += hop) {
      for (let i = 0; i < n; i++) { re[i] = data[start + i] * win[i]; im[i] = 0; }
      fft(re, im);
      for (let i = 0; i < n / 2; i++) db[i] = 10 * Math.log10(re[i] * re[i] + im[i] * im[i] + 1e-12);
      frames.push(framePeaks(db, this.lo, this.hi));
    }
    this.table = new Map();
    frames.forEach((peaks, t) => {
      for (let dt = 1; dt <= MAX_DT && t + dt < frames.length; dt++) {
        for (const f1 of peaks) for (const f2 of frames[t + dt].slice(0, FAN)) {
          const h = hashOf(f1, f2, dt);
          let list = this.table.get(h);
          if (!list) this.table.set(h, list = []);
          list.push(t);
        }
      }
    });
    // hashes muito comuns não ajudam a identificar a gravação
    for (const [h, list] of this.table) if (list.length > 6) this.table.delete(h);
    this.buckets = Math.max(1, frames.length / 2);
    this.ready = true;
  }

  /* Recebe o espectro atual do microfone (AnalyserNode, em dB). */
  push(db, now) {
    if (!this.ready) return;
    if (!this.t0) this.t0 = now;
    const frame = Math.round((now - this.t0) / HOP_MS);
    if (frame === this.lastFrame) return;
    this.lastFrame = frame;
    const peaks = framePeaks(db, this.lo, this.hi);
    for (const prev of this.recent) {
      const dt = frame - prev.frame;
      if (dt < 1 || dt > MAX_DT) continue;
      for (const f1 of prev.peaks) for (const f2 of peaks.slice(0, FAN)) {
        const list = this.table.get(hashOf(f1, f2, dt));
        if (list) for (const tr of list) this.hits.push({ at: now, off: Math.round((prev.frame - tr) / 2) });
      }
    }
    this.recent.push({ frame, peaks });
    while (this.recent.length && frame - this.recent[0].frame > MAX_DT) this.recent.shift();
    while (this.hits.length && now - this.hits[0].at > 5000) this.hits.shift();
  }

  /* Quanto os pares que batem com a gravação se concentram num mesmo
     alinhamento de tempo (últimos 5 s), comparado ao acaso: coincidências
     aleatórias ficam espalhadas por todos os alinhamentos. ~1–4 = acaso. */
  score() {
    const count = new Map();
    let best = 0;
    for (const h of this.hits) {
      const k = h.off;
      const c = (count.get(k) || 0) + 1;
      count.set(k, c);
      const near = c + (count.get(k - 1) || 0) + (count.get(k + 1) || 0);
      if (near > best) best = near;
    }
    if (this.hits.length < 150) return 0; // poucos pares: ainda não dá para concluir nada
    const expected = (this.hits.length * 3) / this.buckets;
    return best / (expected + 2);
  }
}
