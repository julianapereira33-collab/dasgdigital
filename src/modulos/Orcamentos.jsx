import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { criarAtividadeDaEtapa, ROTULO_ETAPA } from '../lib/api.js';
import { enviarWhatsApp } from '../lib/whatsapp.js';
import MateriaisOS, { custoMaterial } from './MateriaisOS.jsx';
import Arquivos from './Arquivos.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, Campo, Aviso, fmtDate, erroDeSchema } from './ui.jsx';

// Orçamento = ficha de custo em uma página só: materiais, mão de obra (hora salva), taxas e preço.
// Aprovado → gera as parcelas no Financeiro e avança a OS. Comprovantes ficam anexados à OS.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n = (v) => Number(v) || 0;
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar a migração 20261104000000 no Supabase. ' + e.message : (e.message || String(e));
const VAZIO = { valor_hora: 60, horas_molde: 0, horas_corte: 0, horas_montagem: 0, horas_provas: 0, outros_custos: 0, taxa_cartao_pct: 5, nota_pct: 0, desconto_dinheiro_pct: 5, margem_lucro_pct: 30, parcelas: 1, descricao: '', validade: '' };
const ATIVIDADES_PADRAO = [['molde', 'Modelagem / molde'], ['corte', 'Corte'], ['montagem', 'Montagem / costura'], ['provas', 'Provas e ajustes']].map(([chave, nome]) => ({ chave, nome, valor_hora: 60 }));
const TAXAS = ['margem_lucro_pct', 'taxa_cartao_pct', 'nota_pct', 'desconto_dinheiro_pct'];

// Linhas de mão de obra do orçamento. Orçamentos antigos (4 campos fixos e um só valor de hora) são convertidos.
export const linhasMaoDeObra = (o) => Array.isArray(o.mao_de_obra) && o.mao_de_obra.length
  ? o.mao_de_obra
  : ATIVIDADES_PADRAO.map(a => ({ ...a, horas: o['horas_' + a.chave] || '', valor_hora: o.valor_hora ?? 60 }));

export function calcular(o, custoMateriais) {
  const linhas = linhasMaoDeObra(o);
  const horas = linhas.reduce((s, l) => s + n(l.horas), 0);
  const maoDeObra = linhas.reduce((s, l) => s + n(l.horas) * n(l.valor_hora), 0);
  const custoTotal = custoMateriais + maoDeObra + n(o.outros_custos);
  const base = custoTotal * (1 + n(o.margem_lucro_pct) / 100);
  const taxas = (n(o.taxa_cartao_pct) + n(o.nota_pct)) / 100;
  const precoFinal = taxas < 1 ? base / (1 - taxas) : base;
  const precoDinheiro = precoFinal * (1 - n(o.desconto_dinheiro_pct) / 100);
  const lucro = precoFinal * (1 - taxas) - custoTotal;
  return { horas, maoDeObra, custoTotal, precoFinal, precoDinheiro, lucro };
}

function textoWhats(o, cli, osSel, c) {
  const nome = (cli?.nome || '').split(' ')[0];
  const par = n(o.parcelas) > 1 ? `ou em até ${o.parcelas}x de ${brl(c.precoFinal / n(o.parcelas))} no cartão` : 'no cartão';
  return `Olá, ${nome}! 💛 Segue o orçamento do seu look${osSel?.data_evento ? ' para ' + fmtDate(osSel.data_evento) : ''}:\n\n` +
    (o.descricao ? `${o.descricao}\n\n` : '') +
    `💰 Valor: ${brl(c.precoFinal)} ${par}\n💵 À vista no Pix/dinheiro: ${brl(c.precoDinheiro)}\n` +
    (o.validade ? `\nOrçamento válido até ${fmtDate(o.validade)}.\n` : '') +
    `\nPara aprovar, é só me responder aqui. Assim que confirmar, já reservamos seus tecidos e agendamos as medidas. ✨`;
}

export default function Orcamentos({ os, clientes, onRecarregar, osFixoId = '', abaInicial = 'planilha' }) {
  const [osId, setOsId] = useState(osFixoId);
  const [lista, setLista] = useState([]);
  const [orc, setOrc] = useState(null);
  const [materiais, setMateriais] = useState([]);
  const [config, setConfig] = useState(null);      // valores padrão salvos
  const [listaDe, setListaDe] = useState('');
  const [parcelasFin, setParcelasFin] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const ativas = useMemo(() => os.filter(o => o.status_idx < TOTAL_ETAPAS), [os]);
  const osSel = os.find(o => o.id === osId) || null;
  const cli = osSel ? clientes.find(c => c.id === osSel.cliente_id) : null;

  const carregarMateriais = useCallback(async () => {
    if (!osId) { setMateriais([]); return; }
    const { data } = await supabase.from('os_materiais').select('*').eq('ordem_servico_id', osId);
    setMateriais(data || []);
  }, [osId]);
  const carregarLista = useCallback(async () => {
    if (!osId) { setLista([]); return; }
    const { data, error } = await supabase.from('orcamentos').select('*').eq('ordem_servico_id', osId).order('created_at', { ascending: false });
    if (error) { setErro(msgErro(error)); return; }
    setLista(data || []); setListaDe(osId);
  }, [osId]);
  const carregarFin = useCallback(async () => {
    if (!osId) { setParcelasFin([]); return; }
    const { data } = await supabase.from('financeiro_receber').select('*').eq('ordem_servico_id', osId).order('data_vencimento', { ascending: true });
    setParcelasFin(data || []);
  }, [osId]);

  useEffect(() => { setOrc(null); setListaDe(''); setErro(''); setAviso(''); carregarMateriais(); carregarLista(); carregarFin(); }, [osId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    supabase.from('custo_config').select('*').eq('id', 1).maybeSingle().then(({ data }) => setConfig(data || { atividades: ATIVIDADES_PADRAO, taxas: {} }));
  }, []);
  // A ficha já abre preenchida: o orçamento mais recente da OS ou um novo com os valores salvos.
  useEffect(() => {
    if (!orc && osSel && config && listaDe === osId) setOrc(lista[0] || rascunho());
  }, [orc, osSel, config, listaDe]); // eslint-disable-line react-hooks/exhaustive-deps
  const pronto = !!orc;
  useEffect(() => {
    if (pronto && abaInicial !== 'planilha') setTimeout(() => document.getElementById('ficha-' + abaInicial)?.scrollIntoView({ behavior: 'smooth' }), 300);
  }, [pronto, abaInicial]);

  const custoMateriais = materiais.reduce((s, m) => s + custoMaterial(m), 0);
  const aprovado = !!orc?.aprovado_em;
  // Orçamento aprovado mostra os valores gravados, mesmo que preços de materiais mudem depois.
  const calc = !orc ? null : aprovado
    ? { horas: linhasMaoDeObra(orc).reduce((s, l) => s + n(l.horas), 0), maoDeObra: n(orc.custo_mao_de_obra), custoTotal: n(orc.custo_total), precoFinal: n(orc.preco_final), precoDinheiro: n(orc.preco_dinheiro), lucro: n(orc.lucro_estimado) }
    : calcular(orc, custoMateriais);
  const set = (k, v) => setOrc(o => ({ ...o, [k]: v }));
  const mo = orc ? linhasMaoDeObra(orc) : [];
  const setLinha = (i, patch) => set('mao_de_obra', mo.map((l, j) => j === i ? { ...l, ...patch } : l));

  function rascunho() {
    return {
      ...VAZIO, ...(config?.taxas || {}), id: null, ordem_servico_id: osId, cliente_id: osSel.cliente_id, status: 'rascunho',
      numero: `${osSel.numero || 'OS'}-${lista.length + 1}`,
      mao_de_obra: (config?.atividades || ATIVIDADES_PADRAO).map(a => ({ ...a, horas: '' })),
    };
  }
  function novo() { setOrc(rascunho()); setAviso(''); setErro(''); }

  async function salvarPadroes() {
    if (!window.confirm('Salvar estes valores de hora e percentuais como padrão para os próximos orçamentos?')) return;
    setErro(''); setAviso('');
    const dados = {
      id: 1, updated_at: new Date().toISOString(),
      atividades: mo.map(({ chave, nome, valor_hora }) => ({ chave, nome, valor_hora: n(valor_hora) })),
      taxas: Object.fromEntries(TAXAS.map(k => [k, n(orc[k])])),
    };
    const { error } = await supabase.from('custo_config').upsert(dados);
    if (error) { setErro('Não consegui salvar os valores padrão: ' + error.message); return; }
    setConfig(dados); setAviso('Valores padrão salvos.');
  }

  async function salvar() {
    if (aprovado) return orc; // aprovado fica congelado
    setOcupado(true); setErro(''); setAviso('');
    const c = calcular(orc, custoMateriais);
    const horasDe = (chave) => n(mo.find(l => l.chave === chave)?.horas);
    const linha = {
      ordem_servico_id: osId, cliente_id: osSel.cliente_id, numero: orc.numero, descricao: orc.descricao || null,
      mao_de_obra: mo.map(l => ({ chave: l.chave, nome: l.nome, horas: n(l.horas), valor_hora: n(l.valor_hora) })),
      valor_hora: c.horas ? Math.round(c.maoDeObra / c.horas * 100) / 100 : n(mo[0]?.valor_hora),
      horas_molde: horasDe('molde'), horas_corte: horasDe('corte'), horas_montagem: horasDe('montagem'), horas_provas: horasDe('provas'),
      outros_custos: n(orc.outros_custos), taxa_cartao_pct: n(orc.taxa_cartao_pct), nota_pct: n(orc.nota_pct), desconto_dinheiro_pct: n(orc.desconto_dinheiro_pct),
      margem_lucro_pct: n(orc.margem_lucro_pct), parcelas: Math.max(1, n(orc.parcelas)),
      custo_materiais: custoMateriais, custo_mao_de_obra: c.maoDeObra, custo_total: c.custoTotal, preco_final: c.precoFinal, preco_dinheiro: c.precoDinheiro, lucro_estimado: c.lucro,
      valor: c.precoFinal, texto_whatsapp: orc.texto_whatsapp || null, validade: orc.validade || null, status: orc.status || 'rascunho', updated_at: new Date().toISOString(),
    };
    const { data, error } = orc.id ? await supabase.from('orcamentos').update(linha).eq('id', orc.id).select().single() : await supabase.from('orcamentos').insert(linha).select().single();
    setOcupado(false);
    if (error) { setErro(msgErro(error)); return null; }
    setOrc(data); setAviso('Orçamento salvo.'); await carregarLista();
    return data;
  }

  function gerarTexto() { set('texto_whatsapp', textoWhats(orc, cli, osSel, calc)); }

  async function enviar() {
    const salvo = await salvar(); if (!salvo) return;
    const texto = orc.texto_whatsapp || textoWhats(orc, cli, osSel, calc);
    setOcupado(true);
    const r = await enviarWhatsApp({ telefone: cli?.telefone || cli?.whatsapp, nome: cli?.nome, mensagem: texto });
    if (!r.ok) { setOcupado(false); setErro(r.erro); return; }
    await supabase.from('orcamentos').update({ enviado_em: new Date().toISOString(), status: aprovado ? 'aprovado' : 'enviado', texto_whatsapp: texto }).eq('id', salvo.id);
    if (osSel.status_idx < 6) { await supabase.from('ordens_servico').update({ status: 'orcamento' }).eq('id', osId); await criarAtividadeDaEtapa({ os: osSel, cliente: cli, slug: 'orcamento' }); await onRecarregar(); }
    setOcupado(false); setAviso('Orçamento enviado pelo WhatsApp.'); setOrc(o => ({ ...o, enviado_em: new Date().toISOString(), status: aprovado ? 'aprovado' : 'enviado' })); carregarLista();
  }

  async function aprovar() {
    const salvo = await salvar(); if (!salvo) return;
    if (!window.confirm(`Aprovar o orçamento de ${brl(salvo.preco_final)} e gerar o financeiro?`)) return;
    setOcupado(true);
    const total = n(salvo.preco_final), np = Math.max(1, n(salvo.parcelas));
    const entrada = Math.round(total * 50) / 100; // 50% de entrada, saldo no final
    const hoje = new Date();
    const venc = (dias) => new Date(hoje.getTime() + dias * 86400000).toISOString().slice(0, 10);
    const dataEvt = osSel.data_evento || venc(30);
    const linhas = [{ descricao: 'Entrada (50%)', parcela: '1/2', valor: entrada, data_vencimento: venc(0) }, { descricao: 'Saldo (50%) — pagar antes da entrega', parcela: '2/2', valor: Math.round((total - entrada) * 100) / 100, data_vencimento: dataEvt }]
      .map(l => ({ ...l, ordem_servico_id: osId, cliente_id: osSel.cliente_id, orcamento_id: salvo.id, status: 'pendente' }));
    const { error } = await supabase.from('financeiro_receber').insert(linhas);
    if (error) { setOcupado(false); setErro(msgErro(error)); return; }
    await supabase.from('orcamentos').update({ aprovado_em: new Date().toISOString(), status: 'aprovado' }).eq('id', salvo.id);
    await supabase.from('ordens_servico').update({ status: 'aprovacao', valor_total: total }).eq('id', osId);
    await criarAtividadeDaEtapa({ os: osSel, cliente: cli, slug: 'aprovacao' });
    await onRecarregar(); await carregarFin(); await carregarLista();
    setOrc(o => ({ ...o, aprovado_em: new Date().toISOString(), status: 'aprovado' }));
    setOcupado(false); setTimeout(() => document.getElementById('ficha-financeiro')?.scrollIntoView({ behavior: 'smooth' }), 100); setAviso('Orçamento aprovado. Entrada e saldo foram lançados no financeiro; anexe os comprovantes quando a cliente pagar.');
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

  async function marcarPago(p) {
    const { error } = await supabase.from('financeiro_receber').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: p.valor }).eq('id', p.id);
    if (error) { setErro(msgErro(error)); return; }
    carregarFin();
    if (/^1\//.test(p.parcela || '') && osSel.status_idx < 8) { await supabase.from('ordens_servico').update({ status: 'venda' }).eq('id', osId); await onRecarregar(); }
  }

  const inp = { width: '100%', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' };
  const linhaNum = (k, l) => (
    <label style={{ display: 'block' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 3 }}>{l}</div>
      <input type="number" step="0.01" disabled={aprovado} value={orc[k] ?? ''} onChange={e => set(k, e.target.value)} style={inp} />
    </label>
  );
  const resumo = (l, v, forte) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '5px 0', borderBottom: '1px solid #f3f4f6', fontWeight: forte ? 700 : 400, fontSize: forte ? 16 : 13 }}><span>{l}</span><span>{v}</span></div>;
  const secao = { fontWeight: 800, fontSize: 15, marginBottom: 10 };

  return (
    <div>
      {!osFixoId && <div style={{ marginBottom: 16 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Ficha de custo e orçamento</h1>
        <p style={{ color: '#6b7280', marginTop: 4 }}>Tudo em uma página: materiais, horas, preço, envio e recebimentos</p>
      </div>}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        {!osFixoId && <select value={osId} onChange={e => setOsId(e.target.value)} style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 14, minWidth: 280 }}>
          <option value="">Escolha a OS...</option>
          {ativas.map(o => <option key={o.id} value={o.id}>{o.numero || 'OS'} — {clientes.find(c => c.id === o.cliente_id)?.nome} ({ROTULO_ETAPA[o.status] || o.status})</option>)}
        </select>}
        {osSel && <BtnSecondary small onClick={novo}>Novo orçamento</BtnSecondary>}
        {lista.map(q => <button key={q.id} onClick={() => { setOrc(q); setAviso(''); setErro(''); }} style={{ border: '1px solid #d1d5db', borderRadius: 16, padding: '4px 12px', background: orc?.id === q.id ? '#111' : '#fff', color: orc?.id === q.id ? '#c4a45a' : '#374151', fontSize: 12, cursor: 'pointer' }}>{q.numero || 'Orç.'} · {brl(q.preco_final || q.valor)} {q.aprovado_em ? '✔' : ''}</button>)}
      </div>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {!osSel ? <Card style={{ textAlign: 'center', color: '#9ca3af', padding: 40 }}>Escolha uma OS.</Card> : !orc || !calc ? <Card style={{ textAlign: 'center', color: '#9ca3af', padding: 30 }}>Carregando a ficha...</Card> : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: '999 1 560px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div id="ficha-materiais"><Card style={{ padding: 14 }}>
              <h3 style={secao}>1 · Tecidos e materiais</h3>
              <MateriaisOS osId={osId} onLinhas={setMateriais} />
            </Card></div>

            <Card style={{ padding: 14 }}>
              <h3 style={secao}>2 · Mão de obra</h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead><tr style={{ textAlign: 'left', color: '#6b7280', fontSize: 11, textTransform: 'uppercase' }}><th style={{ padding: 4 }}>Atividade</th><th style={{ padding: 4, width: 110 }}>Valor da hora (R$)</th><th style={{ padding: 4, width: 90 }}>Horas</th><th style={{ padding: 4, textAlign: 'right', width: 100 }}>Total</th><th style={{ width: 30 }} /></tr></thead>
                  <tbody>
                    {mo.map((l, i) => (
                      <tr key={l.chave}>
                        <td style={{ padding: 4 }}><input disabled={aprovado} value={l.nome} onChange={e => setLinha(i, { nome: e.target.value })} style={{ ...inp, minWidth: 110 }} /></td>
                        <td style={{ padding: 4 }}><input type="number" step="0.01" min="0" disabled={aprovado} value={l.valor_hora ?? ''} onChange={e => setLinha(i, { valor_hora: e.target.value })} style={{ ...inp, minWidth: 64 }} aria-label={'Valor da hora: ' + l.nome} /></td>
                        <td style={{ padding: 4 }}><input type="number" step="0.25" min="0" disabled={aprovado} value={l.horas ?? ''} onChange={e => setLinha(i, { horas: e.target.value })} style={{ ...inp, minWidth: 58, borderColor: '#c4a45a' }} aria-label={'Horas: ' + l.nome} /></td>
                        <td style={{ padding: 4, textAlign: 'right', fontWeight: 700 }}>{brl(n(l.horas) * n(l.valor_hora))}</td>
                        <td>{!aprovado && !ATIVIDADES_PADRAO.some(a => a.chave === l.chave) && <button type="button" title="Remover atividade" onClick={() => set('mao_de_obra', mo.filter((_, j) => j !== i))} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer' }}>✕</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!aprovado && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <BtnSecondary small onClick={() => set('mao_de_obra', [...mo, { chave: 'extra_' + Date.now(), nome: 'Bordado / outra atividade', valor_hora: n(mo[0]?.valor_hora) || 60, horas: '' }])}>+ Atividade</BtnSecondary>
                <BtnSecondary small onClick={salvarPadroes}>Salvar valores de hora e percentuais como padrão</BtnSecondary>
              </div>}
            </Card>

            <Card style={{ padding: 14 }}>
              <h3 style={secao}>3 · Outros custos, margem e taxas</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                {linhaNum('outros_custos', 'Outros custos (R$)')}{linhaNum('margem_lucro_pct', 'Margem de lucro %')}{linhaNum('taxa_cartao_pct', 'Taxa do cartão %')}
                {linhaNum('nota_pct', 'Nota fiscal %')}{linhaNum('desconto_dinheiro_pct', 'Desconto à vista %')}{linhaNum('parcelas', 'Parcelas no cartão')}
                <label><div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 3 }}>Validade</div><input type="date" disabled={aprovado} value={orc.validade || ''} onChange={e => set('validade', e.target.value)} style={inp} /></label>
              </div>
            </Card>

            <Card style={{ padding: 14 }}>
              <h3 style={secao}>4 · Texto e envio para a cliente</h3>
              <Campo label="Descrição da peça (vai no texto da cliente)" type="textarea" rows={2} readonly={aprovado} value={orc.descricao} onChange={v => set('descricao', v)} />
              <Campo label="Mensagem" type="textarea" rows={8} value={orc.texto_whatsapp || ''} onChange={v => set('texto_whatsapp', v)} />
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <BtnSecondary onClick={gerarTexto}>Gerar texto com os valores</BtnSecondary>
                <BtnPrimary disabled={ocupado || !orc.texto_whatsapp} onClick={enviar}>Enviar pelo WhatsApp</BtnPrimary>
                {!aprovado && <BtnSecondary disabled={ocupado} onClick={aprovar}>Cliente aprovou → gerar financeiro</BtnSecondary>}
              </div>
              {orc.enviado_em && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>Enviado em {fmtDate(orc.enviado_em)}</div>}
            </Card>

            <div id="ficha-financeiro"><Card style={{ marginBottom: 16, padding: 14 }}>
              <h3 style={secao}>5 · Recebimentos e comprovantes</h3>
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
          </div>

          <Card style={{ flex: '1 1 290px', position: 'sticky', top: 12, padding: 14, borderTop: '4px solid #c4a45a' }}>
            <h3 style={secao}>Formação do preço</h3>
            {resumo('Materiais', brl(aprovado ? n(orc.custo_materiais) : custoMateriais))}
            {resumo(`Mão de obra (${calc.horas} h)`, brl(calc.maoDeObra))}
            {resumo('Outros custos', brl(n(orc.outros_custos)))}
            {resumo('Custo total', brl(calc.custoTotal), true)}
            {resumo('Lucro estimado', brl(calc.lucro))}
            {resumo('Preço cartão / Pix', brl(calc.precoFinal), true)}
            {resumo(`À vista (-${n(orc.desconto_dinheiro_pct)}%)`, brl(calc.precoDinheiro), true)}
            {n(orc.parcelas) > 1 && resumo(`${orc.parcelas}x de`, brl(calc.precoFinal / n(orc.parcelas)))}
            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <BtnPrimary disabled={ocupado || aprovado} onClick={salvar}>{ocupado ? 'Salvando...' : 'Salvar orçamento'}</BtnPrimary>
              {aprovado && <Badge label={'Aprovado em ' + fmtDate(orc.aprovado_em)} color="#16a34a" />}
              {aprovado && <BtnSecondary disabled={ocupado} onClick={virarVenda}>Transformar em pedido de venda</BtnSecondary>}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
