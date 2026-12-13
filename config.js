/* Nitidez 10 Pro — CONFIGURAÇÕES FÁCEIS DE EDITAR
   Abra este arquivo com o Editor do cPanel ou do seu computador, altere só o que está entre aspas e salve. */
window.NITIDEZ_CONFIG = {

  /* E-mail de contato (rodapé e links "mailto") */
  email: 'imaqualyt@gmail.com',

  /* WhatsApp de contato (rodapé).
     Para ativar, preencha "numero" com DDI+DDD+número, só dígitos, e "exibir" com o texto que aparece no site.
     Exemplo (já preparado): numero: '5521987779615', exibir: '+55 21 98777-9615'
     Enquanto "numero" estiver vazio, o rodapé mostra o aviso "em breve / provisório". */
  whatsapp: {
    numero: '5521987779615',
    exibir: '+55 21 98777-9615'
  },

  /* Endereço (relativo à pasta do site) que cria o pagamento na InfinitePay. */
  apiCriarPagamento: 'api/criar-pagamento.php',

  /* PLANO B: link de pagamento manual da InfinitePay (R$ 1,99, Pix ou cartão, sem retorno ao site).
     Se o PHP não funcionar na hospedagem, o botão de cartão abre este link. Nesse caso o pagamento
     aparece no app InfinitePay, mas a página "liberacao.html" não é aberta depois de pagar. */
  linkManual: 'https://checkout.infinitepay.io/paulo-cesar-silva-ma-q09/vXqDBnCY6O'
};

/* Servidor das "Ferramentas grátis" (baixar vídeo/áudio do YouTube, Instagram, TikTok e Facebook).
   Deixe vazio ('') para desligar os downloads. */
window.N10_DOWNLOADER_API = 'https://nitidez10pro-downloader-api.onrender.com';
