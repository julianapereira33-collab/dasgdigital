import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { FORMAS_CAIXA } from './Financeiro.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, ClienteRapido, Aviso, TabBar, fmtDate, erroDeSchema, NomeCliente } from './ui.jsx';
import DadosNotaPedido, { notaVazia, notaDoPedido, notaParaBanco, extrasNota, faltasNota, clienteNF, salvarClienteNF } from './DadosNotaPedido.jsx';

// Pedidos de venda da loja: sutiã, cinta, locação de roupa/sapato/acessório, flores. Sempre ligados à ficha da cliente.
export const TIPOS_ITEM = { peca_pronta: 'Peça pronta', sutia: 'Sutiã', cinta: 'Cinta', locacao_roupa: 'Locação de roupa', sapato: 'Sapato', acessorio: 'Acessório', flores: 'Flores', outro: 'Outro' };
const STATUS = { aberto: '#f59e0b', pago: '#16a34a', entregue: '#0ea5e9', devolvido: '#6b7280', cancelado: '#ef4444' };
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar no Supabase as migrações mais novas (20261210230000 dados para nota, 20261211160000 financeiro). ' + e.message : (e.message || String(e));
const hoje = () => new Date().toLocaleDateString('sv-SE');
const maisMeses = (iso, k) => { const d = new Date((iso || hoje()) + 'T12:00:00'); d.setMonth(d.getMonth() + k); return d.toLocaleDateString('sv-SE'); };
const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const totalItens = (its) => its.reduce((s, i) => s + Number(i.quantidade || 0) * Number(i.valor_unit || 0), 0);

// clienteId fixo = usado dentro da ficha da cliente; sem clienteId = tela geral
export default function PedidosVenda({ clientes, os, clienteId, clienteNovoId = '', produtos = [], abrirTick = 0, onRecarregar }) {
  const [pedidos, setPedidos] = useState([]);
  const [itens, setItens] = useState({});
  const [novo, setNovo] = useState(null);
  const [erro, setErro] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [abaNovo, setAbaNovo] = useState('itens');
  const [clienteEdit, setClienteEdit] = useState(null); // correções do cadastro fiscal da cliente feitas no pedido
  const [clienteExtra, setClienteExtra] = useState(null); // cliente recém-criada que ainda não veio na lista
  const [notaAberta, setNotaAberta] = useState(null); // { id, nota, clienteEdit } — editar dados da nota de um pedido salvo
  const [aviso, setAviso] = useState('');
  const clienteDe = (id) => clientes.find(c => c.id === id) || (clienteExtra?.id === id ? clienteExtra : null);
  const [fin, setFin] = useState({}); // pedido_id -> linhas de contas a receber
  const [receberAgora, setReceberAgora] = useState({}); // pedido_id -> forma escolhida para dar baixa no restante

  const carregar = useCallback(async () => {
    let q = supabase.from('pedidos_venda').select('*').order('created_at', { ascending: false });
    if (clienteId) q = q.eq('cliente_id', clienteId);
    const { data, error } = await q;
    if (error) { setErro(msgErro(error)); return; }
    setPedidos(data || []);
    const ids = (data || []).map(p => p.id);
    if (ids.length) {
      const { data: its } = await supabase.from('pedidos_venda_itens').select('*').in('pedido_id', ids);
      const m = {}; (its || []).forEach(i => { (m[i.pedido_id] = m[i.pedido_id] || []).push(i); }); setItens(m);
      const { data: fr } = await supabase.from('financeiro_receber').select('id,pedido_venda_id,valor,valor_pago,status,data_vencimento,parcela,forma').in('pedido_venda_id', ids);
      const f = {}; (fr || []).forEach(x => { (f[x.pedido_venda_id] = f[x.pedido_venda_id] || []).push(x); }); setFin(f);
    } else { setItens({}); setFin({}); }
  }, [clienteId]);
  useEffect(() => { carregar(); }, [carregar]);

  const ITEM_VAZIO = { tipo: 'peca_pronta', modalidade: 'venda', produto_id: '', descricao: '', quantidade: 1, valor_unit: '', retirada: '', devolucao: '' };
  const abrir = () => { setAbaNovo('itens'); setClienteEdit(null); setAviso(''); setNovo({ ...notaVazia(), forma_entrada: 'pix', entrada: '', restante_venc: '', restante_vezes: 1, cliente_id: clienteId || clienteNovoId || '', ordem_servico_id: '', entrega_em: '', desconto: 0, observacoes: '', itens: [{ ...ITEM_VAZIO }] }); };
  // Cliente escolhida que ainda não está na lista (acabou de ser cadastrada): busca no banco.
  useEffect(() => {
    const id = novo?.cliente_id || '';
    if (!id || clientes.some(c => c.id === id) || clienteExtra?.id === id) return;
    supabase.from('clientes').select('*').eq('id', id).single().then(({ data }) => data && setClienteExtra(data));
  }, [novo?.cliente_id, clientes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (abrirTick > 0) abrir(); }, [abrirTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const escolherProduto = (i, id) => {
    const pr = produtos.find(x => x.id === id);
    if (!pr) { setItem(i, { produto_id: '' }); return; }
    setNovo(n => ({ ...n, itens: n.itens.map((x, k) => k !== i ? x : { ...x, produto_id: id, descricao: [pr.codigo, pr.nome].filter(Boolean).join(' — '), valor_unit: x.modalidade === 'locacao' ? (pr.preco_locacao ?? pr.preco_venda ?? '') : (pr.preco_venda ?? ''), tipo: x.tipo === 'peca_pronta' ? 'peca_pronta' : x.tipo }) }));
  };
  const setItem = (i, patch) => setNovo(n => ({ ...n, itens: n.itens.map((x, k) => k === i ? { ...x, ...patch } : x) }));

  async function salvar() {
    setErro('');
    if (!novo.cliente_id) { setErro('Escolha a cliente.'); return; }
    const validos = novo.itens.filter(i => i.descricao.trim());
    if (!validos.length) { setErro('Inclua ao menos um item com descrição.'); return; }
    const total = Math.max(0, totalItens(validos) - Number(novo.desconto || 0)) + extrasNota(novo);
    const entrada = Math.min(total, r2(novo.entrada));
    if (entrada > 0 && !novo.forma_entrada) { setErro('Escolha a forma da entrada.'); return; }
    const { count } = await supabase.from('pedidos_venda').select('id', { count: 'exact', head: true });
    const numero = 'PV-' + String((count || pedidos.length) + 1).padStart(4, '0');
    // forma de pagamento da nota: se não foi preenchida na aba da nota, usa a forma da entrada
    const formaNota = novo.forma_pagamento || (entrada > 0 ? FORMAS_CAIXA[novo.forma_entrada] : '') || null;
    const linha = { numero, cliente_id: novo.cliente_id, ordem_servico_id: novo.ordem_servico_id || null, forma_pagamento: formaNota, entrega_em: novo.entrega_em || null, desconto: Number(novo.desconto || 0), total, observacoes: novo.observacoes || null, status: total > 0 && entrada >= total ? 'pago' : 'aberto' };
    let { data, error } = await supabase.from('pedidos_venda').insert({ ...linha, ...notaParaBanco(novo), forma_pagamento: formaNota, entrada }).select().single();
    let semNota = false;
    if (error && erroDeSchema(error)) { // banco ainda sem as colunas novas: salva o pedido mesmo assim
      semNota = true;
      ({ data, error } = await supabase.from('pedidos_venda').insert({ ...linha, entrada }).select().single());
      if (error && erroDeSchema(error)) ({ data, error } = await supabase.from('pedidos_venda').insert(linha).select().single());
    }
    if (error) { setErro(msgErro(error)); return; }
    // Financeiro: entrada vai para o caixa (já recebida); o restante fica em contas a receber como crediário
    const base = { cliente_id: novo.cliente_id, ordem_servico_id: novo.ordem_servico_id || null, pedido_venda_id: data.id, categoria: 'venda' };
    const vezes = Math.max(1, Math.min(24, parseInt(novo.restante_vezes, 10) || 1));
    const resto = r2(total - entrada);
    const totParc = (entrada > 0 ? 1 : 0) + (resto > 0 ? vezes : 0);
    let k = 0;
    const fins = [];
    if (entrada > 0) fins.push({ ...base, descricao: `Entrada do pedido ${numero}`, parcela: `${++k}/${totParc}`, valor: entrada, status: 'pago', pago_em: new Date().toISOString(), valor_pago: entrada, data_vencimento: hoje(), forma: novo.forma_entrada });
    if (resto > 0) {
      const venc1 = novo.restante_venc || novo.entrega_em || maisMeses(hoje(), 1);
      const parte = r2(resto / vezes);
      for (let i = 0; i < vezes; i++) fins.push({ ...base, descricao: `Restante do pedido ${numero}`, parcela: `${++k}/${totParc}`, valor: i === vezes - 1 ? r2(resto - parte * (vezes - 1)) : parte, status: 'pendente', data_vencimento: maisMeses(venc1, i), forma: 'crediario' });
    }
    if (fins.length) { const { error: ef } = await supabase.from('financeiro_receber').insert(fins); if (ef) setErro('Pedido salvo, mas o financeiro não foi lançado: ' + msgErro(ef)); }
    const eCli = await salvarClienteNF(clienteDe(novo.cliente_id), clienteEdit);
    const { error: e2 } = await supabase.from('pedidos_venda_itens').insert(validos.map(i => ({ pedido_id: data.id, tipo: i.tipo, modalidade: i.modalidade || 'venda', produto_id: i.produto_id || null, descricao: i.descricao, quantidade: Number(i.quantidade) || 1, valor_unit: Number(i.valor_unit) || 0, retirada: i.retirada || null, devolucao: i.devolucao || null })));
    if (e2) { setErro(msgErro(e2)); return; }
    setNovo(null); setClienteEdit(null); carregar(); onRecarregar && onRecarregar();
    if (semNota) setAviso('Pedido salvo, mas os dados para nota não foram gravados: falta aplicar no Supabase a migração 20261210230000.');
    else if (eCli) setAviso('Pedido salvo, mas não consegui atualizar o cadastro da cliente: ' + msgErro(eCli));
  }
  async function status(p, s) {
    const abertas = (fin[p.id] || []).filter(x => x.status !== 'pago');
    if (s === 'cancelado' && abertas.length && window.confirm(`Cancelar o pedido ${p.numero} e tirar do financeiro o que ainda está em aberto (${brl(abertas.reduce((t, x) => t + Number(x.valor || 0), 0))})? O que já foi recebido continua lá.`)) {
      await supabase.from('financeiro_receber').delete().in('id', abertas.map(x => x.id));
    }
    const { error } = await supabase.from('pedidos_venda').update({ status: s }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    if (s === 'pago' && p.total > 0 && !(fin[p.id] || []).length) await supabase.from('financeiro_receber').insert({ cliente_id: p.cliente_id, ordem_servico_id: p.ordem_servico_id, pedido_venda_id: p.id, descricao: 'Pedido de venda ' + p.numero, valor: p.total, status: 'pago', pago_em: new Date().toISOString(), valor_pago: p.total, data_vencimento: new Date().toISOString().slice(0, 10), forma: p.forma_pagamento });
    carregar();
  }
  async function salvarNotaPedido(p) {
    setErro('');
    const dados = notaParaBanco(notaAberta.nota);
    const total = Math.max(0, Number(p.total || 0) - extrasNota(notaDoPedido(p)) + extrasNota(notaAberta.nota));
    const { error } = await supabase.from('pedidos_venda').update({ ...dados, total }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    const eCli = await salvarClienteNF(clienteDe(p.cliente_id), notaAberta.clienteEdit);
    setNotaAberta(null); carregar(); onRecarregar && onRecarregar();
    setAviso(eCli ? 'Dados da nota salvos, mas o cadastro da cliente não: ' + msgErro(eCli) : `Dados para nota do ${p.numero} salvos.`);
  }
  // Atalho: dar baixa em tudo o que falta do pedido, pela forma escolhida
  async function receberRestante(p) {
    const forma = receberAgora[p.id];
    if (!forma) { setErro('Escolha a forma em que o restante foi recebido.'); return; }
    const abertas = (fin[p.id] || []).filter(x => x.status !== 'pago');
    for (const x of abertas) {
      const { error } = await supabase.from('financeiro_receber').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: x.valor, forma }).eq('id', x.id);
      if (error) { setErro(msgErro(error)); return; }
    }
    if (p.status === 'aberto') await supabase.from('pedidos_venda').update({ status: 'pago' }).eq('id', p.id);
    setReceberAgora(r => ({ ...r, [p.id]: undefined })); carregar();
  }
  async function remover(p) { if (!window.confirm('Excluir o pedido ' + p.numero + '?')) return; await supabase.from('pedidos_venda').delete().eq('id', p.id); carregar(); }

  const inp = { width: '100%', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' };
  const lista = pedidos.filter(p => filtro === 'todos' || p.status === filtro);
  const osDaCliente = (id) => os.filter(o => o.cliente_id === id);

  return (
    <div>
      {!clienteId && <div style={{ marginBottom: 20 }}><h1 style={{ fontSize: 24, fontWeight: 700 }}>Pedidos de Venda</h1><p style={{ color: '#6b7280', marginTop: 4 }}>Sutiã, cinta, locação de roupa, sapatos, acessórios e flores — tudo ligado à ficha da cliente</p></div>}
      {erro && <Aviso tipo="erro">{erro} <button onClick={() => setErro('')} style={{ marginLeft: 8, border: 'none', background: 'none', cursor: 'pointer' }}>×</button></Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <BtnPrimary onClick={abrir}>Novo pedido</BtnPrimary>
        {['todos', ...Object.keys(STATUS)].map(s => <button key={s} onClick={() => setFiltro(s)} style={{ border: '1px solid #d1d5db', borderRadius: 16, padding: '4px 12px', background: filtro === s ? '#111' : '#fff', color: filtro === s ? '#c4a45a' : '#374151', fontSize: 12, cursor: 'pointer' }}>{s}</button>)}
      </div>
      {novo && (() => { const tot = Math.max(0, totalItens(novo.itens) - Number(novo.desconto || 0)) + extrasNota(novo); const resto = r2(tot - Math.min(tot, r2(novo.entrada))); return (
        <Card style={{ marginBottom: 16, background: '#fffdf7' }}>
          <h3 style={{ fontWeight: 700, marginBottom: 10 }}>Novo pedido de venda</h3>
          {(() => { const fl = faltasNota(novo, novo.cliente_id ? { ...clienteDe(novo.cliente_id), ...(clienteEdit || {}) } : null); return (
            <TabBar tabs={[{ id: 'itens', label: 'Itens' }, { id: 'nota', label: '🧾 Dados para nota' + (novo.cliente_id ? (fl.length ? ` (falta ${fl.length})` : ' ✓') : '') }]} active={abaNovo} onChange={setAbaNovo} />); })()}
          {abaNovo === 'nota' && <DadosNotaPedido nota={novo} onChange={patch => setNovo(n => ({ ...n, ...patch }))} cliente={clienteDe(novo.cliente_id)}
            clienteEdit={clienteEdit || clienteNF(clienteDe(novo.cliente_id))} onClienteEdit={setClienteEdit}
            itens={novo.itens} produtos={produtos} subtotal={totalItens(novo.itens)} desconto={novo.desconto} />}
          {abaNovo === 'itens' && <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, marginBottom: 12 }}>
            {!clienteId && <div style={{ gridColumn: '1 / -1' }}><ClienteRapido clientes={clientes} value={novo.cliente_id} onChange={v => { setClienteEdit(null); setNovo(n => ({ ...n, cliente_id: v, ordem_servico_id: '' })); }} onRecarregar={onRecarregar} origem="venda" /></div>}
            <select value={novo.ordem_servico_id} onChange={e => setNovo(n => ({ ...n, ordem_servico_id: e.target.value }))} style={inp}><option value="">Sem OS vinculada</option>{osDaCliente(novo.cliente_id).map(o => <option key={o.id} value={o.id}>{o.numero}</option>)}</select>
            <label style={{ fontSize: 11, color: '#6b7280' }}>Entrega / retirada em<input type="date" value={novo.entrega_em} onChange={e => setNovo(n => ({ ...n, entrega_em: e.target.value }))} style={inp} /></label>
            <input placeholder="Observações" value={novo.observacoes} onChange={e => setNovo(n => ({ ...n, observacoes: e.target.value }))} style={{ ...inp, gridColumn: 'span 2', alignSelf: 'end' }} />
          </div>
          {novo.itens.map((it, i) => {
            const loc = it.modalidade === 'locacao';
            const doTipo = produtos.filter(pr => loc ? pr.modalidade !== 'venda' : pr.modalidade !== 'locacao');
            return (
              <div key={i} style={{ border: '1px solid #f3f4f6', borderRadius: 8, padding: 8, marginBottom: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '120px 130px 1fr 30px', gap: 6, marginBottom: 6 }}>
                  <select value={it.modalidade} onChange={e => setItem(i, { modalidade: e.target.value, produto_id: '' })} style={inp}><option value="venda">Venda</option><option value="locacao">Locação</option></select>
                  <select value={it.tipo} onChange={e => setItem(i, { tipo: e.target.value })} style={inp}>{Object.entries(TIPOS_ITEM).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <select value={it.produto_id} onChange={e => escolherProduto(i, e.target.value)} style={inp}><option value="">Produto do cadastro (opcional)...</option>{doTipo.map(pr => <option key={pr.id} value={pr.id}>{[pr.codigo, pr.nome].filter(Boolean).join(' — ')}</option>)}</select>
                  <button onClick={() => setNovo(n => ({ ...n, itens: n.itens.filter((_, k) => k !== i) }))} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444' }}>✕</button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 60px 100px 140px 140px', gap: 6 }}>
                  <input placeholder="Descrição (modelo, tamanho, cor)" value={it.descricao} onChange={e => setItem(i, { descricao: e.target.value })} style={inp} />
                  <input type="number" title="Quantidade" value={it.quantidade} onChange={e => setItem(i, { quantidade: e.target.value })} style={inp} />
                  <input type="number" step="0.01" placeholder={loc ? 'R$ locação' : 'R$ unit.'} value={it.valor_unit} onChange={e => setItem(i, { valor_unit: e.target.value })} style={inp} />
                  <input type="date" title="Retirada" disabled={!loc} value={it.retirada} onChange={e => setItem(i, { retirada: e.target.value })} style={inp} />
                  <input type="date" title="Devolução" disabled={!loc} value={it.devolucao} onChange={e => setItem(i, { devolucao: e.target.value })} style={inp} />
                </div>
              </div>);
          })}
          <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8 }}>Datas de retirada e devolução valem para itens de locação. Frete, transportadora e volumes ficam na aba 🧾 Dados para nota.</div>
          </>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {abaNovo === 'itens' && <BtnSecondary small onClick={() => setNovo(n => ({ ...n, itens: [...n.itens, { ...ITEM_VAZIO }] }))}>+ Item</BtnSecondary>}
            {abaNovo === 'itens' && <input type="number" placeholder="Desconto R$" value={novo.desconto} onChange={e => setNovo(n => ({ ...n, desconto: e.target.value }))} style={{ ...inp, width: 120 }} />}
            <strong style={{ marginLeft: 'auto' }}>Total: {brl(tot)}</strong>
          </div>
          {abaNovo === 'itens' && <div style={{ marginTop: 12, padding: 10, background: '#fff', border: '1px solid #f3e8c8', borderRadius: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#8a6d2b', marginBottom: 6 }}>PAGAMENTO</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
              <label style={{ fontSize: 11, color: '#6b7280' }}>Entrada recebida agora (R$)<input type="number" step="0.01" value={novo.entrada} onChange={e => setNovo(n => ({ ...n, entrada: e.target.value }))} style={{ ...inp, width: 130 }} /></label>
              <BtnSecondary small onClick={() => setNovo(n => ({ ...n, entrada: r2(tot / 2) }))}>50%</BtnSecondary>
              <BtnSecondary small onClick={() => setNovo(n => ({ ...n, entrada: r2(tot) }))}>À vista (tudo)</BtnSecondary>
              <BtnSecondary small onClick={() => setNovo(n => ({ ...n, entrada: '' }))}>Nada agora</BtnSecondary>
              <label style={{ fontSize: 11, color: '#6b7280' }}>Entrada paga com<select value={novo.forma_entrada} onChange={e => setNovo(n => ({ ...n, forma_entrada: e.target.value }))} style={{ ...inp, width: 190 }}><option value="">Selecionar...</option>{Object.entries(FORMAS_CAIXA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </div>
            {resto > 0 && <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', marginTop: 8 }}>
              <span style={{ fontSize: 13 }}>Restante <b>{brl(resto)}</b> fica em <b>crediário</b> (contas a receber):</span>
              <label style={{ fontSize: 11, color: '#6b7280' }}>1º vencimento<input type="date" value={novo.restante_venc} onChange={e => setNovo(n => ({ ...n, restante_venc: e.target.value }))} style={{ ...inp, width: 150 }} /></label>
              <label style={{ fontSize: 11, color: '#6b7280' }}>Em quantas vezes<input type="number" min="1" max="24" value={novo.restante_vezes} onChange={e => setNovo(n => ({ ...n, restante_vezes: e.target.value }))} style={{ ...inp, width: 80 }} /></label>
              <span style={{ fontSize: 11, color: '#9ca3af' }}>Sem data: vence na entrega ou em 30 dias.</span>
            </div>}
          </div>}
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <BtnPrimary onClick={salvar}>Salvar pedido</BtnPrimary><BtnSecondary onClick={() => setNovo(null)}>Cancelar</BtnSecondary>
          </div>
        </Card>
      ); })()}
      {lista.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum pedido.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {lista.map(p => (
          <Card key={p.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <div><strong>{p.numero}</strong>{p.orcamento_id ? <> <Badge label="do orçamento" color="#8b5cf6" /></> : null}{!clienteId && <> · <NomeCliente cliente={clienteDe(p.cliente_id)} /></>} <span style={{ color: '#9ca3af', fontSize: 12 }}>{fmtDate(p.created_at)}</span></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><strong>{brl(p.total)}</strong><Badge label={p.status} color={STATUS[p.status]} /></div>
            </div>
            {(itens[p.id] || []).map(i => <div key={i.id} style={{ fontSize: 13, color: '#374151' }}>• {i.modalidade === 'locacao' ? '[Locação] ' : ''}{TIPOS_ITEM[i.tipo] || i.tipo}: {i.descricao} × {i.quantidade} — {brl(i.valor_unit)}{i.retirada ? ` · retira ${fmtDate(i.retirada)}` : ''}{i.devolucao ? ` · devolve ${fmtDate(i.devolucao)}` : ''}</div>)}
            {(() => {
              const fs = fin[p.id] || []; if (!fs.length) return null;
              const recebido = fs.filter(x => x.status === 'pago').reduce((t, x) => t + Number(x.valor_pago ?? x.valor ?? 0), 0);
              const abertas = fs.filter(x => x.status !== 'pago');
              const aberto = abertas.reduce((t, x) => t + Number(x.valor || 0), 0);
              const prox = abertas.map(x => x.data_vencimento).filter(Boolean).sort()[0];
              return (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8, padding: '6px 10px', background: '#f9fafb', borderRadius: 6, fontSize: 13 }}>
                  <span style={{ color: '#15803d' }}>Recebido {brl(recebido)}</span>
                  {aberto > 0 && <span style={{ color: '#b45309' }}>· Em aberto (crediário) {brl(aberto)}{prox ? ` · vence ${fmtDate(prox)}` : ''}</span>}
                  {aberto > 0 && p.status !== 'cancelado' && <>
                    <select value={receberAgora[p.id] || ''} onChange={e => setReceberAgora(r => ({ ...r, [p.id]: e.target.value }))} style={{ ...inp, width: 170, marginLeft: 'auto' }}><option value="">Recebeu o restante por...</option>{Object.entries(FORMAS_CAIXA).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                    <BtnPrimary small onClick={() => receberRestante(p)}>Dar baixa no restante</BtnPrimary>
                  </>}
                </div>);
            })()}
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {p.status === 'aberto' && !(fin[p.id] || []).length && <BtnSecondary small onClick={() => status(p, 'pago')}>Marcar pago</BtnSecondary>}
              {(p.status === 'aberto' || p.status === 'pago') && <BtnSecondary small onClick={() => status(p, 'entregue')}>Entregue / retirado</BtnSecondary>}
              {p.status === 'entregue' && (itens[p.id] || []).some(i => i.devolucao) && <BtnSecondary small onClick={() => status(p, 'devolvido')}>Devolvido</BtnSecondary>}
              {p.status !== 'cancelado' && <BtnSecondary small onClick={() => status(p, 'cancelado')}>Cancelar</BtnSecondary>}
              {(() => { const fl = faltasNota(notaDoPedido(p), clienteDe(p.cliente_id)); return (
                <button type="button" onClick={() => setNotaAberta(notaAberta?.id === p.id ? null : { id: p.id, nota: notaDoPedido(p), clienteEdit: clienteNF(clienteDe(p.cliente_id)) })}
                  title={fl.length ? 'Falta: ' + fl.join(', ') : 'Pronto para emitir a nota'}
                  style={{ border: '1px solid ' + (fl.length ? '#fcd34d' : '#86efac'), background: fl.length ? '#fffbeb' : '#f0fdf4', borderRadius: 6, padding: '4px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer', color: fl.length ? '#b45309' : '#15803d' }}>
                  🧾 Dados para nota {fl.length ? `(falta ${fl.length})` : '✓'}{p.nf_numero ? ` · NF ${p.nf_numero}` : ''}
                </button>); })()}
              <BtnDanger small onClick={() => remover(p)}>Excluir</BtnDanger>
            </div>
            {notaAberta?.id === p.id && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #f3f4f6' }}>
                <DadosNotaPedido nota={notaAberta.nota} onChange={patch => setNotaAberta(a => ({ ...a, nota: { ...a.nota, ...patch } }))} cliente={clienteDe(p.cliente_id)}
                  clienteEdit={notaAberta.clienteEdit} onClienteEdit={ce => setNotaAberta(a => ({ ...a, clienteEdit: ce }))}
                  itens={itens[p.id] || []} produtos={produtos} subtotal={totalItens(itens[p.id] || [])} desconto={p.desconto} />
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  <BtnPrimary small onClick={() => salvarNotaPedido(p)}>Salvar dados para nota</BtnPrimary>
                  <BtnSecondary small onClick={() => setNotaAberta(null)}>Fechar</BtnSecondary>
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
