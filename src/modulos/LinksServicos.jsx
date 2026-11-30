import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { criarQuizAvulso } from '../lib/api.js';
import { linkDoQuiz } from './quizConsultoria.js';
import { Card, BtnPrimary, BtnSecondary, SeletorCliente, Aviso } from './ui.jsx';

// Todos os serviços num lugar só: link do quiz, link de pagamento (Cakto) e cortesia.
const QUIZ_DO_SERVICO = { personal_stylist: 'completo', my_consultora: 'consultivo', orcamento: 'orcamento', curadoria_tecidos: 'tecido', my_personal_stylist: 'mps', stylist_cerimonial: 'cerimonial' };
const INCLUI = {
  personal_stylist: 'Para uma ocasião. Raio X incluso no mesmo questionário.',
  my_personal_stylist: 'Consultoria de imagem e guarda-roupa. Raio X no questionário + Minha Paleta.',
  my_consultora: 'Atendimento e criação. Sem Raio X e sem dossiê.',
  raio_x: 'Avulso: autoconhecimento, estilo, biotipo e dossiê próprio.',
  my_paleta: 'Link de acesso pessoal: sai na compra ou na cortesia.',
};
const INFOPRODUTO = { raio_x: 'raio_x', my_paleta: 'minha_paleta' };
const brl = (v) => Number(v) ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Gratuito';

async function linkRaioX(cliente) {
  const { data: prod, error: e1 } = await supabase.from('infoprodutos').select('id').eq('slug', 'raio_x').single();
  if (e1) return { error: e1.message };
  const { data: ex } = await supabase.from('infoproduto_clientes').select('quiz_token').eq('produto_id', prod.id).eq('cliente_id', cliente.id).in('status', ['lead', 'comprou']).order('created_at', { ascending: false }).limit(1);
  if (ex?.[0]?.quiz_token) return { url: `${window.location.origin}/?raiox=${ex[0].quiz_token}` };
  const { data, error } = await supabase.from('infoproduto_clientes').insert({ produto_id: prod.id, cliente_id: cliente.id, nome: cliente.nome, telefone: cliente.telefone || null, email: cliente.email || null, origem: 'CRM', status: 'comprou', comprado_em: new Date().toISOString() }).select('quiz_token').single();
  return error ? { error: error.message } : { url: `${window.location.origin}/?raiox=${data.quiz_token}` };
}

export default function LinksServicos({ clientes, clienteInicial = '', onRecarregar, onNavegar }) {
  const [servicos, setServicos] = useState([]);
  const [cid, setCid] = useState(clienteInicial);
  const [links, setLinks] = useState({});
  const [editando, setEditando] = useState(null);
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const cliente = clientes.find(c => c.id === cid);

  async function carregar() {
    const { data, error } = await supabase.from('servicos').select('*').eq('ativo', true).order('preco_base');
    if (error) setErro(error.message); else setServicos(data || []);
  }
  useEffect(() => { carregar(); }, []);
  useEffect(() => { setLinks({}); }, [cid]);

  async function copiar(url, msg = 'Link copiado.') {
    try { await navigator.clipboard.writeText(url); setAviso(msg); } catch { setAviso(url); }
  }
  const mostrar = (slug, lista) => setLinks(l => ({ ...l, [slug]: lista }));

  async function gerarQuiz(s) {
    setErro(''); setAviso(''); setOcupado('q' + s.slug);
    let url, falha;
    if (s.slug === 'raio_x') {
      if (!cliente) falha = 'Escolha a cliente para gerar o link do Raio X.';
      else { const r = await linkRaioX(cliente); url = r.url; falha = r.error; }
    } else {
      const { data, error } = await criarQuizAvulso({ cliente: cliente || null, tipoQuiz: QUIZ_DO_SERVICO[s.slug] });
      falha = error?.message; if (data) url = linkDoQuiz(data.token);
    }
    setOcupado('');
    if (falha) { setErro(falha); return; }
    mostrar(s.slug, [{ nome: 'Quiz', url }]); await copiar(url, 'Link do quiz copiado.'); onRecarregar?.();
  }
  async function cortesia(s) {
    if (!cliente) { setErro('Escolha a cliente para dar a cortesia.'); return; }
    if (!window.confirm(`Liberar ${s.nome} como cortesia (sem cobrança) para ${cliente.nome}?`)) return;
    setErro(''); setAviso(''); setOcupado('c' + s.slug);
    const { data, error } = await supabase.rpc('cortesia_gerar', { p_cliente_id: cliente.id, p_slug: s.slug });
    setOcupado('');
    if (error || !data?.ok) { setErro(error?.message || data?.erro || 'Não consegui gerar a cortesia.'); return; }
    mostrar(s.slug, data.links);
    setAviso(`Cortesia criada (${data.os || s.nome}). Copie os links abaixo e envie à cliente.${data.sem_email ? ' Falta o e-mail dela para liberar a Minha Paleta.' : ''}`);
    onRecarregar?.();
  }
  async function salvarCheckout() {
    const url = editando.url.trim();
    if (url && !url.startsWith('https://pay.cakto.com.br/')) { setErro('O link precisa começar com https://pay.cakto.com.br/'); return; }
    const { error } = await supabase.from('servicos').update({ checkout_url: url || null }).eq('slug', editando.slug);
    if (!error && INFOPRODUTO[editando.slug]) await supabase.from('infoprodutos').update({ checkout_url: url || null }).eq('slug', INFOPRODUTO[editando.slug]);
    if (error) { setErro(error.message); return; }
    setEditando(null); setErro(''); setAviso('Link da Cakto salvo.'); carregar();
  }

  return (
    <Card style={{ marginBottom: 16 }}>
      <h3 style={{ fontWeight: 700, marginBottom: 4 }}>Serviços: quiz, Cakto e cortesia</h3>
      <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>Escolha a cliente para as respostas caírem na ficha dela. Sem cliente, o quiz pede nome e WhatsApp.</p>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}{erro && <Aviso tipo="erro">{erro}</Aviso>}
      <SeletorCliente clientes={clientes} value={cid} onChange={setCid} onCadastrar={() => onNavegar?.('clientes')} />
      {servicos.map(s => (
        <div key={s.slug} style={{ padding: '10px 0', borderTop: '1px solid #f3f4f6' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <b style={{ fontSize: 14 }}>{s.nome}</b> <span style={{ color: '#c4a45a', fontSize: 13 }}>{brl(s.preco_base)}</span>
              {INCLUI[s.slug] && <div style={{ fontSize: 12, color: '#6b7280' }}>{INCLUI[s.slug]}</div>}
            </div>
            {s.slug !== 'my_paleta' && <BtnSecondary small disabled={!!ocupado} onClick={() => gerarQuiz(s)}>{ocupado === 'q' + s.slug ? 'Gerando...' : 'Link do quiz'}</BtnSecondary>}
            {s.checkout_url && <BtnSecondary small onClick={() => copiar(s.checkout_url, 'Link da Cakto copiado.')}>Copiar Cakto</BtnSecondary>}
            {Number(s.preco_base) > 0 && <BtnSecondary small onClick={() => setEditando({ slug: s.slug, url: s.checkout_url || '' })}>{s.checkout_url ? 'Editar Cakto' : '⚠ Falta link Cakto'}</BtnSecondary>}
            {Number(s.preco_base) > 0 && <BtnPrimary small disabled={!!ocupado} onClick={() => cortesia(s)}>{ocupado === 'c' + s.slug ? 'Gerando...' : 'Cortesia'}</BtnPrimary>}
          </div>
          {editando?.slug === s.slug && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <input value={editando.url} onChange={e => setEditando({ slug: s.slug, url: e.target.value })} placeholder="https://pay.cakto.com.br/..." style={{ flex: 1, minWidth: 220, padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }} />
              <BtnPrimary small onClick={salvarCheckout}>Salvar</BtnPrimary><BtnSecondary small onClick={() => setEditando(null)}>Cancelar</BtnSecondary>
            </div>
          )}
          {(links[s.slug] || []).map(l => (
            <div key={l.url} style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: '#6b7280', minWidth: 120 }}>{l.nome}</span>
              <input readOnly value={l.url} onFocus={e => e.target.select()} style={{ flex: 1, minWidth: 200, padding: '6px 8px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12, background: '#f9fafb' }} />
              <BtnSecondary small onClick={() => copiar(l.url)}>Copiar</BtnSecondary>
            </div>
          ))}
        </div>
      ))}
    </Card>
  );
}
