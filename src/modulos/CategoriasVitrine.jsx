import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Aviso, BtnPrimary } from './ui.jsx';

// Cadastro de categorias de vitrine (tabela produto_categorias, contrato combinado com o site em 07/12/2026).
// Cada categoria diz em qual vitrine a peça aparece e com qual condição de venda. O site lê por site_vitrine().
export const VITRINES = {
  pronta_entrega: 'Pronta entrega (preço e estoque)',
  sob_demanda: 'Sob demanda (prazo em dias úteis)',
  tecido_metro: 'Tecido a metro',
  fora_do_site: 'Fora do site',
};

const td = { padding: '4px 6px', borderBottom: '1px solid #eef0f2', fontSize: 13, verticalAlign: 'middle' };
const inp = { width: '100%', padding: '5px 7px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 13 };
const slugDe = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function CategoriasVitrine({ produtos = [] }) {
  const [lista, setLista] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const carregar = async () => {
    const { data, error } = await supabase.from('produto_categorias').select('*').order('ordem');
    if (error) setErro(error.message); else setLista(data || []);
  };
  useEffect(() => { carregar(); }, []);

  const mudar = (id, k, v) => setLista(l => l.map(c => c.id === id ? { ...c, [k]: v, _sujo: true } : c));
  const qtd = (id) => produtos.filter(p => p.categoria_id === id).length;

  async function salvar(c) {
    setErro(''); setAviso('');
    if (!c.nome?.trim()) { setErro('Dê um nome para a categoria.'); return; }
    const linha = { nome: c.nome.trim(), slug: c.slug || slugDe(c.nome), vitrine: c.vitrine, condicao: c.condicao || null,
      prazo_dias_uteis: c.vitrine === 'sob_demanda' && c.prazo_dias_uteis !== '' && c.prazo_dias_uteis != null ? Number(c.prazo_dias_uteis) : null,
      descricao: c.descricao || null, ordem: Number(c.ordem) || 0, ativo: !!c.ativo };
    const { error } = c.id && !c._novo ? await supabase.from('produto_categorias').update(linha).eq('id', c.id) : await supabase.from('produto_categorias').insert(linha);
    if (error) { setErro(error.message); return; }
    setAviso(`Categoria "${linha.nome}" salva. O site atualiza em alguns minutos.`); carregar();
  }
  async function excluir(c) {
    if (c._novo) { setLista(l => l.filter(x => x.id !== c.id)); return; }
    const n = qtd(c.id);
    if (!window.confirm(n ? `${n} peça(s) usam "${c.nome}". Se excluir, elas ficam sem categoria e saem da vitrine. Excluir mesmo?` : `Excluir a categoria "${c.nome}"?`)) return;
    const { error } = await supabase.from('produto_categorias').delete().eq('id', c.id);
    if (error) setErro(error.message); else carregar();
  }
  const nova = () => setLista(l => [...l, { id: 'novo-' + Date.now(), _novo: true, _sujo: true, nome: '', vitrine: 'pronta_entrega', condicao: '', prazo_dias_uteis: '', descricao: '', ordem: l.length + 1, ativo: true }]);

  return (
    <div>
      <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 12 }}>Cada categoria define em qual vitrine do site a peça aparece e a condição de venda mostrada no cartão. Na peça, escolha a categoria e ligue "Online no site".</p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #e5e7eb', minWidth: 900 }}>
          <thead><tr style={{ background: '#111', color: '#c4a45a', fontSize: 11, textTransform: 'uppercase', textAlign: 'left' }}>
            {['Ordem', 'Nome', 'Vitrine', 'Condição no site', 'Prazo (dias úteis)', 'Descrição', 'Ativa', 'Peças', ''].map(h => <th key={h} style={{ ...td, color: '#c4a45a', borderBottom: 'none' }}>{h}</th>)}
          </tr></thead>
          <tbody>
            {lista.map(c => (
              <tr key={c.id} style={{ background: c._sujo ? '#fffbeb' : '#fff' }}>
                <td style={{ ...td, width: 60 }}><input value={c.ordem ?? ''} onChange={e => mudar(c.id, 'ordem', e.target.value)} style={inp} /></td>
                <td style={td}><input value={c.nome || ''} onChange={e => mudar(c.id, 'nome', e.target.value)} style={inp} /></td>
                <td style={{ ...td, width: 200 }}><select value={c.vitrine} onChange={e => mudar(c.id, 'vitrine', e.target.value)} style={inp}>{Object.entries(VITRINES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td style={td}><input value={c.condicao || ''} onChange={e => mudar(c.id, 'condicao', e.target.value)} placeholder="Ex.: Pronta entrega · show room" style={inp} /></td>
                <td style={{ ...td, width: 90 }}><input value={c.prazo_dias_uteis ?? ''} disabled={c.vitrine !== 'sob_demanda'} onChange={e => mudar(c.id, 'prazo_dias_uteis', e.target.value)} style={inp} /></td>
                <td style={td}><input value={c.descricao || ''} onChange={e => mudar(c.id, 'descricao', e.target.value)} style={inp} /></td>
                <td style={{ ...td, textAlign: 'center' }}><input type="checkbox" checked={!!c.ativo} onChange={e => mudar(c.id, 'ativo', e.target.checked)} /></td>
                <td style={{ ...td, textAlign: 'center' }}>{c._novo ? '' : qtd(c.id)}</td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>
                  {c._sujo && <button type="button" onClick={() => salvar(c)} style={{ border: '1px solid #111', background: '#111', color: '#c4a45a', borderRadius: 4, padding: '4px 10px', fontSize: 12, cursor: 'pointer', marginRight: 6 }}>Salvar</button>}
                  <button type="button" onClick={() => excluir(c)} style={{ border: '1px solid #d1d5db', background: '#fff', borderRadius: 4, padding: '4px 10px', fontSize: 12, cursor: 'pointer' }}>Excluir</button>
                </td>
              </tr>))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 12 }}><BtnPrimary small onClick={nova}>+ Nova categoria</BtnPrimary></div>
    </div>
  );
}
