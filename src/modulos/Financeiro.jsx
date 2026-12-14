import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import PortaoFinanceira, { finLiberada, travarFinanceira } from './PortaoFinanceira.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, TabBar, Campo, Aviso, Drawer, fmtDate, erroDeSchema, SeletorCliente, semAcento, NomeCliente } from './ui.jsx';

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
export const FORMAS = { crediario: 'Crediário / a prazo (forma escolhida na baixa)', pix: 'Pix', cartao: 'Cartão', cartao_rede: 'Cartão na maquininha (Rede)', link_asaas: 'Link de pagamento (Asaas)', cakto: 'Cakto (online)', boleto: 'Boleto', dinheiro: 'Dinheiro', transferencia: 'Transferência' };
// Formas que de fato movimentam o caixa: usadas na baixa
export const FORMAS_CAIXA = Object.fromEntries(Object.entries(FORMAS).filter(([k]) => k !== 'crediario'));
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
  const [baixa, setBaixa] = useState(null); // { tipo: 'receber'|'pagar', linha }
  const [deps, setDeps] = useState([]);
  const [cats, setCats] = useState([]);
  const [semTabelasCat, setSemTabelasCat] = useState(false);

  const carregarCadastros = useCallback(async () => {
    const [d, k] = await Promise.all([
      supabase.from('fin_departamentos').select('*').order('ordem').order('nome'),
      supabase.from('fin_categorias').select('*').order('ordem').order('nome'),
    ]);
    if (d.error || k.error) {
      // Migração ainda não aplicada: usa as listas fixas para a tela continuar funcionando
      setSemTabelasCat(true);
      setDeps(Object.entries(DEPS_FIN).map(([chave, nome], i) => ({ chave, nome, ativo: true, ordem: i })));
      setCats([...Object.entries(CATEGORIAS_PAGAR).map(([chave, nome]) => ({ id: 'p-' + chave, tipo: 'pagar', chave, nome, ativo: true })), ...Object.entries(CATEGORIAS_RECEBER).map(([chave, nome]) => ({ id: 'r-' + chave, tipo: 'receber', chave, nome, ativo: true }))]);
      return;
    }
    setSemTabelasCat(false); setDeps(d.data || []); setCats(k.data || []);
  }, []);
  useEffect(() => { carregarCadastros(); }, [carregarCadastros]);
  const rotDeps = useMemo(() => ({ ...DEPS_FIN, ...Object.fromEntries(deps.map(d => [d.chave, d.nome])) }), [deps]);
  const rotPagar = useMemo(() => ({ ...CATEGORIAS_PAGAR, ...Object.fromEntries(cats.filter(c => c.tipo === 'pagar').map(c => [c.chave, c.nome])) }), [cats]);
  const rotReceber = useMemo(() => ({ ...CATEGORIAS_RECEBER, ...Object.fromEntries(cats.filter(c => c.tipo === 'receber').map(c => [c.chave, c.nome])) }), [cats]);

  // Atalhos "+": criam categoria / fornecedor sem sair do lançamento
  async function novaCategoria(tipo, nome, departamento) {
    nome = (nome || '').trim(); if (!nome) return { erro: 'Digite o nome da categoria.' };
    const existente = cats.find(c => c.tipo === tipo && semAcento(c.nome) === semAcento(nome));
    if (existente) return { chave: existente.chave };
    if (semTabelasCat) return { erro: 'Para criar categorias, falta aplicar a migração 20261211160000 no Supabase.' };
    let chave = semAcento(nome).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cat';
    const base = chave; let i = 2;
    while (cats.some(c => c.tipo === tipo && c.chave === chave)) chave = base + '_' + i++;
    const { error } = await supabase.from('fin_categorias').insert({ tipo, chave, nome, departamento: departamento || null });
    if (error) return { erro: msgErro(error) };
    await carregarCadastros(); return { chave };
  }
  async function novoFornecedorRapido({ nome, telefone }) {
    nome = (nome || '').trim(); if (!nome) return { erro: 'Digite o nome do fornecedor.' };
    const { data, error } = await supabase.from('fornecedores').insert({ nome, telefone: telefone || null, ativo: true }).select().single();
    if (error) return { erro: msgErro(error) };
    setFornecedores(fs => [...fs, data].sort((a, b) => (a.nome || '').localeCompare(b.nome || '')));
    return { id: data.id };
  }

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
  function baixaReceber(r) { setBaixa({ tipo: 'receber', linha: r }); }

  // Baixa (receber ou pagar): data, valor, forma que entrou/saiu do caixa. Se for parcial, o restante continua em aberto (crediário).
  async function confirmarBaixa({ data, valor, forma, restanteVenc, manterRestante }) {
    const { tipo, linha } = baixa;
    const tabela = tipo === 'receber' ? 'financeiro_receber' : 'financeiro_pagar';
    const total = n(linha.valor), v = n(valor);
    if (!v || v <= 0) return 'Informe o valor.';
    if (!forma) return 'Escolha a forma de pagamento.';
    const parcial = v < total - 0.004 && manterRestante;
    const pagoEm = data ? new Date(data + 'T12:00:00').toISOString() : new Date().toISOString();
    const upd = { status: 'pago', pago_em: pagoEm, valor_pago: v, forma, ...(parcial ? { valor: v } : {}) };
    const { error } = await supabase.from(tabela).update(upd).eq('id', linha.id);
    if (error) return msgErro(error);
    if (parcial) {
      const { id, created_at, pago_em, valor_pago, comprovante_arquivo_id, lembrete_enviado_em, updated_at, ...resto } = linha; // eslint-disable-line no-unused-vars
      const novo = { ...resto, valor: Math.round((total - v) * 100) / 100, status: 'pendente', forma: 'crediario', data_vencimento: restanteVenc || linha.data_vencimento, descricao: (linha.descricao || (tipo === 'receber' ? 'Recebimento' : 'Conta')).replace(/ \(restante\)$/, '') + ' (restante)', ...(tipo === 'pagar' ? { recorrente: false } : {}) };
      const { error: e2 } = await supabase.from(tabela).insert(novo);
      if (e2) return msgErro(e2);
    }
    if (tipo === 'pagar' && linha.recorrente && linha.data_vencimento) {
      const d = new Date(linha.data_vencimento + 'T12:00:00'); d.setMonth(d.getMonth() + 1);
      const prox = d.toLocaleDateString('sv-SE');
      const jaTem = pagar.some(x => x.descricao === linha.descricao && x.data_vencimento === prox);
      if (!jaTem) await supabase.from('financeiro_pagar').insert({ descricao: linha.descricao, valor: linha.valor, data_vencimento: prox, fornecedor_id: linha.fornecedor_id, categoria: linha.categoria, forma: 'crediario', recorrente: true, tipo_despesa: linha.tipo_despesa || 'fixa', departamento: linha.departamento, observacoes: linha.observacoes, status: 'pendente' });
    }
    setBaixa(null);
    setAviso((tipo === 'receber' ? 'Recebimento registrado.' : 'Pagamento registrado.') + (parcial ? ` O restante (${brl(total - v)}) continua em aberto.` : '') + (tipo === 'pagar' && linha.recorrente ? ' A conta do próximo mês já foi criada.' : ''));
    carregar(); return null;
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
  function pagarConta(p) { setBaixa({ tipo: 'pagar', linha: p }); }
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
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <BtnPrimary small onClick={() => { setAba('pagar'); setEditPag({ data_vencimento: hojeISO(), forma: 'crediario' }); }}>+ Conta a pagar</BtnPrimary>
          <BtnPrimary small onClick={() => { setAba('receber'); setEditRec({ data_vencimento: hojeISO(), categoria: 'atelie', forma: 'crediario' }); }}>+ A receber</BtnPrimary>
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
        { id: 'departamentos', label: 'Departamentos e categorias' },
      ]} />
      {aba === 'analise' && <AnaliseMes mes={mes} receber={receber} pagar={pagar} cakto={cakto} rotDeps={rotDeps} rotPagar={rotPagar} rotReceber={rotReceber} />}
      {aba === 'departamentos' && <GerirDepartamentos deps={deps} cats={cats} semTabelas={semTabelasCat} onMudou={carregarCadastros} onNovaCategoria={novaCategoria} setErro={setErro} />}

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
          <PorCategoria itens={pagar.filter(p => mesDe(p.status === 'pago' ? (p.pago_em || p.data_vencimento) : p.data_vencimento) === mes)} rotulos={rotPagar} campoValor={(p) => n(p.status === 'pago' ? (p.valor_pago ?? p.valor) : p.valor)} />
        </Card>
      )}

      {aba === 'receber' && (
        <div>
          <Barra filtro={filtroRec} setFiltro={setFiltroRec} onNovo={() => setEditRec({ data_vencimento: hojeISO(), categoria: 'atelie', forma: 'crediario' })} rotuloNovo="Novo a receber" />
          {filtra(receber, filtroRec).length === 0 && <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Nada aqui. As parcelas nascem sozinhas quando um orçamento é aprovado ou um pedido é pago; use "Novo a receber" para lançamentos avulsos.</Card>}
          {filtra(receber, filtroRec).map(r => (
            <Card key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10, flexWrap: 'wrap', borderLeft: `4px solid ${r.status === 'pago' ? '#22c55e' : vencida(r) ? '#ef4444' : '#f59e0b'}` }}>
              <div style={{ minWidth: 220 }}>
                <div style={{ fontWeight: 600 }}>{nomeCli(r.cliente_id) ? <NomeCliente id={r.cliente_id} /> : (r.descricao || 'Lançamento')}</div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>{[numOS(r.ordem_servico_id), r.descricao, r.parcela, r.forma === 'crediario' ? 'Crediário' : (FORMAS[r.forma] || r.forma), rotReceber[r.categoria] || r.categoria, rotDeps[r.departamento]].filter(Boolean).join(' · ')}</div>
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
          <Barra filtro={filtroPag} setFiltro={setFiltroPag} onNovo={() => setEditPag({ data_vencimento: hojeISO(), forma: 'crediario' })} rotuloNovo="Nova conta a pagar" />
          {filtra(pagar, filtroPag).length === 0 && <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Nenhuma conta. Cadastre aluguel, costureiras, tecidos, anúncios e assinaturas; marque "recorrente" nas mensais.</Card>}
          {filtra(pagar, filtroPag).map(p => (
            <Card key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 10, flexWrap: 'wrap', borderLeft: `4px solid ${p.status === 'pago' ? '#22c55e' : vencida(p) ? '#ef4444' : '#f59e0b'}` }}>
              <div style={{ minWidth: 220 }}>
                <div style={{ fontWeight: 600 }}>{p.descricao || 'Conta'}{p.recorrente && <span style={{ color: '#6366f1', fontSize: 12 }}> · mensal</span>}</div>
                <div style={{ fontSize: 13, color: '#6b7280' }}>{[nomeForn(p.fornecedor_id), rotDeps[p.departamento], rotPagar[p.categoria] || p.categoria, p.forma === 'crediario' ? 'Crediário' : FORMAS[p.forma], numOS(p.ordem_servico_id)].filter(Boolean).join(' · ')}</div>
                <div style={{ fontSize: 12, color: vencida(p) ? '#dc2626' : '#9ca3af' }}>Venc.: {fmtDate(p.data_vencimento)}{p.pago_em ? ` · pago em ${fmtDate(p.pago_em)}` : ''}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 16, color: '#dc2626' }}>{brl(p.status === 'pago' ? (p.valor_pago ?? p.valor) : p.valor)}</span>
                <Badge label={p.status === 'pago' ? 'Pago' : vencida(p) ? 'Vencida' : 'Pendente'} color={p.status === 'pago' ? '#22c55e' : vencida(p) ? '#ef4444' : '#f59e0b'} />
                {p.status !== 'pago' ? <BtnPrimary small onClick={() => pagarConta(p)}>Dar baixa</BtnPrimary> : <BtnSecondary small onClick={() => reabrirConta(p)}>Reabrir</BtnSecondary>}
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
                <div><b>{c.produto || 'Produto'}</b><div style={{ fontSize: 12, color: '#6b7280' }}>{(c.nome || nomeCli(c.cliente_id)) && <><NomeCliente id={c.cliente_id} nome={c.nome || nomeCli(c.cliente_id)} telefone={c.telefone} /> · </>}{[FORMAS[c.metodo] || c.metodo, fmtDate(c.created_at)].filter(Boolean).join(' · ')}</div></div>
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
        {editRec && <FormReceber inicial={editRec} clientes={clientes} os={os} deps={deps} cats={cats} onNovaCategoria={novaCategoria} onSalvar={salvarReceber} onExcluir={editRec.id ? () => excluirReceber(editRec) : null} />}
      </Drawer>
      <Drawer open={!!editPag} onClose={() => setEditPag(null)} title={editPag?.id ? 'Editar conta a pagar' : 'Nova conta a pagar'}>
        {editPag && <FormPagar inicial={editPag} fornecedores={fornecedores} os={os} clientes={clientes} deps={deps} cats={cats} onNovaCategoria={novaCategoria} onNovoFornecedor={novoFornecedorRapido} onSalvar={salvarPagar} onExcluir={editPag.id ? () => excluirConta(editPag) : null} />}
      </Drawer>
      <Drawer open={!!baixa} onClose={() => setBaixa(null)} title={baixa?.tipo === 'pagar' ? 'Dar baixa: pagamento' : 'Dar baixa: recebimento'} width={420}>
        {baixa && <FormBaixa linha={baixa.linha} tipo={baixa.tipo} titulo={baixa.tipo === 'pagar' ? (baixa.linha.descricao || nomeForn(baixa.linha.fornecedor_id)) : (nomeCli(baixa.linha.cliente_id) || baixa.linha.descricao)} onConfirmar={confirmarBaixa} />}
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

// Select com atalho ＋ ao lado: abre um campo ali mesmo para cadastrar sem sair do lançamento.
function SelectComMais({ label, value, onChange, options, ajuda, placeholderNovo, onCriar, extraNovo }) {
  const [novo, setNovo] = useState(null);
  const [extra, setExtra] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const st = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
  async function criar() {
    setOcupado(true); setErro('');
    const r = await onCriar(novo, extra);
    setOcupado(false);
    if (r?.erro) { setErro(r.erro); return; }
    setNovo(null); setExtra('');
  }
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</label>
      <div style={{ display: 'flex', gap: 6 }}>
        <select value={value || ''} onChange={e => onChange(e.target.value)} style={st}>
          <option value="">Selecionar...</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <button type="button" title="Cadastrar novo" onClick={() => setNovo(novo == null ? '' : null)} style={{ width: 38, flexShrink: 0, border: '1px solid #c4a45a', background: novo == null ? '#fffdf7' : '#111', color: novo == null ? '#8a6d2b' : '#c4a45a', borderRadius: 6, fontSize: 18, fontWeight: 700, cursor: 'pointer' }}>＋</button>
      </div>
      {novo != null && (
        <div style={{ marginTop: 6, padding: 8, background: '#fffdf7', border: '1px dashed #c4a45a', borderRadius: 6 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <input autoFocus value={novo} placeholder={placeholderNovo} onChange={e => setNovo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); criar(); } }} style={{ ...st, flex: 2, minWidth: 140 }} />
            {extraNovo && <input value={extra} placeholder={extraNovo} onChange={e => setExtra(e.target.value)} style={{ ...st, flex: 1, minWidth: 110 }} />}
            <BtnPrimary small disabled={ocupado} onClick={criar}>{ocupado ? '...' : 'Incluir'}</BtnPrimary>
          </div>
          {erro && <div style={{ color: '#b91c1c', fontSize: 12, marginTop: 4 }}>{erro}</div>}
        </div>)}
      {ajuda && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>{ajuda}</div>}
    </div>
  );
}

// Categorias do tipo, do departamento escolhido + as que valem para todos
const catsDoDep = (cats, tipo, dep, atual) => cats.filter(c => c.tipo === tipo && (c.ativo !== false || c.chave === atual) && (!c.departamento || !dep || c.departamento === dep))
  .map(c => ({ value: c.chave, label: c.nome }));
const depsAtivos = (deps, atual) => deps.filter(d => d.ativo !== false || d.chave === atual).map(d => ({ value: d.chave, label: d.nome }));

const AJUDA_CREDIARIO = 'Deixe em Crediário: na hora do pagamento você dá baixa e escolhe a forma real (Pix, cartão, dinheiro...).';

function FormReceber({ inicial, clientes, os, deps, cats, onNovaCategoria, onSalvar, onExcluir }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const osCli = os.filter(o => !f.cliente_id || o.cliente_id === f.cliente_id);
  const travado = !!(inicial.orcamento_id || inicial.pedido_venda_id);
  const pago = inicial.status === 'pago';
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {travado && <Aviso tipo="atencao">Parcela gerada por orçamento/pedido. Pode ajustar data e forma; valor e cliente ficam como no orçamento.</Aviso>}
      <SeletorCliente clientes={clientes} value={f.cliente_id || ''} onChange={v => !travado && set('cliente_id', v)} label="Cliente (opcional)" />
      <Campo label="Atendimento / OS (opcional)" value={f.ordem_servico_id} onChange={v => set('ordem_servico_id', v)} options={osCli.map(o => ({ value: o.id, label: `${o.numero || 'OS'} — ${clientes.find(c => c.id === o.cliente_id)?.nome || ''}` }))} />
      <Campo label="Descrição" value={f.descricao} onChange={v => set('descricao', v)} placeholder="Ex.: Oficina de modelagem, venda balcão" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Campo label="Valor (R$)" type="number" value={f.valor} onChange={v => !travado && set('valor', v)} readonly={travado} />
        <Campo label="Vencimento" type="date" value={f.data_vencimento} onChange={v => set('data_vencimento', v)} />
      </div>
      <Campo label="Departamento (centro de custo)" value={f.departamento} onChange={v => set('departamento', v)} options={depsAtivos(deps, f.departamento)} />
      <SelectComMais label="Categoria" value={f.categoria} onChange={v => set('categoria', v)} options={catsDoDep(cats, 'receber', f.departamento, f.categoria)} placeholderNovo="Nome da nova categoria"
        onCriar={async (nome) => { const r = await onNovaCategoria('receber', nome, f.departamento); if (r.chave) set('categoria', r.chave); return r; }}
        ajuda={f.departamento ? 'A nova categoria fica dentro do departamento escolhido.' : 'Escolha o departamento antes para a categoria nova ficar nele.'} />
      <Campo label={pago ? 'Forma recebida' : 'Forma de pagamento'} value={f.forma} onChange={v => set('forma', v)} options={opts(pago ? FORMAS_CAIXA : FORMAS)} ajuda={pago ? null : AJUDA_CREDIARIO} />
      <Campo label="Parcela" value={f.parcela} onChange={v => set('parcela', v)} placeholder="Ex.: 1/3, Entrada, Saldo" />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <BtnPrimary onClick={async () => { if (!n(f.valor)) { setErro('Informe o valor.'); return; } const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
        {onExcluir && !travado && <BtnDanger onClick={onExcluir}>Excluir</BtnDanger>}
      </div>
    </div>
  );
}

function FormPagar({ inicial, fornecedores, os, clientes, deps, cats, onNovaCategoria, onNovoFornecedor, onSalvar, onExcluir }) {
  const [f, setF] = useState(inicial);
  const [erro, setErro] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const pago = inicial.status === 'pago';
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo label="Descrição" value={f.descricao} onChange={v => set('descricao', v)} placeholder="Ex.: Aluguel do ateliê, crepe para OS 12" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Campo label="Valor (R$)" type="number" value={f.valor} onChange={v => set('valor', v)} />
        <Campo label="Vencimento" type="date" value={f.data_vencimento} onChange={v => set('data_vencimento', v)} />
      </div>
      <SelectComMais label="Fornecedor" value={f.fornecedor_id} onChange={v => set('fornecedor_id', v)} options={fornecedores.filter(x => x.ativo !== false || x.id === f.fornecedor_id).map(x => ({ value: x.id, label: x.nome }))}
        placeholderNovo="Nome do fornecedor" extraNovo="WhatsApp (opcional)"
        onCriar={async (nome, telefone) => { const r = await onNovoFornecedor({ nome, telefone }); if (r.id) set('fornecedor_id', r.id); return r; }}
        ajuda="＋ cadastra o fornecedor aqui mesmo. Os outros dados você completa depois na aba Fornecedores." />
      <Campo label="Departamento (centro de custo)" value={f.departamento} onChange={v => set('departamento', v)} options={depsAtivos(deps, f.departamento)} />
      <SelectComMais label="Categoria" value={f.categoria} onChange={v => set('categoria', v)} options={catsDoDep(cats, 'pagar', f.departamento, f.categoria)} placeholderNovo="Nome da nova categoria"
        onCriar={async (nome) => { const r = await onNovaCategoria('pagar', nome, f.departamento); if (r.chave) set('categoria', r.chave); return r; }}
        ajuda={f.departamento ? 'A nova categoria fica dentro do departamento escolhido.' : 'Escolha o departamento antes para a categoria nova ficar nele.'} />
      <Campo label={pago ? 'Forma paga' : 'Forma de pagamento'} value={f.forma} onChange={v => set('forma', v)} options={opts(pago ? FORMAS_CAIXA : FORMAS)} ajuda={pago ? null : AJUDA_CREDIARIO} />
      <Campo label="Ligada a uma OS (custo do atendimento)" value={f.ordem_servico_id} onChange={v => set('ordem_servico_id', v)} options={os.map(o => ({ value: o.id, label: `${o.numero || 'OS'} — ${clientes.find(c => c.id === o.cliente_id)?.nome || ''}` }))} />
      <Campo label="Despesa" value={f.tipo_despesa || (f.recorrente ? 'fixa' : 'variavel')} onChange={v => set('tipo_despesa', v)} options={[{ value: 'fixa', label: 'Fixa (todo mês)' }, { value: 'variavel', label: 'Variável' }]} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, marginBottom: 14 }}><input type="checkbox" checked={!!f.recorrente} onChange={e => set('recorrente', e.target.checked)} /> Conta mensal (ao dar baixa, cria a do mês seguinte)</label>
      <Campo label="Observações" type="textarea" value={f.observacoes} onChange={v => set('observacoes', v)} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <BtnPrimary onClick={async () => { if (!f.descricao || !n(f.valor)) { setErro('Informe descrição e valor.'); return; } const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
        {onExcluir && <BtnDanger onClick={onExcluir}>Excluir</BtnDanger>}
      </div>
    </div>
  );
}

// Baixa: o que de fato entrou/saiu do caixa, em que dia e por qual forma.
function FormBaixa({ linha, tipo, titulo, onConfirmar }) {
  const [f, setF] = useState({ data: hojeISO(), valor: n(linha.valor), forma: linha.forma && linha.forma !== 'crediario' ? linha.forma : '', manterRestante: true, restanteVenc: linha.data_vencimento && linha.data_vencimento > hojeISO() ? linha.data_vencimento : '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const resta = Math.round((n(linha.valor) - n(f.valor)) * 100) / 100;
  const formasRapidas = ['pix', 'dinheiro', 'cartao', 'cartao_rede', 'transferencia', 'boleto'];
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ marginBottom: 14, fontSize: 14 }}><b>{titulo || (tipo === 'pagar' ? 'Conta' : 'Lançamento')}</b><div style={{ color: '#6b7280', fontSize: 13 }}>Valor em aberto: {brl(linha.valor)} · venc. {fmtDate(linha.data_vencimento)}</div></div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>{tipo === 'pagar' ? 'Saiu do caixa por' : 'Entrou no caixa por'}</label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {formasRapidas.map(k => <button key={k} type="button" onClick={() => set('forma', k)} style={{ padding: '6px 12px', borderRadius: 16, fontSize: 13, cursor: 'pointer', border: '1px solid ' + (f.forma === k ? '#111' : '#d1d5db'), background: f.forma === k ? '#111' : '#fff', color: f.forma === k ? '#c4a45a' : '#374151', fontWeight: 600 }}>{FORMAS_CAIXA[k]}</button>)}
      </div>
      <Campo label="Ou outra forma" value={formasRapidas.includes(f.forma) ? '' : f.forma} onChange={v => set('forma', v)} options={opts(FORMAS_CAIXA).filter(o => !formasRapidas.includes(o.value))} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Campo label={tipo === 'pagar' ? 'Valor pago (R$)' : 'Valor recebido (R$)'} type="number" value={f.valor} onChange={v => set('valor', v)} />
        <Campo label="Data" type="date" value={f.data} onChange={v => set('data', v)} />
      </div>
      {resta > 0.004 && (
        <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: 10, marginBottom: 14, fontSize: 13 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={f.manterRestante} onChange={e => set('manterRestante', e.target.checked)} /> Deixar o restante de <b>{brl(resta)}</b> em aberto (crediário)</label>
          {f.manterRestante ? <div style={{ marginTop: 8 }}><Campo label="Restante vence em" type="date" value={f.restanteVenc} onChange={v => set('restanteVenc', v)} ajuda="Em branco: mantém o vencimento atual." /></div>
            : <div style={{ color: '#92400e', marginTop: 6 }}>Sem marcar, a conta fecha com {brl(f.valor)} (desconto/abatimento de {brl(resta)}).</div>}
        </div>)}
      <BtnPrimary disabled={ocupado} onClick={async () => { setOcupado(true); const e = await onConfirmar(f); setOcupado(false); if (e) setErro(e); }}>{ocupado ? 'Registrando...' : 'Confirmar baixa'}</BtnPrimary>
    </div>
  );
}

// Departamentos do financeiro (centros de custo), cada um com suas categorias de despesa e de receita.
function GerirDepartamentos({ deps, cats, semTabelas, onMudou, onNovaCategoria, setErro }) {
  const [novoDep, setNovoDep] = useState('');
  const [novaCat, setNovaCat] = useState({}); // por departamento: { nome, tipo }
  const [ocultos, setOcultos] = useState(false);
  if (semTabelas) return <Aviso tipo="atencao">Para editar departamentos e categorias, falta aplicar a migração 20261211160000 no Supabase. Enquanto isso o financeiro usa as listas padrão.</Aviso>;
  const exec = async (q) => { const { error } = await q; if (error) { setErro(msgErro(error)); return false; } await onMudou(); return true; };
  async function criarDep() {
    const nome = novoDep.trim(); if (!nome) return;
    let chave = semAcento(nome).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dep';
    const base = chave; let i = 2; while (deps.some(d => d.chave === chave)) chave = base + '_' + i++;
    if (await exec(supabase.from('fin_departamentos').insert({ chave, nome, ordem: deps.length + 1 }))) setNovoDep('');
  }
  async function renomearDep(d) { const nome = window.prompt('Novo nome do departamento:', d.nome); if (nome && nome.trim() && nome.trim() !== d.nome) await exec(supabase.from('fin_departamentos').update({ nome: nome.trim() }).eq('chave', d.chave)); }
  async function renomearCat(c) { const nome = window.prompt('Novo nome da categoria:', c.nome); if (nome && nome.trim() && nome.trim() !== c.nome) await exec(supabase.from('fin_categorias').update({ nome: nome.trim() }).eq('id', c.id)); }
  async function addCat(dep) {
    const nc = novaCat[dep || '_'] || {}; if (!(nc.nome || '').trim()) return;
    const r = await onNovaCategoria(nc.tipo || 'pagar', nc.nome, dep);
    if (r.erro) { setErro(r.erro); return; }
    setNovaCat(x => ({ ...x, [dep || '_']: { tipo: nc.tipo } }));
  }
  const grupos = [...deps.filter(d => ocultos || d.ativo !== false).map(d => ({ dep: d, chave: d.chave })), { dep: null, chave: null }];
  const chip = (c) => (
    <span key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 4px 4px 10px', borderRadius: 14, fontSize: 12, marginRight: 6, marginBottom: 6, background: c.ativo === false ? '#f3f4f6' : (c.tipo === 'pagar' ? '#fef2f2' : '#f0fdf4'), color: c.ativo === false ? '#9ca3af' : '#374151', border: '1px solid ' + (c.tipo === 'pagar' ? '#fecaca' : '#bbf7d0') }}>
      <span onClick={() => renomearCat(c)} title="Clique para renomear" style={{ cursor: 'pointer', textDecoration: c.ativo === false ? 'line-through' : 'none' }}>{c.nome}</span>
      <select value={c.departamento || ''} title="Mover para outro departamento" onChange={e => exec(supabase.from('fin_categorias').update({ departamento: e.target.value || null }).eq('id', c.id))} style={{ fontSize: 11, border: 'none', background: 'transparent', color: '#6b7280', maxWidth: 22, cursor: 'pointer' }}>
        <option value="">Todos os departamentos</option>{deps.map(d => <option key={d.chave} value={d.chave}>{d.nome}</option>)}
      </select>
      <button title={c.ativo === false ? 'Reativar' : 'Ocultar (os lançamentos antigos continuam)'} onClick={() => exec(supabase.from('fin_categorias').update({ ativo: c.ativo === false }).eq('id', c.id))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 13 }}>{c.ativo === false ? '↺' : '×'}</button>
    </span>);
  const inp = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 };
  return (
    <div>
      <Card style={{ marginBottom: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: '#6b7280', flex: 1, minWidth: 220 }}>Cada departamento é um centro de custo. As categorias <span style={{ color: '#b91c1c' }}>vermelhas</span> são de despesa e as <span style={{ color: '#15803d' }}>verdes</span> de receita. Clique no nome para renomear, ▾ move de departamento, × oculta.</span>
        <input value={novoDep} placeholder="Novo departamento" onChange={e => setNovoDep(e.target.value)} onKeyDown={e => e.key === 'Enter' && criarDep()} style={inp} />
        <BtnPrimary small onClick={criarDep}>+ Departamento</BtnPrimary>
        <label style={{ fontSize: 12, color: '#6b7280', display: 'flex', gap: 4, alignItems: 'center' }}><input type="checkbox" checked={ocultos} onChange={e => setOcultos(e.target.checked)} /> mostrar ocultos</label>
      </Card>
      {grupos.map(({ dep, chave }) => {
        const k = chave || '_';
        const lista = cats.filter(c => (c.departamento || null) === chave && (ocultos || c.ativo !== false));
        const nc = novaCat[k] || {};
        return (
          <Card key={k} style={{ marginBottom: 10, opacity: dep && dep.ativo === false ? 0.6 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
              {dep ? <b style={{ cursor: 'pointer' }} title="Clique para renomear" onClick={() => renomearDep(dep)}>{dep.nome} ✎</b> : <b>Valem para todos os departamentos</b>}
              {dep && <BtnSecondary small onClick={() => exec(supabase.from('fin_departamentos').update({ ativo: dep.ativo === false }).eq('chave', dep.chave))}>{dep.ativo === false ? 'Reativar' : 'Ocultar'}</BtnSecondary>}
            </div>
            <div>{lista.length ? lista.map(chip) : <span style={{ fontSize: 12, color: '#9ca3af' }}>Nenhuma categoria própria ainda.</span>}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
              <select value={nc.tipo || 'pagar'} onChange={e => setNovaCat(x => ({ ...x, [k]: { ...nc, tipo: e.target.value } }))} style={inp}><option value="pagar">Despesa</option><option value="receber">Receita</option></select>
              <input value={nc.nome || ''} placeholder="Nova categoria" onChange={e => setNovaCat(x => ({ ...x, [k]: { ...nc, nome: e.target.value } }))} onKeyDown={e => e.key === 'Enter' && addCat(chave)} style={{ ...inp, flex: 1, minWidth: 160 }} />
              <BtnSecondary small onClick={() => addCat(chave)}>+ Categoria</BtnSecondary>
            </div>
          </Card>);
      })}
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
function AnaliseMes({ mes, receber, pagar, cakto, rotDeps = DEPS_FIN, rotPagar = CATEGORIAS_PAGAR, rotReceber = CATEGORIAS_RECEBER }) {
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
        <Tabela titulo="Receita por categoria" linhas={somaPor(recebidos, r => r.categoria, vr, rotReceber)} />
        <Tabela titulo="Receita por departamento" linhas={somaPor(recebidos, r => r.departamento, vr, rotDeps)} />
        <Tabela titulo="Despesas por categoria" linhas={somaPor(pagos, p => p.categoria, vr, rotPagar)} />
        <Tabela titulo="Despesas por departamento" linhas={somaPor(pagos, p => p.departamento, vr, rotDeps)} />
        <Tabela titulo="Peças aprovadas no mês: preço, custo e lucro" linhas={orcMes.map(o => [`${o.numero || 'Orç.'} ${o.descricao ? '· ' + o.descricao.slice(0, 30) : ''}`, `${brl(o.preco_final)} · custo ${brl(o.custo_total)} · lucro ${brl(o.lucro_estimado)}`])} />
        <Tabela titulo="Tempo médio por etapa (atendimentos)" linhas={Object.entries(tempo).map(([k, [m, q]]) => [k, `${Math.round(m / q)} min (${q}x)`])} />
      </div>
    </div>
  );
}
