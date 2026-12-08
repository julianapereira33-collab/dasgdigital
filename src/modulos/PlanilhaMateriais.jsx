import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { custoMaterial, valorUnitario, fornecedorEscolhido, TIPOS_MATERIAL } from './MateriaisOS.jsx';
import { Card, BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';

// Materiais da peça: escolhe do cadastro de produtos (tecidos por metro) ou lança à mão; quantidade x preço = total.
// Grava em os_materiais (a mesma lista da Criação e da Central de Compras). O preço usado fica na coluna cot1_*.
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const numero = (t) => { const s = String(t ?? '').trim(); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); };
// fornecedor: campo próprio quando existir; nos importados da planilha está no texto "Fornecedor: X (site)"
const fornecedorDe = (p) => p.fornecedor || /Fornecedor:\s*([^|(]+)/.exec(p.informacoes_adicionais || '')?.[1].trim() || null;
const UNIDADES = ['m', 'un', 'par', 'pct', 'rolo', 'kg', 'g'];
const NOVO = { tipo: 'aviamento', descricao: '', quantidade: '', unidade: 'un', preco: '', fornecedor: '' };
const th = { textAlign: 'left', fontSize: 11, color: '#6b7280', textTransform: 'uppercase', padding: '6px 8px' };
const td = { padding: '6px 8px', borderTop: '1px solid #f3f4f6', fontSize: 13 };
const inp = { padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' };

// Pode receber a lista de fora (orçamento) ou carregar sozinha (Criação).
export default function PlanilhaMateriais({ osId, orcamentoId = null, materiais: deFora, setMateriais: setDeFora, onMudou: avisarMudou, bloqueada, titulo = 'Tecidos e materiais' }) {
  const [proprios, setProprios] = useState([]);
  const materiais = deFora ?? proprios;
  const setMateriais = setDeFora ?? setProprios;
  const [modo, setModo] = useState('cadastro');
  const [catalogo, setCatalogo] = useState([]);
  const [escolha, setEscolha] = useState('');
  const [qtd, setQtd] = useState('');
  const [manual, setManual] = useState(NOVO);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const onMudou = useCallback(async () => {
    if (avisarMudou) return avisarMudou();
    const base = supabase.from('os_materiais').select('*');
    const { data, error } = await (osId ? base.eq('ordem_servico_id', osId) : base.eq('orcamento_id', orcamentoId)).order('created_at');
    if (error) setErro(error.message); else setProprios(data || []);
  }, [avisarMudou, osId, orcamentoId]);
  useEffect(() => { if (!deFora) onMudou(); }, [osId, orcamentoId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('produtos').select('*').eq('modalidade', 'venda_metro').order('nome');
      if (error) { setErro('Não consegui ler o cadastro de tecidos: ' + error.message); return; }
      setCatalogo(data || []);
    })();
  }, []);

  async function inserir(linha) {
    setOcupado(true); setErro('');
    const { error } = await supabase.from('os_materiais').insert({ ordem_servico_id: osId || null, orcamento_id: osId ? null : orcamentoId, ...linha });
    setOcupado(false);
    if (error) { setErro(error.message); return false; }
    await onMudou(); return true;
  }
  async function doCadastro() {
    const item = catalogo.find(c => c.id === escolha);
    const q = numero(qtd);
    if (!item) { setErro('Escolha o tecido.'); return; }
    if (!(q > 0)) { setErro('Informe a quantidade.'); return; }
    const preco = numero(item.preco_custo);
    if (await inserir({ tipo: /forro/i.test(`${item.nome} ${item.tecido}`) ? 'forro' : 'tecido', descricao: [item.nome, item.codigo].filter(Boolean).join(' · '), metragem: q, unidade: 'm', cot1_fornecedor: fornecedorDe(item), cot1_valor: preco || null, escolhida: 1 })) { setEscolha(''); setQtd(''); }
  }
  async function aMao() {
    const q = numero(manual.quantidade), preco = numero(manual.preco);
    if (!manual.descricao.trim()) { setErro('Escreva o nome do material.'); return; }
    if (!(q > 0)) { setErro('Informe a quantidade.'); return; }
    if (!(preco >= 0) || manual.preco === '') { setErro('Informe o preço por unidade (pode ser 0).'); return; }
    if (await inserir({ tipo: manual.tipo, descricao: manual.descricao.trim(), metragem: q, unidade: manual.unidade, cot1_fornecedor: manual.fornecedor.trim() || null, cot1_valor: preco, escolhida: 1 })) setManual(m => ({ ...NOVO, tipo: m.tipo, unidade: m.unidade }));
  }
  const mudar = (id, patch) => setMateriais(l => l.map(m => m.id === id ? { ...m, ...patch } : m));
  async function gravar(id, patch) {
    const { error } = await supabase.from('os_materiais').update(patch).eq('id', id);
    if (error) setErro(error.message);
    await onMudou();
  }
  async function remover(m) {
    if (!window.confirm(`Tirar "${m.descricao}" da lista?`)) return;
    const { error } = await supabase.from('os_materiais').delete().eq('id', m.id);
    if (error) { setErro(error.message); return; }
    await onMudou();
  }
  const total = materiais.reduce((s, m) => s + custoMaterial(m), 0);
  const campo = (k, extra) => <input aria-label={extra.rotulo} placeholder={extra.rotulo} value={manual[k]} onChange={e => setManual(m => ({ ...m, [k]: e.target.value }))} onKeyDown={e => e.key === 'Enter' && aMao()} inputMode={extra.numero ? 'decimal' : undefined} style={{ ...inp, ...extra.estilo }} />;
  const aba = (id, texto) => <button type="button" aria-pressed={modo === id} onClick={() => { setModo(id); setErro(''); }} style={{ padding: '6px 14px', borderRadius: 20, border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: modo === id ? '#111' : '#f3f4f6', color: modo === id ? '#c4a45a' : '#374151' }}>{texto}</button>;

  return (
    <Card style={{ marginBottom: 20 }}>
      <h3 style={{ fontWeight: 700, marginBottom: 10 }}>{titulo}</h3>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Material', 'Fornecedor', 'Quantidade', 'Un.', 'Preço unit. (R$)', 'Total', ''].map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
          <tbody>
            {materiais.length === 0 && <tr><td colSpan={7} style={{ ...td, color: '#9ca3af' }}>Nenhum material ainda.</td></tr>}
            {materiais.map(m => (
              <tr key={m.id}>
                <td style={td}><b>{m.descricao}</b><div style={{ fontSize: 11, color: '#9ca3af' }}>{[TIPOS_MATERIAL[m.tipo] || m.tipo, m.observacoes].filter(Boolean).join(' · ')}</div></td>
                <td style={td}>{fornecedorEscolhido(m) || '—'}</td>
                <td style={td}><input aria-label={`Quantidade de ${m.descricao}`} type="number" step="0.01" min="0" disabled={bloqueada} value={m.metragem ?? ''} onChange={e => mudar(m.id, { metragem: e.target.value })} onBlur={() => gravar(m.id, { metragem: Number(m.metragem) || 0 })} style={{ ...inp, width: 90 }} /></td>
                <td style={td}>{m.unidade}</td>
                <td style={td}><input aria-label={`Preço de ${m.descricao}`} type="number" step="0.01" min="0" disabled={bloqueada} value={m.editado ?? (valorUnitario(m) || '')} onChange={e => mudar(m.id, { editado: e.target.value, cot1_valor: e.target.value, escolhida: 1 })} onBlur={() => m.editado != null && gravar(m.id, { cot1_valor: Number(m.editado) || 0, cot1_fornecedor: fornecedorEscolhido(m), escolhida: 1 })} style={{ ...inp, width: 100 }} /></td>
                <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap' }}>{brl(custoMaterial(m))}</td>
                <td style={td}>{!bloqueada && <BtnSecondary small onClick={() => remover(m)}>Tirar</BtnSecondary>}</td>
              </tr>
            ))}
            <tr><td colSpan={5} style={{ ...td, fontWeight: 700, textAlign: 'right' }}>Total de materiais</td><td style={{ ...td, fontWeight: 800, whiteSpace: 'nowrap' }}>{brl(total)}</td><td style={td} /></tr>
          </tbody>
        </table>
      </div>
      {!bloqueada && (<div style={{ marginTop: 14 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>{aba('cadastro', 'Puxar do cadastro')}{aba('manual', 'Lançar manual')}</div>
        {modo === 'cadastro' ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select aria-label="Tecido do cadastro" value={escolha} onChange={e => setEscolha(e.target.value)} style={{ ...inp, flex: '1 1 280px' }}>
              <option value="">Escolher tecido do cadastro...</option>
              {catalogo.map(c => <option key={c.id} value={c.id}>{c.nome}{c.codigo ? ` (${c.codigo})` : ''} — {fornecedorDe(c) || 'sem fornecedor'} — {numero(c.preco_custo) ? `custo ${brl(numero(c.preco_custo))}/m` : 'sem custo'}</option>)}
            </select>
            <input aria-label="Metros" value={qtd} onChange={e => setQtd(e.target.value)} onKeyDown={e => e.key === 'Enter' && doCadastro()} placeholder="Metros" inputMode="decimal" style={{ ...inp, width: 90 }} />
            <BtnPrimary small onClick={doCadastro} disabled={ocupado}>Adicionar</BtnPrimary>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select aria-label="Tipo do material" value={manual.tipo} onChange={e => setManual(m => ({ ...m, tipo: e.target.value }))} style={inp}>{Object.entries(TIPOS_MATERIAL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {campo('descricao', { rotulo: 'Nome do material', estilo: { flex: '1 1 200px' } })}
            {campo('quantidade', { rotulo: 'Qtd', numero: true, estilo: { width: 70 } })}
            <select aria-label="Unidade" value={manual.unidade} onChange={e => setManual(m => ({ ...m, unidade: e.target.value }))} style={inp}>{UNIDADES.map(u => <option key={u}>{u}</option>)}</select>
            {campo('preco', { rotulo: 'Preço unit.', numero: true, estilo: { width: 100 } })}
            {campo('fornecedor', { rotulo: 'Fornecedor (opcional)', estilo: { width: 170 } })}
            <BtnPrimary small onClick={aMao} disabled={ocupado}>Adicionar</BtnPrimary>
          </div>
        )}
      </div>)}
    </Card>
  );
}
