import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { AGENDAS } from './CentralTarefas.jsx';
import PortaoFinanceira, { finLiberada, travarFinanceira } from './PortaoFinanceira.jsx';
import { Card, BtnPrimary, BtnSecondary, BtnDanger, Aviso, Drawer, Campo, ClienteRapido, erroDeSchema, NomeCliente } from './ui.jsx';
import { depsDe, respsDe, ehNota, euColaboradora, tarefaMinha, linhaAtribuicao, salvarComAtribuicao } from '../lib/atribuicao.js';

// Tarefas: ações feitas por colaboradoras e/ou departamentos, sozinhas ou em conjunto.
// As notas (lembretes pessoais) ficam na aba Notas. Quatro visões: post-it, lista, prioridade e setores.
// Cada login ligado a uma colaboradora (Cadastros) abre direto em "Minhas tarefas".

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const emDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };

// Cor pelo andamento: vermelho = a fazer, amarelo = fazendo, verde = feito. O atraso aparece escrito.
const CORES = {
  pendente: { fundo: '#fee2e2', borda: '#dc2626', texto: '#991b1b', rotulo: 'A fazer' },
  em_andamento: { fundo: '#fef9c3', borda: '#ca8a04', texto: '#854d0e', rotulo: 'Fazendo' },
  concluida: { fundo: '#dcfce7', borda: '#16a34a', texto: '#166534', rotulo: 'Feito' },
};
export const situacao = (t) => CORES[t.status] ? t.status : 'pendente';
const atrasada = (t) => t.status !== 'concluida' && !!t.prazo && t.prazo < emDias(0);
const feitaHoje = (t) => t.status === 'concluida' && !!t.concluida_em && iso(new Date(t.concluida_em)) === emDias(0);
const quando = (t) => {
  if (!t.prazo) return 'Sem data';
  const dia = t.prazo === emDias(0) ? 'Hoje' : t.prazo === emDias(1) ? 'Amanhã'
    : new Date(t.prazo + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return dia + (t.hora ? ' · ' + t.hora.slice(0, 5) : '');
};
const ordem = (a, b) => `${a.prazo || '9999'} ${a.hora || '99'}`.localeCompare(`${b.prazo || '9999'} ${b.hora || '99'}`);
const setoresDe = (t) => { const d = depsDe(t).filter(k => AGENDAS[k]); return d.length ? d : ['adm']; };
const privada = (t) => setoresDe(t).every(k => AGENDAS[k]?.privada);
const PRIORIDADES = [['alta', 'Prioridade alta'], ['normal', 'Prioridade normal'], ['baixa', 'Prioridade baixa']];
const prioDe = (t) => ['alta', 'baixa'].includes(t.prioridade) ? t.prioridade : 'normal';
const VISOES = [['postit', 'Post-it'], ['lista', 'Lista'], ['prioridade', 'Prioridade'], ['setores', 'Setores']];
const lerVisao = () => { try { const v = localStorage.getItem('mural_visao'); return VISOES.some(([k]) => k === v) ? v : 'postit'; } catch { return 'postit'; } };
const sel = { padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, fontFamily: 'inherit', background: '#fff' };

const chip = (ativo, cor = '#111') => ({ padding: '5px 11px', borderRadius: 16, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', border: `1px solid ${ativo ? cor : '#d1d5db'}`, background: ativo ? cor : '#fff', color: ativo ? '#fff' : '#374151', fontWeight: ativo ? 700 : 500 });
const alternar = (lista, v) => lista.includes(v) ? lista.filter(x => x !== v) : [...lista, v];

export default function Mural({ tarefas = [], colaboradores = [], clientes = [], onRecarregar, onNavegar, email = '' }) {
  const eu = euColaboradora(colaboradores, email);
  const [visao, setVisao] = useState(lerVisao);
  const [periodo, setPeriodo] = useState('abertas');
  const [setor, setSetor] = useState('');
  const [colab, setColab] = useState(eu ? '__minhas' : '');
  const [aviso, setAviso] = useState('');
  const [form, setForm] = useState(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [liberada, setLiberada] = useState(finLiberada());
  const [pedirSenha, setPedirSenha] = useState(false);
  const setores = Object.entries(AGENDAS).filter(([, a]) => !a.privada || liberada);
  // Só tarefas: as notas têm aba própria.
  const permitidas = tarefas.filter(t => !ehNota(t) && (liberada || !privada(t)));
  const nomes = [...new Set([...colaboradores.filter(c => c.ativo !== false).map(c => c.nome), ...permitidas.flatMap(respsDe)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const lista = permitidas
    .filter(t => periodo === 'feitas' ? t.status === 'concluida' : (t.status !== 'concluida' || feitaHoje(t)) && (periodo !== 'hoje' || feitaHoje(t) || (t.prazo && t.prazo <= emDias(0))))
    .filter(t => !setor || setoresDe(t).includes(setor))
    .filter(t => !colab || (colab === '__minhas' ? tarefaMinha(t, eu) : colab === '__sem' ? respsDe(t).length === 0 : respsDe(t).includes(colab)))
    .sort(ordem);

  const trocarVisao = (v) => { setVisao(v); try { localStorage.setItem('mural_visao', v); } catch { /* só não lembra a escolha */ } };
  const mudar = (k) => (v) => setForm(f => ({ ...f, [k]: v }));
  const nova = () => {
    setErro(''); setAviso('');
    const resp = colab && !colab.startsWith('__') ? [colab] : colab === '__minhas' && eu ? [eu.nome] : [];
    setForm({ id: null, titulo: '', descricao: '', data_fazer: '', prazo: emDias(0), hora: '', hora_fim: '', bloqueia_agenda: false, cliente_id: '', departamentos: [setor || (resp.length && eu?.departamento) || 'adm'], responsaveis: resp, prioridade: 'normal' });
  };
  const abrir = (t) => { setErro(''); setAviso(''); setForm({ id: t.id, titulo: t.titulo || '', descricao: t.descricao || '', data_fazer: t.data_fazer || '', prazo: t.prazo || '', hora: (t.hora || '').slice(0, 5), horaAntes: t.hora, hora_fim: (t.hora_fim || '').slice(0, 5), bloqueia_agenda: !!t.bloqueia_agenda, cliente_id: t.cliente_id || '', departamentos: setoresDe(t), responsaveis: respsDe(t), prioridade: prioDe(t) }); };

  async function executar(consulta) {
    setOcupado(true); setErro('');
    const { error, semListas } = await consulta;
    if (semListas) setAviso('Tarefa salva. Para guardar várias pessoas/departamentos na mesma tarefa, falta aplicar a migração 20261211180000 no Supabase; por enquanto ficou só o primeiro de cada.');
    if (error) { setErro(erroDeSchema(error) ? 'Falta aplicar a atualização do banco (campo de hora). ' + error.message : 'Não consegui salvar: ' + error.message); setOcupado(false); return false; }
    await onRecarregar(); setOcupado(false); return true;
  }
  async function salvar() {
    if (!form.titulo.trim()) { setErro('Escreva o tema.'); return; }
    if (form.hora && !form.prazo) { setErro('Escolha a data para usar a hora.'); return; }
    if (form.data_fazer && form.prazo && form.prazo < form.data_fazer) { setErro('O prazo não pode ser antes da data de começar.'); return; }
    if (!form.departamentos.length && !form.responsaveis.length) { setErro('Escolha ao menos um departamento ou uma pessoa.'); return; }
    if (form.bloqueia_agenda && !form.hora) { setErro('Para bloquear a agenda, informe a hora de início.'); return; }
    const linha = { data_fazer: form.data_fazer || null, titulo: form.titulo.trim(), descricao: form.descricao.trim() || null, prazo: form.prazo || null, prioridade: form.prioridade,
      cliente_id: form.cliente_id || null, hora_fim: form.hora ? (form.hora_fim || null) : null, bloqueia_agenda: !!form.bloqueia_agenda && !!form.hora,
      ...linhaAtribuicao(form.departamentos.length ? form.departamentos : [colaboradores.find(c => c.nome === form.responsaveis[0])?.departamento || 'adm'], form.responsaveis) };
    if (form.hora || form.horaAntes) linha.hora = form.hora || null;
    const ok = await executar(salvarComAtribuicao(l => form.id ? supabase.from('tarefas').update(l).eq('id', form.id) : supabase.from('tarefas').insert({ ...l, status: 'pendente', origem: 'mural', tipo: 'tarefa', autor: email || null }), linha));
    if (ok) setForm(null);
  }
  const status = (t, st) => executar(supabase.from('tarefas').update({ status: st, concluida_em: st === 'concluida' ? new Date().toISOString() : null }).eq('id', t.id));
  async function excluir() {
    if (!window.confirm('Excluir esta nota/tarefa?')) return;
    if (await executar(supabase.from('tarefas').delete().eq('id', form.id))) setForm(null);
  }

  const origemSemCli = (t) => [t.os_producao_id ? 'vem da OS' : null, t.origem === 'fluxo' ? 'criada pelo fluxo' : null,
    t.data_fazer ? 'começar em ' + new Date(t.data_fazer + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : null].filter(Boolean).join(' · ');
  const temCli = (t) => !!clientes.find(c => c.id === t.cliente_id);
  // nome da cliente clicável (abre o cadastro) + o resto da origem
  const origem = (t) => (temCli(t) || origemSemCli(t)) ? <>{temCli(t) && <NomeCliente id={t.cliente_id} />}{temCli(t) && origemSemCli(t) ? ' · ' : ''}{origemSemCli(t)}</> : null;
  const botoes = (t) => (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
      {Object.entries(CORES).map(([k, c]) => {
        const ativo = situacao(t) === k;
        return <button key={k} type="button" aria-pressed={ativo} disabled={ocupado} onClick={() => !ativo && status(t, k)} style={{ padding: '5px 9px', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: `1px solid ${c.borda}`, background: ativo ? c.borda : '#fff', color: ativo ? '#fff' : c.texto }}>{c.rotulo}</button>;
      })}
    </div>
  );
  const quem = (t) => [setoresDe(t).map(k => AGENDAS[k]?.curto || AGENDAS[k]?.label).join(' + '), respsDe(t).join(', ')].filter(Boolean).join(' · ');
  const titulo = (t) => <button type="button" onClick={e => { e.stopPropagation(); abrir(t); }} style={{ border: 'none', background: 'none', padding: 0, textAlign: 'left', fontWeight: 700, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer', color: '#111', overflowWrap: 'anywhere', textDecoration: t.status === 'concluida' ? 'line-through' : 'none' }}>{t.titulo}</button>;

  const postit = (t) => {
    const c = CORES[situacao(t)];
    return (
      <div key={t.id} data-nota={t.titulo} data-situacao={situacao(t)} onClick={() => abrir(t)} style={{ background: c.fundo, borderTop: `5px solid ${c.borda}`, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, minHeight: 150, cursor: 'pointer', boxShadow: '0 2px 6px rgba(0,0,0,.10)' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: c.texto }}>{atrasada(t) ? 'Atrasada · ' : ''}{quando(t)}{prioDe(t) === 'alta' ? ' · Alta' : ''}</div>
        {titulo(t)}
        {t.descricao && <div style={{ fontSize: 13, color: '#374151', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{t.descricao}</div>}
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 12, color: '#4b5563' }}>{quem(t)}</div>
        {origem(t) && <div style={{ fontSize: 12, color: '#6b7280' }}>{origem(t)}</div>}
        {botoes(t)}
      </div>
    );
  };
  const linha = (t) => {
    const c = CORES[situacao(t)];
    return (
      <Card key={t.id} onClick={() => abrir(t)} style={{ padding: '10px 12px', borderLeft: `6px solid ${c.borda}`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', cursor: 'pointer' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          {titulo(t)}
          <div style={{ fontSize: 12, color: '#6b7280' }}>{[quem(t), origemSemCli(t), t.descricao?.split('\n')[0]].filter(Boolean).join(' — ')}{temCli(t) && <> — <NomeCliente id={t.cliente_id} /></>}</div>
        </div>
        <div style={{ fontSize: 12, fontWeight: 700, color: c.texto }}>{atrasada(t) ? 'Atrasada · ' : ''}{quando(t)}</div>
        {botoes(t)}
      </Card>
    );
  };
  const grade = (itens) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>{itens.map(postit)}</div>;
  const colunas = (grupos) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14, alignItems: 'start' }}>
      {grupos.map(([chave, nome, cor, itens]) => (
        <section key={chave} aria-label={nome} style={{ background: '#f9fafb', borderRadius: 10, padding: 10 }}>
          <h3 style={{ fontSize: 14, fontWeight: 800, marginBottom: 10, color: cor }}>{nome} ({itens.length})</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{itens.map(postit)}</div>
        </section>
      ))}
    </div>
  );
  const blocosLista = () => {
    const h = emDias(0);
    const abertas = lista.filter(t => t.status !== 'concluida');
    const blocos = periodo === 'feitas' ? [['Concluídas', lista]] : [
      ['Atrasadas', abertas.filter(t => t.prazo && t.prazo < h)], ['Hoje', abertas.filter(t => t.prazo === h)],
      ['Próximas', abertas.filter(t => t.prazo && t.prazo > h)], ['Sem data', abertas.filter(t => !t.prazo)],
      ['Feitas hoje', lista.filter(t => t.status === 'concluida')]];
    return blocos.filter(([, itens]) => itens.length).map(([nome, itens]) => (
      <section key={nome} aria-label={nome} style={{ marginBottom: 18 }}>
        <h3 style={{ fontSize: 14, fontWeight: 800, marginBottom: 8 }}>{nome} ({itens.length})</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{itens.map(linha)}</div>
      </section>
    ));
  };
  const aba = (ativo) => ({ padding: '7px 16px', borderRadius: 20, border: 'none', fontSize: 13, fontWeight: 700, cursor: 'pointer', background: ativo ? '#111' : '#f3f4f6', color: ativo ? '#fff' : '#374151' });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Tarefas</h1>
        <BtnPrimary onClick={nova}>+ Nova tarefa</BtnPrimary>
      </div>
      <p style={{ color: '#6b7280', margin: '4px 0 14px', fontSize: 13 }}>Ações para uma ou várias pessoas e departamentos. Vermelho = a fazer · Amarelo = fazendo · Verde = feito.{eu ? ` Você entrou como ${eu.nome}.` : ''}</p>
      {!eu && email && <Aviso tipo="info">Este login ainda não está ligado a uma colaboradora. Em Ajustes &gt; Usuários e departamentos, preencha o e-mail de acesso de cada pessoa para ela ver "Minhas tarefas".</Aviso>}
      {aviso && !form && <Aviso tipo="ok">{aviso}</Aviso>}
      {erro && !form && <Aviso tipo="erro">{erro}</Aviso>}
      <div role="group" aria-label="Visão" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {VISOES.map(([k, l]) => <button key={k} type="button" aria-pressed={visao === k} onClick={() => trocarVisao(k)} style={aba(visao === k)}>{l}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <select aria-label="Mostrar" value={periodo} onChange={e => setPeriodo(e.target.value)} style={sel}><option value="abertas">Em aberto e feitas hoje</option><option value="hoje">Hoje e atrasadas</option><option value="feitas">Concluídas</option></select>
        <select aria-label="Filtrar por setor" value={setor} onChange={e => setSetor(e.target.value)} style={sel}><option value="">Todos os setores</option>{setores.map(([k, a]) => <option key={k} value={k}>{a.label}</option>)}</select>
        <select aria-label="Filtrar por colaborador" value={colab} onChange={e => setColab(e.target.value)} style={sel}><option value="">Todas as pessoas</option>{eu && <option value="__minhas">Minhas tarefas</option>}{nomes.map(n => <option key={n} value={n}>{n}</option>)}<option value="__sem">Sem colaborador</option></select>
        <span style={{ flex: 1 }} />
        {onNavegar && <BtnSecondary small onClick={() => onNavegar('cadastros')}>Gerenciar setores</BtnSecondary>}
        {liberada
          ? <BtnSecondary small onClick={() => { travarFinanceira(); setLiberada(false); setSetor(''); }}>Travar Financeira</BtnSecondary>
          : <BtnSecondary small onClick={() => setPedirSenha(v => !v)}>Abrir Financeira</BtnSecondary>}
      </div>

      {pedirSenha && !liberada && <PortaoFinanceira onLiberar={async () => { setLiberada(true); setPedirSenha(false); await onRecarregar(); }} />}

      {lista.length === 0 ? <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nada por aqui com esses filtros.</Card>
        : visao === 'postit' ? grade(lista)
        : visao === 'lista' ? blocosLista()
        : visao === 'prioridade' ? colunas(PRIORIDADES.map(([k, l]) => [k, l, '#374151', lista.filter(t => prioDe(t) === k)]))
        : colunas(setores.map(([k, a]) => [k, a.label, a.cor, lista.filter(t => setoresDe(t).includes(k))]).filter(g => g[3].length))}

      <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar tarefa' : 'Nova tarefa'}>
        {form && <div>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Campo label="O que fazer *" value={form.titulo} onChange={mudar('titulo')} />
          <Campo label="Descrição / obs" type="textarea" rows={5} value={form.descricao} onChange={mudar('descricao')} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Campo label="Data / prazo" type="date" value={form.prazo} onChange={mudar('prazo')} />
            <Campo label="Hora (opcional)" type="time" value={form.hora} onChange={mudar('hora')} />
          </div>
          {form.hora && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, alignItems: 'center' }}>
            <Campo label="Até (opcional)" type="time" value={form.hora_fim} onChange={mudar('hora_fim')} />
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={form.bloqueia_agenda} onChange={e => mudar('bloqueia_agenda')(e.target.checked)} /> Bloquear esse horário na Agenda</label>
          </div>}
          <Campo label="Começar em (opcional)" type="date" value={form.data_fazer} onChange={mudar('data_fazer')} />
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Departamentos (um ou vários)</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{setores.map(([k, a]) => <button key={k} type="button" aria-pressed={form.departamentos.includes(k)} onClick={() => mudar('departamentos')(alternar(form.departamentos, k))} style={chip(form.departamentos.includes(k), a.cor)}>{a.curto || a.label}</button>)}</div>
          </div>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Quem vai fazer (uma ou várias pessoas)</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{nomes.map(n => <button key={n} type="button" aria-pressed={form.responsaveis.includes(n)} onClick={() => mudar('responsaveis')(alternar(form.responsaveis, n))} style={chip(form.responsaveis.includes(n))}>{n}</button>)}</div>
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 6 }}>{nomes.length ? 'Sem pessoa marcada, a tarefa fica para todo o departamento. Cada pessoa vê as dela em "Minhas tarefas".' : 'Nenhuma colaboradora cadastrada. Cadastre em Ajustes > Usuários e departamentos.'}</div>
          </div>
          <ClienteRapido label="Cliente (opcional)" clientes={clientes} value={form.cliente_id} onChange={mudar('cliente_id')} onRecarregar={onRecarregar} origem="agenda" />
          <Campo label="Prioridade" value={form.prioridade} onChange={mudar('prioridade')} options={[{ value: 'alta', label: 'Alta' }, { value: 'normal', label: 'Normal' }, { value: 'baixa', label: 'Baixa' }]} />
          <div style={{ display: 'flex', gap: 10 }}>
            <BtnPrimary onClick={salvar} disabled={ocupado}>{ocupado ? 'Salvando...' : 'Salvar'}</BtnPrimary>
            <BtnSecondary onClick={() => setForm(null)}>Fechar</BtnSecondary>
            {form.id && <BtnDanger onClick={excluir}>Excluir</BtnDanger>}
          </div>
        </div>}
      </Drawer>
    </div>
  );
}
