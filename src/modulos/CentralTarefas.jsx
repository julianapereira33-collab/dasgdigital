import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import PortaoFinanceira, { finLiberada, travarFinanceira } from './PortaoFinanceira.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, Aviso, fmtDate, erroDeSchema } from './ui.jsx';

export const AGENDAS = {
  adm: { label: 'ADM', cor: '#c4a45a' },
  clientes: { label: 'Clientes', cor: '#d97706' },
  atelie: { label: 'Ateliê', cor: '#0ea5e9' },
  marketing: { label: 'Marketing', cor: '#e11d48' },
  financeira: { label: 'Financeira', cor: '#0f766e', privada: true },
  tissu: { label: 'Das G Tissu (tecidos)', cor: '#7c3aed' },
};
const depDe = (t) => AGENDAS[t.departamento] ? t.departamento : 'adm';
const atrasada = (t) => t.status !== 'concluida' && t.prazo && new Date(t.prazo + 'T23:59:59') < new Date();
const PRIO = { alta: '#ef4444', normal: '#f59e0b', baixa: '#6b7280' };
// Status em 3 cores: vermelho = falta fazer, amarelo = sendo feita, verde = executada.
export const STATUS_TAREFA = {
  pendente: { label: 'A fazer', cor: '#ef4444', texto: '#fff' },
  em_andamento: { label: 'Fazendo', cor: '#eab308', texto: '#422006' },
  concluida: { label: 'Feito', cor: '#16a34a', texto: '#fff' },
};
const stDe = (t) => STATUS_TAREFA[t.status] ? t.status : 'pendente';
const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30);

// Resumo por agenda para o Dashboard e a Central de Atendimento.
export function TarefasPorAgenda({ tarefas, onAbrir }) {
  const liberada = finLiberada();
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ fontSize: 15 }}>Central de Tarefas</h3>
        {onAbrir && <BtnSecondary small onClick={onAbrir}>Abrir Central de Tarefas</BtnSecondary>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        {Object.entries(AGENDAS).map(([k, a]) => {
          const trancada = a.privada && !liberada;
          const pend = tarefas.filter(t => depDe(t) === k && t.status !== 'concluida').sort((x, y) => (x.prazo || '9999').localeCompare(y.prazo || '9999'));
          const atr = pend.filter(atrasada).length;
          return (
            <Card key={k} onClick={onAbrir} style={{ borderTop: `3px solid ${a.cor}`, padding: 14, cursor: onAbrir ? 'pointer' : 'default' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: a.cor }}>Tarefas {a.label}{trancada ? ' 🔒' : ''}</div>
              {trancada ? <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 8 }}>Abra com a senha</div> : (
                <>
                  <div style={{ fontSize: 26, fontWeight: 800 }}>{pend.length}{atr > 0 && <span style={{ fontSize: 12, color: '#ef4444', marginLeft: 8 }}>{atr} atrasada{atr > 1 ? 's' : ''}</span>}</div>
                  {pend.slice(0, 3).map(t => <div key={t.id} style={{ fontSize: 12, color: atrasada(t) ? '#dc2626' : '#4b5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {t.titulo}</div>)}
                  {pend.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>Nada pendente</div>}
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

const inp = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, fontFamily: 'inherit' };
const lbl = { fontSize: 11, fontWeight: 700, color: '#6b7280', display: 'block', marginBottom: 3 };
const VAZIA = { titulo: '', descricao: '', responsavel: '', data_fazer: '', prazo: '', prioridade: 'normal' };

// Formulário usado para criar e para editar uma tarefa.
function FormTarefa({ valor, setValor, setores, colaboradores, onSalvar, onCancelar, salvando, rotulo }) {
  const set = (k) => (e) => setValor(v => ({ ...v, [k]: e.target.value }));
  const nomes = colaboradores.filter(c => c.ativo !== false);
  const semNaLista = valor.responsavel && !nomes.some(c => c.nome === valor.responsavel);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, width: '100%' }}>
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={lbl}>Tarefa</label>
        <input value={valor.titulo} onChange={set('titulo')} placeholder="O que precisa ser feito" style={{ ...inp, width: '100%', boxSizing: 'border-box' }} />
      </div>
      <div style={{ gridColumn: '1 / -1' }}>
        <label style={lbl}>Descrição</label>
        <textarea value={valor.descricao} onChange={set('descricao')} rows={3} placeholder="Detalhe como fazer, o que comprar, onde, com quem falar..." style={{ ...inp, width: '100%', boxSizing: 'border-box', resize: 'vertical' }} />
      </div>
      <div><label style={lbl}>Setor</label>
        <select value={valor.departamento} onChange={set('departamento')} style={{ ...inp, width: '100%' }}>{setores.map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</select></div>
      <div><label style={lbl}>Colaborador</label>
        <select value={valor.responsavel} onChange={set('responsavel')} style={{ ...inp, width: '100%' }}>
          <option value="">Sem colaborador</option>
          {semNaLista && <option value={valor.responsavel}>{valor.responsavel}</option>}
          {nomes.map(c => <option key={c.id} value={c.nome}>{c.nome}{c.funcao ? ' — ' + c.funcao : ''}</option>)}
        </select></div>
      <div><label style={lbl}>Fazer em (data de início)</label><input type="date" value={valor.data_fazer} onChange={set('data_fazer')} style={{ ...inp, width: '100%', boxSizing: 'border-box' }} /></div>
      <div><label style={lbl}>Precisa estar pronta até</label><input type="date" value={valor.prazo} onChange={set('prazo')} style={{ ...inp, width: '100%', boxSizing: 'border-box' }} /></div>
      <div><label style={lbl}>Prioridade</label>
        <select value={valor.prioridade} onChange={set('prioridade')} style={{ ...inp, width: '100%' }}><option value="alta">Alta</option><option value="normal">Normal</option><option value="baixa">Baixa</option></select></div>
      <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {onCancelar && <BtnSecondary small onClick={onCancelar}>Cancelar</BtnSecondary>}
        <BtnPrimary onClick={onSalvar} disabled={salvando || !valor.titulo.trim()}>{rotulo}</BtnPrimary>
      </div>
    </div>
  );
}

export default function CentralTarefas({ tarefas, clientes, onRecarregar: recarregarApp }) {
  // Setores e colaboradores são buscados aqui mesmo, para a tela não depender de props do monólito.
  const [departamentos, setDepartamentos] = useState([]);
  const [colaboradores, setColaboradores] = useState([]);
  const carregarCadastros = async () => {
    const [d, c] = await Promise.all([supabase.from('departamentos').select('*').order('ordem'), supabase.from('colaboradores').select('*').order('nome')]);
    setDepartamentos(d.data || []); setColaboradores(c.data || []);
  };
  useEffect(() => { carregarCadastros(); }, []);
  const onRecarregar = async () => { await recarregarApp?.(); await carregarCadastros(); };
  const [ag, setAg] = useState('adm'); // chave do setor ou 'todos'
  const [liberada, setLiberada] = useState(finLiberada());
  const [novo, setNovo] = useState(VAZIA);
  const [filtro, setFiltro] = useState('abertas');
  const [colabFiltro, setColabFiltro] = useState('');
  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState(null);
  const [gerSetor, setGerSetor] = useState(null); // null | 'novo' | 'editar'
  const [setorForm, setSetorForm] = useState({ nome: '', cor: '#6b7280' });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const msg = (e) => erroDeSchema(e) ? 'Falta aplicar a migração 20261121000001 no Supabase. ' + e.message : e.message;
  const setores = Object.entries(AGENDAS);
  const setoresUsaveis = setores.filter(([, a]) => !a.privada || liberada);
  const todos = ag === 'todos';
  const bloqueada = !todos && AGENDAS[ag]?.privada && !liberada;
  const setorAtual = todos ? null : AGENDAS[ag];
  const linhaDep = departamentos.find(d => d.chave === ag);
  const privadaDe = (t) => AGENDAS[depDe(t)]?.privada && !liberada;

  const doSetor = tarefas.filter(t => (todos ? true : depDe(t) === ag) && !privadaDe(t));
  const comColab = doSetor.filter(t => !colabFiltro || (colabFiltro === '__sem' ? !t.responsavel : t.responsavel === colabFiltro));
  const visiveis = comColab.filter(t => filtro === 'todas' ? true : filtro === 'abertas' ? stDe(t) !== 'concluida' : stDe(t) === filtro)
    .sort((a, b) => (a.prazo || a.data_fazer || '9999').localeCompare(b.prazo || b.data_fazer || '9999'));
  const contaSt = (k) => comColab.filter(t => stDe(t) === k).length;
  const conta = (k) => tarefas.filter(t => depDe(t) === k && t.status !== 'concluida').length;
  const cliNome = (id) => clientes.find(c => c.id === id)?.nome;
  const nomesColab = [...new Set([...colaboradores.filter(c => c.ativo !== false).map(c => c.nome), ...doSetor.map(t => t.responsavel).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
  const setorPadrao = todos || !AGENDAS[ag] ? 'adm' : ag;

  function validarDatas(f) {
    if (f.data_fazer && f.prazo && f.prazo < f.data_fazer) { setErro('A data em que precisa estar pronta não pode ser antes da data de fazer.'); return false; }
    return true;
  }
  const linhaDe = (f) => ({ departamento: f.departamento, titulo: f.titulo.trim(), descricao: f.descricao.trim() || null, responsavel: f.responsavel || null, data_fazer: f.data_fazer || null, prazo: f.prazo || null, prioridade: f.prioridade });

  async function adicionar() {
    const f = { ...novo, departamento: novo.departamento || setorPadrao };
    if (!f.titulo.trim() || !validarDatas(f)) return;
    setOcupado(true); setErro(''); setAviso('');
    const { error } = await supabase.from('tarefas').insert({ ...linhaDe(f), status: 'pendente', origem: 'manual' });
    setOcupado(false);
    if (error) { setErro(msg(error)); return; }
    setNovo(VAZIA); await onRecarregar();
  }
  async function atualizar(id, patch) {
    const { error } = await supabase.from('tarefas').update(patch).eq('id', id);
    if (error) { setErro(msg(error)); return false; }
    await onRecarregar(); return true;
  }
  const mudarStatus = (t, st) => atualizar(t.id, { status: st, concluida_em: st === 'concluida' ? new Date().toISOString() : null });
  function abrirEdicao(t) {
    setErro(''); setEditId(t.id);
    setEdit({ titulo: t.titulo || '', descricao: t.descricao || '', responsavel: t.responsavel || '', data_fazer: t.data_fazer || '', prazo: t.prazo || '', prioridade: t.prioridade || 'normal', departamento: depDe(t) });
  }
  async function salvarEdicao() {
    if (!edit.titulo.trim() || !validarDatas(edit)) return;
    setOcupado(true); setErro('');
    const ok = await atualizar(editId, linhaDe(edit));
    setOcupado(false);
    if (ok) { setEditId(null); setEdit(null); }
  }
  async function excluir(t) {
    if (!window.confirm('Excluir a tarefa "' + t.titulo + '"?')) return;
    const { error } = await supabase.from('tarefas').delete().eq('id', t.id);
    if (error) { setErro(msg(error)); return; }
    await onRecarregar();
  }

  // ───── Setores (criar, editar, excluir) ─────
  function abrirGerSetor(modo) {
    setErro(''); setAviso('');
    setSetorForm(modo === 'editar' ? { nome: setorAtual.label, cor: setorAtual.cor || '#6b7280' } : { nome: '', cor: '#6b7280' });
    setGerSetor(modo);
  }
  async function salvarSetor() {
    const nome = setorForm.nome.trim(); if (!nome) return;
    setOcupado(true); setErro(''); setAviso('');
    if (gerSetor === 'novo') {
      let chave = slug(nome) || 'setor'; if (departamentos.some(d => d.chave === chave) || AGENDAS[chave]) chave += '_2';
      const { error } = await supabase.from('departamentos').insert({ chave, nome, curto: nome, cor: setorForm.cor, ordem: 100 + departamentos.length });
      setOcupado(false);
      if (error) { setErro(msg(error)); return; }
      await onRecarregar(); setAg(chave); setGerSetor(null); setAviso('Setor "' + nome + '" criado.');
    } else {
      const { error } = linhaDep
        ? await supabase.from('departamentos').update({ nome, curto: nome, cor: setorForm.cor }).eq('chave', ag)
        : await supabase.from('departamentos').insert({ chave: ag, nome, curto: nome, cor: setorForm.cor, base: true, ordem: 1 });
      setOcupado(false);
      if (error) { setErro(msg(error)); return; }
      await onRecarregar(); setGerSetor(null); setAviso('Setor atualizado.');
    }
  }
  async function excluirSetor() {
    if (!linhaDep || linhaDep.base) return;
    const n = tarefas.filter(t => t.departamento === ag).length;
    if (!window.confirm(`Excluir o setor "${setorAtual.label}"?` + (n ? `\n\nAs ${n} tarefa(s) dele passam para o setor ADM.` : ''))) return;
    setOcupado(true); setErro(''); setAviso('');
    const nome = setorAtual.label;
    // Move antes de excluir para nada ficar órfão (tarefas, agenda e colaboradores deste setor).
    const r1 = await supabase.from('tarefas').update({ departamento: 'adm' }).eq('departamento', ag);
    const r2 = await supabase.from('agenda').update({ departamento: 'adm' }).eq('departamento', ag);
    const r3 = await supabase.from('colaboradores').update({ departamento: null }).eq('departamento', ag);
    const falha = r1.error || r2.error || r3.error;
    if (falha) { setOcupado(false); setErro(msg(falha)); return; }
    const { error } = await supabase.from('departamentos').delete().eq('chave', ag);
    setOcupado(false);
    if (error) { setErro(msg(error)); return; }
    setAg('adm'); setGerSetor(null); await onRecarregar(); setAviso('Setor "' + nome + '" excluído. As tarefas dele foram para ADM.');
  }

  const FILTROS = [['abertas', 'Em aberto', null], ['pendente', 'A fazer', STATUS_TAREFA.pendente.cor], ['em_andamento', 'Fazendo', STATUS_TAREFA.em_andamento.cor], ['concluida', 'Feitas', STATUS_TAREFA.concluida.cor], ['todas', 'Todas', null]];
  const contaFiltro = (id) => id === 'abertas' ? contaSt('pendente') + contaSt('em_andamento') : id === 'todas' ? comColab.length : contaSt(id);

  return (
    <div>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Central de Tarefas</h1>
        <p style={{ color: '#6b7280', marginTop: 4 }}>Uma lista por setor. Vermelho = falta fazer · Amarelo = está sendo feita · Verde = executada.</p>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}{aviso && <Aviso tipo="ok">{aviso}</Aviso>}

      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={() => { setAg('todos'); setGerSetor(null); setEditId(null); setNovo(n => ({ ...n, departamento: '' })); }} style={{ padding: '8px 16px', borderRadius: 8, border: `2px solid ${todos ? '#111' : '#e5e7eb'}`, background: todos ? '#111' : '#fff', color: todos ? '#fff' : '#374151', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Todos os setores</button>
        {setores.map(([k, a]) => (
          <button key={k} onClick={() => { setAg(k); setGerSetor(null); setEditId(null); setNovo(n => ({ ...n, departamento: '' })); }} style={{ padding: '8px 16px', borderRadius: 8, border: `2px solid ${ag === k ? a.cor : '#e5e7eb'}`, background: ag === k ? a.cor : '#fff', color: ag === k ? '#fff' : '#374151', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
            {a.label}{a.privada && !liberada ? ' 🔒' : ''}{!(a.privada && !liberada) && conta(k) > 0 && <span style={{ marginLeft: 8, background: ag === k ? 'rgba(255,255,255,.25)' : a.cor + '22', color: ag === k ? '#fff' : a.cor, borderRadius: 10, padding: '1px 7px', fontSize: 11 }}>{conta(k)}</span>}
          </button>
        ))}
        <button onClick={() => abrirGerSetor('novo')} style={{ padding: '8px 14px', borderRadius: 8, border: '2px dashed #c4a45a', background: '#fff', color: '#a88a3f', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>+ Novo setor</button>
      </div>

      {!todos && setorAtual && !bloqueada && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <BtnSecondary small onClick={() => abrirGerSetor('editar')}>Editar setor</BtnSecondary>
          {linhaDep && !linhaDep.base && <BtnDanger small onClick={excluirSetor}>Excluir setor</BtnDanger>}
          {setorAtual.privada && <BtnSecondary small onClick={() => { travarFinanceira(); setLiberada(false); setAg('adm'); }}>🔒 Travar Financeira</BtnSecondary>}
        </div>
      )}

      {gerSetor && (
        <Card style={{ marginBottom: 14, borderLeft: `4px solid ${setorForm.cor}` }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{gerSetor === 'novo' ? 'Novo setor' : 'Editar setor'}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input autoFocus value={setorForm.nome} onChange={e => setSetorForm(f => ({ ...f, nome: e.target.value }))} onKeyDown={e => e.key === 'Enter' && salvarSetor()} placeholder="Nome (ex.: Manutenção, Compras)" style={{ ...inp, flex: 1, minWidth: 220 }} />
            <input type="color" value={setorForm.cor} onChange={e => setSetorForm(f => ({ ...f, cor: e.target.value }))} title="Cor do setor" style={{ width: 40, height: 34, border: 'none', background: 'none' }} />
            <BtnPrimary onClick={salvarSetor} disabled={ocupado || !setorForm.nome.trim()}>{gerSetor === 'novo' ? 'Criar setor' : 'Salvar'}</BtnPrimary>
            <BtnSecondary onClick={() => setGerSetor(null)}>Cancelar</BtnSecondary>
          </div>
          {gerSetor === 'editar' && linhaDep?.base && <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 8 }}>Setor padrão do sistema: dá para renomear e mudar a cor, mas não excluir.</div>}
        </Card>
      )}

      {bloqueada ? <PortaoFinanceira onLiberar={async () => { setLiberada(true); await onRecarregar?.(); }} /> : (
        <>
          <Card style={{ marginBottom: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>Nova tarefa{!todos ? ` — ${setorAtual.label}` : ''}</div>
            <FormTarefa valor={{ ...novo, departamento: novo.departamento || setorPadrao }} setValor={setNovo} setores={setoresUsaveis} colaboradores={colaboradores} onSalvar={adicionar} salvando={ocupado} rotulo="Adicionar tarefa" />
          </Card>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            {FILTROS.map(([id, l, cor]) => (
              <button key={id} onClick={() => setFiltro(id)} style={{ padding: '6px 14px', borderRadius: 20, border: cor ? `2px solid ${cor}` : '2px solid transparent', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: filtro === id ? (cor || '#111') : '#f3f4f6', color: filtro === id ? (id === 'em_andamento' ? '#422006' : '#fff') : '#374151' }}>{l} <span style={{ opacity: .75 }}>({contaFiltro(id)})</span></button>
            ))}
            <span style={{ flex: 1 }} />
            <label style={{ fontSize: 12, fontWeight: 700, color: '#6b7280' }}>Colaborador:</label>
            <select value={colabFiltro} onChange={e => setColabFiltro(e.target.value)} style={{ ...inp, padding: '6px 10px' }}>
              <option value="">Todos</option>
              {nomesColab.map(n => <option key={n} value={n}>{n}</option>)}
              <option value="__sem">Sem colaborador</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {visiveis.length === 0 && <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nenhuma tarefa aqui.</Card>}
            {visiveis.map(t => {
              const st = stDe(t); const S = STATUS_TAREFA[st]; const dep = AGENDAS[depDe(t)];
              if (editId === t.id && edit) return (
                <Card key={t.id} style={{ padding: 14, borderLeft: `6px solid ${S.cor}` }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>Editar tarefa</div>
                  <FormTarefa valor={edit} setValor={setEdit} setores={setoresUsaveis} colaboradores={colaboradores} onSalvar={salvarEdicao} onCancelar={() => { setEditId(null); setEdit(null); setErro(''); }} salvando={ocupado} rotulo="Salvar alterações" />
                </Card>
              );
              return (
                <Card key={t.id} style={{ padding: 12, borderLeft: `6px solid ${S.cor}`, background: st === 'concluida' ? '#f0fdf4' : st === 'em_andamento' ? '#fefce8' : '#fff' }}>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, textDecoration: st === 'concluida' ? 'line-through' : 'none', color: st === 'concluida' ? '#6b7280' : '#111' }}>{t.titulo}</div>
                      {t.descricao && <div style={{ fontSize: 13, color: '#4b5563', marginTop: 3, whiteSpace: 'pre-wrap' }}>{t.descricao}</div>}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 }}>
                        {todos && dep && <Badge label={dep.label} color={dep.cor} />}
                        <Badge label={t.responsavel ? '👤 ' + t.responsavel : 'Sem colaborador'} color={t.responsavel ? '#374151' : '#9ca3af'} />
                        {t.data_fazer && <Badge label={'Fazer em ' + fmtDate(t.data_fazer)} color="#0ea5e9" />}
                        {t.prazo && <Badge label={'Pronta até ' + fmtDate(t.prazo)} color={atrasada(t) ? '#dc2626' : '#6b7280'} />}
                        {atrasada(t) && <Badge label="ATRASADA" color="#dc2626" />}
                        <Badge label={'Prioridade ' + (t.prioridade || 'normal')} color={PRIO[t.prioridade] || '#f59e0b'} />
                      </div>
                      <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>{[cliNome(t.cliente_id), t.os_producao_id ? 'vem da OS' : null, t.origem === 'fluxo' ? 'criada pelo fluxo' : null].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
                      <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: '1px solid #e5e7eb' }}>
                        {Object.entries(STATUS_TAREFA).map(([k, x]) => (
                          <button key={k} onClick={() => st !== k && mudarStatus(t, k)} title={'Marcar como ' + x.label} style={{ padding: '6px 12px', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer', background: st === k ? x.cor : '#fff', color: st === k ? x.texto : '#9ca3af' }}>{x.label}</button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <BtnSecondary small onClick={() => abrirEdicao(t)}>Editar</BtnSecondary>
                        <BtnDanger small onClick={() => excluir(t)}>Excluir</BtnDanger>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
