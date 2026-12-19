/* Trava de progressão: o buquê e os presentes só ficam liberados
   depois que a cantoria for concluída. O estado fica salvo no
   navegador para que recarregar a página não perca (nem pule) a etapa.

   Para testar de novo do zero, abra o site com ?resetar-cantoria no fim do endereço. */

const KEY = 'madu-natal:cantoria';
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
      const data = JSON.parse(localStorage.getItem(KEY) || 'null');
      return !!(data && data.t && data.s === sign(data.t));
    } catch { return false; }
  },
  unlock(proof) {
    // só a cena da Rapunzel chama isto, depois de reconhecer as 4 frases
    if (!proof || proof.lines !== 4 || !proof.verified) return false;
    unlockedNow = true;
    const t = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify({ t, s: sign(t) })); } catch { /* modo privado: vale só nesta visita */ }
    return true;
  },
  reset() {
    unlockedNow = false;
    try { localStorage.removeItem(KEY); } catch { /* nada */ }
  }
};

if (new URLSearchParams(location.search).has('resetar-cantoria')) {
  progress.reset();
  history.replaceState(null, '', location.pathname);
}
