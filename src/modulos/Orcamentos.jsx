import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { criarAtividadeDaEtapa, ROTULO_ETAPA } from '../lib/api.js';
import { enviarWhatsApp } from '../lib/whatsapp.js';
import { custoMaterial } from './MateriaisOS.jsx';
import FichaPreco from './FichaPreco.jsx';
import { calcular } from './precoPeca.js';
import Arquivos from './Arquivos.jsx';
import PlanilhaMateriais from './PlanilhaMateriais.jsx';
import PlanilhaPecas from './PlanilhaPecas.jsx';
import { calcOrcamento, novaPeca } from './precoPlanilha.js';
import { Badge, Card, BtnPrimary, BtnSecondary, TabBar, Campo, Aviso, SeletorCliente, fmtDate, erroDeSchema } from './ui.jsx';

// Orçamento = ficha de formação de preço: materiais + mão de obra + terceiros + custos do ateliê + taxas + lucro.
// Aprovado → gera as parcelas no Financeiro e avança a OS. Comprovantes ficam anexados à OS.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n = (v) => Number(v) || 0;
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar a atualização do banco do orçamento. ' + e.message : (e.message || String(e));
const AVULSO = '__avulso';
const VAZIO = { valor_hora: 60, horas_molde: 0, horas_corte: 0, horas_montagem: 0, horas_provas: 0, outros_custos: 0, taxa_cartao_pct: 5, nota_pct: 0, desconto_dinheiro_pct: 5, margem_lucro_pct: 30, parcelas: 1, descricao: '', validade: '', ficha: {} };

function textoWhats(o, cli, osSel, c) {
  const nome = (cli?.nome || '').split(' ')[0];
  const par = n(o.parcelas) > 1 ? `ou em até ${o.parcelas}x de ${brl(c.precoFinal / n(o.parcelas))} no cartão` : 'no cartão';
  return `Olá, ${nome}! 💛 Segue o orçamento do seu look${osSel?.data_evento ? ' para ' + fmtDate(osSel.data_evento) : ''}:\n\n` +
    (o.descricao ? `${o.descricao}\n\n` : '') +
    ((o.ficha?.pecas || []).length > 1 ? o.ficha.pecas.map((p, i) => `• ${p.descricao || 'Peça ' + (i + 1)}: ${brl(c.porPeca?.[i]?.preco)}`).join('\n') + '\n\n' : '') +
    `💰 Valor: ${brl(c.precoFinal)} ${par}\n💵 À vista no Pix/dinheiro: ${brl(c.precoDinheiro)}\n` +
    (o.validade ? `\nOrçamento válido até ${fmtDate(o.validade)}.\n` : '') +
    `\nPara aprovar, é só me responder aqui. Assim que confirmar, já reservamos seus tecidos e agendamos as medidas. ✨`;
}

export default function Orcamentos({ os, clientes, onRecarregar, osFixoId = '', abaInicial = 'planilha' }) {
  const [osId, setOsId] = useState(osFixoId);
  const [lista, setLista] = useState([]);
  const [orc, setOrc] = useState(null);
  const [materiais, setMateriais] = useState([]);
  const [aba, setAba] = useState(abaInicial === 'materiais' ? 'planilha' : abaInicial);
  const [parcelasFin, setParcelasFin] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const ativas = useMemo(() => os.filter(o => o.status_idx < TOTAL_ETAPAS), [os]);
  const avulso = osId === AVULSO;
  const osSel = os.find(o => o.id === osId) || null;
  const cli = osSel ? clientes.find(c => c.id === osSel.cliente_id) : (avulso && orc?.cliente_id ? clientes.find(c => c.id === orc.cliente_id) : null);

  const carregarMateriais = useCallback(async () => {
    if (!osId || (avulso && !orc?.id)) { setMateriais([]); return; }
    const { data } = avulso ? await supabase.from('os_materiais').select('*').eq('orcamento_id', orc.id) : await supabase.from('os_materiais').select('*').eq('ordem_servico_id', osId);
    setMateriais(data || []);
  }, [osId, avulso, orc?.id]);
  const carregarLista = useCallback(async () => {
    if (!osId) { setLista([]); return; }
    const q = supabase.from('orcamentos').select('*');
    const { data, error } = await (avulso ? q.is('ordem_servico_id', null) : q.eq('ordem_servico_id', osId)).order('created_at', { ascending: false });
    if (error) { setErro(msgErro(error)); return; }
    setLista(data || []);
  }, [osId, avulso]);
  const carregarFin = useCallback(async () => {
    if (!osId || avulso) { setParcelasFin([]); return; }
    const { data } = await supabase.from('financeiro_receber').select('*').eq('ordem_servico_id', osId).order('data_vencimento', { ascending: true });
    setParcelasFin(data || []);
  }, [osId]);

  useEffect(() => { if (avulso) carregarMateriais(); }, [orc?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOrc(null); setErro(''); setAviso(''); setAba(abaInicial === 'materiais' ? 'planilha' : abaInicial); carregarMateriais(); carregarLista(); carregarFin(); }, [osId]); // eslint-disable-line react-hooks/exhaustive-deps

  const custoMateriais = materiais.reduce((s, m) => s + custoMaterial(m), 0);
  const usaPecas = Array.isArray(orc?.ficha?.pecas);
  const calcDe = (o) => Array.isArray(o?.ficha?.pecas) ? calcOrcamento(o) : calcular(o, custoMateriais);
  const calc = orc ? calcDe(orc) : null;
  const set = (k, v) => setOrc(o => ({ ...o, [k]: v }));
  const aprovado = !!orc?.aprovado_em;

  async function novo() {
    const { data } = await supabase.from('orcamentos').select('*').order('updated_at', { ascending: false }).limit(1);
    const ult = data?.[0], padrao = {};
    // repete do último orçamento o que costuma ser igual em todas as peças
    if (ult) for (const k of ['valor_hora', 'taxa_cartao_pct', 'nota_pct', 'desconto_dinheiro_pct', 'margem_lucro_pct', 'parcelas']) if (ult[k] != null) padrao[k] = ult[k];
    const ficha = { pecas: [novaPeca('festa', 1)] };
    for (const k of ['perda_pct', 'custo_fixo_mensal', 'horas_mes', 'margem_sobre', 'comissao_pct', 'embalagem']) if (ult?.ficha?.[k] != null) ficha[k] = ult.ficha[k];
    setOrc({ ...VAZIO, ...padrao, ficha, id: null, ordem_servico_id: avulso ? null : osId, cliente_id: avulso ? null : osSel.cliente_id, cliente_nome: '', status: 'rascunho', numero: avulso ? `ORC-${new Date().getFullYear()}-${String(lista.length + 1).padStart(3, '0')}` : `${osSel.numero || 'OS'}-${lista.length + 1}` });
    setAviso(''); setErro('');
  }

  async function salvar() {
    setOcupado(true); setErro(''); setAviso('');
    const c = calcDe(orc);
    const linha = {
      ordem_servico_id: avulso ? null : osId, cliente_id: avulso ? (orc.cliente_id || null) : osSel.cliente_id, cliente_nome: orc.cliente_nome || null, numero: orc.numero, descricao: orc.descricao || null,
      valor_hora: n(orc.valor_hora), horas_molde: n(orc.horas_molde), horas_corte: n(orc.horas_corte), horas_montagem: n(orc.horas_montagem), horas_provas: n(orc.horas_provas),
      outros_custos: n(orc.outros_custos), ficha: orc.ficha || {}, taxa_cartao_pct: n(orc.taxa_cartao_pct), nota_pct: n(orc.nota_pct), desconto_dinheiro_pct: n(orc.desconto_dinheiro_pct),
      margem_lucro_pct: n(orc.margem_lucro_pct), parcelas: Math.max(1, n(orc.parcelas)),
      custo_materiais: usaPecas ? c.materiais : custoMateriais + c.perda, custo_mao_de_obra: c.maoDeObra, custo_total: c.custoTotal, preco_final: c.precoFinal, preco_dinheiro: c.precoDinheiro, lucro_estimado: c.lucro,
      valor: c.precoFinal, texto_whatsapp: orc.texto_whatsapp || null, validade: orc.validade || null, status: orc.status || 'rascunho', updated_at: new Date().toISOString(),
    };
    const { data, error } = orc.id ? await supabase.from('orcamentos').update(linha).eq('id', orc.id).select().single() : await supabase.from('orcamentos').insert(linha).select().single();
    setOcupado(false);
    if (error) { setErro(msgErro(error)); return null; }
    setOrc(data); setAviso('Orçamento salvo.'); await carregarLista();
    return data;
  }

  const botoes = orc && calc && (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <BtnPrimary disabled={ocupado || aprovado || calc.invalido} onClick={salvar}>{ocupado ? 'Salvando...' : 'Salvar'}</BtnPrimary>
      {aprovado && <Badge label={'Aprovado em ' + fmtDate(orc.aprovado_em)} color="#16a34a" />}
      {aprovado && <BtnSecondary disabled={ocupado} onClick={virarVenda}>Transformar em pedido de venda</BtnSecondary>}
    </div>
  );

  function gerarTexto() { set('texto_whatsapp', textoWhats(orc, cli, osSel, calc)); }

  async function enviar() {
    if (avulso && !cli) { setErro('Orçamento avulso: escolha a cliente cadastrada para enviar pelo WhatsApp, ou copie o texto.'); return; }
    const salvo = await salvar(); if (!salvo) return;
    const texto = orc.texto_whatsapp || textoWhats(orc, cli, osSel, calc);
    setOcupado(true);
    const r = await enviarWhatsApp({ telefone: cli?.telefone || cli?.whatsapp, nome: cli?.nome, mensagem: texto });
    if (!r.ok) { setOcupado(false); setErro(r.erro); return; }
    await supabase.from('orcamentos').update({ enviado_em: new Date().toISOString(), status: 'enviado', texto_whatsapp: texto }).eq('id', salvo.id);
    if (osSel && osSel.status_idx < 6) { await supabase.from('ordens_servico').update({ status: 'orcamento' }).eq('id', osId); await criarAtividadeDaEtapa({ os: osSel, cliente: cli, slug: 'orcamento' }); await onRecarregar(); }
    setOcupado(false); setAviso('Orçamento enviado pelo WhatsApp.'); setOrc(o => ({ ...o, enviado_em: new Date().toISOString(), status: 'enviado' })); carregarLista();
  }

  async function aprovar() {
    if (avulso) { setErro('Para aprovar e gerar o financeiro, vincule este orçamento a uma OS (botão "Vincular a uma OS").'); return; }
    const salvo = await salvar(); if (!salvo) return;
    if (!window.confirm(`Aprovar o orçamento de ${brl(salvo.preco_final)} e gerar o financeiro?`)) return;
    setOcupado(true);
    const total = n(salvo.preco_final), np = Math.max(1, n(salvo.parcelas));
    const entrada = Math.round(total * 50) / 100; // 50% de entrada, saldo no final
    const hoje = new Date();
    const venc = (dias) => new Date(hoje.getTime() + dias * 86400000).toISOString().slice(0, 10);
    const dataEvt = osSel.data_evento || venc(30);
    const linhas = [{ descricao: 'Entrada (50%)', parcela: '1/2', valor: entrada, data_vencimento: venc(0) }, { descricao: 'Saldo (50%) — pagar antes da entrega', parcela: '2/2', valor: Math.round((total - entrada) * 100) / 100, data_vencimento: dataEvt, forma: 'crediario' }]
      .map(l => ({ ...l, ordem_servico_id: osId, cliente_id: osSel.cliente_id, orcamento_id: salvo.id, status: 'pendente', categoria: 'atelie', departamento: 'atelie' }));
    const { error } = await supabase.from('financeiro_receber').insert(linhas);
    if (error) { setOcupado(false); setErro(msgErro(error)); return; }
    await supabase.from('orcamentos').update({ aprovado_em: new Date().toISOString(), status: 'aprovado' }).eq('id', salvo.id);
    await supabase.from('ordens_servico').update({ status: 'aprovacao', valor_total: total }).eq('id', osId);
    await criarAtividadeDaEtapa({ os: osSel, cliente: cli, slug: 'aprovacao' });
    await onRecarregar(); await carregarFin(); await carregarLista();
    setOrc(o => ({ ...o, aprovado_em: new Date().toISOString(), status: 'aprovado' }));
    setOcupado(false); setAba('financeiro'); setAviso('Orçamento aprovado. Entrada e saldo foram lançados no financeiro; anexe os comprovantes quando a cliente pagar.');
  }

  async function virarVenda() {
    if (!orc?.id || !aprovado) return;
    setOcupado(true); setErro('');
    const { data: ja } = await supabase.from('pedidos_venda').select('id,numero').eq('orcamento_id', orc.id).limit(1);
    if (ja?.length) { setOcupado(false); setAviso(`Este orçamento já virou o pedido de venda ${ja[0].numero}. Veja em Venda › Pedidos de Venda.`); return; }
    const { count } = await supabase.from('pedidos_venda').select('id', { count: 'exact', head: true });
    const { data: pv, error } = await supabase.from('pedidos_venda').insert({ numero: 'PV-' + String((count || 0) + 1).padStart(4, '0'), cliente_id: osSel.cliente_id, ordem_servico_id: osId, orcamento_id: orc.id, status: parcelasFin.length && parcelasFin.every(p => p.status === 'pago') ? 'pago' : 'aberto', total: n(orc.preco_final), entrega_em: osSel.data_entrega_prevista || null, observacoes: `Gerado do orçamento ${orc.numero || ''}` }).select().single();
    if (error) { setOcupado(false); setErro(msgErro(error)); return; }
    await supabase.from('pedidos_venda_itens').insert({ pedido_id: pv.id, tipo: 'outro', modalidade: 'venda', descricao: `Peça sob medida — ${orc.descricao || osSel.descricao || osSel.numero}`, quantidade: 1, valor_unit: n(orc.preco_final) });
    await supabase.from('financeiro_receber').update({ pedido_venda_id: pv.id }).eq('orcamento_id', orc.id);
    setOcupado(false); setAviso(`Pedido de venda ${pv.numero} criado a partir do orçamento. Ele aparece em Venda › Pedidos de Venda e na aba Vendas da ficha da cliente.`);
  }

  async function excluirOrc() {
    if (!orc?.id) { setOrc(null); return; }
    if (!window.confirm(`Excluir o orçamento ${orc.numero || ''}?${orc.aprovado_em ? ' Ele já foi aprovado: as parcelas lançadas no financeiro continuam lá.' : ''}`)) return;
    const { error } = await supabase.from('orcamentos').delete().eq('id', orc.id);
    if (error) { setErro(msgErro(error)); return; }
    setOrc(null); setAviso('Orçamento excluído.'); carregarLista();
  }
  async function vincularOS(novaOS) {
    const o = os.find(x => x.id === novaOS); if (!o || !orc?.id) return;
    const { error } = await supabase.from('orcamentos').update({ ordem_servico_id: o.id, cliente_id: o.cliente_id }).eq('id', orc.id);
    if (error) { setErro(msgErro(error)); return; }
    await supabase.from('os_materiais').update({ ordem_servico_id: o.id }).eq('orcamento_id', orc.id).is('ordem_servico_id', null);
    setOsId(o.id); setAviso(`Orçamento vinculado à ${o.numero || 'OS'}.`);
  }
  async function copiarTexto() {
    const texto = orc.texto_whatsapp || textoWhats(orc, cli || { nome: orc.cliente_nome }, osSel, calc);
    try { await navigator.clipboard.writeText(texto); setAviso('Texto copiado.'); } catch { window.prompt('Copie o texto:', texto); }
  }

  async function marcarPago(p) {
    const { error } = await supabase.from('financeiro_receber').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: p.valor }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    carregarFin();
    if (/^1\//.test(p.parcela || '') && osSel.status_idx < 8) { await supabase.from('ordens_servico').update({ status: 'venda' }).eq('id', osId); await onRecarregar(); }
  }

  return (
    <div>
      {!osFixoId && <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Orçamentos</h1>
        <p style={{ color: '#6b7280', marginTop: 4 }}>Formação de preço da peça, texto para WhatsApp, aprovação e recebimentos</p>
      </div>}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {!osFixoId && <select value={osId} onChange={e => setOsId(e.target.value)} style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 14, minWidth: 280 }}>
          <option value="">Escolha a OS...</option>
          <option value={AVULSO}>Avulso (sem OS e sem atendimento)</option>
          {ativas.map(o => <option key={o.id} value={o.id}>{o.numero || 'OS'} — {clientes.find(c => c.id === o.cliente_id)?.nome} ({ROTULO_ETAPA[o.status] || o.status})</option>)}
        </select>}
        {(osSel || avulso) && <BtnSecondary small onClick={novo}>Novo orçamento</BtnSecondary>}
        {orc && <BtnSecondary small onClick={excluirOrc}>Excluir este orçamento</BtnSecondary>}
        {lista.map(q => <button key={q.id} onClick={() => { setOrc(q); setAviso(''); setErro(''); }} style={{ border: '1px solid #d1d5db', borderRadius: 16, padding: '4px 12px', background: orc?.id === q.id ? '#111' : '#fff', color: orc?.id === q.id ? '#c4a45a' : '#374151', fontSize: 12, cursor: 'pointer' }}>{q.numero || 'Orç.'} · {brl(q.preco_final || q.valor)} {q.aprovado_em ? '✔' : ''}</button>)}
      </div>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {!osSel && !avulso ? <Card style={{ textAlign: 'center', color: '#9ca3af', padding: 40 }}>Escolha uma OS, ou "Avulso" para formar preço sem cliente.</Card> : (
        <>
          {avulso && orc && <Card style={{ marginBottom: 14, padding: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, alignItems: 'end' }}>
              <Campo label="Para quem (nome livre)" value={orc.cliente_nome || ''} onChange={v => set('cliente_nome', v)} placeholder="Opcional" />
              <SeletorCliente clientes={clientes} value={orc.cliente_id || ''} onChange={v => set('cliente_id', v || null)} label="Cliente cadastrada (opcional)" onRecarregar={onRecarregar} origem="orcamento" />
              {orc.id && <Campo label="Vincular a uma OS" value="" onChange={vincularOS} options={ativas.map(o => ({ value: o.id, label: `${o.numero || 'OS'} — ${clientes.find(c => c.id === o.cliente_id)?.nome || ''}` }))} />}
            </div>
            {!orc.id && !usaPecas && <div style={{ fontSize: 12, color: '#6b7280' }}>Salve uma vez para poder lançar os tecidos e materiais.</div>}
          </Card>}
          <TabBar active={aba} onChange={setAba} tabs={[{ id: 'planilha', label: 'Formação de preço' }, { id: 'whatsapp', label: 'Texto e envio' }, ...(avulso ? [] : [{ id: 'financeiro', label: 'Recebimentos e comprovantes' }])]} />
          {aba === 'financeiro' && (
            <div>
              <Card style={{ marginBottom: 16 }}>
                <h3 style={{ fontWeight: 700, marginBottom: 10 }}>Recebimentos desta OS</h3>
                {parcelasFin.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nada lançado ainda. As parcelas são criadas quando o orçamento é aprovado.</div>}
                {parcelasFin.map(p => (
                  <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f3f4f6', gap: 10, flexWrap: 'wrap' }}>
                    <div><div style={{ fontWeight: 600, fontSize: 14 }}>{p.descricao || 'Parcela'}</div><div style={{ fontSize: 12, color: '#6b7280' }}>vence {fmtDate(p.data_vencimento)}{p.pago_em ? ' · pago em ' + fmtDate(p.pago_em) : ''}</div></div>
                    <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><strong>{brl(p.valor)}</strong><Badge label={p.status === 'pago' ? 'Pago' : 'Pendente'} color={p.status === 'pago' ? '#16a34a' : '#f59e0b'} />{p.status !== 'pago' && <BtnSecondary small onClick={() => marcarPago(p)}>Marcar pago</BtnSecondary>}</div>
                  </div>
                ))}
              </Card>
              <Arquivos osId={osId} clienteId={osSel.cliente_id} categorias={['comprovante']} titulo="Comprovantes de pagamento" ajuda="Envie a foto ou PDF do comprovante; ele fica salvo na OS e na ficha da cliente." />
            </div>
          )}
          {(aba === 'planilha' || aba === 'whatsapp') && !orc && <Card style={{ textAlign: 'center', color: '#9ca3af', padding: 30 }}>Clique em "Novo orçamento" ou escolha um existente.</Card>}
          {aba === 'planilha' && orc && calc && (
            <div style={{ maxWidth: 1100 }}>
              {usaPecas ? <>
                <PlanilhaPecas orc={orc} set={set} bloqueada={aprovado} />
                {botoes}
              </> : <>
                {!aprovado && <Aviso tipo="info">Este orçamento usa a planilha antiga. <button type="button" onClick={() => set('ficha', { ...(orc.ficha || {}), pecas: [novaPeca('festa', 1)] })} style={{ border: 'none', background: 'none', color: '#9a7a2c', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}>Passar para a planilha nova (moda festa / casual)</button></Aviso>}
                <FichaPreco orc={orc} set={set} calc={calc} bloqueada={aprovado} materiais={avulso && !orc.id ? <div style={{ color: '#9ca3af', fontSize: 13 }}>Salve o orçamento para lançar os materiais.</div> : <PlanilhaMateriais osId={avulso ? null : osId} orcamentoId={avulso ? orc.id : null} materiais={materiais} setMateriais={setMateriais} onMudou={carregarMateriais} bloqueada={aprovado} />}>
                  {botoes}
                </FichaPreco>
              </>}
            </div>
          )}
          {aba === 'whatsapp' && orc && calc && (
            <Card>
              <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Texto do orçamento para a cliente</h3>
              <Campo label="Mensagem" type="textarea" rows={10} value={orc.texto_whatsapp || ''} onChange={v => set('texto_whatsapp', v)} />
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <BtnSecondary onClick={gerarTexto}>Gerar texto com os valores</BtnSecondary>
                <BtnSecondary onClick={copiarTexto}>Copiar texto</BtnSecondary>
                <BtnPrimary disabled={ocupado || !orc.texto_whatsapp} onClick={enviar}>Enviar pelo WhatsApp</BtnPrimary>
                {!aprovado && <BtnSecondary disabled={ocupado} onClick={aprovar}>Cliente aprovou → gerar financeiro</BtnSecondary>}
              </div>
              {orc.enviado_em && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>Enviado em {fmtDate(orc.enviado_em)}</div>}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
