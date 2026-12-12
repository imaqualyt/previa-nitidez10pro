# Ferramentas grátis — Nitidez 10 Pro (prévia)

Prévia estática (noindex). Base: site-v3 = site no ar em imaqualyt.com.br/nitidez10pro/ (index.html, styles.css, app.js e config.js idênticos ao ao vivo em 11/12/2026).
Novo: ferramentas.css, ferramentas.js e a seção #ferramentas no index.html (+ link "Ferramentas grátis" no topo).
Validação por plataforma (YouTube / Instagram / TikTok) e escolha Vídeo MP4 / Só áudio MP3 funcionam no navegador.
O download ainda NÃO funciona: falta um servidor com yt-dlp + ffmpeg.

Para ligar: defina window.N10_DOWNLOADER_API = "https://seu-servidor" (antes de ferramentas.js).
O front chama POST {API}/api/baixar com JSON {url, plataforma, formato:"mp4"|"mp3"}
e espera {ok:true, download_url:"..."} ou {ok:false, erro:"mensagem"}. (Contrato ainda não testado contra um servidor real.)
Para publicar no ar: copiar index.html, ferramentas.css e ferramentas.js para public_html/nitidez10pro/ (e tirar o meta noindex). Só com aprovação do Paulo.
