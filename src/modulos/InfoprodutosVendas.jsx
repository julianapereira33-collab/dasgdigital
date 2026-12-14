import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, Badge, Aviso, erroDeSchema, fmtDateTime } from './ui.jsx';
import CampanhasAds from './CampanhasAds.jsx';

// Aba "Vendas e origem" dos infoprodutos: pedidos da Cakto (view infoprodutos_vendas), situação,
// de onde veio cada venda (anúncio/utm, parceira B2B, afiliada Cakto) e o vínculo com serviço
// (Raio X incluso na Minha Estilista conta como entrega, com valor zero no infoproduto).
const SIT = {
  pago: { label: 'Pago', cor: '#16a34a' },
  aguardando: { label: 'Aguardando pagamento', cor: '#d97706' },
  reembolso: { label: 'Reembolso', cor: '#dc2626' },
  recusado: { label: 'Recusado', cor: '#9ca3af' },
};
const PERIODOS = [['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['todos', 'Tudo']];
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function origemDe(v) {
  if (v.incluso_em === 'minha_estilista') return 'Incluso na Minha Estilista';
  if (v.afiliado) return 'Afiliada Cakto';
  if (v.parceira_b2b) return `Parceira B2B: ${v.parceira_b2b}`;
  const s = (v.utm_source || '').toLowerCase();
  if (!s) return 'Direto (sem origem)';
  if (/^(fb|facebook|ig|instagram|meta)/.test(s)) return 'Anúncio Meta';
  if (/whats|wpp|zap/.test(s)) return 'WhatsApp';
  if (/google/.test(s)) return 'Google';
  return s;
}

export default function InfoprodutosVendas({ produtos = [], lista = [] }) {
  const [vendas, setVendas] = useState([]);
  const [erro, setErro] = useState('');
  const [pendente, setPendente] = useState(false);
  const [periodo, setPeriodo] = useState('90');
  const [filtroProd, setFiltroProd] = useState('');

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('infoprodutos_vendas').select('*').order('created_at', { ascending: false }).limit(2000);
      if (erroDeSchema(error)) { setPendente(true); return; }
      if (error) { setErro(error.message); return; }
      setVendas(data || []);
    })();
  }, []);

  const desde = periodo === 'todos' ? 0 : Date.now() - Number(periodo) * 86400000;
  const noPeriodo = vendas.filter(v => new Date(v.created_at).getTime() >= desde && (!filtroProd || v.produto_slug === filtroProd));
  const leadsNoPeriodo = lista.filter(i => new Date(i.created_at).getTime() >= desde);

  const porProduto = useMemo(() => produtos.filter(p => p.slug !== 'my_stylist' || vendas.some(v => v.produto_slug === 'my_stylist')).map(p => {
    const vs = noPeriodo.filter(v => v.produto_slug === p.slug);
    const pagos = vs.filter(v => v.situacao === 'pago');
    const avulsos = pagos.filter(v => !v.incluso_em);
    const leads = leadsNoPeriodo.filter(i => i.produto_id === p.id && ['lead', 'quiz_respondido'].includes(i.status)).length;
    return {
      p, pagos: avulsos.length, inclusos: pagos.length - avulsos.length,
      receita: avulsos.reduce((s, v) => s + Number(v.valor || 0), 0),
      aguardando: vs.filter(v => v.situacao === 'aguardando').length,
      reembolsos: vs.filter(v => v.situacao === 'reembolso').length,
      leads, conversao: leads + avulsos.length ? Math.round((avulsos.length / (leads + avulsos.length)) * 100) : null,
    };
  }), [produtos, noPeriodo, leadsNoPeriodo, vendas]);

  const porOrigem = useMemo(() => {
    const m = {};
    noPeriodo.filter(v => v.situacao === 'pago').forEach(v => {
      const o = origemDe(v); m[o] = m[o] || { vendas: 0, receita: 0 };
      m[o].vendas += 1; m[o].receita += Number(v.valor || 0);
    });
    return Object.entries(m).sort((a, b) => b[1].receita - a[1].receita || b[1].vendas - a[1].vendas);
  }, [noPeriodo]);

  if (pendente) return <Aviso tipo="atencao">A visão infoprodutos_vendas ainda não existe no banco (migração 20261206180000 pendente).</Aviso>;
  const nomeProd = (slug) => produtos.find(p => p.slug === slug)?.nome || slug || 'Outro';
  const sel = { padding: 8, border: '1px solid #d1d5db', borderRadius: 6 };

  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={periodo} onChange={e => setPeriodo(e.target.value)} style={sel}>{PERIODOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select value={filtroProd} onChange={e => setFiltroProd(e.target.value)} style={sel}><option value="">Todos os produtos</option>{produtos.map(p => <option key={p.id} value={p.slug}>{p.nome}</option>)}</select>
        <span style={{ fontSize: 12, color: '#6b7280' }}>Dados da Cakto. Comissão e pagamento de afiliadas ficam na Cakto; aqui só registro.</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 16 }}>
        {porProduto.filter(r => !filtroProd || r.p.slug === filtroProd).map(r => (
          <Card key={r.p.id} style={{ borderTop: '3px solid #c4a45a', padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <div style={{ fontWeight: 700 }}>{r.p.nome}</div>
              <div style={{ fontSize: 12, color: r.p.ativo ? '#16a34a' : '#9ca3af' }}>{r.p.ativo ? 'à venda' : 'inativo'}</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {[['Vendas', r.pagos], ['Receita', brl(r.receita)], ['Conversão', r.conversao == null ? '—' : `${r.conversao}%`],
                ['Leads', r.leads], ['Aguardando', r.aguardando], ['Reembolsos', r.reembolsos]].map(([l, v]) => (
                <div key={l} style={{ background: '#f9fafb', borderRadius: 8, padding: 6, textAlign: 'center' }}>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{v}</div><div style={{ fontSize: 10, color: '#6b7280' }}>{l}</div>
                </div>))}
            </div>
            {r.inclusos > 0 && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>Mais {r.inclusos} incluso(s) na Minha Estilista (sem valor no infoproduto).</div>}
          </Card>))}
      </div>

      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>De onde vieram as vendas</div>
        {porOrigem.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nenhuma venda paga no período.</div>}
        {porOrigem.map(([o, s]) => (
          <div key={o} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 14 }}>
            <span>{o}</span><span>{s.vendas} venda(s) · {brl(s.receita)}</span>
          </div>))}
      </Card>

      <CampanhasAds periodo={periodo} vendas={vendas} />

      <Card>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Pedidos ({noPeriodo.length})</div>
        {noPeriodo.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nenhum pedido no período.</div>}
        {noPeriodo.map(v => (
          <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '8px 0', borderBottom: '1px solid #f3f4f6', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{v.nome || 'Sem nome'}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{nomeProd(v.produto_slug)}{v.incluso_em ? ' · incluso na Minha Estilista' : ''} · {origemDe(v)}{v.utm_campaign ? ` · campanha ${v.utm_campaign}` : ''} · {fmtDateTime(v.created_at)}</div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Badge label={SIT[v.situacao]?.label || v.situacao} color={SIT[v.situacao]?.cor || '#6b7280'} />
              <span style={{ fontSize: 13, fontWeight: 600 }}>{v.incluso_em ? brl(v.valor_pedido) + ' (serviço)' : brl(v.valor)}</span>
            </div>
          </div>))}
      </Card>
    </div>
  );
}
