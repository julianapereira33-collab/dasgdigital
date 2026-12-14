import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { TODAS_MEDIDAS } from './medidas.js';
import { custoMaterial, fornecedorEscolhido, TIPOS_MATERIAL } from './MateriaisOS.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, Campo, Aviso, fmtDate, erroDeSchema, NomeCliente } from './ui.jsx';

// Ficha técnica de PRODUÇÃO por atendimento (OS): modelo, croqui, materiais, modelagem, acabamentos,
// etapas de costura com responsável e horas. As medidas continuam sendo editadas na tela Criação.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const msgErro = (e) => erroDeSchema(e) ? 'Falta aplicar a migração 20261205050000 no Supabase. ' + e.message : (e?.message || String(e));
export const STATUS_FICHA = { rascunho: ['Rascunho', '#9ca3af'], aprovada: ['Aprovada', '#3b82f6'], em_producao: ['Em produção', '#f59e0b'], finalizada: ['Finalizada', '#22c55e'] };
const ETAPAS_PADRAO = ['Modelagem / molde', 'Corte', 'Montagem', 'Prova 1 e ajustes', 'Acabamento', 'Bordado / aplicações', 'Passadoria e revisão'];

export default function FichasTecnicas({ os, clientes, colaboradores = [], onNavegar }) {
  const [fichas, setFichas] = useState([]);
  const [osId, setOsId] = useState('');
  const [ficha, setFicha] = useState(null);
  const [materiais, setMateriais] = useState([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mostrarTodas, setMostrarTodas] = useState(false);

  const carregarFichas = useCallback(async () => {
    const { data, error } = await supabase.from('fichas_tecnicas').select('id,ordem_servico_id,modelo,status,updated_at,created_at').order('created_at', { ascending: false });
    if (error) setErro(msgErro(error));
    setFichas(data || []);
  }, []);
  useEffect(() => { carregarFichas(); }, [carregarFichas]);

  const fichaDaOS = (id) => fichas.find(f => f.ordem_servico_id === id);
  const lista = useMemo(() => os.filter(o => mostrarTodas || o.status_idx < TOTAL_ETAPAS || fichaDaOS(o.id)), [os, fichas, mostrarTodas]); // eslint-disable-line react-hooks/exhaustive-deps
  const osSel = os.find(o => o.id === osId);
  const cli = osSel ? clientes.find(c => c.id === osSel.cliente_id) : null;

  useEffect(() => {
    setFicha(null); setMateriais([]); setErro(''); setAviso('');
    if (!osId) return;
    let vivo = true;
    (async () => {
      const [f, m] = await Promise.all([
        supabase.from('fichas_tecnicas').select('*').eq('ordem_servico_id', osId).order('created_at', { ascending: false }).limit(1),
        supabase.from('os_materiais').select('*').eq('ordem_servico_id', osId).order('created_at'),
      ]);
      if (!vivo) return;
      if (f.error) { setErro(msgErro(f.error)); return; }
      setMateriais(m.data || []);
      const atual = f.data?.[0];
      setFicha(atual ? { ...atual, etapas: Array.isArray(atual.etapas) ? atual.etapas : [] }
        : { id: null, ordem_servico_id: osId, medidas: Object.fromEntries(TODAS_MEDIDAS.map(([k]) => [k, cli?.[k] ?? ''])), observacoes: cli?.obs_medidas || '', status: 'rascunho', etapas: ETAPAS_PADRAO.map(etapa => ({ etapa, responsavel: '', horas: '', feito: false })) });
    })();
    return () => { vivo = false; };
  }, [osId]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setFicha(f => ({ ...f, [k]: v }));
  const setEtapa = (i, k, v) => setFicha(f => ({ ...f, etapas: f.etapas.map((e, j) => j === i ? { ...e, [k]: v } : e) }));
  const horasEtapas = (ficha?.etapas || []).reduce((s, e) => s + (Number(String(e.horas).replace(',', '.')) || 0), 0);
  const custoMat = materiais.reduce((s, m) => s + custoMaterial(m), 0);

  async function salvar() {
    setOcupado(true); setErro(''); setAviso('');
    const linha = {
      ordem_servico_id: osId, medidas: ficha.medidas || {}, observacoes: ficha.observacoes || null,
      modelo: ficha.modelo || null, descricao: ficha.descricao || null, croqui_url: ficha.croqui_url || null,
      modelagem: ficha.modelagem || null, acabamentos: ficha.acabamentos || null, etapas: ficha.etapas || [],
      tempo_estimado_h: ficha.tempo_estimado_h ? Number(String(ficha.tempo_estimado_h).replace(',', '.')) : (horasEtapas || null),
      status: ficha.status || 'rascunho', updated_at: new Date().toISOString(),
    };
    const { data, error } = ficha.id ? await supabase.from('fichas_tecnicas').update(linha).eq('id', ficha.id).select().single() : await supabase.from('fichas_tecnicas').insert(linha).select().single();
    setOcupado(false);
    if (error) { setErro(msgErro(error)); return; }
    setFicha({ ...data, etapas: data.etapas || [] }); setAviso('Ficha técnica salva.'); carregarFichas();
  }

  return (
    <div>
      <style>{`@media print { header, nav, .nao-imprimir { display: none !important; } main { padding: 0 !important; } .ficha-print { border: none !important; } }`}</style>
      <div className="nao-imprimir" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Fichas Técnicas</h1>
          <p style={{ color: '#6b7280', fontSize: 13 }}>Ficha de produção da peça: o que a costureira precisa para executar.</p>
        </div>
        <label style={{ fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={mostrarTodas} onChange={e => setMostrarTodas(e.target.checked)} /> incluir OS finalizadas</label>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 300px) 1fr', gap: 16, alignItems: 'start' }}>
        <Card className="nao-imprimir" style={{ padding: 10 }}>
          {lista.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13, padding: 8 }}>Nenhuma OS aberta.</div>}
          {lista.map(o => {
            const f = fichaDaOS(o.id); const st = STATUS_FICHA[f?.status] || ['Sem ficha', '#d1d5db'];
            return (
              <div key={o.id} onClick={() => setOsId(o.id)} style={{ padding: '8px 10px', borderRadius: 6, cursor: 'pointer', background: o.id === osId ? '#fffdf7' : 'transparent', borderLeft: o.id === osId ? '3px solid #c4a45a' : '3px solid transparent', marginBottom: 2 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}><NomeCliente id={o.cliente_id} fallback="Cliente" /></div>
                <div style={{ fontSize: 12, color: '#6b7280', display: 'flex', justifyContent: 'space-between', gap: 6 }}><span>{o.numero}{f?.modelo ? ' · ' + f.modelo : ''}</span><Badge label={st[0]} color={st[1]} /></div>
              </div>);
          })}
        </Card>
        {!ficha ? <Card style={{ color: '#9ca3af' }}>Escolha um atendimento à esquerda.</Card> : (
          <Card className="ficha-print">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              <div>
                <h2 style={{ fontSize: 20, fontWeight: 700 }}>Ficha técnica · {osSel?.numero}</h2>
                <div style={{ color: '#6b7280', fontSize: 13 }}>{cli?.nome}{osSel?.data_evento ? ` · evento ${fmtDate(osSel.data_evento)}` : ''}</div>
              </div>
              <div className="nao-imprimir" style={{ display: 'flex', gap: 8 }}>
                <BtnSecondary small onClick={() => window.print()}>Imprimir</BtnSecondary>
                <BtnPrimary small onClick={salvar} disabled={ocupado}>{ocupado ? 'Salvando...' : 'Salvar'}</BtnPrimary>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <div>
                <Campo label="Modelo / nome da peça" value={ficha.modelo} onChange={v => set('modelo', v)} placeholder="Ex.: Vestido sereia com manga em renda" />
                <Campo label="Status" value={ficha.status} onChange={v => set('status', v || 'rascunho')} options={Object.entries(STATUS_FICHA).map(([value, [label]]) => ({ value, label }))} />
                <Campo label="Descrição da peça" type="textarea" rows={4} value={ficha.descricao} onChange={v => set('descricao', v)} placeholder="Decote, mangas, saia, fechamento, forro..." />
              </div>
              <div>
                <Campo label="Link do croqui (imagem)" value={ficha.croqui_url} onChange={v => set('croqui_url', v)} ajuda="Cole o link da imagem do croqui (Criação → Imagens e croquis)." />
                {ficha.croqui_url && <img src={ficha.croqui_url} alt="croqui" style={{ width: '100%', maxHeight: 280, objectFit: 'contain', background: '#fafafa', borderRadius: 8 }} />}
              </div>
            </div>

            <h3 style={{ fontWeight: 700, margin: '14px 0 8px' }}>Medidas</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 6, fontSize: 13 }}>
              {TODAS_MEDIDAS.filter(([k]) => ficha.medidas?.[k]).map(([k, l]) => <div key={k} style={{ background: '#f9fafb', padding: '6px 8px', borderRadius: 6 }}><span style={{ color: '#6b7280' }}>{l}:</span> <b>{ficha.medidas[k]}</b></div>)}
            </div>
            {!TODAS_MEDIDAS.some(([k]) => ficha.medidas?.[k]) && <div style={{ fontSize: 13, color: '#9ca3af' }}>Sem medidas. Preencha na tela Criação (ficha de medidas) ou no cadastro da cliente.</div>}
            <div className="nao-imprimir" style={{ marginTop: 6 }}><BtnSecondary small onClick={() => onNavegar?.('criacao')}>Editar medidas na Criação</BtnSecondary></div>

            <h3 style={{ fontWeight: 700, margin: '16px 0 8px' }}>Materiais ({brl(custoMat)})</h3>
            {materiais.length === 0 ? <div style={{ fontSize: 13, color: '#9ca3af' }}>Nenhum material lançado. Os materiais são cadastrados no Orçamento da OS (aba Materiais).</div> : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead><tr style={{ textAlign: 'left', color: '#6b7280' }}><th style={{ padding: 4 }}>Tipo</th><th style={{ padding: 4 }}>Material</th><th style={{ padding: 4 }}>Qtd</th><th style={{ padding: 4 }}>Fornecedor</th><th style={{ padding: 4 }}>Comprado</th></tr></thead>
                <tbody>{materiais.map(m => <tr key={m.id} style={{ borderTop: '1px solid #f3f4f6' }}><td style={{ padding: 4 }}>{TIPOS_MATERIAL[m.tipo] || m.tipo}</td><td style={{ padding: 4 }}>{m.descricao}</td><td style={{ padding: 4 }}>{m.metragem} {m.unidade}</td><td style={{ padding: 4 }}>{fornecedorEscolhido(m) || '—'}</td><td style={{ padding: 4 }}>{m.comprado ? '✔' : '—'}</td></tr>)}</tbody>
              </table>)}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginTop: 14 }}>
              <Campo label="Modelagem (molde base, ajustes, folgas)" type="textarea" rows={4} value={ficha.modelagem} onChange={v => set('modelagem', v)} />
              <Campo label="Acabamentos (costuras, barra, zíper, botões)" type="textarea" rows={4} value={ficha.acabamentos} onChange={v => set('acabamentos', v)} />
            </div>

            <h3 style={{ fontWeight: 700, margin: '6px 0 8px' }}>Etapas de produção · {horasEtapas.toLocaleString('pt-BR')} h previstas</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead><tr style={{ textAlign: 'left', color: '#6b7280' }}><th style={{ padding: 4 }}>Feito</th><th style={{ padding: 4 }}>Etapa</th><th style={{ padding: 4 }}>Responsável</th><th style={{ padding: 4, width: 80 }}>Horas</th><th className="nao-imprimir" /></tr></thead>
              <tbody>
                {(ficha.etapas || []).map((e, i) => (
                  <tr key={i} style={{ borderTop: '1px solid #f3f4f6' }}>
                    <td style={{ padding: 4 }}><input type="checkbox" checked={!!e.feito} onChange={ev => setEtapa(i, 'feito', ev.target.checked)} /></td>
                    <td style={{ padding: 4 }}><input value={e.etapa || ''} onChange={ev => setEtapa(i, 'etapa', ev.target.value)} style={inp} /></td>
                    <td style={{ padding: 4 }}>
                      <input list="colabs-ficha" value={e.responsavel || ''} onChange={ev => setEtapa(i, 'responsavel', ev.target.value)} style={inp} />
                    </td>
                    <td style={{ padding: 4 }}><input value={e.horas ?? ''} onChange={ev => setEtapa(i, 'horas', ev.target.value)} style={inp} /></td>
                    <td className="nao-imprimir" style={{ padding: 4 }}><button onClick={() => set('etapas', ficha.etapas.filter((_, j) => j !== i))} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer' }}>×</button></td>
                  </tr>))}
              </tbody>
            </table>
            <datalist id="colabs-ficha">{colaboradores.map(c => <option key={c.id} value={c.nome} />)}</datalist>
            <div className="nao-imprimir" style={{ marginTop: 6 }}><BtnSecondary small onClick={() => set('etapas', [...(ficha.etapas || []), { etapa: '', responsavel: '', horas: '', feito: false }])}>+ etapa</BtnSecondary></div>
            <div style={{ marginTop: 14 }}><Campo label="Observações para a costureira" type="textarea" value={ficha.observacoes} onChange={v => set('observacoes', v)} /></div>
          </Card>)}
      </div>
    </div>
  );
}

const inp = { width: '100%', padding: '5px 7px', border: '1px solid #e5e7eb', borderRadius: 4, fontSize: 13, boxSizing: 'border-box' };
