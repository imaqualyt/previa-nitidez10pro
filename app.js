/* Nitidez 10 Pro — site. Pagamento real via InfinitePay (api/*.php). Login por e-mail e processamento do vídeo ainda são simulados no navegador. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var siteManutencao = false;  // o status-site.php confirma se a manutenção está ligada
  var MSG_MANUT = 'O processamento pago de vídeos está pausado por alguns instantes para manutenção. Por enquanto não estamos aceitando novos pagamentos. Você ainda pode enviar seu vídeo e ver a prévia grátis. Volte em breve!';
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3800);
  }
  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(1).replace('.', ',') + ' MB';
    return Math.max(1, Math.round(b / 1024)) + ' KB';
  }
  function store(key, val) {
    try {
      if (val === undefined) {
        var raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      }
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  var mem = {};
  function today() {
    var d = new Date();
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    return parts;
  }
  function fmtWhen(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return iso; }
  }

  /* ---------- sessão e base de e-mails (localStorage) ---------- */
  var UKEY = 'nitidez10pro.usuarios', SKEY = 'nitidez10pro.sessao';
  var pendingAction = null, pendingCode = '', pendingEmail = '', pendingName = '';
  var loginFocus = null;

  function loadUsers() { return store(UKEY) || mem[UKEY] || []; }
  function saveUsers(list) { mem[UKEY] = list; store(UKEY, list); }
  function normEmail(e) { return (e || '').trim().toLowerCase(); }
  function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); }
  function sessionEmail() { return store(SKEY) || mem[SKEY] || null; }
  function setSession(email) {
    mem[SKEY] = email || null;
    try {
      if (!email) localStorage.removeItem(SKEY);
      else localStorage.setItem(SKEY, JSON.stringify(email));
    } catch (e) {}
  }
  function currentUser() {
    var email = sessionEmail();
    if (!email) return null;
    var list = loadUsers();
    for (var i = 0; i < list.length; i++) if (list[i].email === email) return list[i];
    return null;
  }
  function writeUser(patch) {
    var list = loadUsers(), found = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].email === patch.email) { for (var k in patch) list[i][k] = patch[k]; found = true; }
    }
    if (!found) list.push(patch);
    saveUsers(list);
    return patch;
  }
  function upsertUser(email, nome) {
    var now = new Date().toISOString();
    var list = loadUsers(), u = null;
    for (var i = 0; i < list.length; i++) if (list[i].email === email) u = list[i];
    if (u) {
      u.ultimoAcesso = now;
      if (nome) u.nome = nome;
      if (u.fotosData !== today()) { u.fotosData = today(); u.fotosUsadas = 0; }
    } else {
      u = { email: email, nome: nome || '', cadastro: now, ultimoAcesso: now, fotosData: today(), fotosUsadas: 0, lgpd: true };
      list.push(u);
    }
    saveUsers(list);
    setSession(email);
    return u;
  }

  function renderSession() {
    var u = currentUser();
    if (u) {
      $('#sessionOn').hidden = false;
      $('#entrarBtn').hidden = true;
      $('#sessionMail').textContent = u.email;
      $('#sessionMail').title = u.email;
    } else {
      $('#sessionOn').hidden = true;
      $('#entrarBtn').hidden = false;
    }
    renderQuota();
  }

  function requireLogin(then) {
    if (currentUser()) { if (then) then(); return true; }
    pendingAction = then || null;
    openLogin();
    return false;
  }

  function loginErr(id, msg) {
    var el = $(id);
    el.textContent = msg;
    el.hidden = !msg;
  }

  function openLogin() {
    loginFocus = document.activeElement;
    loginErr('#loginErr', ''); loginErr('#codeErr', '');
    $('#loginStep1').hidden = false;
    $('#loginStep2').hidden = true;
    $('#loginTitle').textContent = 'Entre para testar';
    $('#loginModal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('#loginEmail').focus(); }, 30);
  }
  function closeLogin() {
    $('#loginModal').hidden = true;
    if ($('#modal').hidden) document.body.style.overflow = '';
    pendingCode = '';
    if (loginFocus && loginFocus.focus) loginFocus.focus();
  }

  function sendCode() {
    var email = normEmail($('#loginEmail').value);
    var nome = ($('#loginName').value || '').trim();
    loginErr('#loginErr', '');
    if (!validEmail(email)) { loginErr('#loginErr', 'Digite um e-mail válido.'); $('#loginEmail').focus(); return; }
    if (!$('#loginLgpd').checked) { loginErr('#loginErr', 'Para continuar, autorize o uso do e-mail conforme a LGPD.'); return; }
    pendingEmail = email;
    pendingName = nome;
    pendingCode = String(100000 + Math.floor(Math.random() * 900000));
    $('#loginEmailEcho').textContent = email;
    $('#simCode').textContent = pendingCode;
    $('#loginCode').value = '';
    loginErr('#codeErr', '');
    $('#loginStep1').hidden = true;
    $('#loginStep2').hidden = false;
    $('#loginTitle').textContent = 'Confirme o código';
    setTimeout(function () { $('#loginCode').focus(); }, 30);
  }

  function confirmLogin() {
    var typed = ($('#loginCode').value || '').replace(/\D/g, '');
    loginErr('#codeErr', '');
    if (typed !== pendingCode) { loginErr('#codeErr', 'Código não confere. Use o código de demonstração mostrado acima.'); return; }
    upsertUser(pendingEmail, pendingName);
    pendingCode = '';
    closeLogin();
    renderSession();
    toast('Você entrou como ' + pendingEmail + '.');
    var fn = pendingAction;
    pendingAction = null;
    if (fn) fn();
  }

  $('#entrarBtn').addEventListener('click', function () { pendingAction = null; openLogin(); });
  $('#sairBtn').addEventListener('click', function () {
    setSession(null);
    renderSession();
    toast('Você saiu. Entre de novo para testar vídeos ou fotos.');
  });
  $('#sendCodeBtn').addEventListener('click', sendCode);
  $('#confirmLoginBtn').addEventListener('click', confirmLogin);
  $('#backLoginBtn').addEventListener('click', function () {
    pendingCode = '';
    $('#loginStep2').hidden = true;
    $('#loginStep1').hidden = false;
    $('#loginTitle').textContent = 'Entre para testar';
    $('#loginEmail').focus();
  });
  $$('[data-login-close]').forEach(function (el) { el.addEventListener('click', closeLogin); });
  $('#loginEmail').addEventListener('keydown', function (e) { if (e.key === 'Enter') sendCode(); });
  $('#loginName').addEventListener('keydown', function (e) { if (e.key === 'Enter') sendCode(); });
  $('#loginCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') confirmLogin(); });

  /* ---------- comparador antes/depois ---------- */
  var cmp = $('#compare'), range = $('#cmpRange');
  function setPos(v) { cmp.style.setProperty('--pos', v + '%'); }
  range.addEventListener('input', function () { setPos(range.value); });
  (function intro() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var start = null, stop = false, dur = 2200;
    function halt() { stop = true; }
    cmp.addEventListener('pointerdown', halt, { once: true });
    range.addEventListener('keydown', halt, { once: true });
    function frame(ts) {
      if (stop) return;
      if (start === null) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      var v = 50 + Math.sin(p * Math.PI * 2) * 28 * (1 - p * .4);
      range.value = v; setPos(v);
      if (p < 1) requestAnimationFrame(frame); else { range.value = 50; setPos(50); }
    }
    setTimeout(function () { requestAnimationFrame(frame); }, 700);
  })();

  /* ---------- upload de vídeo (simulado) ---------- */
  var card = $('#uploadCard');
  var drop = $('#drop'), vIn = $('#videoInput'), vErr = $('#videoErr');
  var prevVideo = $('#prevVideo'), prevImg = $('#prevImg');
  var currentURL = null, procTimer = null, method = 'pix';
  var videoReady = false;
  var MAX = 500 * 1048576;

  function setState(s) { card.dataset.state = s; }
  function showErr(m) { vErr.textContent = m; vErr.hidden = !m; }

  function validVideo(f) {
    var ext = (f.name.split('.').pop() || '').toLowerCase();
    return ['mp4', 'mov', 'm4v'].indexOf(ext) > -1;
  }
  var MAX_SEG = 15, TOL_SEG = 0.3;   // limite de duração por vídeo (o servidor confere de novo)
  function segTxt(n) { n = Number(n); return (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1).replace('.', ',')); }
  function msgDuracao(n) { return 'O vídeo tem ' + segTxt(n) + ' segundos. O limite é ' + MAX_SEG + ' segundos. Corte o vídeo e envie novamente.'; }
  var uploaded = null;      // { id, chave } do vídeo enviado ao servidor
  var isSample = false;

  /* lê duração e tamanho do vídeo no próprio navegador (quando o navegador consegue abrir) */
  function lerMetadados(file, cb) {
    var v = document.createElement('video'), url = URL.createObjectURL(file), fim = false;
    function done(m) { if (fim) return; fim = true; URL.revokeObjectURL(url); cb(m); }
    v.preload = 'metadata'; v.muted = true;
    v.onloadedmetadata = function () { done({ duracao: isFinite(v.duration) ? v.duration : 0, largura: v.videoWidth, altura: v.videoHeight }); };
    v.onerror = function () { done({ duracao: 0, largura: 0, altura: 0 }); };
    setTimeout(function () { done({ duracao: 0, largura: 0, altura: 0 }); }, 8000);
    v.src = url;
  }

  function postJSON(url, body, cb) {
    var x = new XMLHttpRequest();
    x.open('POST', url); x.setRequestHeader('Content-Type', 'application/json'); x.timeout = 60000;
    x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} cb(x.status, j); };
    x.onerror = x.ontimeout = function () { cb(0, null); };
    x.send(JSON.stringify(body));
  }

  /* envio em partes: cada pedaço é pequeno, então os limites de upload do PHP não atrapalham */
  function enviarVideo(file, meta, onProg, cb, ctl) {
    var API = 'api/enviar-video.php';
    postJSON(API + '?acao=iniciar', { nome: file.name, tamanho: file.size, duracao: meta.duracao, largura: meta.largura, altura: meta.altura }, function (st, j) {
      if (!j || !j.ok) return cb((j && j.erro) || 'Não foi possível começar o envio (verifique a internet).');
      var id = j.id, chave = j.chave, parte = j.tamanho_parte || 1048576, inicio = 0, falhas = 0;
      function proxima() {
        if (ctl && ctl.abort) return;
        if (inicio >= file.size) return finalizar();
        var x = new XMLHttpRequest();
        x.open('POST', API + '?acao=parte&id=' + id + '&chave=' + chave + '&inicio=' + inicio);
        x.setRequestHeader('Content-Type', 'application/octet-stream');
        x.timeout = 120000;
        x.upload.onprogress = function (e) { onProg((inicio + (e.loaded || 0)) / file.size); };
        x.onload = function () {
          var r = null; try { r = JSON.parse(x.responseText); } catch (e) {}
          if (r && typeof r.recebido === 'number' && (r.ok || x.status === 409)) { inicio = r.recebido; falhas = 0; onProg(inicio / file.size); return proxima(); }
          erroParte((r && r.erro) || ('HTTP ' + x.status));
        };
        x.onerror = x.ontimeout = function () { erroParte('conexão'); };
        x.send(file.slice(inicio, Math.min(inicio + parte, file.size)));
      }
      function erroParte(m) {
        if (++falhas <= 5) return setTimeout(proxima, 1500 * falhas);
        cb('O envio parou (' + m + '). Tente de novo.');
      }
      function finalizar() {
        postJSON(API + '?acao=finalizar', { id: id, chave: chave }, function (st, r) {
          if (r && r.ok) return cb(null, { id: id, chave: chave, duracao: r.duracao, altura: r.altura });
          cb((r && r.erro) || 'Não foi possível concluir o envio.');
        });
      }
      proxima();
    });
  }

  function handleVideo(file) {
    showErr('');
    if (!file) return;
    if (!validVideo(file)) { showErr('Formato não aceito. Envie um vídeo MP4 ou MOV.'); return; }
    if (file.size > MAX) { showErr('Arquivo grande demais. O limite é 500 MB.'); return; }
    requireLogin(function () {
      lerMetadados(file, function (meta) {
        if (meta.duracao > MAX_SEG + TOL_SEG) { vIn.value = ''; showErr(msgDuracao(meta.duracao)); return; }
        uploadReal(file, meta);
      });
    });
  }

  function uploadReal(file, meta) {
    isSample = false; uploaded = null;
    $('#fileName').textContent = file.name;
    $('#fileInfo').textContent = fmtSize(file.size) + (meta.altura ? ' · ' + meta.altura + 'p' : '') + (meta.duracao ? ' · ' + Math.round(meta.duracao) + ' s' : '');
    $('#procTitle').textContent = 'Enviando seu vídeo…';
    $('#procChip').hidden = true;
    $('#procNote').textContent = 'Não feche esta página até o envio terminar. O vídeo fica guardado com segurança e é apagado em até 24 horas.';
    setState('proc');
    var steps = $$('#stepsMini li'), bar = $('#progressBar'), pct = $('#progressPct'), lab = $('#progressStep'), pg = $('#progress');
    steps.forEach(function (li, i) { li.className = i === 0 ? 'on' : ''; });
    function prog(p) {
      var v = Math.min(100, Math.round(p * 100));
      bar.style.width = v + '%'; pct.textContent = v + '%'; pg.setAttribute('aria-valuenow', v);
      lab.textContent = v < 100 ? 'Enviando arquivo…' : 'Conferindo o vídeo…';
    }
    prog(0);
    enviarVideo(file, meta, prog, function (err, up) {
      if (err) { setState('vazio'); vIn.value = ''; showErr(err); return; }
      uploaded = up; uploaded.nome = file.name; uploaded.tam = file.size; uploaded.key = file.name + '|' + file.size + '|' + file.lastModified;
      steps.forEach(function (li) { li.className = 'done'; });
      showReady({ name: file.name, size: file.size, file: file });
    });
  }

  function startProcessing(info) {
    if (currentURL) { URL.revokeObjectURL(currentURL); currentURL = null; }
    isSample = !info.file; uploaded = null;
    $('#procTitle').textContent = 'Melhorando seu vídeo…';
    $('#procChip').hidden = false;
    $('#procNote').textContent = 'Exemplo de demonstração: o processamento aqui é só visual.';
    $('#fileName').textContent = info.name;
    $('#fileInfo').textContent = fmtSize(info.size) + (info.file ? '' : ' · vídeo de exemplo');
    setState('proc');
    var steps = $$('#stepsMini li'), bar = $('#progressBar'), pct = $('#progressPct'), lab = $('#progressStep'), pg = $('#progress');
    var labels = ['Enviando arquivo…', 'Analisando os quadros…', 'Melhorando com IA…', 'Gerando a prévia…'];
    var t0 = Date.now(), total = 5600;
    clearInterval(procTimer);
    procTimer = setInterval(function () {
      var p = Math.min((Date.now() - t0) / total, 1);
      var v = Math.round(p * 100);
      bar.style.width = v + '%'; pct.textContent = v + '%'; pg.setAttribute('aria-valuenow', v);
      var idx = v < 15 ? 0 : v < 35 ? 1 : v < 85 ? 2 : 3;
      lab.textContent = labels[idx];
      steps.forEach(function (li, i) { li.className = i < idx ? 'done' : i === idx ? 'on' : ''; });
      if (p >= 1) { clearInterval(procTimer); showReady(info); }
    }, 120);
  }

  function showReady(info) {
    videoReady = true;
    produto = 'avulso'; method = 'pix'; selectProduct('avulso'); selectMethod('pix');
    refreshPkg();
    $('#paidBlock').hidden = true; $('#buyBlock').hidden = false;
    $('#readyTitle').textContent = uploaded ? 'Seu vídeo foi enviado' : 'Sua prévia está pronta';
    $('#stageTag').textContent = uploaded ? 'Seu vídeo original' : 'Prévia com marca d\'água';
    $('#resChip').textContent = '360p → 1080p Full HD';
    prevVideo.hidden = true; prevImg.hidden = true;
    prevVideo.removeAttribute('src');
    if (info.file) {
      currentURL = URL.createObjectURL(info.file);
      prevVideo.onloadedmetadata = function () {
        var h = prevVideo.videoHeight;
        if (h) $('#resChip').textContent = h + 'p → 1080p Full HD';
        prevVideo.hidden = false; prevImg.hidden = true;
      };
      prevVideo.onerror = function () { prevVideo.hidden = true; prevImg.hidden = false; };
      prevVideo.src = currentURL;
      prevImg.hidden = false;
    } else {
      prevImg.hidden = false;
    }
    setState('pronto');
  }

  function resetVideo() {
    clearInterval(procTimer);
    videoReady = false; uploaded = null; isSample = false; packLimpar();
    prevVideo.pause && prevVideo.pause();
    prevVideo.removeAttribute('src'); prevVideo.load && prevVideo.load();
    if (currentURL) { URL.revokeObjectURL(currentURL); currentURL = null; }
    vIn.value = ''; showErr('');
    setState('vazio');
  }

  vIn.addEventListener('change', function () { handleVideo(vIn.files[0]); });
  function wireDrop(el, cb, input, pickBtn) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.remove('is-over'); });
    });
    el.addEventListener('drop', function (e) { cb(e.dataTransfer.files); });
    el.addEventListener('click', function (e) {
      if (e.target.closest('button,input,label,a')) return;
      requireLogin(function () { input.click(); });
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); requireLogin(function () { input.click(); }); }
    });
    if (pickBtn) pickBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      requireLogin(function () { input.click(); });
    });
  }
  wireDrop(drop, function (files) { handleVideo(files[0]); }, vIn, $('#pickVideo'));
  $('#useSample').addEventListener('click', function () {
    requireLogin(function () {
      startProcessing({ name: 'exemplo-rua-360p.mp4', size: 12.4 * 1048576, file: null });
    });
  });
  $('#resetBtn').addEventListener('click', resetVideo);
  $('#resetBtn2').addEventListener('click', resetVideo);

  /* ---------- escolha de pagamento ---------- */
  var PRECOS = { avulso: { pix: '1,87', cartao: '1,99' }, pacote5: { pix: '9,35', cartao: '9,95' } };
  var produto = 'avulso';
  function selectProduct(p) {
    produto = PRECOS[p] ? p : 'avulso';
    $$('.opt[data-prod]').forEach(function (b) {
      var on = b.dataset.prod === produto;
      b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on);
    });
    $('#pkgNote').hidden = produto !== 'pacote5';
    packRender();
    $('#precoPix').textContent = 'R$ ' + PRECOS[produto].pix;
    $('#precoCartao').textContent = 'R$ ' + PRECOS[produto].cartao;
    selectMethod(method);
  }
  function selectMethod(m) {
    method = m;
    $$('.opt[data-method]').forEach(function (b) {
      var on = b.dataset.method === m;
      b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on);
    });
    var pr = PRECOS[produto];
    $('#payBtn').textContent = produto === 'pacote5' ? 'Melhorar' : (m === 'pix' ? 'Pagar com Pix · R$ ' + pr.pix : 'Pagar com cartão · R$ ' + pr.cartao);
    packRender();
  }
  $$('.opt[data-method]').forEach(function (b) { b.addEventListener('click', function () { selectMethod(b.dataset.method); }); });
  $$('.opt[data-prod]').forEach(function (b) { b.addEventListener('click', function () { selectProduct(b.dataset.prod); }); });
  $('#payBtn').addEventListener('click', function () {
    if (siteManutencao) { toast(MSG_MANUT); return; }
    iniciarPagamento(method);
  });
  $$('[data-buy]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!videoReady) {
        toast('Primeiro entre, envie um vídeo (ou use o exemplo) e veja a prévia.');
        $('#enviar').scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      selectProduct(b.dataset.prod || 'avulso');
      selectMethod(b.dataset.buy);
      if (produto === 'pacote5') {   // o pacote precisa dos vídeos escolhidos antes de pagar
        toast('Escolha os vídeos do pacote (1 a 5) e clique em Melhorar.');
        $('#packBox').scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (siteManutencao) { toast(MSG_MANUT); return; }
      iniciarPagamento(b.dataset.buy);
    });
  });


  /* ---------- pacote: vários vídeos escolhidos de uma vez (1 a 5), cada um com o envio em partes e a conferência de 15 s ---------- */
  var PACK_MAX = 5, packItems = [], packFila = [], packAtivos = 0, packSeq = 0, PACK_PARALELO = 2;
  function packProntos() { return packItems.filter(function (it) { return it.state === 'pronto' && it.up; }); }
  function packTrabalhando() { return packItems.some(function (it) { return it.state === 'conferindo' || it.state === 'enviando'; }); }
  function packErros() { return packItems.filter(function (it) { return it.state === 'erro'; }).length; }
  function packPodeMelhorar() { return packProntos().length >= 1 && !packTrabalhando() && !payBusy; }
  function packDica() {
    if (packTrabalhando()) return 'Aguarde o envio terminar';
    if (!packProntos().length) return 'Anexe pelo menos 1 vídeo';
    return '';
  }
  function packMsg(t) { var m = $('#packMsg'); m.textContent = t || ''; m.hidden = !t; }
  function packLimpar() {
    packItems.forEach(function (it) { it.ctl.abort = true; });
    packItems = []; packFila = []; packAtivos = 0;
    var l = $('#packList'); if (l) { l.innerHTML = ''; packMsg(''); }
  }
  function packPrefill() {
    if (!uploaded || packItems.some(function (it) { return it.up && it.up.id === uploaded.id; })) return;
    var it = { id: ++packSeq, key: uploaded.key || ('main|' + uploaded.id), name: uploaded.nome || 'video.mp4', size: uploaded.tam || 0, state: 'pronto', pct: 100, up: uploaded, err: '', ctl: { abort: false }, dur: 0 };
    packItems.unshift(it);
  }
  function packStatusTxt(it) {
    if (it.state === 'conferindo') return 'Conferindo o vídeo…';
    if (it.state === 'enviando') return 'Enviando ' + it.pct + '%';
    if (it.state === 'pronto') return 'Pronto ✓';
    return it.err || 'Erro';
  }
  function packRender() {
    var box = $('#packBox'); if (!box) return;
    var on = produto === 'pacote5';
    box.hidden = !on;
    var pay = $('#payBtn');
    if (!on) { pay.disabled = !!siteManutencao; $('#packHint').hidden = true; return; }
    if (videoReady) packPrefill();
    var ul = $('#packList');
    var vistos = {};
    $$('li', ul).forEach(function (li) { vistos[li.dataset.id] = li; });
    packItems.forEach(function (it, i) {
      var li = vistos[it.id];
      if (!li) {
        li = document.createElement('li'); li.dataset.id = it.id; li.className = 'pl';
        li.innerHTML = '<span class="pl-n"></span><span class="pl-meta"><b class="pl-name"></b><span class="pl-st"></span><span class="pl-bar"><i></i></span></span><button type="button" class="pl-x">Remover</button>';
        $('.pl-x', li).addEventListener('click', function () { packRemover(it.id); });
        ul.appendChild(li);
      }
      delete vistos[it.id];
      li.dataset.state = it.state;
      $('.pl-n', li).textContent = String(i + 1);
      $('.pl-name', li).textContent = it.name; $('.pl-name', li).title = it.name;
      $('.pl-st', li).textContent = packStatusTxt(it);
      $('.pl-bar i', li).style.width = (it.state === 'enviando' ? it.pct : (it.state === 'pronto' ? 100 : 0)) + '%';
      $('.pl-x', li).setAttribute('aria-label', 'Remover ' + it.name);
      ul.appendChild(li);   // mantém a ordem
    });
    Object.keys(vistos).forEach(function (k) { ul.removeChild(vistos[k]); });
    var n = packProntos().length, er = packErros();
    var cnt = $('#packCount');
    cnt.textContent = n + ' de ' + PACK_MAX + ' vídeos anexados. Os créditos que sobrarem ficam no código do pacote para usar depois.';
    var aviso = [];
    if (er) aviso.push(er + (er === 1 ? ' vídeo com erro não será enviado' : ' vídeos com erro não serão enviados') + '. Remova-o' + (er === 1 ? '' : 's') + ' ou escolha outro arquivo no lugar.');
    var ae = $('#packAviso'); ae.textContent = aviso.join(' '); ae.hidden = !aviso.length;
    $('#packPick').textContent = packItems.length ? 'Adicionar mais vídeos' : 'Enviar vídeos do pacote';
    var ok = packPodeMelhorar() && !siteManutencao;
    pay.disabled = !ok || !!siteManutencao;
    var h = $('#packHint'), d = siteManutencao ? 'O processamento pago está pausado para manutenção.' : packDica();
    h.textContent = d; h.hidden = (ok && !siteManutencao) || !d;
  }
  function packRemover(id) {
    packItems = packItems.filter(function (it) { if (it.id === id) { it.ctl.abort = true; return false; } return true; });
    packFila = packFila.filter(function (it) { return it.id !== id; });
    packMsg('');
    packRender();
  }
  function packProximo() {
    while (packAtivos < PACK_PARALELO && packFila.length) {
      var it = packFila.shift();
      if (it.ctl.abort) continue;
      packAtivos++; packEnviar(it);
    }
  }
  function packEnviar(it) {
    it.state = 'enviando'; it.pct = 0; packRender();
    enviarVideo(it.file, it.meta, function (p) {
      var v = Math.min(100, Math.round(p * 100));
      if (v !== it.pct && !it.ctl.abort) { it.pct = v; packRender(); }
    }, function (err, up) {
      packAtivos--;
      if (!it.ctl.abort) {
        if (err) { it.state = 'erro'; it.err = err; }
        else { it.state = 'pronto'; it.up = up; it.pct = 100; }
        it.file = null;
        packRender();
      }
      packProximo();
    }, it.ctl);
  }
  function packAdicionar(files) {
    var lista = Array.prototype.slice.call(files || []);
    if (!lista.length) return;
    requireLogin(function () {
      var msgs = [], dup = 0, cortados = 0;
      lista.forEach(function (f) {
        var key = f.name + '|' + f.size + '|' + f.lastModified;
        if (packItems.some(function (it) { return it.key === key; })) { dup++; return; }
        if (packItems.length >= PACK_MAX) { cortados++; return; }
        var it = { id: ++packSeq, key: key, name: f.name, size: f.size, file: f, state: 'conferindo', pct: 0, up: null, err: '', ctl: { abort: false } };
        packItems.push(it);
        if (!validVideo(f)) { it.state = 'erro'; it.err = 'Formato não aceito. Envie um vídeo MP4 ou MOV.'; return; }
        if (f.size > MAX) { it.state = 'erro'; it.err = 'Arquivo grande demais. O limite é 500 MB.'; return; }
        lerMetadados(f, function (meta) {
          if (it.ctl.abort) return;
          if (meta.duracao > MAX_SEG + TOL_SEG) { it.state = 'erro'; it.err = msgDuracao(meta.duracao); it.file = null; packRender(); return; }
          it.meta = meta; packFila.push(it); packProximo();
        });
      });
      if (cortados) msgs.push('O pacote aceita no máximo ' + PACK_MAX + ' vídeos. Mantivemos os ' + PACK_MAX + ' primeiros e ' + (cortados === 1 ? 'o outro ficou de fora' : cortados + ' ficaram de fora') + '.');
      if (dup) msgs.push((dup === 1 ? 'Um vídeo repetido foi ignorado.' : dup + ' vídeos repetidos foram ignorados.'));
      packMsg(msgs.join(' '));
      packRender();
    });
  }
  $('#packPick').addEventListener('click', function () { $('#packInput').click(); });
  $('#packInput').addEventListener('change', function () { var fs = this.files; packAdicionar(fs); this.value = ''; });

  /* ---------- pagamento real (InfinitePay) ---------- */
  var CFG = window.NITIDEZ_CONFIG || {};
  var modal = $('#modal'), lastFocus = null, payBusy = false, lastMethod = 'card', lastProduto = 'avulso';
  var NOMES = { pix: 'Pix', cartao: 'cartão' };

  function showPane(w) { $('#payWait').hidden = w !== 'wait'; $('#payErr').hidden = w !== 'err'; }
  function openModal() {
    lastFocus = document.activeElement;
    modal.hidden = false; document.body.style.overflow = 'hidden';
    setTimeout(function () { $('.modal-x', modal).focus(); }, 30);
  }
  function closeModal() {
    modal.hidden = true;
    if ($('#loginModal').hidden) document.body.style.overflow = '';
    payBusy = false;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* chama api/criar-pagamento.php; cb(erro, url) */
  function criarPagamento(metodo, cb) {
    var xhr = new XMLHttpRequest(), fim = false;
    function done(err, url) { if (fim) return; fim = true; cb(err, url); }
    xhr.open('POST', CFG.apiCriarPagamento || 'api/criar-pagamento.php');
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 25000;
    xhr.onload = function () {
      var j = null;
      try { j = JSON.parse(xhr.responseText); } catch (e) {}
      if (j && j.codigo === 'manutencao') {
        siteManutencao = true;
        if (typeof aplicarManutencao === 'function') aplicarManutencao();
      }
      if (xhr.status === 200 && j && j.ok && j.url) done(null, j.url);
      else done((j && j.erro) || 'Resposta inesperada do servidor (HTTP ' + xhr.status + ').');
    };
    xhr.onerror = function () { done('Sem conexão com o servidor de pagamento.'); };
    xhr.ontimeout = function () { done('O servidor demorou demais para responder.'); };
    var corpo = { metodo: metodo, produto: produto, video_id: uploaded ? uploaded.id : '', chave: uploaded ? uploaded.chave : '' };
    if (produto === 'pacote5') {
      corpo.videos = packProntos().map(function (it) { return { video_id: it.up.id, chave: it.up.chave }; });
      corpo.video_id = corpo.videos.length ? corpo.videos[0].video_id : ''; corpo.chave = corpo.videos.length ? corpo.videos[0].chave : '';
    }
    xhr.send(JSON.stringify(corpo));
  }

  function iniciarPagamento(m) {
    var metodo = m === 'pix' ? 'pix' : 'cartao';
    if (siteManutencao) { toast(MSG_MANUT); return; }
    if (payBusy) return;
    if (produto === 'pacote5') {
      if (!packPodeMelhorar()) { toast(packDica()); return; }
    } else if (!uploaded) {
      toast(isSample ? 'Esse é só um exemplo. Para pagar, envie o seu próprio vídeo (MP4 ou MOV, até 15 segundos).' : 'Envie o seu vídeo antes de pagar.');
      $('#enviar').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    payBusy = true; lastMethod = metodo; lastProduto = produto;
    $('#payWaitMet').textContent = NOMES[metodo];
    $('#payWaitMsg').textContent = 'Criando seu pagamento…';
    showPane('wait'); openModal();
    criarPagamento(metodo, function (err, url) {
      if (!err) {
        $('#payWaitMsg').textContent = 'Abrindo a página de pagamento…';
        window.location.href = url;
        return;
      }
      payBusy = false; packRender();
      if (window.console) console.warn('Nitidez: falha ao criar pagamento:', err);
      var a = $('#payManual');
      if (siteManutencao) {
        $('#payErrMsg').textContent = err || MSG_MANUT;
        a.hidden = true;
        $('#payManualWarn').hidden = true; $('#payManualFine').hidden = true;
        showPane('err');
        return;
      }
      /* plano B: link manual da InfinitePay. Ele não leva o vídeo, então avisamos antes. */
      $('#payErrMsg').textContent = 'Não foi possível iniciar o pagamento agora. Tente de novo em instantes.';
      /* o link manual cobra o valor de 1 vídeo; não serve para o pacote */
      var manual = !!CFG.linkManual && lastProduto !== 'pacote5';
      a.hidden = !manual;
      $('#payManualWarn').hidden = !manual; $('#payManualFine').hidden = !manual;
      if (manual) a.href = CFG.linkManual;
      showPane('err');
    });
  }

  $$('[data-close]').forEach(function (el) { el.addEventListener('click', closeModal); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!modal.hidden) closeModal();
    else if (!$('#loginModal').hidden) closeLogin();
    else if (!$('#adminView').hidden) closeAdmin();
  });
  $('#payRetry').addEventListener('click', function () { selectProduct(lastProduto); iniciarPagamento(lastMethod); });

  /* ---------- contato (config.js) ---------- */
  (function () {
    var em = $('#cfgEmail');
    if (em && CFG.email) { em.href = 'mailto:' + CFG.email; em.textContent = CFG.email; }
    var w = CFG.whatsapp || {}, box = $('#cfgWhats');
    var dig = String(w.numero || '').replace(/\D/g, '');
    if (box && dig.length >= 12) {
      box.classList.remove('is-prov');
      box.innerHTML = '<span class="foot-c-l">WhatsApp</span><a class="foot-c-v" target="_blank" rel="noopener" href="https://wa.me/' + dig + '"></a>';
      $('a', box).textContent = w.exibir || ('+' + dig);
    }
  })();

  function fakeDownload() {
    toast('Protótipo: aqui o vídeo em 1080p Full HD seria baixado. Nenhum arquivo é gerado nesta demonstração.');
  }
  $('#dlBtn').addEventListener('click', fakeDownload);

  /* ---------- pacote de 5 vídeos: créditos guardados no servidor; aqui só fica o código ---------- */
  var PKG_KEY = 'n10_pacote', pkgInfo = null;
  function getPkgCode() { try { return localStorage.getItem(PKG_KEY) || ''; } catch (e) { return ''; } }
  function setPkgCode(c) { try { if (c) localStorage.setItem(PKG_KEY, c); else localStorage.removeItem(PKG_KEY); } catch (e) {} }
  function pkgMsg(t) { var m = $('#pkgMsg'); m.textContent = t || ''; m.hidden = !t; }
  function fmtData(ts) { try { return new Date(ts * 1000).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }); } catch (e) { return ''; } }
  function pkgApi(acao, corpo, cb) {
    postJSON('api/pacote.php?acao=' + acao, corpo, function (st, j) { cb(st, j); });
  }
  function renderPkg() {
    var box = $('#pkgUse');
    var ok = pkgInfo && pkgInfo.restantes > 0 && !pkgInfo.expirado && uploaded && produto !== 'pacote5';
    box.hidden = !ok;
    if (ok) {
      var n = pkgInfo.restantes;
      $('#pkgUseTxt').textContent = 'Você tem ' + n + (n === 1 ? ' crédito' : ' créditos') + ' no seu pacote (vale até ' + fmtData(pkgInfo.expira_em) + '). Use um neste vídeo, sem pagar de novo.';
    }
  }
  function refreshPkg() {
    pkgMsg('');
    var c = getPkgCode();
    if (!c) { pkgInfo = null; renderPkg(); return; }
    pkgApi('consultar', { codigo: c }, function (st, j) {
      if (j && j.ok) { pkgInfo = j; if (j.restantes <= 0) pkgMsg('Os créditos do seu pacote acabaram. Você pode comprar outro pacote ou pagar um vídeo avulso.'); else if (j.expirado) pkgMsg('Seu pacote venceu.'); }
      else if (j && j.codigo === 'pacote_nao_encontrado') { setPkgCode(''); pkgInfo = null; }
      renderPkg();
    });
  }
  $('#pkgHave').addEventListener('click', function () { var b = $('#pkgCodeBox'); b.hidden = !b.hidden; if (!b.hidden) $('#pkgCodeIn').focus(); });
  $('#pkgCodeOk').addEventListener('click', function () {
    var c = $('#pkgCodeIn').value.trim();
    if (!c) { pkgMsg('Digite o código do seu pacote.'); return; }
    pkgMsg('');
    pkgApi('consultar', { codigo: c }, function (st, j) {
      if (j && j.ok) { setPkgCode(j.codigo); pkgInfo = j; $('#pkgCodeBox').hidden = true; $('#pkgCodeIn').value = ''; renderPkg();
        if (j.restantes <= 0) pkgMsg('Os créditos deste pacote acabaram.'); else if (j.expirado) pkgMsg('Este pacote venceu.'); }
      else pkgMsg((j && j.erro) || 'Não foi possível conferir o código agora. Tente de novo.');
    });
  });
  $('#pkgUseBtn').addEventListener('click', function () {
    if (siteManutencao) { pkgMsg(MSG_MANUT); return; }
    if (!uploaded) { pkgMsg('Envie o seu vídeo antes de usar um crédito.'); return; }
    var btn = this; btn.disabled = true; pkgMsg('');
    pkgApi('usar', { codigo: getPkgCode(), video_id: uploaded.id, chave: uploaded.chave }, function (st, j) {
      if (j && j.ok && j.url) { window.location.href = j.url; return; }
      if (j && j.codigo === 'manutencao') { siteManutencao = true; aplicarManutencao(); }
      btn.disabled = false;
      pkgMsg((j && j.erro) || 'Não foi possível usar o crédito agora. Tente de novo.');
      if (j && (j.codigo === 'sem_creditos' || j.codigo === 'expirado')) refreshPkg();
    });
  });

  /* ---------- fotos grátis: 5 por dia por e-mail ---------- */
  var LIMIT = 5;
  function getQuota() {
    var u = currentUser();
    if (!u) return { d: today(), u: 0, logged: false };
    if (u.fotosData !== today()) {
      u.fotosData = today();
      u.fotosUsadas = 0;
      writeUser(u);
    }
    return { d: u.fotosData, u: u.fotosUsadas, logged: true };
  }
  function setQuota(q) {
    var u = currentUser();
    if (!u) return;
    u.fotosData = q.d;
    u.fotosUsadas = q.u;
    writeUser(u);
  }
  function renderQuota() {
    var q = getQuota();
    if (!q.logged) {
      $('#quotaText').textContent = 'Entre para usar 5 fotos grátis por dia';
      $$('#pips i').forEach(function (p) { p.classList.remove('used'); });
      $('#photoDrop').style.opacity = 1;
      return 0;
    }
    var left = Math.max(LIMIT - q.u, 0);
    $('#quotaText').textContent = left + ' de ' + LIMIT + ' restantes hoje';
    $$('#pips i').forEach(function (p, i) { p.classList.toggle('used', i < q.u); });
    $('#photoDrop').style.opacity = left === 0 ? .55 : 1;
    return left;
  }
  var photoMsg = $('#photoMsg');
  function say(m) { photoMsg.textContent = m; photoMsg.hidden = !m; }

  function watermark(canvas) {
    var ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    var fs = Math.max(18, Math.round(w / 22));
    ctx.save();
    ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 7);
    ctx.font = '700 ' + fs + 'px "DM Sans",Arial,sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1, fs / 18);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.strokeStyle = 'rgba(0,0,0,.28)';
    var stepY = fs * 3.2, stepX = fs * 11, span = Math.hypot(w, h);
    for (var y = -span; y < span; y += stepY) {
      var off = (Math.round(y / stepY) % 2) * stepX / 2;
      for (var x = -span; x < span; x += stepX) {
        ctx.strokeText('Nitidez 10 Pro', x + off, y); ctx.fillText('Nitidez 10 Pro', x + off, y);
      }
    }
    ctx.restore();
  }

  function processPhoto(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var iw = img.naturalWidth, ih = img.naturalHeight, longest = Math.max(iw, ih);
        var scale = Math.min(2, 1920 / longest);
        var cw = Math.round(iw * scale), ch = Math.round(ih * scale);
        var c = document.createElement('canvas'); c.width = cw; c.height = ch;
        var ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        try { ctx.filter = 'contrast(1.06) saturate(1.08)'; } catch (e) {}
        ctx.drawImage(img, 0, 0, cw, ch);
        try { ctx.filter = 'none'; } catch (e) {}
        watermark(c);
        URL.revokeObjectURL(url);
        resolve({ canvas: c, iw: iw, ih: ih, cw: cw, ch: ch });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('img')); };
      img.src = url;
    });
  }

  function addResult(file, r) {
    $('#resultsEmpty').hidden = true;
    var box = document.createElement('figure'); box.className = 'res'; box.style.margin = 0;
    box.appendChild(r.canvas);
    var m = document.createElement('figcaption'); m.className = 'res-m';
    var s = document.createElement('strong'); s.textContent = file.name;
    var d = document.createElement('span'); d.textContent = r.iw + '×' + r.ih + ' → ' + r.cw + '×' + r.ch + ' · prévia com marca d\'água';
    m.appendChild(s); m.appendChild(d); box.appendChild(m);
    var res = $('#results'); res.insertBefore(box, res.children[1] || null);
  }

  var busy = false;
  function handlePhotos(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    requireLogin(function () {
      if (busy) return;
      var left = renderQuota();
      if (left <= 0) { say('Você usou as 5 fotos grátis de hoje neste e-mail. Volte amanhã ou melhore um vídeo.'); return; }
      var imgs = files.filter(function (f) { return /^image\/(jpeg|png|webp)$/.test(f.type); });
      var skipped = files.length - imgs.length;
      var take = imgs.slice(0, left), over = imgs.length - take.length;
      if (!take.length) { say('Formato não aceito. Envie fotos JPG, PNG ou WebP.'); return; }
      busy = true; say('Melhorando ' + take.length + (take.length > 1 ? ' fotos…' : ' foto…'));
      var chain = Promise.resolve(), ok = 0;
      take.forEach(function (f) {
        chain = chain.then(function () {
          return processPhoto(f).then(function (r) {
            var q = getQuota(); q.u++; setQuota(q); ok++;
            addResult(f, r); renderQuota();
          }, function () { skipped++; });
        });
      });
      chain.then(function () {
        busy = false;
        var parts = [ok + (ok === 1 ? ' foto melhorada.' : ' fotos melhoradas.')];
        if (over > 0) parts.push(over + (over === 1 ? ' ficou de fora' : ' ficaram de fora') + ' por causa do limite diário deste e-mail.');
        if (skipped > 0) parts.push(skipped + ' não pôde ser lida (use JPG, PNG ou WebP).');
        say(parts.join(' '));
        renderQuota();
        renderAdmin();
      });
    });
  }
  var pIn = $('#photoInput');
  pIn.addEventListener('change', function () { handlePhotos(pIn.files); pIn.value = ''; });
  wireDrop($('#photoDrop'), handlePhotos, pIn, $('#pickPhotos'));
  $('#resetQuota').addEventListener('click', function () {
    requireLogin(function () {
      setQuota({ d: today(), u: 0 }); renderQuota(); renderAdmin();
      say('Contador deste e-mail zerado (apenas no protótipo).');
    });
  });

  /* ---------- admin ?admin=1 ---------- */
  function csvEscape(v) {
    v = String(v == null ? '' : v);
    if (/[",\n;]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
    return v;
  }
  function renderAdmin() {
    var list = loadUsers().slice().sort(function (a, b) { return (b.ultimoAcesso || '').localeCompare(a.ultimoAcesso || ''); });
    var body = $('#adminBody');
    body.innerHTML = '';
    if (!list.length) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 5; td.className = 'empty';
      td.textContent = 'Nenhum e-mail cadastrado ainda neste navegador.';
      tr.appendChild(td); body.appendChild(tr);
      return;
    }
    list.forEach(function (u) {
      var used = (u.fotosData === today()) ? (u.fotosUsadas || 0) : 0;
      var tr = document.createElement('tr');
      [u.email, u.nome || '—', fmtWhen(u.cadastro), fmtWhen(u.ultimoAcesso), used + ' de 5'].forEach(function (val) {
        var td = document.createElement('td'); td.textContent = val; tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }
  function openAdmin(push) {
    renderAdmin();
    $('#adminView').hidden = false;
    document.body.style.overflow = 'hidden';
    if (push && window.history && history.pushState) {
      var u = new URL(location.href);
      if (u.searchParams.get('admin') !== '1') { u.searchParams.set('admin', '1'); history.pushState({}, '', u); }
    }
  }
  function closeAdmin() {
    $('#adminView').hidden = true;
    if ($('#modal').hidden && $('#loginModal').hidden) document.body.style.overflow = '';
    if (window.history && history.pushState) {
      var u = new URL(location.href);
      if (u.searchParams.has('admin')) { u.searchParams.delete('admin'); history.pushState({}, '', u); }
    }
  }
  $('#adminLink').addEventListener('click', function (e) {
    e.preventDefault();
    openAdmin(true);
  });
  $('#closeAdmin').addEventListener('click', closeAdmin);
  $('#exportCsv').addEventListener('click', function () {
    var list = loadUsers();
    var rows = ['e-mail;nome;data de cadastro;último acesso;fotos usadas hoje'];
    list.forEach(function (u) {
      var used = (u.fotosData === today()) ? (u.fotosUsadas || 0) : 0;
      rows.push([csvEscape(u.email), csvEscape(u.nome || ''), csvEscape(fmtWhen(u.cadastro)), csvEscape(fmtWhen(u.ultimoAcesso)), used].join(';'));
    });
    var blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nitidez10pro-emails.csv';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  if (new URL(location.href).searchParams.get('admin') === '1') openAdmin(false);

  window.addEventListener('popstate', function () {
    if (new URL(location.href).searchParams.get('admin') === '1') openAdmin(false);
    else if (!$('#adminView').hidden) {
      $('#adminView').hidden = true;
      if ($('#modal').hidden && $('#loginModal').hidden) document.body.style.overflow = '';
    }
  });

  function aplicarManutencao() {
    document.body.classList.toggle('is-manutencao', !!siteManutencao);
    ['avisoManutencao', 'avisoManutencaoPago'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = !siteManutencao;
    });
    var pay = $('#payBtn');
    var use = $('#pkgUseBtn');
    if (siteManutencao) {
      if (pay) pay.disabled = true;
      if (use) use.disabled = true;
    } else {
      if (use) use.disabled = false;
      packRender();
    }
  }
  function checarManutencao() {
    var x = new XMLHttpRequest();
    x.open('GET', 'api/status-site.php');
    x.timeout = 8000;
    x.onload = function () {
      var j = null; try { j = JSON.parse(x.responseText); } catch (e) {}
      if (j && typeof j.manutencao === 'boolean') {
        siteManutencao = !!j.manutencao;
        aplicarManutencao();
      }
    };
    x.send();
  }
  aplicarManutencao();
  checarManutencao();
  renderSession();
})();
