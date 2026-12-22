/* Trava de progressão: o buquê e os presentes só ficam liberados
   depois que a cantoria for concluída. O estado fica salvo só nesta
   visita (aba aberta): recarregar a página não perde nem pula a etapa,
   mas abrir o site de novo depois mostra a Rapunzel outra vez.

   Para testar de novo do zero, abra o site com ?resetar-cantoria no fim do endereço. */

const KEY = 'madu-natal:cantoria';
const store = window.sessionStorage;

// versões antigas guardavam para sempre e a cena sumia nesse aparelho
try { localStorage.removeItem(KEY); } catch { /* nada */ }
const SALT = 'brilha-linda-flor';

function sign(t) {
  let h = 2166136261;
  for (const ch of SALT + ':' + t + ':' + navigator.userAgent.length) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}

let unlockedNow = false;

export const progress = {
  isUnlocked() {
    if (unlockedNow) return true;
    try {
      const data = JSON.parse(store.getItem(KEY) || 'null');
      return !!(data && data.t && data.s === sign(data.t));
    } catch { return false; }
  },
  unlock(proof) {
    // só a cena da Rapunzel chama isto, depois de reconhecer as 4 frases
    if (!proof || proof.lines !== 4 || !proof.verified) return false;
    unlockedNow = true;
    const t = Date.now();
    try { store.setItem(KEY, JSON.stringify({ t, s: sign(t) })); } catch { /* modo privado: vale só nesta visita */ }
    return true;
  },
  reset() {
    unlockedNow = false;
    try { store.removeItem(KEY); } catch { /* nada */ }
  }
};

if (new URLSearchParams(location.search).has('resetar-cantoria')) {
  progress.reset();
  history.replaceState(null, '', location.pathname);
}
