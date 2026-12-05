(function () {
  var SB = 'https://gfmvyujaxlwizmvwmcfm.supabase.co';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdmbXZ5dWpheGx3aXptdndtY2ZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4OTg4MjcsImV4cCI6MjA5NjQ3NDgyN30.KYlmOQXsYO0xtF7Y14M_8SM3jCoVkcU512K8C2F3izY';
  var app = document.getElementById('app');
  var m = location.pathname.match(/^\/b2b\/([a-z0-9-]{3,40})\/?$/i);
  var slug = m ? m[1].toLowerCase() : (new URLSearchParams(location.search).get('p') || '').toLowerCase();
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function msg(t) { app.innerHTML = ''; app.appendChild(el('p', 'info', t)); }
  function comParam(url, k, v) {
    try { var u = new URL(url); u.searchParams.set(k, v); return u.toString(); } catch (e) { return url; }
  }
  function brl(v) { return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) { msg('Link de indicação inválido.'); return; }
  try { localStorage.setItem('dasg_b2b', JSON.stringify({ slug: slug, em: Date.now() })); } catch (e) {}
  fetch(SB + '/rest/v1/rpc/parceiro_publico', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
    body: JSON.stringify({ p_slug: slug })
  }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.nome) { msg('Esta indicação não está ativa. Fale com a DAS G para receber um link atualizado.'); return; }
    app.innerHTML = '';
    app.appendChild(el('h1', null, 'Indicação de ' + d.nome));
    app.appendChild(el('p', 'intro', 'Produtos digitais da DAS G com entrega automática, feitos para grandes mulheres. Escolha o seu:'));
    (d.produtos || []).forEach(function (p) {
      var c = el('div', 'card');
      c.appendChild(el('h2', null, p.nome));
      if (Number(p.preco) > 0) c.appendChild(el('p', 'preco', brl(p.preco)));
      if (p.descricao) c.appendChild(el('p', null, p.descricao));
      var a = el('div', 'acoes');
      if (p.url_funil) { var k = el('a', 'conhecer', 'Conhecer'); k.href = comParam(p.url_funil, 'b2b', slug); a.appendChild(k); }
      if (p.checkout) { var b = el('a', 'comprar', 'Comprar'); b.href = comParam(comParam(p.checkout, 'utm_source', 'b2b-' + slug), 'src', 'b2b-' + slug); a.appendChild(b); }
      c.appendChild(a);
      app.appendChild(c);
    });
    if (!(d.produtos || []).length) app.appendChild(el('p', 'info', 'Nenhum produto disponível nesta indicação no momento.'));
  }).catch(function () { msg('Não foi possível carregar agora. Tente de novo em instantes.'); });
})();
