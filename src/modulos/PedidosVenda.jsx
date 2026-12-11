import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, ClienteRapido, Aviso, TabBar, fmtDate, erroDeSchema } from './ui.jsx';
import DadosNotaPedido, { notaVazia, notaDoPedido, notaParaBanco, extrasNota, faltasNota, clienteNF, salvarClienteNF, FORMAS_PAGAMENTO } from './DadosNotaPedido.jsx';

// Pedidos de venda da loja: sutiã, cinta, locação de roupa/sapato/acessório, flores. Sempre ligados à ficha da cliente.
export const TIPOS_ITEM = { peca_pronta: 'Peça pronta', sutia: 'Sutiã', cinta: 'Cinta', locacao_roupa: 'Locação de roupa', sapato: 'Sapato', acessorio: 'Acessório', flores: 'Flores', outro: 'Outro' };
const STATUS = { aberto: '#f59e0b', pago: '#16a34a', entregue: '#0ea5e9', devolvido: '#6b7280', cancelado: '#ef4444' };
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar no Supabase a migração mais nova (20261210230000, dados para nota). ' + e.message : (e.message || String(e));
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
    } else setItens({});
  }, [clienteId]);
  useEffect(() => { carregar(); }, [carregar]);

  const ITEM_VAZIO = { tipo: 'peca_pronta', modalidade: 'venda', produto_id: '', descricao: '', quantidade: 1, valor_unit: '', retirada: '', devolucao: '' };
  const abrir = () => { setAbaNovo('itens'); setClienteEdit(null); setAviso(''); setNovo({ ...notaVazia(), cliente_id: clienteId || clienteNovoId || '', ordem_servico_id: '', entrega_em: '', desconto: 0, observacoes: '', itens: [{ ...ITEM_VAZIO }] }); };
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
    const numero = 'PV-' + String(pedidos.length + 1).padStart(4, '0');
    const base = { numero, cliente_id: novo.cliente_id, ordem_servico_id: novo.ordem_servico_id || null, forma_pagamento: novo.forma_pagamento || null, entrega_em: novo.entrega_em || null, desconto: Number(novo.desconto || 0), total, observacoes: novo.observacoes || null };
    let { data, error } = await supabase.from('pedidos_venda').insert({ ...base, ...notaParaBanco(novo) }).select().single();
    let semNota = false;
    if (error && erroDeSchema(error)) { // banco ainda sem as colunas da nota: salva o pedido mesmo assim
      semNota = true;
      ({ data, error } = await supabase.from('pedidos_venda').insert(base).select().single());
    }
    if (error) { setErro(msgErro(error)); return; }
    const eCli = await salvarClienteNF(clienteDe(novo.cliente_id), clienteEdit);
    const { error: e2 } = await supabase.from('pedidos_venda_itens').insert(validos.map(i => ({ pedido_id: data.id, tipo: i.tipo, modalidade: i.modalidade || 'venda', produto_id: i.produto_id || null, descricao: i.descricao, quantidade: Number(i.quantidade) || 1, valor_unit: Number(i.valor_unit) || 0, retirada: i.retirada || null, devolucao: i.devolucao || null })));
    if (e2) { setErro(msgErro(e2)); return; }
    setNovo(null); setClienteEdit(null); carregar(); onRecarregar && onRecarregar();
    if (semNota) setAviso('Pedido salvo, mas os dados para nota não foram gravados: falta aplicar no Supabase a migração 20261210230000.');
    else if (eCli) setAviso('Pedido salvo, mas não consegui atualizar o cadastro da cliente: ' + msgErro(eCli));
  }
  async function status(p, s) {
    const { error } = await supabase.from('pedidos_venda').update({ status: s }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    if (s === 'pago' && p.total > 0) await supabase.from('financeiro_receber').insert({ cliente_id: p.cliente_id, ordem_servico_id: p.ordem_servico_id, pedido_venda_id: p.id, descricao: 'Pedido de venda ' + p.numero, valor: p.total, status: 'pago', pago_em: new Date().toISOString(), valor_pago: p.total, data_vencimento: new Date().toISOString().slice(0, 10), forma: p.forma_pagamento });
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
  async function remover(p) { if (!window.confirm('Excluir o pedido ' + p.numero + '?')) return; await supabase.from('pedidos_venda').delete().eq('id', p.id); carregar(); }

  const inp = { width: '100%', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' };
  const lista = pedidos.filter(p => filtro === 'todos' || p.status === filtro);
  const osDaCliente = (id) => os.filter(o => o.cliente_id === id);

  return (
    <div>
      {!clienteId && <div style={{ marginBottom: 20 }}><h1 style={{ fontSize: 24, fontWeight: 700 }}>Pedidos de Venda</h1><p style={{ color: '#6b7280', marginTop: 4 }}>Sutiã, cinta, locação de roupa, sapatos, acessórios e flores — tudo ligado à ficha da cliente</p></div>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <BtnPrimary onClick={abrir}>Novo pedido</BtnPrimary>
        {['todos', ...Object.keys(STATUS)].map(s => <button key={s} onClick={() => setFiltro(s)} style={{ border: '1px solid #d1d5db', borderRadius: 16, padding: '4px 12px', background: filtro === s ? '#111' : '#fff', color: filtro === s ? '#c4a45a' : '#374151', fontSize: 12, cursor: 'pointer' }}>{s}</button>)}
      </div>
      {novo && (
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
            <select value={novo.forma_pagamento} onChange={e => setNovo(n => ({ ...n, forma_pagamento: e.target.value }))} style={inp}><option value="">Forma de pagamento...</option>{FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}</select>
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
          <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8 }}>Datas de retirada e devolução valem para itens de locação. Frete, transportadora, volumes e parcelas ficam na aba 🧾 Dados para nota.</div>
          </>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {abaNovo === 'itens' && <BtnSecondary small onClick={() => setNovo(n => ({ ...n, itens: [...n.itens, { ...ITEM_VAZIO }] }))}>+ Item</BtnSecondary>}
            {abaNovo === 'itens' && <input type="number" placeholder="Desconto R$" value={novo.desconto} onChange={e => setNovo(n => ({ ...n, desconto: e.target.value }))} style={{ ...inp, width: 120 }} />}
            <strong style={{ marginLeft: 'auto' }}>Total: {brl(Math.max(0, totalItens(novo.itens) - Number(novo.desconto || 0)) + extrasNota(novo))}</strong>
            <BtnPrimary onClick={salvar}>Salvar pedido</BtnPrimary><BtnSecondary onClick={() => setNovo(null)}>Cancelar</BtnSecondary>
          </div>
        </Card>
      )}
      {lista.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum pedido.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {lista.map(p => (
          <Card key={p.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
              <div><strong>{p.numero}</strong>{p.orcamento_id ? <> <Badge label="do orçamento" color="#8b5cf6" /></> : null}{!clienteId && <> · {clientes.find(c => c.id === p.cliente_id)?.nome}</>} <span style={{ color: '#9ca3af', fontSize: 12 }}>{fmtDate(p.created_at)}</span></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><strong>{brl(p.total)}</strong><Badge label={p.status} color={STATUS[p.status]} /></div>
            </div>
            {(itens[p.id] || []).map(i => <div key={i.id} style={{ fontSize: 13, color: '#374151' }}>• {i.modalidade === 'locacao' ? '[Locação] ' : ''}{TIPOS_ITEM[i.tipo] || i.tipo}: {i.descricao} × {i.quantidade} — {brl(i.valor_unit)}{i.retirada ? ` · retira ${fmtDate(i.retirada)}` : ''}{i.devolucao ? ` · devolve ${fmtDate(i.devolucao)}` : ''}</div>)}
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {p.status === 'aberto' && <BtnSecondary small onClick={() => status(p, 'pago')}>Marcar pago</BtnSecondary>}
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
