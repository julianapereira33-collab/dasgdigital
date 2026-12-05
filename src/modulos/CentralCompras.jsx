import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { custoMaterial, valorUnitario, fornecedorEscolhido, TIPOS_MATERIAL } from './MateriaisOS.jsx';
import { Badge, Card, Aviso } from './ui.jsx';

// Central de Compras: junta os materiais (os_materiais) de todas as OS abertas.
// Ao marcar "comprado", pode já lançar a conta no Financeiro (a pagar), ligada à OS.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const CATEGORIA_POR_TIPO = { tecido: 'tecido', forro: 'tecido', aviamento: 'aviamento', enchimento: 'aviamento', outro: 'outros' };

export default function CentralCompras({ os, clientes }) {
  const [itens, setItens] = useState([]);
  const [filtro, setFiltro] = useState('pendente');
  const [osFiltro, setOsFiltro] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('os_materiais').select('*').order('created_at');
    if (error) setErro(error.message);
    setItens(data || []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const osAbertas = useMemo(() => new Set(os.filter(o => o.status_idx < TOTAL_ETAPAS).map(o => o.id)), [os]);
  const linhas = itens.filter(m => (filtro === 'todos' || (filtro === 'pendente' ? !m.comprado : m.comprado))
    && (!osFiltro || m.ordem_servico_id === osFiltro) && (filtro !== 'pendente' || osAbertas.has(m.ordem_servico_id)));
  const total = linhas.filter(m => !m.comprado).reduce((s, m) => s + custoMaterial(m), 0);
  const infoOS = (id) => { const o = os.find(x => x.id === id); return { num: o?.numero || 'OS', cli: clientes.find(c => c.id === o?.cliente_id)?.nome || '' }; };

  async function marcar(m, comprado) {
    const { error } = await supabase.from('os_materiais').update({ comprado }).eq('id', m.id);
    if (error) { setErro(error.message); return; }
    if (comprado && custoMaterial(m) > 0 && window.confirm(`Lançar ${brl(custoMaterial(m))} em Contas a pagar (${fornecedorEscolhido(m) || 'sem fornecedor'})?`)) {
      const { num } = infoOS(m.ordem_servico_id);
      const { error: e2 } = await supabase.from('financeiro_pagar').insert({
        descricao: `${m.descricao || TIPOS_MATERIAL[m.tipo] || 'Material'} · ${num}`, valor: custoMaterial(m), data_vencimento: new Date().toLocaleDateString('sv-SE'),
        categoria: CATEGORIA_POR_TIPO[m.tipo] || 'outros', ordem_servico_id: m.ordem_servico_id, observacoes: fornecedorEscolhido(m) ? `Fornecedor: ${fornecedorEscolhido(m)}` : null, status: 'pendente',
      });
      if (e2) setErro('Marquei como comprado, mas não consegui lançar no Financeiro: ' + e2.message);
      else setAviso('Comprado e lançado em Contas a pagar.');
    }
    carregar();
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Central de Compras</h1>
          <p style={{ color: '#6b7280', fontSize: 13 }}>Materiais lançados nos orçamentos das OS. Pendentes mostram só OS abertas.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Badge label={`${linhas.filter(m => !m.comprado).length} a comprar`} color="#f59e0b" />
          <b style={{ color: '#dc2626' }}>{brl(total)}</b>
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {[['pendente', 'A comprar'], ['comprado', 'Comprados'], ['todos', 'Todos']].map(([id, l]) => (
          <button key={id} onClick={() => setFiltro(id)} style={{ padding: '6px 14px', borderRadius: 20, border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: filtro === id ? '#111' : '#f3f4f6', color: filtro === id ? '#c4a45a' : '#374151' }}>{l}</button>))}
        <select value={osFiltro} onChange={e => setOsFiltro(e.target.value)} style={{ padding: '6px 12px', border: '1px solid #d1d5db', borderRadius: 20, fontSize: 13 }}>
          <option value="">Todas as OS</option>
          {os.map(o => <option key={o.id} value={o.id}>{o.numero} — {clientes.find(c => c.id === o.cliente_id)?.nome || ''}</option>)}
        </select>
      </div>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead><tr style={{ background: '#111' }}>{['Material', 'Qtd', 'Valor un.', 'Total', 'Fornecedor', 'OS / Cliente', ''].map(h => <th key={h} style={{ padding: '10px 12px', textAlign: 'left', color: '#c4a45a', fontSize: 12 }}>{h}</th>)}</tr></thead>
          <tbody>
            {linhas.map(m => { const o = infoOS(m.ordem_servico_id); return (
              <tr key={m.id} style={{ borderBottom: '1px solid #f3f4f6', background: m.comprado ? '#f0fdf4' : '#fff' }}>
                <td style={{ padding: '8px 12px' }}><b>{m.descricao || '—'}</b><div style={{ fontSize: 11, color: '#9ca3af' }}>{TIPOS_MATERIAL[m.tipo] || m.tipo}</div></td>
                <td style={{ padding: '8px 12px' }}>{m.metragem} {m.unidade}</td>
                <td style={{ padding: '8px 12px' }}>{brl(valorUnitario(m))}</td>
                <td style={{ padding: '8px 12px', fontWeight: 600 }}>{brl(custoMaterial(m))}</td>
                <td style={{ padding: '8px 12px', color: '#6b7280' }}>{fornecedorEscolhido(m) || '—'}</td>
                <td style={{ padding: '8px 12px', fontSize: 13 }}>{o.num}<div style={{ fontSize: 11, color: '#6b7280' }}>{o.cli}</div></td>
                <td style={{ padding: '8px 12px' }}>
                  {!m.comprado ? <button onClick={() => marcar(m, true)} style={{ padding: '4px 10px', background: '#22c55e', color: '#fff', border: 'none', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Comprado</button>
                    : <button onClick={() => marcar(m, false)} style={{ padding: '4px 10px', background: '#fff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12, cursor: 'pointer' }}>Desfazer</button>}
                </td>
              </tr>); })}
          </tbody>
        </table>
        {linhas.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>Nada por aqui. Os materiais entram pelo Orçamento de cada OS.</div>}
      </Card>
    </div>
  );
}
