/* ============================================================
   CONFIGURAÇÃO DO PRESENTE
   Edite este arquivo para mudar fotos, legendas, textos e música.
   ============================================================ */
window.PRESENTE_CONFIG = {
  // Fotos: a ordem desta lista é a ordem de exibição.
  // Coloque novas imagens em /assets/fotos/ e adicione aqui.
  fotos: [
    { arquivo: 'foto-01.jpg', legenda: 'Onde tudo fica mais bonito: ao seu lado.' },
    { arquivo: 'foto-02.jpg', legenda: 'Um sorriso que ilumina os meus dias.' },
    { arquivo: 'foto-03.jpg', legenda: 'Momentos simples que viram lembranças eternas.' },
    { arquivo: 'foto-04.jpg', legenda: 'Você e esse jeito só seu.' },
    { arquivo: 'foto-05.jpg', legenda: 'Cada instante com você vale a pena.' },
    { arquivo: 'foto-06.jpg', legenda: 'Nossa história, escrita com carinho.' },
    { arquivo: 'foto-07.jpg', legenda: 'Juntos, tudo é mais leve.' },
    { arquivo: 'foto-08.jpg', legenda: 'Meu lugar favorito no mundo.' },
    { arquivo: 'foto-09.jpg', legenda: 'Pequenos detalhes, grandes lembranças.' },
    { arquivo: 'foto-10.jpg', legenda: 'E que venham muitos outros momentos.' }
  ],

  // Tempo (segundos) que cada foto fica em destaque.
  tempoPorFoto: 4.2,

  // Música instrumental. Coloque um arquivo em /assets/musica/ com este nome.
  // Se o arquivo não existir, toca uma melodia suave de caixinha de música
  // ("Noite Feliz") gerada pelo próprio navegador.
  musica: 'assets/musica/musica.mp3',

  // Cena da Rapunzel: quão exigente é a verificação do canto.
  // 1 = normal. Use 0.7 se estiver difícil demais, 1.3 para ser mais rigoroso.
  rigorCanto: 1,

  // Música que a Rapunzel canta antes da vez da Madu (só os 4 versos).
  // Enquanto ela toca, o microfone fica desligado.
  musicaRapunzel: 'assets/musica/encanto-da-cura.mp3',

  // Sua assinatura na mensagem final.
  assinatura: 'Com todo o meu amor,',
  nome: 'Enzo Raphael'
};
