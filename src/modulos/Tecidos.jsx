import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Badge, Card, BtnPrimary, BtnSecondary, Campo, Aviso, Drawer, erroDeSchema } from './ui.jsx';

// Catálogo de tecidos do ateliê (base da Curadoria de Tecidos, do Atlas e das fichas técnicas).
// A tabela "tecidos" também é lida pela loja (dasgcouture.com.br): só cadastre aqui o que pode aparecer.

const brl = (v) => v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar a migração 20261205050000 no Supabase. ' + e.message : (e?.message || String(e));
const TIPOS = ['Crepe', 'Seda', 'Cetim', 'Zibeline', 'Mikado', 'Renda', 'Tule', 'Chiffon', 'Musseline', 'Malha', 'Linho', 'Alfaiataria', 'Paetê / bordado', 'Forro', 'Outro'];
const numOuNull = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));

export default function Tecidos() {
  const [lista, setLista] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [verInativos, setVerInativos] = useState(false);
  const [edit, setEdit] = useState(null);

  const carregar = useCallback(async () => {
    const [t, f] = await Promise.all([
      supabase.from('tecidos').select('*').order('nome'),
      supabase.from('fornecedores').select('id,nome,ativo').order('nome'),
    ]);
    if (t.error || f.error) setErro(msgErro(t.error || f.error));
    setLista(t.data || []); setFornecedores(f.data || []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lista.filter(x => (verInativos || x.ativo !== false) && (!tipo || x.tipo === tipo)
      && (!t || [x.nome, x.codigo, x.composicao, x.indicacoes, ...(Array.isArray(x.cores) ? x.cores : [])].filter(Boolean).join(' ').toLowerCase().includes(t)));
  }, [lista, q, tipo, verInativos]);

  const valorEstoque = filtrados.reduce((s, x) => s + (Number(x.estoque_m) || 0) * (Number(x.preco_metro) || 0), 0);

  async function salvar(f) {
    const cores = typeof f.cores_txt === 'string' ? f.cores_txt.split(',').map(s => s.trim()).filter(Boolean) : (f.cores || []);
    const linha = {
      nome: (f.nome || '').trim(), codigo: f.codigo || null, tipo: f.tipo || null, composicao: f.composicao || null, cores,
      largura_cm: numOuNull(f.largura_cm), preco_metro: numOuNull(f.preco_metro), estoque_m: numOuNull(f.estoque_m) ?? 0,
      fornecedor_id: f.fornecedor_id || null, foto_url: f.foto_url || null, indicacoes: f.indicacoes || null, observacoes: f.observacoes || null,
      ativo: f.ativo !== false, updated_at: new Date().toISOString(),
    };
    if (!linha.nome) return 'Informe o nome do tecido.';
    const { error } = f.id ? await supabase.from('tecidos').update(linha).eq('id', f.id) : await supabase.from('tecidos').insert(linha);
    if (error) return msgErro(error);
    setEdit(null); setAviso('Tecido salvo.'); carregar(); return null;
  }

  async function subirFoto(file) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `tecidos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('dasg-fotos').upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return supabase.storage.from('dasg-fotos').getPublicUrl(path).data.publicUrl;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Catálogo de Tecidos</h1>
          <p style={{ color: '#6b7280', fontSize: 13 }}>{filtrados.length} tecido(s) · estoque estimado {brl(valorEstoque)}</p>
        </div>
        <BtnPrimary onClick={() => setEdit({ ativo: true, cores: [] })}>Novo tecido</BtnPrimary>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nome, cor, composição..." style={{ flex: 1, minWidth: 220, padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
        <select value={tipo} onChange={e => setTipo(e.target.value)} style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
          <option value="">Todos os tipos</option>{TIPOS.map(t => <option key={t}>{t}</option>)}
        </select>
        <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={verInativos} onChange={e => setVerInativos(e.target.checked)} /> mostrar inativos</label>
      </div>
      {filtrados.length === 0 && <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nenhum tecido cadastrado ainda. Comece pelos que você mais usa no ateliê.</Card>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
        {filtrados.map(t => (
          <Card key={t.id} onClick={() => setEdit(t)} style={{ padding: 0, overflow: 'hidden', cursor: 'pointer', opacity: t.ativo === false ? 0.55 : 1 }}>
            <div style={{ height: 120, background: t.foto_url ? `url(${t.foto_url}) center/cover` : '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#c4a45a', fontSize: 30 }}>{t.foto_url ? '' : '🧵'}</div>
            <div style={{ padding: 12 }}>
              <div style={{ fontWeight: 700 }}>{t.nome}{t.codigo ? <span style={{ color: '#9ca3af', fontWeight: 400 }}> · {t.codigo}</span> : null}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{[t.tipo, t.composicao, t.largura_cm ? `${t.largura_cm} cm` : ''].filter(Boolean).join(' · ')}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, alignItems: 'center' }}>
                <b>{brl(t.preco_metro)}<span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400 }}>/m</span></b>
                <Badge label={`${Number(t.estoque_m || 0).toLocaleString('pt-BR')} m`} color={Number(t.estoque_m) > 0 ? '#22c55e' : '#9ca3af'} />
              </div>
              {Array.isArray(t.cores) && t.cores.length > 0 && <div style={{ fontSize: 11, color: '#6b7280', marginTop: 6 }}>{t.cores.join(', ')}</div>}
            </div>
          </Card>))}
      </div>
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar tecido' : 'Novo tecido'}>
        {edit && <FormTecido inicial={edit} fornecedores={fornecedores} onSalvar={salvar} onFoto={subirFoto} />}
      </Drawer>
    </div>
  );
}

function FormTecido({ inicial, fornecedores, onSalvar, onFoto }) {
  const [f, setF] = useState({ ...inicial, cores_txt: (inicial.cores || []).join(', ') });
  const [erro, setErro] = useState('');
  const [subindo, setSubindo] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {f.foto_url && <img src={f.foto_url} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 8, marginBottom: 10 }} />}
      <div style={{ marginBottom: 14 }}>
        <label style={{ fontSize: 13 }}>{subindo ? 'Enviando foto...' : 'Foto do tecido: '}
          <input type="file" accept="image/*" disabled={subindo} onChange={async e => { const file = e.target.files?.[0]; if (!file) return; setSubindo(true); try { set('foto_url', await onFoto(file)); } catch (err) { setErro('Não consegui enviar a foto: ' + err.message); } setSubindo(false); }} />
        </label>
      </div>
      <Campo label="Nome" value={f.nome} onChange={v => set('nome', v)} placeholder="Ex.: Crepe Amanda" />
      <Campo label="Código interno" value={f.codigo} onChange={v => set('codigo', v)} />
      <Campo label="Tipo" value={f.tipo} onChange={v => set('tipo', v)} options={TIPOS.map(t => ({ value: t, label: t }))} />
      <Campo label="Composição" value={f.composicao} onChange={v => set('composicao', v)} placeholder="Ex.: 95% poliéster, 5% elastano" />
      <Campo label="Cores disponíveis (separe por vírgula)" value={f.cores_txt} onChange={v => set('cores_txt', v)} placeholder="Preto, Off-white, Esmeralda" />
      <Campo label="Largura (cm)" type="number" value={f.largura_cm} onChange={v => set('largura_cm', v)} />
      <Campo label="Preço por metro (R$)" type="number" value={f.preco_metro} onChange={v => set('preco_metro', v)} />
      <Campo label="Estoque (metros)" type="number" value={f.estoque_m} onChange={v => set('estoque_m', v)} />
      <Campo label="Fornecedor" value={f.fornecedor_id} onChange={v => set('fornecedor_id', v)} options={fornecedores.filter(x => x.ativo !== false || x.id === f.fornecedor_id).map(x => ({ value: x.id, label: x.nome }))} ajuda="Fornecedores são cadastrados no Financeiro." />
      <Campo label="Indicações (caimento, ocasião, biotipo)" type="textarea" value={f.indicacoes} onChange={v => set('indicacoes', v)} />
      <Campo label="Observações (lavagem, cuidados)" type="textarea" value={f.observacoes} onChange={v => set('observacoes', v)} />
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, marginBottom: 14 }}><input type="checkbox" checked={f.ativo !== false} onChange={e => set('ativo', e.target.checked)} /> Ativo (aparece nas buscas)</label>
      <BtnPrimary onClick={async () => { const e = await onSalvar(f); if (e) setErro(e); }}>Salvar</BtnPrimary>
      {' '}<BtnSecondary onClick={() => set('foto_url', null)}>Remover foto</BtnSecondary>
    </div>
  );
}
