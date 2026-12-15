import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, Badge, Aviso, erroDeSchema, fmtDate, fmtDateTime, semAcento } from './ui.jsx';

// Campanhas Meta Ads e Google Ads: nome, status e vigência, valor gasto e os 3 resultados que mais importam
// para cada campanha (escolhidos pelo tipo de resultado que ela gera: compras, leads, conversas, conversões ou cliques).
// Dados gravados pelo n8n nas tabelas campanhas_ads e campanhas_ads_dia (migração 20261214200000).
// periodo: '7' | '30' | '90' | 'todos'. Sem periodo, mostra o próprio seletor.
// vendas: pedidos da view infoprodutos_vendas, para contar vendas Cakto com utm_campaign igual à campanha.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const pct = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const PERIODOS = [['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['todos', 'Tudo']];
const PLAT = { meta: { label: 'Meta', cor: '#1877f2' }, google: { label: 'Google', cor: '#ea4335' } };
const STATUS = { ativa: { label: 'Ativa', cor: '#16a34a' }, pausada: { label: 'Pausada', cor: '#d97706' }, encerrada: { label: 'Encerrada', cor: '#6b7280' } };
const chave = (s) => semAcento(s).replace(/[^a-z0-9]/g, '');

// Os 3 resultados principais de uma campanha, a partir das somas do período.
export function resultadosPrincipais(c, s) {
  const r = s.r;
  const custo = (q) => (q > 0 ? brl(s.gasto / q) : '—');
  const ctr = s.impressoes ? pct((s.cliques / s.impressoes) * 100) : '—';
  const obj = String(c.objetivo || '').toUpperCase();
  if (r.compras > 0) return [['Compras', num(r.compras)], ['Custo por compra', custo(r.compras)], ['Retorno (ROAS)', s.gasto && r.valor_compras ? (r.valor_compras / s.gasto).toFixed(2).replace('.', ',') + 'x' : '—']];
  if (r.leads > 0) return [['Leads', num(r.leads)], ['Custo por lead', custo(r.leads)], ['Cliques no link', num(r.cliques_link || s.cliques)]];
  if (r.conversas > 0) return [['Conversas iniciadas', num(r.conversas)], ['Custo por conversa', custo(r.conversas)], ['Alcance', num(s.alcance)]];
  if (r.conversoes > 0) return [['Conversões', num(r.conversoes)], ['Custo por conversão', custo(r.conversoes)], ['Cliques', num(s.cliques)]];
  if (/AWARENESS|REACH|BRAND|VIDEO/.test(obj)) return [['Alcance', num(s.alcance || s.impressoes)], ['CPM (mil impressões)', s.impressoes ? brl((s.gasto / s.impressoes) * 1000) : '—'], ['Impressões', num(s.impressoes)]];
  const cl = r.cliques_link || s.cliques;
  return [['Cliques no link', num(cl)], ['Custo por clique', custo(cl)], ['CTR', ctr]];
}

export default function CampanhasAds({ periodo: periodoFixo, vendas = [] }) {
  const [camp, setCamp] = useState([]);
  const [dias, setDias] = useState([]);
  const [erro, setErro] = useState('');
  const [pendente, setPendente] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [periodoProprio, setPeriodoProprio] = useState('30');
  const [plat, setPlat] = useState('');
  const [verTodas, setVerTodas] = useState(false);
  const periodo = periodoFixo || periodoProprio;

  useEffect(() => {
    (async () => {
      const [c, d] = await Promise.all([
        supabase.from('campanhas_ads').select('*'),
        supabase.from('campanhas_ads_dia').select('plataforma,campanha_id,data,gasto,impressoes,alcance,cliques,resultados').order('data', { ascending: false }).limit(10000),
      ]);
      setCarregando(false);
      if (erroDeSchema(c.error) || erroDeSchema(d.error)) { setPendente(true); return; }
      if (c.error || d.error) { setErro((c.error || d.error).message); return; }
      setCamp(c.data || []); setDias(d.data || []);
    })();
  }, []);

  const desde = periodo === 'todos' ? '' : new Date(Date.now() - (Number(periodo) - 1) * 86400000).toLocaleDateString('sv-SE');

  const linhas = useMemo(() => {
    const soma = {};
    dias.filter(x => !desde || x.data >= desde).forEach(x => {
      const k = x.plataforma + ':' + x.campanha_id;
      const s = soma[k] = soma[k] || { gasto: 0, impressoes: 0, alcance: 0, cliques: 0, r: {} };
      s.gasto += Number(x.gasto || 0); s.impressoes += Number(x.impressoes || 0);
      s.alcance += Number(x.alcance || 0); // alcance diário somado: aproximação (a plataforma desconta repetidas)
      s.cliques += Number(x.cliques || 0);
      Object.entries(x.resultados || {}).forEach(([m, v]) => { s.r[m] = (s.r[m] || 0) + Number(v || 0); });
    });
    const vendasPorCampanha = {};
    vendas.filter(v => v.situacao === 'pago' && v.utm_campaign && (!desde || (v.created_at || '') >= desde)).forEach(v => {
      const k = chave(v.utm_campaign); vendasPorCampanha[k] = vendasPorCampanha[k] || { n: 0, valor: 0 };
      vendasPorCampanha[k].n += 1; vendasPorCampanha[k].valor += Number(v.valor || 0);
    });
    return camp.map(c => {
      const s = soma[c.plataforma + ':' + c.campanha_id] || { gasto: 0, impressoes: 0, alcance: 0, cliques: 0, r: {} };
      const vc = vendasPorCampanha[chave(c.nome)] || vendasPorCampanha[chave(c.campanha_id)] || null;
      return { c, s, top: resultadosPrincipais(c, s), vendasCrm: vc };
    })
      .filter(l => !plat || l.c.plataforma === plat)
      .sort((a, b) => (a.c.status === 'ativa' ? 0 : 1) - (b.c.status === 'ativa' ? 0 : 1) || b.s.gasto - a.s.gasto);
  }, [camp, dias, vendas, desde, plat]);

  const relevantes = linhas.filter(l => l.c.status === 'ativa' || l.s.gasto > 0);
  const mostrar = verTodas ? linhas : relevantes;
  const gasto = (p) => linhas.filter(l => !p || l.c.plataforma === p).reduce((t, l) => t + l.s.gasto, 0);
  const ultima = camp.reduce((m, c) => (c.atualizado_em > m ? c.atualizado_em : m), '');
  const sel = { padding: 8, border: '1px solid #d1d5db', borderRadius: 6 };
  const th = { textAlign: 'left', fontSize: 11, color: '#6b7280', fontWeight: 600, padding: '6px 8px', borderBottom: '1px solid #e5e7eb', whiteSpace: 'nowrap' };
  const td = { padding: '10px 8px', borderBottom: '1px solid #f3f4f6', fontSize: 13, verticalAlign: 'top' };

  const vigencia = (c) => {
    if (!c.inicio && !c.fim) return '';
    if (c.fim) return `${fmtDate(c.inicio)} a ${fmtDate(c.fim)}`;
    const d = Math.floor((Date.now() - new Date(c.inicio + 'T12:00:00').getTime()) / 86400000);
    return `desde ${fmtDate(c.inicio)}${c.status === 'ativa' && d >= 0 ? ` (${d} dia${d === 1 ? '' : 's'})` : ''}`;
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
        <div>
          <div style={{ fontWeight: 700 }}>Campanhas Meta e Google</div>
          <div style={{ fontSize: 12, color: '#6b7280' }}>{ultima ? `Atualizado em ${fmtDateTime(ultima)}` : 'Gasto e resultados por campanha'}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!periodoFixo && <select value={periodoProprio} onChange={e => setPeriodoProprio(e.target.value)} style={sel}>{PERIODOS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
          <select value={plat} onChange={e => setPlat(e.target.value)} style={sel}><option value="">Meta e Google</option><option value="meta">Só Meta</option><option value="google">Só Google</option></select>
        </div>
      </div>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {pendente && <Aviso tipo="atencao">As tabelas de campanhas ainda não existem no banco (migração 20261214200000 pendente).</Aviso>}
      {carregando && <div style={{ color: '#9ca3af', fontSize: 13 }}>Carregando campanhas...</div>}
      {!carregando && !pendente && !erro && camp.length === 0 && (
        <div style={{ color: '#6b7280', fontSize: 13 }}>Ainda não chegou nenhuma campanha. Assim que as contas de anúncio da Meta e do Google forem ligadas ao n8n, elas aparecem aqui sozinhas (atualiza a cada 3 horas).</div>
      )}

      {camp.length > 0 && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginBottom: 12 }}>
          {[['Gasto no período', brl(gasto(''))], ['Meta', brl(gasto('meta'))], ['Google', brl(gasto('google'))], ['Campanhas ativas', linhas.filter(l => l.c.status === 'ativa').length]].map(([l, v]) => (
            <div key={l} style={{ background: '#f9fafb', borderRadius: 8, padding: '8px 10px' }}>
              <div style={{ fontSize: 16, fontWeight: 700 }}>{v}</div><div style={{ fontSize: 11, color: '#6b7280' }}>{l}</div>
            </div>))}
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
            <thead><tr>
              <th style={th}>Campanha</th><th style={th}>Status e vigência</th><th style={{ ...th, textAlign: 'right' }}>Gasto</th>
              <th style={th}>Resultado 1</th><th style={th}>Resultado 2</th><th style={th}>Resultado 3</th>
            </tr></thead>
            <tbody>
              {mostrar.map(({ c, s, top, vendasCrm }) => (
                <tr key={c.plataforma + c.campanha_id}>
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{c.nome || c.campanha_id}</div>
                    <div style={{ marginTop: 4 }}><Badge label={PLAT[c.plataforma]?.label || c.plataforma} color={PLAT[c.plataforma]?.cor || '#6b7280'} /></div>
                    {vendasCrm && <div style={{ fontSize: 12, color: '#15803d', marginTop: 4 }}>{vendasCrm.n} venda(s) na Cakto com esta campanha · {brl(vendasCrm.valor)}</div>}
                  </td>
                  <td style={td}>
                    <Badge label={STATUS[c.status]?.label || c.status || '—'} color={STATUS[c.status]?.cor || '#6b7280'} />
                    <div style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>{vigencia(c)}</div>
                  </td>
                  <td style={{ ...td, textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>{brl(s.gasto)}</td>
                  {top.map(([l, v]) => (
                    <td key={l} style={td}><div style={{ fontWeight: 700 }}>{v}</div><div style={{ fontSize: 11, color: '#6b7280' }}>{l}</div></td>
                  ))}
                </tr>))}
              {mostrar.length === 0 && <tr><td style={{ ...td, color: '#9ca3af' }} colSpan={6}>Nenhuma campanha ativa ou com gasto no período.</td></tr>}
            </tbody>
          </table>
        </div>
        {linhas.length > relevantes.length && (
          <button type="button" onClick={() => setVerTodas(!verTodas)} style={{ background: 'none', border: 'none', padding: 0, color: '#9a7a2c', textDecoration: 'underline', fontSize: 13, cursor: 'pointer', marginTop: 10 }}>
            {verTodas ? 'Mostrar só ativas e com gasto' : `Ver também as ${linhas.length - relevantes.length} paradas sem gasto no período`}
          </button>)}
      </>}
    </Card>
  );
}
