import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { DEPS_ESTEIRA, ACOES } from '../lib/esteiras.js';
import { Card, BtnPrimary, BtnSecondary, Aviso, Campo, erroDeSchema } from './ui.jsx';

// Ajustes > Esteiras: a Ju cria e edita o procedimento de cada tipo de atendimento.
// Mudar aqui vale para os próximos atendimentos; os já abertos mantêm as etapas que copiaram.
export default function EsteirasConfig() {
  const [modelos, setModelos] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [selId, setSelId] = useState('');
  const [erro, setErro] = useState('');
  const [nova, setNova] = useState('');
  const [novoModelo, setNovoModelo] = useState({ nome: '', departamento: 'atelie' });

  const carregar = useCallback(async () => {
    const [m, e] = await Promise.all([
      supabase.from('esteira_modelos').select('*').order('ordem'),
      supabase.from('esteira_modelo_etapas').select('*').order('ordem'),
    ]);
    const err = m.error || e.error;
    if (err) { setErro(erroDeSchema(err) ? 'Falta aplicar a atualização do banco das esteiras.' : err.message); return; }
    setModelos(m.data || []); setEtapas(e.data || []);
    setSelId(s => s || m.data?.[0]?.id || '');
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const exec = async (p) => { setErro(''); const { error } = await p; if (error) { setErro(error.message); return false; } await carregar(); return true; };
  const sel = modelos.find(m => m.id === selId);
  const doModelo = etapas.filter(e => e.modelo_id === selId).sort((a, b) => a.ordem - b.ordem);
  const updModelo = (campos) => exec(supabase.from('esteira_modelos').update(campos).eq('id', selId));
  const updEtapa = (e, campos) => exec(supabase.from('esteira_modelo_etapas').update(campos).eq('id', e.id));
  const mover = async (e, d) => {
    const i = doModelo.findIndex(x => x.id === e.id), viz = doModelo[i + d]; if (!viz) return;
    await supabase.from('esteira_modelo_etapas').update({ ordem: viz.ordem }).eq('id', e.id);
    await exec(supabase.from('esteira_modelo_etapas').update({ ordem: e.ordem }).eq('id', viz.id));
  };
  const acrescentar = async () => {
    if (!nova.trim() || !selId) return;
    if (await exec(supabase.from('esteira_modelo_etapas').insert({ modelo_id: selId, ordem: (doModelo.at(-1)?.ordem || 0) + 1, nome: nova.trim() }))) setNova('');
  };
  const criarModelo = async () => {
    if (!novoModelo.nome.trim()) return;
    const chave = novoModelo.nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '_' + Date.now().toString(36);
    const { data, error } = await supabase.from('esteira_modelos').insert({ chave, nome: novoModelo.nome.trim(), departamento: novoModelo.departamento, ordem: modelos.length + 1 }).select().single();
    if (error) { setErro(error.message); return; }
    setNovoModelo({ nome: '', departamento: 'atelie' }); setSelId(data.id); await carregar();
  };
  const btn = { border: '1px solid #d1d5db', background: '#fff', borderRadius: 5, padding: '3px 8px', fontSize: 12, cursor: 'pointer' };

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1 style={{ fontSize: 24, fontWeight: 700 }}>Esteiras de atendimento</h1>
      <p style={{ color: '#6b7280', margin: '4px 0 16px' }}>O passo a passo de cada tipo de atendimento. Mudanças valem para os próximos atendimentos abertos.</p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 300px) 1fr', gap: 16, alignItems: 'start' }}>
        <Card style={{ padding: 12 }}>
          {modelos.map(m => (
            <button key={m.id} type="button" onClick={() => setSelId(m.id)} style={{ display: 'block', width: '100%', textAlign: 'left', border: 'none', borderRadius: 6, padding: '8px 10px', marginBottom: 4, cursor: 'pointer', background: m.id === selId ? '#111' : 'transparent', color: m.id === selId ? '#c4a45a' : (m.ativo ? '#111' : '#9ca3af') }}>
              {m.nome}<div style={{ fontSize: 11, color: m.id === selId ? '#ddd' : '#9ca3af' }}>{DEPS_ESTEIRA[m.departamento] || m.departamento}{m.ativo ? '' : ' · inativa'}</div>
            </button>))}
          <div style={{ borderTop: '1px solid #e5e7eb', marginTop: 8, paddingTop: 10 }}>
            <Campo label="Nova esteira" value={novoModelo.nome} onChange={v => setNovoModelo(p => ({ ...p, nome: v }))} placeholder="Ex.: Reforma de vestido" />
            <Campo label="Departamento" value={novoModelo.departamento} onChange={v => setNovoModelo(p => ({ ...p, departamento: v || 'atelie' }))} options={Object.entries(DEPS_ESTEIRA).map(([value, label]) => ({ value, label }))} />
            <BtnSecondary small onClick={criarModelo}>Criar esteira</BtnSecondary>
          </div>
        </Card>
        {sel && <Card>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
            <Campo label="Nome" value={sel.nome} onChange={v => setModelos(ms => ms.map(m => m.id === sel.id ? { ...m, nome: v } : m))} />
            <Campo label="Departamento" value={sel.departamento} onChange={v => updModelo({ departamento: v || sel.departamento })} options={Object.entries(DEPS_ESTEIRA).map(([value, label]) => ({ value, label }))} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
            <BtnPrimary small onClick={() => updModelo({ nome: sel.nome })}>Salvar nome</BtnPrimary>
            <BtnSecondary small onClick={() => updModelo({ ativo: !sel.ativo })}>{sel.ativo ? 'Desativar' : 'Ativar'}</BtnSecondary>
          </div>
          {doModelo.map((e, i) => (
            <div key={e.id} style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}>
              <span style={{ color: '#9ca3af', width: 22 }}>{i + 1}.</span>
              <input defaultValue={e.nome} onBlur={ev => ev.target.value.trim() && ev.target.value !== e.nome && updEtapa(e, { nome: ev.target.value.trim() })} style={{ flex: '1 1 220px', padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 5 }} />
              <select value={e.acao || ''} onChange={ev => updEtapa(e, { acao: ev.target.value || null })} title="Botão de atalho da etapa" style={{ padding: '5px 6px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 12 }}>
                <option value="">Sem atalho</option>
                {Object.entries(ACOES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <label style={{ fontSize: 12, color: '#6b7280' }}><input type="checkbox" checked={e.opcional} onChange={ev => updEtapa(e, { opcional: ev.target.checked })} /> opcional</label>
              <button type="button" style={btn} onClick={() => mover(e, -1)}>Subir</button>
              <button type="button" style={btn} onClick={() => mover(e, 1)}>Descer</button>
              <button type="button" style={{ ...btn, color: '#b91c1c' }} onClick={() => window.confirm(`Tirar a etapa "${e.nome}" desta esteira?`) && exec(supabase.from('esteira_modelo_etapas').delete().eq('id', e.id))}>Excluir</button>
            </div>))}
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <input value={nova} onChange={e => setNova(e.target.value)} onKeyDown={e => e.key === 'Enter' && acrescentar()} placeholder="Nova etapa" style={{ flex: 1, padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
            <BtnSecondary small onClick={acrescentar}>Acrescentar</BtnSecondary>
          </div>
        </Card>}
      </div>
    </div>
  );
}
