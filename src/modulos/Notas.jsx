import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';
import { ehNota, notaMinha } from '../lib/atribuicao.js';

// Notas = lembretes pessoais com data (aba Agenda > Notas). Ficam na tabela de tarefas com tipo "nota"
// e autor = login de quem anotou: cada login vê só as suas (as antigas sem autor aparecem para todas).

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dataBR = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Sem data';
const textoDe = (n) => [n.titulo, n.descricao].filter(Boolean).join('\n');
// primeira linha vira o título (aparece na Agenda); o restante fica nos detalhes
const partes = (texto) => { const [a, ...r] = texto.trim().split('\n'); return a.length <= 120 ? { titulo: a, descricao: r.join('\n').trim() || null } : { titulo: a.slice(0, 120), descricao: [a.slice(120), ...r].join('\n').trim() }; };
const campo = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box' };

export default function Notas({ tarefas = [], onRecarregar, resumo = false, onVerTodas, email = '' }) {
  const [texto, setTexto] = useState('');
  const [data, setData] = useState(hojeISO());
  const [edit, setEdit] = useState(null); // { id, texto, data }
  const [verFeitas, setVerFeitas] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const hoje = hojeISO();
  const notas = tarefas.filter(t => ehNota(t) && notaMinha(t, email));
  const abertas = notas.filter(n => n.status !== 'concluida').sort((a, b) => (a.prazo || '9999').localeCompare(b.prazo || '9999'));
  const feitas = notas.filter(n => n.status === 'concluida').sort((a, b) => String(b.concluida_em).localeCompare(String(a.concluida_em)));
  // no Painel: atrasadas, de hoje e dos próximos 7 dias
  const limite = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const lista = resumo ? abertas.filter(n => (n.prazo || '') <= limite) : verFeitas ? feitas : abertas;

  async function executar(consulta) {
    setOcupado(true); setErro('');
    const { error } = await consulta;
    if (error) { setErro('Não consegui salvar: ' + error.message); setOcupado(false); return false; }
    await onRecarregar(); setOcupado(false); return true;
  }
  async function adicionar() {
    if (!texto.trim()) { setErro('Escreva a nota.'); return; }
    if (!data) { setErro('Escolha a data do lembrete.'); return; }
    if (await executar(supabase.from('tarefas').insert({ ...partes(texto), prazo: data, departamento: 'adm', prioridade: 'normal', status: 'pendente', origem: 'nota', tipo: 'nota', autor: email || null }))) { setTexto(''); setData(hojeISO()); }
  }
  async function salvarEdicao() {
    if (!edit.texto.trim() || !edit.data) { setErro('A nota precisa de texto e data.'); return; }
    if (await executar(supabase.from('tarefas').update({ ...partes(edit.texto), prazo: edit.data }).eq('id', edit.id))) setEdit(null);
  }
  const alternar = (n) => executar(supabase.from('tarefas').update(n.status === 'concluida' ? { status: 'pendente', concluida_em: null } : { status: 'concluida', concluida_em: new Date().toISOString() }).eq('id', n.id));
  const excluir = (n) => { if (window.confirm('Excluir esta nota?')) executar(supabase.from('tarefas').delete().eq('id', n.id)); };

  const cartao = (
    <Card style={{ padding: 16, marginBottom: 20, borderTop: '4px solid #c4a45a' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {resumo ? <h3 style={{ fontSize: 16, fontWeight: 800 }}>Notas e lembretes</h3> : <div style={{ display: 'flex', gap: 8 }}>
          <BtnSecondary small onClick={() => setVerFeitas(false)}>{!verFeitas ? '● ' : ''}Abertas ({abertas.length})</BtnSecondary>
          <BtnSecondary small onClick={() => setVerFeitas(true)}>{verFeitas ? '● ' : ''}Concluídas ({feitas.length})</BtnSecondary>
        </div>}
        {resumo && onVerTodas && <BtnSecondary small onClick={onVerTodas}>Ver todas ({abertas.length})</BtnSecondary>}
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start', marginBottom: 12 }}>
        <textarea aria-label="Nova nota" value={texto} onChange={e => setTexto(e.target.value)} rows={resumo ? 1 : 3} placeholder="Anote um lembrete..." style={{ ...campo, flex: '1 1 260px', resize: 'vertical' }} />
        <input aria-label="Data do lembrete" type="date" value={data} onChange={e => setData(e.target.value)} style={campo} />
        <BtnPrimary disabled={ocupado} onClick={adicionar}>Anotar</BtnPrimary>
      </div>
      {lista.map(n => {
        const feita = n.status === 'concluida';
        const atrasada = !feita && n.prazo && n.prazo < hoje;
        const eHoje = !feita && n.prazo === hoje;
        if (edit?.id === n.id) return (
          <div key={n.id} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start', padding: '8px 0', borderTop: '1px solid #f3f4f6' }}>
            <textarea aria-label="Editar nota" value={edit.texto} onChange={e => setEdit(p => ({ ...p, texto: e.target.value }))} rows={3} style={{ ...campo, flex: '1 1 260px' }} />
            <input aria-label="Nova data" type="date" value={edit.data} onChange={e => setEdit(p => ({ ...p, data: e.target.value }))} style={campo} />
            <BtnPrimary small disabled={ocupado} onClick={salvarEdicao}>Salvar</BtnPrimary><BtnSecondary small onClick={() => setEdit(null)}>Cancelar</BtnSecondary>
          </div>
        );
        return (
          <div key={n.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '9px 8px', borderTop: '1px solid #f3f4f6', background: atrasada ? '#fef2f2' : eHoje ? '#fffbeb' : 'transparent' }}>
            <input type="checkbox" aria-label={'Concluir: ' + n.titulo} checked={feita} disabled={ocupado} onChange={() => alternar(n)} style={{ marginTop: 3, cursor: 'pointer' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: atrasada ? '#b91c1c' : eHoje ? '#b45309' : '#6b7280' }}>{atrasada ? 'Atrasada · ' : eHoje ? 'Hoje · ' : ''}{dataBR(n.prazo)}</div>
              <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textDecoration: feita ? 'line-through' : 'none', color: feita ? '#9ca3af' : '#111' }}>{textoDe(n)}</div>
            </div>
            <button type="button" title="Editar" aria-label="Editar" onClick={() => setEdit({ id: n.id, texto: textoDe(n), data: n.prazo || hojeISO() })} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#9a7a2c', textDecoration: 'underline', fontSize: 12 }}>editar</button>
            <button type="button" title="Excluir" aria-label="Excluir" onClick={() => excluir(n)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#dc2626' }}>✕</button>
          </div>
        );
      })}
      {lista.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>{resumo ? 'Nenhum lembrete para os próximos 7 dias.' : verFeitas ? 'Nenhuma nota concluída.' : 'Nenhuma nota aberta.'}</div>}
    </Card>
  );
  if (resumo) return cartao;
  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700 }}>Notas</h1>
      <p style={{ color: '#6b7280', margin: '4px 0 14px', fontSize: 13 }}>Lembretes seus, com data. Só você vê as suas notas. Para pedir algo a alguém, use Tarefas; para marcar horário com cliente, use Agenda.</p>
      {cartao}
    </div>
  );
}
