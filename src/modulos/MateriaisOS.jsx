import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnSecondary, BtnDanger, Aviso, erroDeSchema } from './ui.jsx';

// Materiais da OS: busca o tecido no catálogo (preço salvo), lança a quantidade e ajusta o valor se mudou.
// Até 3 cotações por item continuam disponíveis em "Cotações". A mesma lista alimenta a ficha de custo.

export const TIPOS_MATERIAL = { tecido: 'Tecido', forro: 'Forro', aviamento: 'Aviamento', enchimento: 'Enchimento / entretela', outro: 'Outro' };
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => (v === '' || v == null ? null : Number(v));
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// valor unitário usado no cálculo: a cotação escolhida; se não houver, a menor cotação preenchida
const posicaoUsada = (m) => {
  if (m.escolhida && m['cot' + m.escolhida + '_valor'] != null) return m.escolhida;
  const p = [1, 2, 3].filter(i => m['cot' + i + '_valor'] != null && m['cot' + i + '_valor'] !== '').sort((a, b) => Number(m['cot' + a + '_valor']) - Number(m['cot' + b + '_valor']))[0];
  return p || null;
};
export function valorUnitario(m) {
  const p = posicaoUsada(m);
  return p ? Number(m['cot' + p + '_valor']) || 0 : 0;
}
export const custoMaterial = (m) => Number(m.metragem || 0) * valorUnitario(m);
export const fornecedorEscolhido = (m) => { const p = posicaoUsada(m); return p ? m['cot' + p + '_fornecedor'] : null; };

const inp = { width: '100%', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
const rot = { fontSize: 10, fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', display: 'block', marginBottom: 2 };

export default function MateriaisOS({ osId, onMudou, onLinhas }) {
  const [rows, setRows] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [semCatalogo, setSemCatalogo] = useState(false);
  const [busca, setBusca] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [abertos, setAbertos] = useState({});
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const focoQtd = useRef(null);

  const carregar = useCallback(async () => {
    if (!osId) { setRows([]); return; }
    const { data, error } = await supabase.from('os_materiais').select('*').eq('ordem_servico_id', osId).order('created_at', { ascending: true });
    if (error) { setErro(erroDeSchema(error) ? 'Falta aplicar a migração 20261104000000 no Supabase. ' + error.message : error.message); return; }
    setRows(data || []);
  }, [osId]);
  const carregarCatalogo = useCallback(async () => {
    const { data, error } = await supabase.from('tecidos_catalogo').select('*').eq('ativo', true).order('nome');
    setSemCatalogo(!!error); setCatalogo(data || []);
  }, []);
  useEffect(() => { setErro(''); carregar(); }, [carregar]);
  useEffect(() => { carregarCatalogo(); }, [carregarCatalogo]);
  useEffect(() => { onLinhas && onLinhas(rows); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const mudar = (id, patch) => setRows(rs => rs.map(r => r.id === id ? { ...r, ...patch } : r));
  async function persistir(id, patchExtra) {
    const r = { ...rowsRef.current.find(x => x.id === id), ...(patchExtra || {}) };
    const { error } = await supabase.from('os_materiais').update({
      tipo: r.tipo, descricao: r.descricao, metragem: Number(r.metragem) || 0, unidade: r.unidade,
      cot1_fornecedor: r.cot1_fornecedor || null, cot1_valor: num(r.cot1_valor), cot2_fornecedor: r.cot2_fornecedor || null, cot2_valor: num(r.cot2_valor),
      cot3_fornecedor: r.cot3_fornecedor || null, cot3_valor: num(r.cot3_valor), escolhida: r.escolhida || null, observacoes: r.observacoes || null, comprado: !!r.comprado,
    }).eq('id', id);
    if (error) setErro(error.message); else onMudou && onMudou();
  }
  const gravar = (id, patch) => { mudar(id, patch); persistir(id, patch); };

  async function adicionar(tecido) {
    setOcupado(true); setErro('');
    const linha = tecido
      ? { ordem_servico_id: osId, tipo: 'tecido', descricao: tecido.nome, tecido_id: tecido.id, unidade: tecido.unidade || 'm', metragem: 0, cot1_fornecedor: tecido.fornecedor || null, cot1_valor: Number(tecido.preco_custo) || 0, escolhida: 1 }
      : { ordem_servico_id: osId, tipo: 'aviamento', descricao: busca.trim() || 'Novo material', unidade: 'un', metragem: 1, escolhida: 1 };
    const { data, error } = await supabase.from('os_materiais').insert(linha).select().single();
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    focoQtd.current = data.id;
    setRows(rs => [...rs, data]); setBusca(''); setBuscando(false); onMudou && onMudou();
  }
  async function remover(id) {
    if (!window.confirm('Remover este material?')) return;
    const { error } = await supabase.from('os_materiais').delete().eq('id', id);
    if (error) { setErro(error.message); return; }
    setRows(rs => rs.filter(r => r.id !== id)); onMudou && onMudou();
  }
  async function salvarNoCatalogo(tecido, valor, fornecedor) {
    if (!window.confirm(`Atualizar o preço de custo de ${tecido.nome} no catálogo de ${brl(tecido.preco_custo)} para ${brl(valor)}? Vale para os próximos orçamentos.`)) return;
    const { error } = await supabase.from('tecidos_catalogo').update({ preco_custo: valor, fornecedor: fornecedor || tecido.fornecedor, updated_at: new Date().toISOString() }).eq('id', tecido.id);
    if (error) { setErro(error.message); return; }
    carregarCatalogo();
  }

  if (!osId) return <Card style={{ color: '#9ca3af', textAlign: 'center' }}>Escolha uma OS.</Card>;
  const total = rows.reduce((s, r) => s + custoMaterial(r), 0);
  const achados = catalogo.filter(t => semAcento(`${t.nome} ${t.codigo} ${t.grupo} ${t.fornecedor}`).includes(semAcento(busca))).slice(0, 40);

  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {semCatalogo && <Aviso tipo="info">O catálogo de tecidos ainda não está gravado no banco. Você pode lançar os materiais manualmente.</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <input value={busca} onChange={e => { setBusca(e.target.value); setBuscando(true); }} onFocus={() => setBuscando(true)} onBlur={() => setTimeout(() => setBuscando(false), 150)}
            placeholder="🔎 Buscar tecido salvo (nome, código ou fornecedor)" aria-label="Buscar tecido" style={{ ...inp, padding: '9px 10px', borderColor: '#c4a45a' }} />
          {buscando && catalogo.length > 0 && (
            <div style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: '100%', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, boxShadow: '0 8px 24px #0002', maxHeight: 300, overflowY: 'auto' }}>
              {achados.map(t => (
                <button type="button" key={t.id} disabled={ocupado} onMouseDown={e => e.preventDefault()} onClick={() => adicionar(t)}
                  style={{ display: 'flex', justifyContent: 'space-between', gap: 10, width: '100%', textAlign: 'left', border: 'none', borderBottom: '1px solid #f3f4f6', background: '#fff', padding: '8px 12px', cursor: 'pointer', fontSize: 13 }}>
                  <span><b>{t.nome}</b> <span style={{ color: '#9ca3af' }}>{t.codigo}{t.fornecedor ? ' · ' + t.fornecedor : ''}</span></span>
                  <b>{brl(t.preco_custo)}/{t.unidade}</b>
                </button>
              ))}
              {achados.length === 0 && <div style={{ padding: 12, fontSize: 13, color: '#9ca3af' }}>Nenhum tecido com esse nome. Use "Lançar manualmente".</div>}
            </div>
          )}
        </div>
        <BtnSecondary onClick={() => adicionar(null)} disabled={ocupado}>Lançar manualmente</BtnSecondary>
      </div>

      {rows.map(r => {
        const pos = posicaoUsada(r) || r.escolhida || 1;
        const unit = r['cot' + pos + '_valor'];
        const tecido = catalogo.find(t => t.id === r.tecido_id);
        const mudou = tecido && unit != null && unit !== '' && Number(unit) !== Number(tecido.preco_custo);
        return (
          <div key={r.id} style={{ border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginBottom: 8, background: r.comprado ? '#f0fdf4' : '#fff' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <label style={{ flex: '3 1 180px' }}><span style={rot}>{TIPOS_MATERIAL[r.tipo] || 'Material'}</span>
                <input value={r.descricao || ''} onChange={e => mudar(r.id, { descricao: e.target.value })} onBlur={() => persistir(r.id)} style={inp} /></label>
              <label style={{ flex: '1 1 80px' }}><span style={rot}>{r.unidade === 'm' ? 'Metragem' : 'Quantidade'}</span>
                <input type="number" step="0.01" min="0" ref={el => { if (el && focoQtd.current === r.id) { focoQtd.current = null; el.focus(); el.select(); } }} value={r.metragem ?? ''} onChange={e => mudar(r.id, { metragem: e.target.value })} onBlur={() => persistir(r.id)} style={{ ...inp, borderColor: Number(r.metragem) > 0 ? '#d1d5db' : '#f59e0b' }} /></label>
              <label style={{ flex: '0 1 60px' }}><span style={rot}>Unid.</span>
                <input value={r.unidade || ''} onChange={e => mudar(r.id, { unidade: e.target.value })} onBlur={() => persistir(r.id)} style={inp} /></label>
              <label style={{ flex: '1 1 100px' }}><span style={rot}>Valor unit. (R$)</span>
                <input type="number" step="0.01" min="0" value={unit ?? ''} onChange={e => mudar(r.id, { ['cot' + pos + '_valor']: e.target.value, escolhida: pos })} onBlur={() => persistir(r.id)} style={inp} /></label>
              <div style={{ flex: '1 1 90px', textAlign: 'right' }}><span style={rot}>Total</span><div style={{ fontWeight: 800, padding: '6px 0' }}>{brl(custoMaterial(r))}</div></div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 6, fontSize: 12, color: '#6b7280' }}>
              <button type="button" onClick={() => setAbertos(a => ({ ...a, [r.id]: !a[r.id] }))} style={{ border: 'none', background: 'none', color: '#8b6914', cursor: 'pointer', fontSize: 12, fontWeight: 700, padding: 0 }}>{abertos[r.id] ? '▾' : '▸'} Cotações e detalhes</button>
              {fornecedorEscolhido(r) && <span>{fornecedorEscolhido(r)}</span>}
              <label style={{ cursor: 'pointer' }}><input type="checkbox" checked={!!r.comprado} onChange={e => gravar(r.id, { comprado: e.target.checked })} /> comprado</label>
              {mudou && <BtnSecondary small onClick={() => salvarNoCatalogo(tecido, Number(unit), fornecedorEscolhido(r))}>Salvar novo preço no catálogo (era {brl(tecido.preco_custo)})</BtnSecondary>}
              <span style={{ marginLeft: 'auto' }}><BtnDanger small onClick={() => remover(r.id)}>Remover</BtnDanger></span>
            </div>
            {abertos[r.id] && (
              <div style={{ marginTop: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                  {[1, 2, 3].map(i => (
                    <div key={i} style={{ border: `2px solid ${pos === i ? '#22c55e' : '#e5e7eb'}`, borderRadius: 8, padding: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <span style={rot}>Cotação {i}</span>
                        <label style={{ fontSize: 11, cursor: 'pointer' }}><input type="radio" checked={pos === i} onChange={() => gravar(r.id, { escolhida: i })} /> usar</label>
                      </div>
                      <input value={r['cot' + i + '_fornecedor'] || ''} onChange={e => mudar(r.id, { ['cot' + i + '_fornecedor']: e.target.value })} onBlur={() => persistir(r.id)} placeholder="Fornecedor" style={{ ...inp, marginBottom: 4 }} />
                      <input type="number" step="0.01" value={r['cot' + i + '_valor'] ?? ''} onChange={e => mudar(r.id, { ['cot' + i + '_valor']: e.target.value })} onBlur={() => persistir(r.id)} placeholder="Valor por unidade (R$)" style={inp} />
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                  <select value={r.tipo} onChange={e => gravar(r.id, { tipo: e.target.value })} style={{ ...inp, width: 200 }}>{Object.entries(TIPOS_MATERIAL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <input value={r.observacoes || ''} onChange={e => mudar(r.id, { observacoes: e.target.value })} onBlur={() => persistir(r.id)} placeholder="Observações (cor, largura, onde achar...)" style={{ ...inp, flex: 1, minWidth: 180 }} />
                </div>
              </div>
            )}
          </div>
        );
      })}
      {rows.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum material ainda. Busque um tecido acima.</div>}
      <div style={{ textAlign: 'right', fontWeight: 800, fontSize: 15, marginTop: 8 }}>Total de materiais: {brl(total)}</div>
    </div>
  );
}
