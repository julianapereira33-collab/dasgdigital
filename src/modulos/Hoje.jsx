import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { calcularAlertas } from './FluxoPainel.jsx';
import { finLiberada } from './PortaoFinanceira.jsx';
import { Card } from './ui.jsx';

// Tela Hoje: o que precisa da Juliana agora, a agenda do dia e o dinheiro do dia. Só texto, sem ícones.
const hojeISO = () => new Date().toLocaleDateString('sv-SE');
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const soDigitos = (s) => String(s || '').replace(/\D/g, '');
const CANAL = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };

const st = {
  titulo: { fontSize: 15, fontWeight: 700, margin: '0 0 10px' },
  linha: { display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #f3f4f6', padding: '9px 0', fontSize: 14, color: '#111', cursor: 'pointer' },
  sub: { color: '#6b7280', fontSize: 13 },
  link: { background: 'none', border: 'none', padding: 0, color: '#9a7a2c', textDecoration: 'underline', fontSize: 13, cursor: 'pointer', marginTop: 10 },
  vazio: { color: '#9ca3af', fontSize: 14, padding: '8px 0' },
  atalho: { background: '#111', color: '#c4a45a', border: 'none', borderRadius: 18, padding: '7px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
};

export default function Hoje({ email = '', conversas = [], agenda = [], tarefas = [], os = [], clientes = [], quizEnvios = [], onNavegar, onAbrirOS, onAbrirAtendimento, onRapido }) {
  const [busca, setBusca] = useState('');
  const [esteira, setEsteira] = useState({ ats: [], etapas: [], orcEnviados: 0 });
  const [dinheiro, setDinheiro] = useState(null);
  const liberado = finLiberada();
  const hoje = hojeISO();
  const nomeCliente = (id) => clientes.find(c => c.id === id)?.nome || '';

  useEffect(() => {
    if (!liberado) return;
    let vivo = true;
    (async () => {
      const [rec, cakto] = await Promise.all([
        supabase.from('financeiro_receber').select('valor,valor_pago,data_vencimento,status').neq('status', 'pago').lte('data_vencimento', hoje),
        supabase.from('pagamentos_cakto').select('valor,status,created_at').gte('created_at', hoje + 'T00:00:00'),
      ]);
      if (!vivo) return;
      const abertas = rec.data || [];
      const saldo = (r) => Number(r.valor || 0) - Number(r.valor_pago || 0);
      setDinheiro({
        venceHoje: abertas.filter(r => r.data_vencimento === hoje).reduce((t, r) => t + saldo(r), 0),
        vencido: abertas.filter(r => r.data_vencimento < hoje).reduce((t, r) => t + saldo(r), 0),
        qtdVencido: abertas.filter(r => r.data_vencimento < hoje).length,
        caktoHoje: (cakto.data || []).filter(p => /aprov|pago|paid|purchase/i.test(p.status || '')).length,
        erro: rec.error || cakto.error ? 'Não consegui ler parte do financeiro.' : '',
      });
    })();
    return () => { vivo = false; };
  }, [liberado, hoje]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [a, e, o] = await Promise.all([
        supabase.from('atendimentos').select('id,numero,cliente_id,titulo,item_nome,prioridade,departamento').eq('status', 'aberto'),
        supabase.from('atendimento_etapas').select('id,atendimento_id,nome,status,prazo,ordem').in('status', ['pendente', 'andamento']),
        supabase.from('orcamentos').select('id', { count: 'exact', head: true }).eq('status', 'enviado'),
      ]);
      if (vivo) setEsteira({ ats: a.data || [], etapas: e.data || [], orcEnviados: o.count || 0 });
    })();
    return () => { vivo = false; };
  }, [agenda, tarefas]);

  const atrasos = useMemo(() => {
    const t = tarefas.filter(x => x.status !== 'concluida' && x.departamento !== 'financeira' && x.prazo && x.prazo < hoje)
      .map(x => ({ chave: 't' + x.id, texto: x.titulo, sub: `Tarefa · prazo ${new Date(x.prazo + 'T12:00:00').toLocaleDateString('pt-BR')}`, ir: () => onNavegar('notas') }));
    const e = esteira.etapas.filter(x => x.prazo && x.prazo < hoje).map(x => {
      const at = esteira.ats.find(a => a.id === x.atendimento_id);
      return at && { chave: 'e' + x.id, texto: `${nomeCliente(at.cliente_id) || at.titulo || at.numero}: ${x.nome}`, sub: `Etapa atrasada · ${at.numero}`, ir: () => onAbrirAtendimento?.(at.id) };
    }).filter(Boolean);
    const ag = agenda.filter(a => a.data_hora && new Date(a.data_hora).toLocaleDateString('sv-SE') < hoje && ['agendado', 'aguardando_confirmacao'].includes(a.status))
      .slice(-10).map(a => ({ chave: 'a' + a.id, texto: `${a.titulo || a.tipo || 'Compromisso'} (sem baixa)`, sub: `Agenda · ${new Date(a.data_hora).toLocaleDateString('pt-BR')}`, ir: () => onNavegar('agenda') }));
    return [...e, ...t, ...ag];
  }, [tarefas, esteira, agenda, hoje, clientes]); // eslint-disable-line react-hooks/exhaustive-deps

  const prioridades = useMemo(() => {
    const t = tarefas.filter(x => x.status !== 'concluida' && x.departamento !== 'financeira' && x.prioridade === 'alta')
      .map(x => ({ chave: 'pt' + x.id, texto: x.titulo, sub: `Tarefa${x.prazo ? ' · ' + new Date(x.prazo + 'T12:00:00').toLocaleDateString('pt-BR') : ''}`, ir: () => onNavegar('notas') }));
    const a = esteira.ats.filter(x => x.prioridade === 'alta').map(x => {
      const atual = esteira.etapas.filter(e => e.atendimento_id === x.id).sort((p, q) => (p.status === 'andamento' ? -1 : 0) - (q.status === 'andamento' ? -1 : 0) || p.ordem - q.ordem)[0];
      return { chave: 'pa' + x.id, texto: `${nomeCliente(x.cliente_id) || x.titulo || x.numero}${atual ? ': ' + atual.nome : ''}`, sub: `Atendimento ${x.numero}`, ir: () => onAbrirAtendimento?.(x.id) };
    });
    return [...a, ...t];
  }, [tarefas, esteira, clientes]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendencias = useMemo(() => {
    const itens = [];
    const semResposta = conversas.filter(c => c.nao_lidas > 0 && c.ultima_dir === 'in');
    semResposta.slice(0, 5).forEach(c => itens.push({ chave: 'c' + c.id, texto: `${c.nome}: mensagem sem resposta`, sub: `${CANAL[c.canal] || 'WhatsApp'} · ${c.tempo || ''}`, ir: () => onNavegar('central') }));
    if (semResposta.length > 5) itens.push({ chave: 'cmais', texto: `Mais ${semResposta.length - 5} conversas sem resposta`, ir: () => onNavegar('central') });
    os.filter(o => o.status_idx < TOTAL_ETAPAS).forEach(o => {
      const alertas = calcularAlertas({ o, provas: [], agenda: agenda.filter(a => a.ordem_servico_id === o.id), fin: [], materiais: [], quiz: null, tarefas: tarefas.filter(t => t.ordem_servico_id === o.id) }).alertas;
      alertas.filter(a => a.nivel === 'alto' && a.tipo !== 'receber').forEach(a => itens.push({ chave: o.id + a.texto, texto: `${nomeCliente(o.cliente_id) || o.numero || 'OS'}: ${a.texto}`, sub: `Ordem de serviço ${o.numero || ''}`, ir: () => onAbrirOS(o.id) }));
    });
    quizEnvios.filter(q => q.status === 'respondido' && Date.now() - new Date(q.respondido_em).getTime() < 3 * 86400000)
      .forEach(q => itens.push({ chave: 'q' + q.id, texto: `Questionário respondido: ${nomeCliente(q.cliente_id) || 'cliente'}`, sub: 'Ver na Consultoria', ir: () => onNavegar('consultoria') }));
    return itens;
  }, [conversas, os, agenda, tarefas, quizEnvios, clientes, hoje]);

  const doDia = useMemo(() => agenda
    .filter(a => a.data_hora && new Date(a.data_hora).toLocaleDateString('sv-SE') === hoje && a.status !== 'cancelado')
    .sort((a, b) => new Date(a.data_hora) - new Date(b.data_hora)), [agenda, hoje]);
  const minha = (t) => t.tipo !== 'nota' || !t.autor || !email || t.autor === email;
  const doHoje = tarefas.filter(t => t.status !== 'concluida' && t.departamento !== 'financeira' && t.prazo === hoje && minha(t));
  const notasHoje = doHoje.filter(t => t.tipo === 'nota');
  const bloqueiosHoje = doHoje.filter(t => t.tipo !== 'nota' && t.bloqueia_agenda && t.hora);
  const tarefasHoje = doHoje.filter(t => t.tipo !== 'nota' && !(t.bloqueia_agenda && t.hora));

  const resultados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (q.length < 2) return [];
    const dig = soDigitos(q);
    const cli = clientes.filter(c => (c.nome || '').toLowerCase().includes(q) || (dig.length >= 4 && soDigitos(c.telefone).includes(dig)) || (c.instagram || '').toLowerCase().includes(q.replace(/^@/, '')))
      .slice(0, 6).map(c => ({ chave: 'cl' + c.id, texto: c.nome, sub: `Cliente · ${c.telefone || 'sem telefone'}`, ir: () => onNavegar('clientes') }));
    const ords = os.filter(o => (o.numero || '').toLowerCase().includes(q) || nomeCliente(o.cliente_id).toLowerCase().includes(q))
      .slice(0, 6).map(o => ({ chave: 'os' + o.id, texto: `${o.numero || 'OS'} · ${nomeCliente(o.cliente_id)}`, sub: 'Ordem de serviço', ir: () => onAbrirOS(o.id) }));
    return [...cli, ...ords];
  }, [busca, clientes, os]);

  const Linha = ({ item }) => (
    <button type="button" style={st.linha} onClick={item.ir}>{item.texto}{item.sub && <div style={st.sub}>{item.sub}</div>}</button>
  );

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <h2 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 4px' }}>Hoje</h2>
      <p style={{ ...st.sub, margin: '0 0 16px' }}>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 16 }}>
        {[
          { rot: 'Prioridades', n: prioridades.length, ir: () => document.getElementById('hoje-prioridades')?.scrollIntoView({ behavior: 'smooth' }), alerta: prioridades.length > 0 },
          { rot: 'Agenda de hoje', n: doDia.length, ir: () => onNavegar('agenda') },
          { rot: 'Atrasados', n: atrasos.length, ir: () => document.getElementById('hoje-atrasos')?.scrollIntoView({ behavior: 'smooth' }), alerta: atrasos.length > 0 },
          { rot: 'Atendimentos abertos', n: esteira.ats.length, ir: () => onNavegar('atendimentos') },
          { rot: 'Orçamentos enviados', n: esteira.orcEnviados, ir: () => onNavegar('orcamentos') },
          { rot: 'Conversas sem resposta', n: conversas.filter(c => c.nao_lidas > 0 && c.ultima_dir === 'in').length, ir: () => onNavegar('central') },
        ].map(t => (
          <button key={t.rot} type="button" onClick={t.ir} style={{ textAlign: 'left', background: '#fff', border: '1px solid ' + (t.alerta ? '#c4a45a' : '#e5e7eb'), borderRadius: 10, padding: '12px 14px', cursor: 'pointer' }}>
            <div style={{ fontSize: 26, fontWeight: 700, color: t.alerta ? '#9a7a2c' : '#111' }}>{t.n}</div>
            <div style={{ fontSize: 13, color: '#6b7280' }}>{t.rot}</div>
          </button>))}
      </div>
      {onRapido && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button type="button" style={st.atalho} onClick={() => onRapido('nota')}>Nova nota</button>
        <button type="button" style={st.atalho} onClick={() => onRapido('tarefa')}>Nova tarefa</button>
        <button type="button" style={st.atalho} onClick={() => onRapido('evento')}>Novo evento com cliente</button>
        <button type="button" style={st.atalho} onClick={() => onNavegar('atendimentos', { novo: true })}>Novo atendimento</button>
      </div>}

      <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente, telefone, @instagram ou número da OS"
        aria-label="Buscar" style={{ width: '100%', padding: '12px 14px', fontSize: 16, border: '1px solid #d1d5db', borderRadius: 8, marginBottom: 16, background: '#fff' }} />
      {busca.trim().length >= 2 && (
        <Card style={{ marginBottom: 16 }}>
          <h3 style={st.titulo}>Resultado da busca</h3>
          {resultados.length ? resultados.map(r => <Linha key={r.chave} item={r} />) : <div style={st.vazio}>Nada encontrado.</div>}
        </Card>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <Card>
          <h3 id="hoje-prioridades" style={st.titulo}>Prioridades {prioridades.length > 0 && <span style={{ color: '#9a7a2c' }}>({prioridades.length})</span>}</h3>
          {prioridades.length ? prioridades.slice(0, 10).map(p => <Linha key={p.chave} item={p} />) : <div style={st.vazio}>Nada marcado como prioridade alta.</div>}
        </Card>

        <Card>
          <h3 id="hoje-atrasos" style={st.titulo}>Atrasados {atrasos.length > 0 && <span style={{ color: '#b91c1c' }}>({atrasos.length})</span>}</h3>
          {atrasos.length ? atrasos.slice(0, 12).map(p => <Linha key={p.chave} item={p} />) : <div style={st.vazio}>Nada atrasado.</div>}
        </Card>

        <Card>
          <h3 style={st.titulo}>Precisa de você {pendencias.length > 0 && <span style={{ color: '#9a7a2c' }}>({pendencias.length})</span>}</h3>
          {pendencias.length ? pendencias.slice(0, 12).map(p => <Linha key={p.chave} item={p} />) : <div style={st.vazio}>Nada pendente agora.</div>}
        </Card>

        <Card>
          <h3 style={st.titulo}>Agenda de hoje</h3>
          {bloqueiosHoje.map(t => <Linha key={'b' + t.id} item={{ texto: `${t.hora.slice(0, 5)}${t.hora_fim ? '–' + t.hora_fim.slice(0, 5) : ''} · ${t.titulo} (bloqueado)`, sub: t.responsavel || 'Tarefa com horário', ir: () => onNavegar('agenda') }} />)}
          {doDia.length ? doDia.map(a => (
            <Linha key={a.id} item={{ texto: `${hora(a.data_hora)} · ${a.titulo || a.tipo || 'Compromisso'}`, sub: [nomeCliente(a.cliente_id), a.local].filter(Boolean).join(' · '), ir: () => onNavegar('agenda') }} />
          )) : !bloqueiosHoje.length && <div style={st.vazio}>Nenhum compromisso hoje.</div>}
          {tarefasHoje.length > 0 && <>
            <h3 style={{ ...st.titulo, marginTop: 16 }}>Tarefas para hoje</h3>
            {tarefasHoje.map(t => <Linha key={t.id} item={{ texto: t.titulo, sub: [t.responsavel, nomeCliente(t.cliente_id)].filter(Boolean).join(' · '), ir: () => onNavegar('notas') }} />)}
          </>}
          {notasHoje.length > 0 && <>
            <h3 style={{ ...st.titulo, marginTop: 16 }}>Minhas notas do dia</h3>
            {notasHoje.map(t => <div key={t.id} style={{ background: '#fef9c3', border: '1px solid #facc15', borderRadius: 6, padding: '6px 10px', marginBottom: 6, fontSize: 14 }}>{t.titulo}{t.descricao && <div style={st.sub}>{t.descricao}</div>}</div>)}
          </>}
          <button type="button" style={st.link} onClick={() => onNavegar('agenda')}>Ver a semana</button>
        </Card>

        <Card>
          <h3 style={st.titulo}>Dinheiro</h3>
          {!liberado ? <div style={st.vazio}>O financeiro fica protegido por senha. Abra o Financeiro para ver os valores.</div>
            : !dinheiro ? <div style={st.vazio}>Carregando...</div>
            : <>
              <div style={{ fontSize: 14, padding: '6px 0' }}>A receber hoje: <b>{brl(dinheiro.venceHoje)}</b></div>
              <div style={{ fontSize: 14, padding: '6px 0', color: dinheiro.vencido > 0 ? '#b91c1c' : '#111' }}>Vencido: <b>{brl(dinheiro.vencido)}</b>{dinheiro.qtdVencido > 0 && ` (${dinheiro.qtdVencido})`}</div>
              <div style={{ fontSize: 14, padding: '6px 0' }}>Vendas pagas na Cakto hoje: <b>{dinheiro.caktoHoje}</b></div>
              {dinheiro.erro && <div style={st.sub}>{dinheiro.erro}</div>}
            </>}
          <button type="button" style={st.link} onClick={() => onNavegar('financeiro')}>Abrir Financeiro</button>
        </Card>
      </div>
    </div>
  );
}
