import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import PortaoFinanceira, { finLiberada, travarFinanceira } from './PortaoFinanceira.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, TabBar, Campo, Aviso, Drawer, fmtDate, erroDeSchema, SeletorCliente } from './ui.jsx';

// Financeiro real: lê financeiro_receber (gerado por Orçamento/OS/Pedido), financeiro_pagar,
// fornecedores e pagamentos_cakto (vendas online). Fica atrás da mesma senha da Agenda Financeira.

export const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n = (v) => Number(v) || 0;
const hojeISO = () => new Date().toLocaleDateString('sv-SE');
const mesDe = (d) => (d || '').slice(0, 7);
const nomeMes = (ym) => { const [a, m] = ym.split('-'); return new Date(+a, +m - 1, 15).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }); };
const somaMeses = (ym, k) => { const [a, m] = ym.split('-').map(Number); const d = new Date(a, m - 1 + k, 15); return d.toLocaleDateString('sv-SE').slice(0, 7); };
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar a migração 20261205050000 no Supabase. ' + e.message : (e?.message || String(e));

export const CATEGORIAS_PAGAR = { tecido: 'Tecidos', aviamento: 'Aviamentos', costureira: 'Costureira / mão de obra', aluguel: 'Aluguel e contas', marketing: 'Marketing e anúncios', sistemas: 'Sistemas e assinaturas', impostos: 'Impostos e taxas', retirada: 'Retirada / pró-labore', outros: 'Outros' };
export const CATEGORIAS_RECEBER = { atelie: 'Ateliê (OS)', venda: 'Venda de peça', consultoria: 'Consultoria', escola: 'Escola / cursos', digital: 'Produto digital', outros: 'Outros' };
const FORMAS = { pix: 'Pix', cartao: 'Cartão', cartao_rede: 'Cartão na maquininha (Rede)', link_asaas: 'Link de pagamento (Asaas)', cakto: 'Cakto (online)', boleto: 'Boleto', dinheiro: 'Dinheiro', transferencia: 'Transferência' };
const opts = (o) => Object.entries(o).map(([value, label]) => ({ value, label }));
// Cakto: status que contam como dinheiro que entrou / saiu
const CAKTO_PAGO = ['paid', 'approved', 'purchase_approved', 'completed'];
const CAKTO_ESTORNO = ['refunded', 'chargeback', 'refund', 'chargedback'];

const vencida = (r) => r.status !== 'pago' && r.data_vencimento && r.data_vencimento < hojeISO();

export default function Financeiro({ clientes, os }) {
  const [liberada, setLiberada] = useState(finLiberada());
  if (!liberada) return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>Financeiro</h1>
      <PortaoFinanceira onLiberar={() => setLiberada(true)} />
    </div>
  );
  return <FinanceiroAberto clientes={clientes} os={os} onTravar={() => { travarFinanceira(); setLiberada(false); }} />;
}

function FinanceiroAberto({ clientes, os, onTravar }) {
  const [aba, setAba] = useState('resumo');
  const [receber, setReceber] = useState([]);
  const [pagar, setPagar] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [cakto, setCakto] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [mes, setMes] = useState(hojeISO().slice(0, 7));
  const [editRec, setEditRec] = useState(null);
  const [editPag, setEditPag] = useState(null);
  const [editForn, setEditForn] = useState(null);

  const carregar = useCallback(async () => {
    const [r, p, f, c, esc] = await Promise.all([
      supabase.from('financeiro_receber').select('*').order('data_vencimento', { ascending: true }),
      supabase.from('financeiro_pagar').select('*').order('data_vencimento', { ascending: true }),
      supabase.from('fornecedores').select('*').order('nome'),
      supabase.from('pagamentos_cakto').select('id,cakto_id,evento,status,produto,valor,metodo,nome,email,telefone,cliente_id,created_at').order('created_at', { ascending: false }),
      // Escola (thread Escola): pagamentos desviados da Cakto para escola_pagamentos. Se a tabela não existir, ignora.
      supabase.from('escola_pagamentos').select('id,cakto_id,produto,valor,metodo,referencia,cliente_id,pago_em,created_at').order('pago_em', { ascending: false }),
    ]);
    const escola = esc.error ? [] : (esc.data || []);
    const idsCakto = new Set((c.data || []).map(x => x.cakto_id).filter(Boolean));
    const escolaComoCakto = escola.filter(x => !x.cakto_id || !idsCakto.has(x.cakto_id)).map(x => ({
      id: 'esc-' + x.id, cakto_id: x.cakto_id, evento: 'escola', status: 'paid', produto: (x.produto || 'Escola') + (x.referencia ? ` (${x.referencia === 'mensalidade' ? 'mensalidade' : '1º pagamento'})` : ''),
      valor: x.valor, metodo: x.metodo, cliente_id: x.cliente_id, created_at: x.pago_em || x.created_at, escola: true,
    }));
    const e = r.error || p.error || f.error || c.error;
    if (e) setErro(msgErro(e));
    setReceber(r.data || []); setPagar(p.data || []); setFornecedores(f.data || []); setCakto([...(c.data || []), ...escolaComoCakto].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const nomeCli = (id) => clientes.find(c => c.id === id)?.nome || '';
  const numOS = (id) => os.find(o => o.id === id)?.numero || '';
  const nomeForn = (id) => fornecedores.find(f => f.id === id)?.nome || '';

  // Cakto vira lançamento "recebido" (não grava nada: só leitura)
  const caktoMov = useMemo(() => cakto.map(c => {
    const st = (c.status || c.evento || '').toLowerCase();
    const sinal = CAKTO_PAGO.some(s => st.includes(s)) ? 1 : CAKTO_ESTORNO.some(s => st.includes(s)) ? -1 : 0;
    return { ...c, sinal, data: (c.created_at || '').slice(0, 10) };
  }).filter(c => c.sinal !== 0), [cakto]);

  // ── Indicadores do mês escolhido ──
  const ind = useMemo(() => {
    const recebidoMes = receber.filter(r => r.status === 'pago' && mesDe((r.pago_em || r.data_vencimento || '')) === mes).reduce((s, r) => s + n(r.valor_pago ?? r.valor), 0)
      + caktoMov.filter(c => mesDe(c.data) === mes).reduce((s, c) => s + c.sinal * n(c.valor), 0);
    const pagoMes = pagar.filter(p => p.status === 'pago' && mesDe((p.pago_em || p.data_vencimento || '')) === mes).reduce((s, p) => s + n(p.valor_pago ?? p.valor), 0);
    const aReceber = receber.filter(r => r.status !== 'pago').reduce((s, r) => s + n(r.valor), 0);
    const aPagar = pagar.filter(p => p.status !== 'pago').reduce((s, p) => s + n(p.valor), 0);
    const recVencidas = receber.filter(vencida);
    const pagVencidas = pagar.filter(vencida);
    return { recebidoMes, pagoMes, saldoMes: recebidoMes - pagoMes, aReceber, aPagar, recVencidas, pagVencidas };
  }, [receber, pagar, caktoMov, mes]);

  // ── Fluxo de caixa: 6 meses para trás + 3 à frente ──
  const fluxo = useMemo(() => {
    const base = hojeISO().slice(0, 7);
    const meses = Array.from({ length: 10 }, (_, i) => somaMeses(base, i - 6));
    return meses.map(m => {
      const entr = receber.filter(r => r.status === 'pago' && mesDe(r.pago_em || r.data_vencimento) === m).reduce((s, r) => s + n(r.valor_pago ?? r.valor), 0)
        + caktoMov.filter(c => mesDe(c.data) === m).reduce((s, c) => s + c.sinal * n(c.valor), 0);
      const said = pagar.filter(p => p.status === 'pago' && mesDe(p.pago_em || p.data_vencimento) === m).reduce((s, p) => s + n(p.valor_pago ?? p.valor), 0);
      const prevE = receber.filter(r => r.status !== 'pago' && mesDe(r.data_vencimento) === m).reduce((s, r) => s + n(r.valor), 0);
      const prevS = pagar.filter(p => p.status !== 'pago' && mesDe(p.data_vencimento) === m).reduce((s, p) => s + n(p.valor), 0);
      return { m, entr, said, prevE, prevS, atual: m === base };
    });
  }, [receber, pagar, caktoMov]);

  // ── Ações: receber ──
  async function baixaReceber(r) {
    const valor = window.prompt(`Valor recebido de ${nomeCli(r.cliente_id) || r.descricao || 'lançamento'}:`, String(n(r.valor)).replace('.', ','));
    if (valor == null) return;
    const v = Number(String(valor).replace(/\./g, '').replace(',', '.'));
    const { error } = await supabase.from('financeiro_receber').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: isNaN(v) ? n(r.valor) : v }).eq('id', r.id);
    if (error) { setErro(msgErro(error)); return; }
    setAviso('Recebimento registrado.'); carregar();
  }
  async function estornarReceber(r) {
    if (!window.confirm('Voltar este lançamento para "pendente"?')) return;
    const { error } = await supabase.from('financeiro_receber').update({ status: 'pendente', pago_em: null, valor_pago: null }).eq('id', r.id);
    if (error) { setErro(msgErro(error)); return; }
    carregar();
  }
  async function salvarReceber(f) {
    const linha = { descricao: f.descricao || null, valor: n(f.valor), data_vencimento: f.data_vencimento || null, cliente_id: f.cliente_id || null, ordem_servico_id: f.ordem_servico_id || null, forma: f.forma || null, categoria: f.categoria || null, parcela: f.parcela || null, departamento: f.departamento || null };
    const { error } = f.id ? await supabase.from('financeiro_receber').update(linha).eq('id', f.id) : await supabase.from('financeiro_receber').insert({ ...linha, status: 'pendente' });
    if (error) return msgErro(error);
    setEditRec(null); setAviso('Lançamento salvo.'); carregar(); return null;
  }
  async function excluirReceber(r) {
    if (r.orcamento_id || r.pedido_venda_id) { setErro('Esta parcela veio de um orçamento ou pedido. Ajuste por lá para não desencontrar os valores.'); return; }
    if (!window.confirm('Excluir este lançamento a receber?')) return;
    const { error } = await supabase.from('financeiro_receber').delete().eq('id', r.id);
    if (error) { setErro(msgErro(error)); return; }
    setEditRec(null); carregar();
  }

  // ── Ações: pagar ──
  async function salvarPagar(f) {
    const linha = { descricao: f.descricao || null, valor: n(f.valor), data_vencimento: f.data_vencimento || null, fornecedor_id: f.fornecedor_id || null, categoria: f.categoria || null, forma: f.forma || null, recorrente: !!f.recorrente, tipo_despesa: f.tipo_despesa || (f.recorrente ? 'fixa' : 'variavel'), departamento: f.departamento || null, ordem_servico_id: f.ordem_servico_id || null, observacoes: f.observacoes || null, updated_at: new Date().toISOString() };
    const { error } = f.id ? await supabase.from('financeiro_pagar').update(linha).eq('id', f.id) : await supabase.from('financeiro_pagar').insert({ ...linha, status: 'pendente' });
    if (error) return msgErro(error);
    setEditPag(null); setAviso('Conta salva.'); carregar(); return null;
  }
  async function pagarConta(p) {
    const valor = window.prompt(`Valor pago (${p.descricao || 'conta'}):`, String(n(p.valor)).replace('.', ','));
    if (valor == null) return;
    const v = Number(String(valor).replace(/\./g, '').replace(',', '.'));
    const { error } = await supabase.from('financeiro_pagar').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: isNaN(v) ? n(p.valor) : v }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    // Conta recorrente: já cria a do mês seguinte
    if (p.recorrente && p.data_vencimento) {
      const d = new Date(p.data_vencimento + 'T12:00:00'); d.setMonth(d.getMonth() + 1);
      const prox = d.toLocaleDateString('sv-SE');
      const jaTem = pagar.some(x => x.descricao === p.descricao && x.data_vencimento === prox);
      if (!jaTem) await supabase.from('financeiro_pagar').insert({ descricao: p.descricao, valor: p.valor, data_vencimento: prox, fornecedor_id: p.fornecedor_id, categoria: p.categoria, forma: p.forma, recorrente: true, tipo_despesa: p.tipo_despesa || 'fixa', departamento: p.departamento, observacoes: p.observacoes, status: 'pendente' });
    }
    setAviso(p.recorrente ? 'Pagamento registrado e a conta do próximo mês já foi criada.' : 'Pagamento registrado.'); carregar();
  }
  async function reabrirConta(p) {
    if (!window.confirm('Voltar esta conta para "pendente"?')) return;
    const { error } = await supabase.from('financeiro_pagar').update({ status: 'pendente', pago_em: null, valor_pago: null }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    carregar();
  }
  async function excluirConta(p) {
    if (!window.confirm('Excluir esta conta a pagar?')) return;
    const { error } = await supabase.from('financeiro_pagar').delete().eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    setEditPag(null); carregar();
  }

  // ── Ações: fornecedores ──
  async function salvarForn(f) {
    const linha = { nome: f.nome, tipo: f.tipo || null, contato: f.contato || null, telefone: f.telefone || null, email: f.email || null, documento: f.documento || null, cidade: f.cidade || null, site: f.site || null, observacoes: f.observacoes || null, ativo: f.ativo !== false };
    if (!linha.nome) return 'Informe o nome do fornecedor.';
    const { error } = f.id ? await supabase.from('fornecedores').update(linha).eq('id', f.id) : await supabase.from('fornecedores').insert(linha);
    if (error) return msgErro(error);
    setEditForn(null); setAviso('Fornecedor salvo.'); carregar(); return null;
  }

  const [filtroRec, setFiltroRec] = useState('abertos');
  const [filtroPag, setFiltroPag] = useState('abertos');
  const filtra = (lista, f) => lista.filter(x => f === 'todos' ? true : f === 'abertos' ? x.status !== 'pago' : f === 'vencidos' ? vencida(x) : f === 'pagos' ? x.status === 'pago' : true);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Financeiro</h1>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="month" value={mes} onChange={e => setMes(e.target.value || hojeISO().slice(0, 7))} style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
          <BtnSecondary small onClick={onTravar}>Travar</BtnSecondary>
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro} <button onClick={() => setErro('')} style={{ marginLeft: 8, border: 'none', background: 'none', cursor: 'pointer' }}>×</button></Aviso>}
      {aviso && <Aviso tipo="ok">{aviso} <button onClick={() => setAviso('')} style={{ marginLeft: 8, border: 'none', background: 'none', cursor: 'pointer' }}>×</button></Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 20 }}>
        <Indicador cor="#22c55e" valor={brl(ind.recebidoMes)} rotulo={`Entrou em ${nomeMes(mes)}`} />
        <Indicador cor="#ef4444" valor={brl(ind.pagoMes)} rotulo={`Saiu em ${nomeMes(mes)}`} />
        <Indicador cor={ind.saldoMes >= 0 ? '#3b82f6' : '#ef4444'} valor={brl(ind.saldoMes)} rotulo="Saldo do mês" />
        <Indicador cor="#f59e0b" valor={brl(ind.aReceber)} rotulo={`A receber${ind.recVencidas.length ? ` · ${ind.recVencidas.length} vencida(s)` : ''}`} />
        <Indicador cor="#b91c1c" valor={brl(ind.aPagar)} rotulo={`A pagar${ind.pagVencidas.length ? ` · ${ind.pagVencidas.length} vencida(s)` : ''}`} />
      </div>

      <TabBar active={aba} onChange={setAba} tabs={[
        { id: 'resumo', label: 'Fluxo de caixa' },
        { id: 'receber', label: 'A receber', count: ind.recVencidas.length },
        { id: 'pagar', label: 'A pagar', count: ind.pagVencidas.length },
        { id: 'cakto', label: 'Vendas online (Cakto e Escola)' },
        { id: 'analise', label: 'Análise do mês' },
        { id: 'fornecedores', label: 'Fornecedores' },
      ]} />
      {aba === 'analise' && <AnaliseMes mes={mes} receber={receber} pagar={pagar} cakto={cakto} />}

      {aba === 'resumo' && (
        <Card>
          <h3 style={{ fontWeight: 700, marginBottom: 4 }}>Fluxo de caixa mês a mês</h3>
          <p style={{ fontSize: 12, color: '#6b7280', marginBottom: 14 }}>Realizado = o que já foi dado baixa (inclui vendas aprovadas na Cakto, valor bruto). Previsto = parcelas e contas ainda em aberto com vencimento no mês.</p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ background: '#111' }}>{['Mês', 'Entradas', 'Saídas', 'Saldo realizado', 'Previsto entrar', 'Previsto sair', 'Saldo previsto'].map(h => <th key={h} style={{ padding: '8px 10px', textAlign: h === 'Mês' ? 'left' : 'right', color: '#c4a45a', fontWeight: 600 }}>{h}</th>)}</tr></thead>
              <tbody>
                {fluxo.map(l => (
                  <tr key={l.m} style={{ borderBottom: '1px solid #f3f4f6', background: l.atual ? '#fffdf7' : '#fff', fontWeight: l.atual ? 700 : 400 }}>
                    <td style={{ padding: '8px 10px' }}>{nomeMes(l.m)}{l.atual ? ' (atual)' : ''}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: '#16a34a' }}>{brl(l.entr)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: '#dc2626' }}>{brl(l.said)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{brl(l.entr - l.said)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: '#b45309' }}>{brl(l.prevE)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: '#b45309' }}>{brl(l.prevS)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right' }}>{brl(l.entr - l.said + l.prevE - l.prevS)}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>
          <h3 style={{ fontWeight: 700, margin: '20px 0 10px' }}>Despesas de {nomeMes(mes)} por categoria</h3>
          <PorCategoria itens={pagar.filter(p => mesDe(p.status === 'pago' ? (p.pago_em || p.data_vencimento) : p.data_vencimento) === mes)} rotulos={CATEGORIAS_PAGAR} campoValor={(p) => n(p.status === 'pago' ? (p.valor_pago ?? p.valor) : p.valor)} />
        </Card>
      )}

      {aba === 'receber' && (
        <div>
          <Barra filtro={filtroRec} setFiltro={setFiltroRec} onNovo={() => setEditRec({ data_vencimento: hojeISO(), categoria: 'atelie' })} rotuloNovo="Novo a receber" />
          {filtra(receber, filtroRec).length === 0 && <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Nada aqui. As parcelas nascem sozinhas quando um orçamento é aprovado ou um pedido é pago; use "Novo a receber" para lançamentos avulsos.</Card>}
          {filtra(receber, filtroRec).map(r => (
            <Card key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10, flexWrap: 'wrap', borderLeft: `4px solid ${r.status === 'pago' ? '#22c55e' : vencida(r) ? '#ef4444' : '#f59e0b'}` }}>
              <div style={{ minWidth: 220 }}>
                <div style={{ fontWeight: 600 }}>{nomeCli(r.cliente_id) || r.descricao || 'Lançamento'}</div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>{[numOS(r.ordem_servico_id), r.descricao, r.parcela, FORMAS[r.forma] || r.forma, CATEGORIAS_RECEBER[r.categoria]].filter(Boolean).join(' · ')}</div>
                <div style={{ fontSize: 12, color: vencida(r) ? '#dc2626' : '#9ca3af' }}>Venc.: {fmtDate(r.data_vencimento)}{r.pago_em ? ` · recebido em ${fmtDate(r.pago_em)}` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 16 }}>{brl(r.status === 'pago' ? (r.valor_pago ?? r.valor) : r.valor)}</span>
                <Badge label={r.status === 'pago' ? 'Recebido' : vencida(r) ? 'Vencida' : 'Pendente'} color={r.status === 'pago' ? '#22c55e' : vencida(r) ? '#ef4444' : '#f59e0b'} />
                {r.status !== 'pago' ? <BtnPrimary small onClick={() => baixaReceber(r)}>Dar baixa</BtnPrimary> : <BtnSecondary small onClick={() => estornarReceber(r)}>Reabrir</BtnSecondary>}
                <BtnSecondary small onClick={() => setEditRec(r)}>Editar</BtnSecondary>
              </div>
            </Card>))}
        </div>
      )}

      {aba === 'pagar' && (
        <div>
          <Barra filtro={filtroPag} setFiltro={setFiltroPag} onNovo={() => setEditPag({ data_vencimento: hojeISO(), categoria: 'outros' })} rotuloNovo="Nova conta a pagar" />
          {filtra(pagar, filtroPag).length === 0 && <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Nenhuma conta. Cadastre aluguel, costureiras, tecidos, anúncios e assinaturas; marque "recorrente" nas mensais.</Card>}
          {filtra(pagar, filtroPag).map(p => (
            <Card key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10, flexWrap: 'wrap', borderLeft: `4px solid ${p.status === 'pago' ? '#22c55e' : vencida(p) ? '#ef4444' : '#f59e0b'}` }}>
              <div style={{ minWidth: 220 }}>
                <div style={{ fontWeight: 600 }}>{p.descricao || 'Conta'}{p.recorrente && <span style={{ color: '#6366f1', fontSize: 12 }}> · mensal</span>}</div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>{[nomeForn(p.fornecedor_id), CATEGORIAS_PAGAR[p.categoria], FORMAS[p.forma], numOS(p.ordem_servico_id)].filter(Boolean).join(' · ')}</div>
                <div style={{ fontSize: 12, color: vencida(p) ? '#dc2626' : '#9ca3af' }}>Venc.: {fmtDate(p.data_vencimento)}{p.pago_em ? ` · pago em ${fmtDate(p.pago_em)}` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 16, color: '#dc2626' }}>{brl(p.status === 'pago' ? (p.valor_pago ?? p.valor) : p.valor)}</span>
                <Badge label={p.status === 'pago' ? 'Pago' : vencida(p) ? 'Vencida' : 'Pendente'} color={p.status === 'pago' ? '#22c55e' : vencida(p) ? '#ef4444' : '#f59e0b'} />
                {p.status !== 'pago' ? <BtnPrimary small onClick={() => pagarConta(p)}>Marcar pago</BtnPrimary> : <BtnSecondary small onClick={() => reabrirConta(p)}>Reabrir</BtnSecondary>}
                <BtnSecondary small onClick={() => setEditPag(p)}>Editar</BtnSecondary>
              </div>
            </Card>))}
        </div>
      )}

      {aba === 'cakto' && (
        <Card>
          <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>Vendas que a Cakto avisou ao CRM (Raio X, Minha Paleta, consultorias pagas no link) e pagamentos da Escola. Valor bruto, antes da taxa da Cakto. Só leitura: entram sozinhas no fluxo de caixa.</p>
          {cakto.length === 0 && <div style={{ color: '#9ca3af' }}>Nenhuma venda registrada ainda.</div>}
          {cakto.map(c => {
            const st = (c.status || c.evento || '').toLowerCase();
            const cor = CAKTO_PAGO.some(s => st.includes(s)) ? '#22c55e' : CAKTO_ESTORNO.some(s => st.includes(s)) ? '#ef4444' : '#9ca3af';
            return (
              <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #f3f4f6', gap: 10, flexWrap: 'wrap' }}>
                <div><b>{c.produto || 'Produto'}</b><div style={{ fontSize: 12, color: '#6b7280' }}>{[c.nome || nomeCli(c.cliente_id), FORMAS[c.metodo] || c.metodo, fmtDate(c.created_at)].filter(Boolean).join(' · ')}</div></div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><b>{brl(c.valor)}</b><Badge label={c.status || c.evento || '—'} color={cor} /></div>
              </div>);
          })}
        </Card>
      )}

      {aba === 'fornecedores' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}><BtnPrimary small onClick={() => setEditForn({ ativo: true, tipo: 'tecido' })}>Novo fornecedor</BtnPrimary></div>
          {fornecedores.length === 0 && <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Nenhum fornecedor cadastrado.</Card>}
          {fornecedores.map(f => {
            const aberto = pagar.filter(p => p.fornecedor_id === f.id && p.status !== 'pago').reduce((s, p) => s + n(p.valor), 0);
            return (
              <Card key={f.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, opacity: f.ativo === false ? 0.55 : 1, gap: 10, flexWrap: 'wrap' }}>
                <div><b>{f.nome}</b><div style={{ fontSize: 13, color: '#6b7280' }}>{[f.tipo, f.contato, f.telefone, f.cidade].filter(Boolean).join(' · ')}</div></div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{aberto > 0 && <Badge label={`Em aberto ${brl(aberto)}`} color="#f59e0b" />}<BtnSecondary small onClick={() => setEditForn(f)}>Editar</BtnSecondary></div>
              </Card>);
          })}
        </div>
      )}

      <Drawer open={!!editRec} onClose={() => setEditRec(null)} title={editRec?.id ? 'Editar a receber' : 'Novo a receber'}>
        {editRec && <FormReceber inicial={editRec} clientes={clientes} os={os} onSalvar={salvarReceber} onExcluir={editRec.id ? () => excluirReceber(editRec) : null} />}
      </Drawer>
      <Drawer open={!!editPag} onClose={() => setEditPag(null)} title={editPag?.id ? 'Editar conta a pagar' : 'Nova conta a pagar'}>
        {editPag && <FormPagar inicial={editPag} fornecedores={fornecedores} os={os} clientes={clientes} onSalvar={salvarPagar} onExcluir={editPag.id ? () => excluirConta(editPag) : null} />}
      </Drawer>
      <Drawer open={!!editForn} onClose={() => setEditForn(null)} title={editForn?.id ? 'Editar fornecedor' : 'Novo fornecedor'}>
        {editForn && <FormFornecedor inicial={editForn} onSalvar={salvarForn} />}
      </Drawer>
    </div>
  );
}

function Indicador({ cor, valor, rotulo }) {
  return <Card style={{ borderTop: `4px solid ${cor}`, padding: 14 }}><div style={{ fontSize: 20, fontWeight: 700, color: cor }}>{valor}</div><div style={{ fontSize: 12, color: '#6b7280' }}>{rotulo}</div></Card>;
}

function Barra({ filtro, setFiltro, onNovo, rotuloNovo }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, gap: 8, flexWrap: 'wrap' }}>
      <div style={{ display: 'flex', gap: 6 }}>
        {[['abertos', 'Em aberto'], ['vencidos', 'Vencidos'], ['pagos', 'Pagos'], ['todos', 'Todos']].map(([id, l]) => (
          <button key={id} onClick={() => setFiltro(id)} style={{ padding: '6px 14px', borderRadius: 20, border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: filtro === id ? '#111' : '#f3f4f6', color: filtro === id ? '#c4a45a' : '#374151' }}>{l}</button>))}
      </div>
      <BtnPrimary small onClick={onNovo}>{rotuloNovo}</BtnPrimary>
    </div>
  );
}

function PorCategoria({ itens, rotulos, campoValor }) {
  const tot = {};
  itens.forEach(i => { const k = i.categoria || 'outros'; tot[k] = (tot[k] || 0) + campoValor(i); });
  const lista = Object.entries(tot).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...lista.map(([, v]) => v));
  if (!lista.length) return <div style={{ color: '#9ca3af', fontSize: 13 }}>Sem despesas neste mês.</div>;
  return lista.map(([k, v]) => (
    <div key={k} style={{ marginBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{rotulos[k] || k}</span><b>{brl(v)}</b></div>
      <div style={{ height: 6, background: '#f3f4f6', borderRadius: 3 }}><div style={{ width: `${(v / max) * 100}%`, height: 6, background: '#c4a45a', borderRadius: 3 }} /></div>
    </div>));
}

function FormReceber({ inicial, clientes, os, onSalvar, onExcluir }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const osCli = os.filter(o => !f.cliente_id || o.cliente_id === f.cliente_id);
  const travado = !!(inicial.orcamento_id || inicial.pedido_venda_id);
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {travado && <Aviso tipo="atencao">Parcela gerada por orçamento/pedido. Pode ajustar data e forma; valor e cliente ficam como no orçamento.</Aviso>}
      <SeletorCliente clientes={clientes} value={f.cliente_id || ''} onChange={v => !travado && set('cliente_id', v)} label="Cliente (opcional)" />
      <Campo label="Atendimento / OS (opcional)" value={f.ordem_servico_id} onChange={v => set('ordem_servico_id', v)} options={osCli.map(o => ({ value: o.id, label: `${o.numero || 'OS'} — ${clientes.find(c => c.id === o.cliente_id)?.nome || ''}` }))} />
      <Campo label="Descrição" value={f.descricao} onChange={v => set('descricao', v)} placeholder="Ex.: Oficina de modelagem, venda balcão" />
      <Campo label="Valor (R$)" type="number" value={f.valor} onChange={v => !travado && set('valor', v)} readonly={travado} />
      <Campo label="Vencimento" type="date" value={f.data_vencimento} onChange={v => set('data_vencimento', v)} />
      <Campo label="Forma" value={f.forma} onChange={v => set('forma', v)} options={opts(FORMAS)} />
      <Campo label="Categoria" value={f.categoria} onChange={v => set('categoria', v)} options={opts(CATEGORIAS_RECEBER)} />
      <Campo label="Departamento (área que vendeu)" value={f.departamento} onChange={v => set('departamento', v)} options={opts(DEPS_FIN)} />
      <Campo label="Parcela" value={f.parcela} onChange={v => set('parcela', v)} placeholder="Ex.: 1/3, Entrada, Saldo" />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <BtnPrimary onClick={async () => { if (!n(f.valor)) { setErro('Informe o valor.'); return; } const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
        {onExcluir && !travado && <BtnDanger onClick={onExcluir}>Excluir</BtnDanger>}
      </div>
    </div>
  );
}

function FormPagar({ inicial, fornecedores, os, clientes, onSalvar, onExcluir }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo label="Descrição" value={f.descricao} onChange={v => set('descricao', v)} placeholder="Ex.: Aluguel do ateliê, crepe para OS 12" />
      <Campo label="Valor (R$)" type="number" value={f.valor} onChange={v => set('valor', v)} />
      <Campo label="Vencimento" type="date" value={f.data_vencimento} onChange={v => set('data_vencimento', v)} />
      <Campo label="Categoria" value={f.categoria} onChange={v => set('categoria', v)} options={opts(CATEGORIAS_PAGAR)} />
      <Campo label="Fornecedor" value={f.fornecedor_id} onChange={v => set('fornecedor_id', v)} options={fornecedores.filter(x => x.ativo !== false || x.id === f.fornecedor_id).map(x => ({ value: x.id, label: x.nome }))} ajuda="Cadastre novos na aba Fornecedores." />
      <Campo label="Forma de pagamento" value={f.forma} onChange={v => set('forma', v)} options={opts(FORMAS)} />
      <Campo label="Ligada a uma OS (custo do atendimento)" value={f.ordem_servico_id} onChange={v => set('ordem_servico_id', v)} options={os.map(o => ({ value: o.id, label: `${o.numero || 'OS'} — ${clientes.find(c => c.id === o.cliente_id)?.nome || ''}` }))} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Campo label="Despesa" value={f.tipo_despesa || (f.recorrente ? 'fixa' : 'variavel')} onChange={v => set('tipo_despesa', v)} options={[{ value: 'fixa', label: 'Fixa (todo mês)' }, { value: 'variavel', label: 'Variável' }]} />
        <Campo label="Departamento" value={f.departamento} onChange={v => set('departamento', v)} options={opts(DEPS_FIN)} />
      </div>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, marginBottom: 14 }}><input type="checkbox" checked={!!f.recorrente} onChange={e => set('recorrente', e.target.checked)} /> Conta mensal (ao pagar, cria a do mês seguinte)</label>
      <Campo label="Observações" type="textarea" value={f.observacoes} onChange={v => set('observacoes', v)} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <BtnPrimary onClick={async () => { if (!f.descricao || !n(f.valor)) { setErro('Informe descrição e valor.'); return; } const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
        {onExcluir && <BtnDanger onClick={onExcluir}>Excluir</BtnDanger>}
      </div>
    </div>
  );
}

export function FormFornecedor({ inicial, onSalvar }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo label="Nome" value={f.nome} onChange={v => set('nome', v)} />
      <Campo label="Tipo" value={f.tipo} onChange={v => set('tipo', v)} options={[{ value: 'tecido', label: 'Tecidos' }, { value: 'aviamento', label: 'Aviamentos' }, { value: 'costureira', label: 'Costureira / facção' }, { value: 'servico', label: 'Serviço' }, { value: 'outro', label: 'Outro' }]} />
      <Campo label="Pessoa de contato" value={f.contato} onChange={v => set('contato', v)} />
      <Campo label="Telefone / WhatsApp" value={f.telefone} onChange={v => set('telefone', v)} />
      <Campo label="E-mail" value={f.email} onChange={v => set('email', v)} />
      <Campo label="CNPJ / CPF" value={f.documento} onChange={v => set('documento', v)} />
      <Campo label="Cidade" value={f.cidade} onChange={v => set('cidade', v)} />
      <Campo label="Site / Instagram" value={f.site} onChange={v => set('site', v)} />
      <Campo label="Observações" type="textarea" value={f.observacoes} onChange={v => set('observacoes', v)} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, marginBottom: 14 }}><input type="checkbox" checked={f.ativo !== false} onChange={e => set('ativo', e.target.checked)} /> Ativo</label>
      <BtnPrimary onClick={async () => { const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
    </div>
  );
}

const DEPS_FIN = { atelie: 'Ateliê', consultoria: 'Consultoria', aluguel: 'Aluguel', textil: 'Têxtil', couture: 'Couture', pret_a_porter: 'Prêt-à-porter', escola: 'Escola', digital: 'Digital', adm: 'Administração' };

// Análise simples do mês: de onde veio o dinheiro, para onde foi, fixas x variáveis, margem das peças e tempo dos atendimentos.
function AnaliseMes({ mes, receber, pagar, cakto }) {
  const [orcs, setOrcs] = useState([]);
  const [etapas, setEtapas] = useState([]);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [o, e] = await Promise.all([
        supabase.from('orcamentos').select('numero,descricao,preco_final,custo_total,custo_materiais,custo_mao_de_obra,lucro_estimado,aprovado_em').not('aprovado_em', 'is', null),
        supabase.from('atendimento_etapas').select('nome,minutos,status,concluido_em').eq('status', 'feito'),
      ]);
      if (vivo) { setOrcs(o.data || []); setEtapas(e.data || []); }
    })();
    return () => { vivo = false; };
  }, []);
  const mesDeX = (d) => (d || '').slice(0, 7);
  const recebidos = receber.filter(r => r.status === 'pago' && mesDeX(r.pago_em || r.data_vencimento) === mes);
  const caktoMes = cakto.filter(c => /aprov|pago|paid|purchase/i.test(c.status || c.evento || '') && mesDeX(c.created_at) === mes);
  const pagos = pagar.filter(p => p.status === 'pago' && mesDeX(p.pago_em || p.data_vencimento) === mes);
  const vr = (r) => n(r.valor_pago ?? r.valor);
  const somaPor = (lista, chave, val, rot) => {
    const m = {};
    lista.forEach(x => { const k = chave(x) || 'sem'; m[k] = (m[k] || 0) + val(x); });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => [rot?.[k] || (k === 'sem' ? 'Não informado' : k), v]);
  };
  const receita = recebidos.reduce((t, r) => t + vr(r), 0) + caktoMes.reduce((t, c) => t + n(c.valor), 0);
  const despesas = pagos.reduce((t, p) => t + vr(p), 0);
  const fixas = pagos.filter(p => (p.tipo_despesa || (p.recorrente ? 'fixa' : 'variavel')) === 'fixa').reduce((t, p) => t + vr(p), 0);
  const orcMes = orcs.filter(o => mesDeX(o.aprovado_em) === mes);
  const tempo = {};
  etapas.filter(e => mesDeX(e.concluido_em) === mes && e.minutos != null).forEach(e => { tempo[e.nome] = tempo[e.nome] || [0, 0]; tempo[e.nome][0] += e.minutos; tempo[e.nome][1]++; });
  const Tabela = ({ titulo, linhas }) => (
    <Card style={{ padding: 16 }}>
      <h3 style={{ fontWeight: 700, marginBottom: 8 }}>{titulo}</h3>
      {linhas.length === 0 ? <div style={{ color: '#9ca3af', fontSize: 13 }}>Sem lançamentos no mês.</div> : linhas.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '5px 0', borderBottom: '1px solid #f3f4f6' }}><span>{k}</span><b>{typeof v === 'number' ? brl(v) : v}</b></div>))}
    </Card>
  );
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 16 }}>
        <Indicador cor="#22c55e" valor={brl(receita)} rotulo="Receita recebida (com Cakto)" />
        <Indicador cor="#ef4444" valor={brl(despesas)} rotulo="Despesas pagas" />
        <Indicador cor="#6366f1" valor={brl(fixas)} rotulo="Despesas fixas" />
        <Indicador cor="#f59e0b" valor={brl(despesas - fixas)} rotulo="Despesas variáveis" />
        <Indicador cor={receita - despesas >= 0 ? '#3b82f6' : '#ef4444'} valor={brl(receita - despesas)} rotulo={`Resultado${receita ? ' · margem ' + Math.round(((receita - despesas) / receita) * 100) + '%' : ''}`} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <Tabela titulo="Receita por forma de pagamento" linhas={[...somaPor(recebidos, r => r.forma, vr, FORMAS), ...(caktoMes.length ? [['Cakto (online)', caktoMes.reduce((t, c) => t + n(c.valor), 0)]] : [])]} />
        <Tabela titulo="Receita por categoria" linhas={somaPor(recebidos, r => r.categoria, vr, CATEGORIAS_RECEBER)} />
        <Tabela titulo="Receita por departamento" linhas={somaPor(recebidos, r => r.departamento, vr, DEPS_FIN)} />
        <Tabela titulo="Despesas por categoria" linhas={somaPor(pagos, p => p.categoria, vr, CATEGORIAS_PAGAR)} />
        <Tabela titulo="Despesas por departamento" linhas={somaPor(pagos, p => p.departamento, vr, DEPS_FIN)} />
        <Tabela titulo="Peças aprovadas no mês: preço, custo e lucro" linhas={orcMes.map(o => [`${o.numero || 'Orç.'} ${o.descricao ? '· ' + o.descricao.slice(0, 30) : ''}`, `${brl(o.preco_final)} · custo ${brl(o.custo_total)} · lucro ${brl(o.lucro_estimado)}`])} />
        <Tabela titulo="Tempo médio por etapa (atendimentos)" linhas={Object.entries(tempo).map(([k, [m, q]]) => [k, `${Math.round(m / q)} min (${q}x)`])} />
      </div>
    </div>
  );
}
