/* Comparação tolerante entre o que o reconhecimento de fala ouviu
   e as quatro frases da música. Funções puras, sem dependências. */

export const LINES = [
  'Brilha linda flor',
  'Teu poder venceu',
  'Traz de volta já',
  'O que uma vez foi meu'
];

/* Normaliza: minúsculas, sem acentos, sem pontuação e com algumas
   simplificações fonéticas comuns do português (lh→l, ss→s...). */
export function normalizeWord(w) {
  return w
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/lh/g, 'l').replace(/nh/g, 'n').replace(/ss/g, 's').replace(/rr/g, 'r')
    .replace(/ç/g, 's').replace(/^h/, '').replace(/z$/, 's').replace(/u$/, 'o');
}

export function tokenize(text) {
  return String(text).split(/[\s\-.,!?;:'"]+/).map(normalizeWord).filter(Boolean);
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

export function wordSimilarity(a, b) {
  if (a === b) return 1;
  return 1 - levenshtein(a, b) / Math.max(a.length, b.length);
}

/* Pontua uma janela de palavras ouvidas contra a frase alvo.
   Cada palavra da frase procura a palavra ouvida mais parecida na janela. */
function scoreWindow(target, heard) {
  const used = new Set();
  const missing = [];
  let got = 0, total = 0;
  for (const t of target) {
    const weight = Math.max(1, t.length - 1);
    total += weight;
    let best = 0, bestIdx = -1;
    heard.forEach((h, i) => {
      if (used.has(i)) return;
      const s = wordSimilarity(t, h);
      if (s > best) { best = s; bestIdx = i; }
    });
    const need = t.length <= 2 ? 1 : 0.6;
    if (best >= need) { used.add(bestIdx); got += weight; } else missing.push(t);
  }
  return { score: got / total, missing, last: used.size ? Math.max(...used) : -1 };
}

/* Uma frase só conta se estiver (quase) inteira: pode faltar no máximo uma
   palavrinha curta ("de", "já", "o"...), nunca uma palavra principal.
   Assim, metade da frase ou palavras soltas não são aceitas. */
function complete(target, r) {
  if (r.missing.length === 0) return true;
  return target.length >= 4 && r.missing.length === 1 && r.missing[0].length <= 3 && r.score >= 0.75;
}

/* Procura a frase `lineIdx` nas palavras ouvidas a partir de `from`.
   A janela é curta (a frase + 2 palavras), então as palavras precisam
   aparecer juntas, não espalhadas em outra conversa.
   Retorna { ok, score, end }: `end` é o índice logo após o trecho reconhecido. */
export function findLine(tokens, lineIdx, from = 0) {
  const target = tokenize(LINES[lineIdx]);
  const size = target.length + 2;
  let best = { ok: false, score: 0, end: from };
  for (let s = from; s < Math.max(from + 1, tokens.length); s++) {
    const win = tokens.slice(s, s + size);
    if (!win.length) break;
    const r = scoreWindow(target, win);
    const ok = complete(target, r);
    if (ok || (!best.ok && r.score > best.score)) best = { ok, score: r.score, end: s + r.last + 1 };
    if (ok) break;
  }
  return best;
}
