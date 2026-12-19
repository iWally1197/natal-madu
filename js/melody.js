/* Comparação de melodias, tolerante de propósito.

   - Contorno melódico: a sequência de alturas (em semitons) de uma frase.
   - Tonalidade: os dois contornos são alinhados pela mediana, então cantar
     mais grave ou mais agudo (outra voz, outro tom) não importa.
   - Ritmo: DTW (Dynamic Time Warping) estica e encolhe o tempo, então cantar
     mais devagar, mais rápido ou com pausas não importa.
   - Afinação: cada diferença conta só até um teto e erros de oitava são
     perdoados, então notas aproximadas ainda combinam. */

import { detectPitch } from './voice-analyzer.js';

const HOP_MS = 32;
const st = (f) => 12 * Math.log2(f / 440);

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
}

/* Limpa um contorno: tira saltos de oitava e suaviza. */
export function cleanContour(raw) {
  if (raw.length < 3) return raw.slice();
  const m = median(raw);
  const folded = raw.map((v) => { let x = v; while (x - m > 7) x -= 12; while (m - x > 7) x += 12; return x; });
  const out = [];
  for (let i = 0; i < folded.length; i++) out.push(median(folded.slice(Math.max(0, i - 2), i + 3)));
  return out;
}

/* Reduz para no máximo `n` pontos (DTW mais leve e justo entre frases longas e curtas). */
function resample(c, n = 40) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(c[Math.min(c.length - 1, Math.floor(i * c.length / n))]);
  return out;
}
const BAND = 10; // quanto o DTW pode adiantar/atrasar dentro da frase (de 40 pontos)

/* Custo médio (em semitons) do melhor alinhamento entre dois contornos. */
export function melodyDistance(a, b) {
  if (a.length < 4 || b.length < 4) return Infinity;
  const ca = resample(cleanContour(a)), cb = resample(cleanContour(b));
  const ma = median(ca), mb = median(cb);
  const x = ca.map((v) => v - ma), y = cb.map((v) => v - mb);
  const n = x.length, m = y.length;
  const INF = 1e9;
  let prev = new Float64Array(m + 1).fill(INF), cur = new Float64Array(m + 1);
  prev[0] = 0;
  const lenPrev = new Float64Array(m + 1), lenCur = new Float64Array(m + 1);
  for (let i = 1; i <= n; i++) {
    cur.fill(INF); cur[0] = INF;
    for (let j = Math.max(1, i - BAND); j <= Math.min(m, i + BAND); j++) {
      let d = Math.abs(x[i - 1] - y[j - 1]);
      d = Math.min(d, Math.abs(d - 12));
      d = Math.min(d, 4); // teto: uma nota bem errada não estraga a frase toda
      let best = prev[j - 1], len = lenPrev[j - 1];
      if (prev[j] < best) { best = prev[j]; len = lenPrev[j]; }
      if (cur[j - 1] < best) { best = cur[j - 1]; len = lenCur[j - 1]; }
      cur[j] = best + d; lenCur[j] = len + 1;
    }
    [prev, cur] = [cur, prev];
    lenPrev.set(lenCur);
  }
  return prev[m] / Math.max(1, lenPrev[m]);
}

/* Quanto a voz "passeia" entre notas (semitons entre os 10% mais graves e
   os 10% mais agudos). Ruído e fala monótona quase não variam. */
export function contourRange(c) {
  const s = cleanContour(c).sort((p, q) => p - q);
  if (s.length < 4) return 0;
  return s[Math.floor(s.length * 0.9)] - s[Math.floor(s.length * 0.1)];
}

/* Extrai os contornos das quatro frases da gravação de referência. */
export function referenceContours(buffer, timing) {
  const data = buffer.getChannelData(0), sr = buffer.sampleRate;
  const n = 2048, hop = Math.round(sr * HOP_MS / 1000);
  return timing.map(({ words, end }) => {
    const out = [];
    for (let s = Math.floor((words[0] - 0.1) * sr); s + n < Math.min(data.length, end * sr); s += hop) {
      const p = detectPitch(data.subarray(s, s + n), sr);
      if (p.freq > 80 && p.freq < 1100 && p.clarity > 0.6) out.push(st(p.freq));
    }
    return out;
  });
}

/* A frase cantada ou cantarolada lembra a melodia da frase esperada?
   Exige só o mínimo para não confundir com ruído ou conversa: voz com
   notas sustentadas (canto/cantarolar) e um contorno parecido. */
export const MELODY_MAX_DISTANCE = 0.65;
export function melodyMatches(summary, contour, ref) {
  if (!ref || summary.voicedMs < 1000) return false;
  if (summary.sustainedMs < 1000 || summary.sustainedMs / summary.voicedMs < 0.8) return false;
  if (contourRange(contour) < 1.5) return false;
  return melodyDistance(contour, ref) <= MELODY_MAX_DISTANCE;
}
