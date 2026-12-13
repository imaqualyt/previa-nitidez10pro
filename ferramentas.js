/* Ferramentas grátis — validação de links e escolha de formato (MP4 / MP3).
   O download de verdade precisa de um servidor (veja LEIAME-FERRAMENTAS.md).
   Para ligar, preencha window.N10_DOWNLOADER_API com o endereço do servidor (ex.: "https://dl.exemplo.com"). */
(function () {
  "use strict";
  var API = (window.N10_DOWNLOADER_API || "").replace(/\/+$/, "");
  var NOMES = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook" };

  function host(u) { return u.hostname.toLowerCase().replace(/^(www|m|mobile|music|vm|vt)\./, ""); }

  function plataformaDe(u) {
    var h = u.hostname.toLowerCase();
    if (/(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$|^youtu\.be$/.test(h)) { return "youtube"; }
    if (/(^|\.)instagram\.com$|^instagr\.am$/.test(h)) { return "instagram"; }
    if (/(^|\.)tiktok\.com$/.test(h)) { return "tiktok"; }
    if (/(^|\.)facebook\.com$|^fb\.watch$|^(www\.)?fb\.com$/.test(h)) { return "facebook"; }
    return null;
  }

  /* Devolve {ok:true} ou {ok:false, motivo:"..."} para o link, conforme a plataforma do cartão. */
  function validar(plat, bruto) {
    var txt = (bruto || "").trim();
    if (!txt) { return { ok: false, motivo: "Cole o link do vídeo no campo acima." }; }
    if (/\s/.test(txt)) { return { ok: false, motivo: "Cole só o endereço do vídeo, sem texto junto." }; }
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(txt)) { txt = "https://" + txt; }
    var u;
    try { u = new URL(txt); } catch (e) { return { ok: false, motivo: "Esse texto não parece um link. Copie o endereço do vídeo e cole aqui." }; }
    if (u.protocol !== "https:" && u.protocol !== "http:") { return { ok: false, motivo: "Use um link que comece com https://" }; }
    var outra = plataformaDe(u);
    if (!outra) { return { ok: false, motivo: "Esse link não é do " + NOMES[plat] + ". Cole um link do " + NOMES[plat] + "." }; }
    if (outra !== plat) { return { ok: false, motivo: "Esse link é do " + NOMES[outra] + ". Use o cartão do " + NOMES[outra] + " nesta mesma seção." }; }
    var p = u.pathname.replace(/\/+$/, "");
    var h = host(u);
    if (plat === "youtube") {
      if (h === "youtu.be") { if (/^\/[\w-]{11}$/.test(p)) { return { ok: true, url: u.href }; } }
      else if (p === "/watch") { if (/^[\w-]{11}$/.test(u.searchParams.get("v") || "")) { return { ok: true, url: u.href }; } }
      else if (/^\/(shorts|live|embed|v)\/[\w-]{11}$/.test(p)) { return { ok: true, url: u.href }; }
      if (/^\/(@[^/]+|channel\/.+|c\/.+|user\/.+|playlist)?$/.test(p) && h === "youtube.com") {
        return { ok: false, motivo: "Esse é o link de um canal ou playlist. Cole o link de um vídeo específico." };
      }
      return { ok: false, motivo: "Não achei o vídeo nesse link. Use um link como youtube.com/watch?v=… , youtu.be/… ou youtube.com/shorts/…" };
    }
    if (plat === "instagram") {
      if (/^\/([^/]+\/)?(reel|reels|p|tv)\/[\w-]{5,}$/.test(p)) { return { ok: true, url: u.href }; }
      if (/^\/stories\//.test(p)) { return { ok: false, motivo: "Stories não são aceitos. Use o link de um Reel ou de uma publicação em vídeo." }; }
      return { ok: false, motivo: "Não achei o vídeo nesse link. Use um link como instagram.com/reel/… ou instagram.com/p/…" };
    }
    if (plat === "tiktok") {
      if (/^\/@[^/]+\/video\/\d{8,}$/.test(p) || /^\/v\/\d{8,}$/.test(p)) { return { ok: true, url: u.href }; }
      if ((u.hostname.toLowerCase() === "vm.tiktok.com" || u.hostname.toLowerCase() === "vt.tiktok.com") && /^\/[\w-]{6,}$/.test(p)) { return { ok: true, url: u.href }; }
      if (/^\/t\/[\w-]{6,}$/.test(p)) { return { ok: true, url: u.href }; }
      return { ok: false, motivo: "Não achei o vídeo nesse link. Use um link como tiktok.com/@usuario/video/… ou o link curto vm.tiktok.com/…" };
    }
    if (plat === "facebook") {
      var hf = u.hostname.toLowerCase(), vq = u.searchParams.get("v") || "";
      if (hf === "fb.watch") { if (/^\/[\w-]{5,}$/.test(p)) { return { ok: true, url: u.href }; } }
      else if (/^\/([^/]+\/)?videos\/([^/]+\/)?\d{5,}$/.test(p) || /^\/reel\/\d{5,}$/.test(p) ||
               /^\/share\/(v|r)\/[\w-]{5,}$/.test(p) || ((p === "/watch" || p === "/watch/live" || p === "/video.php") && /^\d{5,}$/.test(vq))) {
        return { ok: true, url: u.href };
      }
      return { ok: false, motivo: "Não achei o vídeo nesse link. Use o link de um vídeo ou Reel: facebook.com/…/videos/…, facebook.com/reel/…, facebook.com/share/v/… ou fb.watch/…" };
    }
    return { ok: false, motivo: "Link não reconhecido." };
  }

  function iniciar(card) {
    var plat = card.getAttribute("data-plat");
    var inp = card.querySelector(".inp");
    var msg = card.querySelector(".tool-msg");
    var go = card.querySelector(".tool-go");
    var goT = card.querySelector(".tool-go-t");
    var paste = card.querySelector(".tool-paste");
    var segs = card.querySelectorAll(".seg-b");
    var modo = "video";

    function mostrar(txt, tipo, html) {
      msg.hidden = false;
      msg.className = "msg tool-msg" + (tipo ? " " + tipo : "");
      if (html) { msg.innerHTML = txt; } else { msg.textContent = txt; }
    }
    function limparEstado() { inp.classList.remove("is-bad", "is-ok"); }
    function rotulo() { goT.textContent = modo === "audio" ? "Extrair só áudio (MP3)" : "Baixar vídeo (MP4)"; }

    Array.prototype.forEach.call(segs, function (b) {
      b.addEventListener("click", function () {
        modo = b.getAttribute("data-mode");
        Array.prototype.forEach.call(segs, function (x) {
          var on = x === b;
          x.classList.toggle("is-on", on);
          x.setAttribute("aria-checked", on ? "true" : "false");
        });
        rotulo();
        msg.hidden = true;
      });
    });

    inp.addEventListener("input", function () { limparEstado(); msg.hidden = true; });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go.click(); } });

    paste.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(function (t) {
          inp.value = (t || "").trim();
          limparEstado(); msg.hidden = true;
          if (inp.value) { go.focus(); } else { inp.focus(); }
        }).catch(function () {
          inp.focus();
          mostrar("Seu navegador não deixou colar sozinho. Toque no campo e cole o link (Ctrl+V ou segurar o dedo).", "is-info");
        });
      } else {
        inp.focus();
        mostrar("Toque no campo e cole o link (Ctrl+V ou segurar o dedo).", "is-info");
      }
    });

    go.addEventListener("click", function () {
      limparEstado();
      var v = validar(plat, inp.value);
      if (!v.ok) {
        inp.classList.add("is-bad");
        mostrar(v.motivo, "msg-err");
        inp.focus();
        return;
      }
      inp.classList.add("is-ok");
      var nomeModo = modo === "audio" ? "só o áudio (MP3)" : "o vídeo (MP4)";
      if (!API) {
        mostrar("Os downloads estão desligados no momento. Tente de novo mais tarde.", "is-info");
        return;
      }
      go.disabled = true;
      card.classList.add("is-busy");
      goT.textContent = "Preparando…";
      mostrar('<span class="tool-spin" aria-hidden="true"></span><span>Preparando ' + nomeModo + '… Isso leva de alguns segundos a 1 minuto. <span class="tool-cold">Se o servidor estava parado, o primeiro download pode demorar um pouco mais.</span></span>', "is-busy", true);
      function fim() { go.disabled = false; card.classList.remove("is-busy"); rotulo(); }
      fetch(API + "/api/baixar", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ url: v.url, plataforma: plat, formato: modo === "audio" ? "mp3" : "mp4" })
      }).then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (d) {
          fim();
          if (d && d.ok && d.download_url && /^https:\/\//.test(d.download_url)) {
            var titulo = String(d.titulo || "").replace(/[<>&"]/g, "");
            mostrar('<b>Pronto!</b> O download de ' + (d.formato === "mp3" ? "MP3" : "MP4") + ' começou' + (titulo ? ' (' + titulo + ')' : '') + '. Se não começar, <a href="' + encodeURI(d.download_url) + '" rel="noopener"><b>toque aqui para baixar</b></a>. O link vale por 30 minutos.', "msg-ok", true);
            var a = document.createElement("a"); a.href = d.download_url; a.rel = "noopener"; a.style.display = "none";
            document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1000);
          } else {
            mostrar((d && d.erro) || "Não foi possível baixar esse vídeo agora. Confira se ele é público e tente de novo.", "msg-err");
          }
        })
        .catch(function () {
          fim();
          mostrar("Não conseguimos falar com o servidor de downloads. Tente de novo em instantes.", "msg-err");
        });
    });
    rotulo();
  }

  Array.prototype.forEach.call(document.querySelectorAll(".tool[data-plat]"), iniciar);
  /* Acorda o servidor (plano grátis dorme quando fica parado) quando a página abre. */
  if (API && window.fetch) { try { fetch(API + "/health", { mode: "cors", cache: "no-store" }).catch(function () {}); } catch (e) {} }
  window.__n10ValidarLink = validar; /* usado nos testes */
})();
