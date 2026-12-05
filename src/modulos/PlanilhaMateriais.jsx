import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { custoMaterial, valorUnitario, fornecedorEscolhido, TIPOS_MATERIAL } from './MateriaisOS.jsx';
import { Card, BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';

// Materiais da planilha de preço: escolhe um tecido do cadastro de produtos (venda por metro), informa a quantidade e o total sai sozinho.
// Grava em os_materiais (a mesma lista da aba "Materiais e cotações" e da Central de Compras).
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (t) => { const s = String(t ?? '').trim(); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); };
// fornecedor: campo próprio quando existir; nos importados da planilha está no texto "Fornecedor: X (site)"
const fornecedorDe = (p) => p.fornecedor || /Fornecedor:\s*([^|(]+)/.exec(p.informacoes_adicionais || '')?.[1].trim() || null;
const th = { textAlign: 'left', fontSize: 11, color: '#6b7280', textTransform: 'uppercase', padding: '6px 8px' };
const td = { padding: '6px 8px', borderTop: '1px solid #f3f4f6', fontSize: 13 };
const inp = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, fontFamily: 'inherit', boxSizing: 'border-box' };

export default function PlanilhaMateriais({ osId, materiais, setMateriais, onMudou, bloqueada }) {
  const [catalogo, setCatalogo] = useState([]);
  const [escolha, setEscolha] = useState('');
  const [qtd, setQtd] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('produtos').select('*').eq('modalidade', 'venda_metro').order('nome');
      if (error) { setErro('Não consegui ler o cadastro de tecidos: ' + error.message); return; }
      setCatalogo(data || []);
    })();
  }, []);

  async function adicionar() {
    const item = catalogo.find(c => c.id === escolha);
    const q = numero(qtd);
    if (!item) { setErro('Escolha o tecido.'); return; }
    if (!(q > 0)) { setErro('Informe a quantidade.'); return; }
    setOcupado(true); setErro('');
    const { error } = await supabase.from('os_materiais').insert({ ordem_servico_id: osId, tipo: /forro/i.test(`${item.nome} ${item.tecido}`) ? 'forro' : 'tecido', descricao: [item.nome, item.codigo].filter(Boolean).join(' · '), metragem: q, unidade: 'm', cot1_fornecedor: fornecedorDe(item), cot1_valor: numero(item.preco_custo) || null, escolhida: numero(item.preco_custo) ? 1 : null });
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    setEscolha(''); setQtd(''); await onMudou();
  }
  const mudar = (id, patch) => setMateriais(l => l.map(m => m.id === id ? { ...m, ...patch } : m));
  async function gravar(id, patch) {
    const { error } = await supabase.from('os_materiais').update(patch).eq('id', id);
    if (error) { setErro(error.message); await onMudou(); }
  }
  async function remover(m) {
    if (!window.confirm(`Tirar "${m.descricao}" da planilha?`)) return;
    const { error } = await supabase.from('os_materiais').delete().eq('id', m.id);
    if (error) { setErro(error.message); return; }
    await onMudou();
  }
  // o valor editado vale para a cotação em uso; sem cotação escolhida, usa a primeira
  const colunaValor = (m) => `cot${m.escolhida || 1}_valor`;
  const total = materiais.reduce((s, m) => s + custoMaterial(m), 0);

  return (
    <Card style={{ marginBottom: 20 }}>
      <h3 style={{ fontWeight: 700, marginBottom: 10 }}>Tecidos e materiais</h3>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Material', 'Fornecedor', 'Quantidade', 'Un.', 'Valor unit. (R$)', 'Total', ''].map(c => <th key={c} style={th}>{c}</th>)}</tr></thead>
          <tbody>
            {materiais.length === 0 && <tr><td colSpan={7} style={{ ...td, color: '#9ca3af' }}>Nenhum material ainda.</td></tr>}
            {materiais.map(m => (
              <tr key={m.id}>
                <td style={td}><b>{m.descricao}</b><div style={{ fontSize: 11, color: '#9ca3af' }}>{TIPOS_MATERIAL[m.tipo] || m.tipo}</div></td>
                <td style={td}>{fornecedorEscolhido(m) || '—'}</td>
                <td style={td}><input aria-label={`Quantidade de ${m.descricao}`} type="number" step="0.01" min="0" disabled={bloqueada} value={m.metragem ?? ''} onChange={e => mudar(m.id, { metragem: e.target.value })} onBlur={() => gravar(m.id, { metragem: Number(m.metragem) || 0 })} style={{ ...inp, width: 90 }} /></td>
                <td style={td}>{m.unidade}</td>
                <td style={td}><input aria-label={`Valor de ${m.descricao}`} type="number" step="0.01" min="0" disabled={bloqueada} value={m[colunaValor(m)] ?? (valorUnitario(m) || '')} onChange={e => mudar(m.id, { [colunaValor(m)]: e.target.value, escolhida: m.escolhida || 1 })} onBlur={() => gravar(m.id, { [colunaValor(m)]: m[colunaValor(m)] === '' || m[colunaValor(m)] == null ? null : Number(m[colunaValor(m)]), escolhida: m.escolhida || null })} style={{ ...inp, width: 100 }} /></td>
                <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap' }}>{brl(custoMaterial(m))}</td>
                <td style={td}>{!bloqueada && <BtnSecondary small onClick={() => remover(m)}>Tirar</BtnSecondary>}</td>
              </tr>
            ))}
            <tr><td colSpan={5} style={{ ...td, fontWeight: 700, textAlign: 'right' }}>Total de materiais</td><td style={{ ...td, fontWeight: 800, whiteSpace: 'nowrap' }}>{brl(total)}</td><td style={td} /></tr>
          </tbody>
        </table>
      </div>
      {!bloqueada && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, alignItems: 'center' }}>
          <select aria-label="Tecido do cadastro" value={escolha} onChange={e => setEscolha(e.target.value)} style={{ ...inp, flex: '1 1 280px' }}>
            <option value="">Escolher tecido do cadastro...</option>
            {catalogo.map(c => <option key={c.id} value={c.id}>{c.nome}{c.codigo ? ` (${c.codigo})` : ''} — {fornecedorDe(c) || 'sem fornecedor'} — {numero(c.preco_custo) ? `custo ${brl(numero(c.preco_custo))}/m` : 'sem custo'}</option>)}
          </select>
          <input aria-label="Quantidade" value={qtd} onChange={e => setQtd(e.target.value)} onKeyDown={e => e.key === 'Enter' && adicionar()} placeholder="Qtd" inputMode="decimal" style={{ ...inp, width: 90 }} />
          <BtnPrimary small onClick={adicionar} disabled={ocupado}>Adicionar</BtnPrimary>
          <span style={{ fontSize: 12, color: '#9ca3af' }}>Aviamentos: aba "Materiais e cotações".</span>
          {catalogo.length === 0 && !erro && <span style={{ fontSize: 12, color: '#6b7280' }}>Nenhum tecido por metro no cadastro de produtos.</span>}
        </div>
      )}
    </Card>
  );
}
