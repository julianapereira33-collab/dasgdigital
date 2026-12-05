import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { Card, Aviso } from './ui.jsx';

// Relatórios com dados reais: faturamento realizado (baixas + Cakto + Escola), orçamentos, OS e clientes.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n = (v) => Number(v) || 0;
const CAKTO_OK = ['paid', 'approved', 'completed'];

export default function Relatorios({ os, clientes }) {
  const [dados, setDados] = useState({ rec: [], cakto: [], escola: [], orc: [], pagar: [] });
  const [erro, setErro] = useState('');
  const [ano, setAno] = useState(String(new Date().getFullYear()));

  useEffect(() => {
    Promise.all([
      supabase.from('financeiro_receber').select('valor,valor_pago,status,pago_em,data_vencimento,categoria,ordem_servico_id'),
      supabase.from('pagamentos_cakto').select('cakto_id,status,produto,valor,created_at'),
      supabase.from('escola_pagamentos').select('cakto_id,valor,pago_em,created_at'),
      supabase.from('orcamentos').select('status,preco_final,aprovado_em,enviado_em,created_at'),
      supabase.from('financeiro_pagar').select('valor,valor_pago,status,pago_em,data_vencimento,categoria'),
    ]).then(([r, c, e, o, p]) => {
      const err = r.error || c.error || o.error || p.error; if (err) setErro(err.message);
      setDados({ rec: r.data || [], cakto: c.data || [], escola: e.error ? [] : (e.data || []), orc: o.data || [], pagar: p.data || [] });
    });
  }, []);

  const r = useMemo(() => {
    const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
    const idsCakto = new Set(dados.cakto.map(x => x.cakto_id).filter(Boolean));
    const caktoOk = dados.cakto.filter(x => CAKTO_OK.includes((x.status || '').toLowerCase()));
    const escola = dados.escola.filter(x => !x.cakto_id || !idsCakto.has(x.cakto_id));
    const porMes = meses.map(m => {
      const atelie = dados.rec.filter(x => x.status === 'pago' && (x.pago_em || x.data_vencimento || '').startsWith(m)).reduce((s, x) => s + n(x.valor_pago ?? x.valor), 0);
      const online = caktoOk.filter(x => (x.created_at || '').startsWith(m)).reduce((s, x) => s + n(x.valor), 0);
      const esc = escola.filter(x => (x.pago_em || x.created_at || '').startsWith(m)).reduce((s, x) => s + n(x.valor), 0);
      const desp = dados.pagar.filter(x => x.status === 'pago' && (x.pago_em || x.data_vencimento || '').startsWith(m)).reduce((s, x) => s + n(x.valor_pago ?? x.valor), 0);
      return { m, atelie, online, esc, total: atelie + online + esc, desp };
    });
    const totalAno = porMes.reduce((s, x) => s + x.total, 0);
    const despAno = porMes.reduce((s, x) => s + x.desp, 0);
    const aprovados = dados.orc.filter(x => x.aprovado_em && x.aprovado_em.startsWith(ano));
    const enviados = dados.orc.filter(x => (x.enviado_em || x.aprovado_em || '').startsWith(ano));
    const ticket = aprovados.length ? aprovados.reduce((s, x) => s + n(x.preco_final), 0) / aprovados.length : 0;
    const conversao = enviados.length ? Math.round(aprovados.length / enviados.length * 100) : 0;
    const produtos = {};
    caktoOk.filter(x => (x.created_at || '').startsWith(ano)).forEach(x => { const k = x.produto || 'Outro'; produtos[k] = (produtos[k] || 0) + n(x.valor); });
    return { porMes, totalAno, despAno, ticket, conversao, aprovados: aprovados.length, enviados: enviados.length, produtos: Object.entries(produtos).sort((a, b) => b[1] - a[1]) };
  }, [dados, ano]);

  const max = Math.max(1, ...r.porMes.map(x => Math.max(x.total, x.desp)));
  const abertas = os.filter(o => o.status_idx < TOTAL_ETAPAS).length;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Relatórios</h1>
        <select value={ano} onChange={e => setAno(e.target.value)} style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
          {[0, 1, 2].map(k => String(new Date().getFullYear() + 1 - k)).map(a => <option key={a}>{a}</option>)}
        </select>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Card><div style={{ fontSize: 20, fontWeight: 700, color: '#22c55e' }}>{brl(r.totalAno)}</div><div style={{ fontSize: 12, color: '#6b7280' }}>Faturamento recebido {ano}</div></Card>
        <Card><div style={{ fontSize: 20, fontWeight: 700, color: '#ef4444' }}>{brl(r.despAno)}</div><div style={{ fontSize: 12, color: '#6b7280' }}>Despesas pagas {ano}</div></Card>
        <Card><div style={{ fontSize: 20, fontWeight: 700, color: '#3b82f6' }}>{brl(r.totalAno - r.despAno)}</div><div style={{ fontSize: 12, color: '#6b7280' }}>Resultado de caixa</div></Card>
        <Card><div style={{ fontSize: 20, fontWeight: 700, color: '#c4a45a' }}>{brl(r.ticket)}</div><div style={{ fontSize: 12, color: '#6b7280' }}>Ticket médio ateliê ({r.aprovados} aprovados)</div></Card>
        <Card><div style={{ fontSize: 20, fontWeight: 700, color: '#6366f1' }}>{r.conversao}%</div><div style={{ fontSize: 12, color: '#6b7280' }}>Orçamentos aprovados / enviados</div></Card>
        <Card><div style={{ fontSize: 20, fontWeight: 700 }}>{abertas} · {clientes.length}</div><div style={{ fontSize: 12, color: '#6b7280' }}>OS abertas · clientes cadastradas</div></Card>
      </div>
      <Card style={{ marginBottom: 16 }}>
        <h3 style={{ fontWeight: 700, marginBottom: 12 }}>Entradas x saídas por mês</h3>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', height: 180, overflowX: 'auto' }}>
          {r.porMes.map(x => (
            <div key={x.m} style={{ flex: 1, minWidth: 34, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }} title={`Ateliê ${brl(x.atelie)} · Online ${brl(x.online)} · Escola ${brl(x.esc)} · Despesas ${brl(x.desp)}`}>
              <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 150 }}>
                <div style={{ width: 12, height: `${(x.total / max) * 150}px`, background: '#c4a45a', borderRadius: 2 }} />
                <div style={{ width: 12, height: `${(x.desp / max) * 150}px`, background: '#ef4444', borderRadius: 2 }} />
              </div>
              <span style={{ fontSize: 11, color: '#6b7280' }}>{x.m.slice(5)}</span>
            </div>))}
        </div>
        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>■ <span style={{ color: '#c4a45a' }}>entradas</span> (ateliê + Cakto + Escola) · ■ <span style={{ color: '#ef4444' }}>despesas pagas</span>. Passe o mouse para ver por canal.</div>
      </Card>
      <Card>
        <h3 style={{ fontWeight: 700, marginBottom: 12 }}>Vendas online por produto ({ano})</h3>
        {r.produtos.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nenhuma venda online no ano.</div>}
        {r.produtos.map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f3f4f6', fontSize: 14 }}><span>{k}</span><b>{brl(v)}</b></div>)}
      </Card>
    </div>
  );
}
