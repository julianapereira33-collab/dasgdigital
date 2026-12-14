import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { DEPARTAMENTOS, depDoEvento, tipoEvento } from './AgendaTarefas.jsx';
import { finLiberada } from './PortaoFinanceira.jsx';
import { Card, BtnSecondary, Aviso, NomeCliente } from './ui.jsx';
import { depsDe, respsDe, ehNota, notaMinha, euColaboradora, tarefaMinha } from '../lib/atribuicao.js';

// Agenda > Painel dos departamentos: o que cada departamento tem no dia (eventos com cliente e tarefas),
// mais o que foi dado a quem está logada e as notas dela. Só leitura, com "Feito" rápido nas tarefas.

const iso = (d) => d.toLocaleDateString('sv-SE');
const hora = (s) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const st = {
  item: { display: 'flex', gap: 8, alignItems: 'flex-start', padding: '7px 0', borderTop: '1px solid #f3f4f6', fontSize: 13 },
  sub: { fontSize: 12, color: '#6b7280' },
  rotulo: { fontSize: 11, fontWeight: 800, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: 0.4, margin: '10px 0 2px' },
  vazio: { fontSize: 12, color: '#9ca3af', padding: '4px 0' },
};

export default function AgendaPainel({ agenda = [], tarefas = [], clientes = [], colaboradores = [], email = '', onNavegar, onRecarregar }) {
  const [dia, setDia] = useState(() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const eu = euColaboradora(colaboradores, email);
  const liberada = finLiberada();
  const d = iso(dia), hoje = iso(new Date()), ehHoje = d === hoje;
  const nomeCli = (id) => clientes.find(c => c.id === id)?.nome;
  const mover = (n) => setDia(x => { const y = new Date(x); y.setDate(y.getDate() + n); return y; });

  const eventosDia = agenda.filter(a => a.data_hora && iso(new Date(a.data_hora)) === d && a.status !== 'cancelado').sort((a, b) => new Date(a.data_hora) - new Date(b.data_hora));
  // Tarefas do dia: prazo no dia (ou começando nele); vendo hoje, entram também as atrasadas.
  const tarefasDia = tarefas.filter(t => !ehNota(t) && t.status !== 'concluida' && (t.prazo === d || t.data_fazer === d || (ehHoje && t.prazo && t.prazo < hoje)))
    .sort((a, b) => `${a.prazo || '9999'} ${a.hora || '99'}`.localeCompare(`${b.prazo || '9999'} ${b.hora || '99'}`));
  const notasDia = tarefas.filter(t => ehNota(t) && notaMinha(t, email) && t.status !== 'concluida' && (t.prazo === d || (ehHoje && t.prazo && t.prazo < hoje)));
  const minhas = eu ? tarefasDia.filter(t => tarefaMinha(t, eu)) : [];
  const deps = Object.entries(DEPARTAMENTOS);

  async function feito(t) {
    setOcupado(t.id); setErro('');
    const { error } = await supabase.from('tarefas').update({ status: 'concluida', concluida_em: new Date().toISOString() }).eq('id', t.id);
    if (error) setErro('Não consegui marcar como feita: ' + error.message); else await onRecarregar?.();
    setOcupado(null);
  }

  const linhaTarefa = (t) => {
    const atrasada = t.prazo && t.prazo < hoje;
    return (
      <div key={t.id} style={st.item}>
        <input type="checkbox" aria-label={'Marcar feita: ' + t.titulo} disabled={ocupado === t.id} onChange={() => feito(t)} style={{ marginTop: 2, cursor: 'pointer' }} />
        <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => onNavegar?.('notas')}>
          <div style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{t.titulo}</div>
          <div style={{ ...st.sub, color: atrasada ? '#dc2626' : st.sub.color }}>
            {[atrasada ? 'Atrasada · ' + new Date(t.prazo + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : null, t.hora ? t.hora.slice(0, 5) : null, respsDe(t).join(', ') || 'Todo o departamento', nomeCli(t.cliente_id)].filter(Boolean).join(' · ')}
          </div>
        </div>
      </div>
    );
  };
  const linhaEvento = (a) => {
    const t = tipoEvento(a.tipo);
    return (
      <div key={a.id} style={{ ...st.item, cursor: 'pointer' }} onClick={() => onNavegar?.('agenda')}>
        <div style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: t.cor }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{hora(a.data_hora)} · {nomeCli(a.cliente_id) ? <NomeCliente id={a.cliente_id} /> : (a.titulo || t.label)}</div>
          <div style={st.sub}>{t.label}{a.local ? ' · ' + a.local : ''}{a.status === 'confirmado' ? ' · confirmado' : a.status === 'aguardando_confirmacao' ? ' · aguardando confirmação' : ''}</div>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Painel dos departamentos</h1>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <BtnSecondary small onClick={() => mover(-1)}>‹</BtnSecondary>
          <BtnSecondary small onClick={() => { const x = new Date(); x.setHours(12, 0, 0, 0); setDia(x); }}>Hoje</BtnSecondary>
          <BtnSecondary small onClick={() => mover(1)}>›</BtnSecondary>
          <span style={{ fontWeight: 700, textTransform: 'capitalize', minWidth: 200, textAlign: 'right' }}>{dia.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}</span>
        </div>
      </div>
      <p style={{ color: '#6b7280', margin: '0 0 16px', fontSize: 13 }}>Eventos com cliente e tarefas de cada departamento no dia{ehHoje ? ' (com as atrasadas)' : ''}. Clique para abrir na Agenda ou em Tarefas.</p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, marginBottom: 20 }}>
        <Card style={{ borderTop: '4px solid #111', padding: 14 }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>{eu ? `Para você, ${eu.nome.split(' ')[0]}` : 'Para você'}</div>
          {eu ? <>
            <div style={st.rotulo}>Tarefas ({minhas.length})</div>
            {minhas.length ? minhas.map(linhaTarefa) : <div style={st.vazio}>Nada para você neste dia.</div>}
          </> : <div style={st.vazio}>Este login ainda não está ligado a uma colaboradora (Ajustes &gt; Usuários e departamentos &gt; e-mail de acesso).</div>}
        </Card>
        <Card style={{ borderTop: '4px solid #facc15', padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Suas notas ({notasDia.length})</div>
            <BtnSecondary small onClick={() => onNavegar?.('lembretes')}>Abrir Notas</BtnSecondary>
          </div>
          {notasDia.length ? notasDia.map(n => (
            <div key={n.id} style={st.item}><div style={{ flex: 1, overflowWrap: 'anywhere' }}>{n.titulo}{n.prazo < hoje && <span style={{ ...st.sub, color: '#dc2626' }}> · atrasada</span>}</div></div>
          )) : <div style={st.vazio}>Nenhuma nota para este dia.</div>}
        </Card>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, alignItems: 'start' }}>
        {deps.map(([k, dep]) => {
          if (k === 'financeira' && !liberada) return (
            <Card key={k} style={{ borderTop: `4px solid ${dep.cor}`, padding: 14 }}>
              <div style={{ fontWeight: 800, color: dep.cor }}>{dep.curto || dep.label}</div>
              <div style={st.vazio}>Fechada com senha. Abra a Financeira na Agenda para ver.</div>
            </Card>
          );
          const ev = eventosDia.filter(a => depDoEvento(a) === k);
          const tf = tarefasDia.filter(t => depsDe(t).includes(k));
          return (
            <Card key={k} style={{ borderTop: `4px solid ${dep.cor}`, padding: 14 }}>
              <div style={{ fontWeight: 800, color: dep.cor }}>{dep.curto || dep.label} <span style={{ color: '#9ca3af', fontWeight: 500, fontSize: 12 }}>· {ev.length} evento{ev.length === 1 ? '' : 's'} · {tf.length} tarefa{tf.length === 1 ? '' : 's'}</span></div>
              <div style={st.rotulo}>Eventos</div>
              {ev.length ? ev.map(linhaEvento) : <div style={st.vazio}>Sem eventos.</div>}
              <div style={st.rotulo}>Tarefas</div>
              {tf.length ? tf.map(linhaTarefa) : <div style={st.vazio}>Sem tarefas.</div>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
