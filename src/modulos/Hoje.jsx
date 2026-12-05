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
};

export default function Hoje({ conversas = [], agenda = [], tarefas = [], os = [], clientes = [], quizEnvios = [], onNavegar, onAbrirOS }) {
  const [busca, setBusca] = useState('');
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

  const pendencias = useMemo(() => {
    const itens = [];
    const semResposta = conversas.filter(c => c.nao_lidas > 0 && c.ultima_dir === 'in');
    semResposta.slice(0, 5).forEach(c => itens.push({ chave: 'c' + c.id, texto: `${c.nome}: mensagem sem resposta`, sub: `${CANAL[c.canal] || 'WhatsApp'} · ${c.tempo || ''}`, ir: () => onNavegar('central') }));
    if (semResposta.length > 5) itens.push({ chave: 'cmais', texto: `Mais ${semResposta.length - 5} conversas sem resposta`, ir: () => onNavegar('central') });
    os.filter(o => o.status_idx < TOTAL_ETAPAS).forEach(o => {
      const alertas = calcularAlertas({ o, provas: [], agenda: agenda.filter(a => a.ordem_servico_id === o.id), fin: [], materiais: [], quiz: null, tarefas: tarefas.filter(t => t.ordem_servico_id === o.id) }).alertas;
      alertas.filter(a => a.nivel === 'alto' && a.tipo !== 'receber').forEach(a => itens.push({ chave: o.id + a.texto, texto: `${nomeCliente(o.cliente_id) || o.numero || 'OS'}: ${a.texto}`, sub: `Ordem de serviço ${o.numero || ''}`, ir: () => onAbrirOS(o.id) }));
    });
    tarefas.filter(t => t.status !== 'concluida' && t.departamento !== 'financeira' && t.prazo && t.prazo < hoje)
      .forEach(t => itens.push({ chave: 't' + t.id, texto: `Tarefa atrasada: ${t.titulo}`, sub: `Prazo ${new Date(t.prazo + 'T12:00:00').toLocaleDateString('pt-BR')}`, ir: () => onNavegar('notas') }));
    quizEnvios.filter(q => q.status === 'respondido' && Date.now() - new Date(q.respondido_em).getTime() < 3 * 86400000)
      .forEach(q => itens.push({ chave: 'q' + q.id, texto: `Questionário respondido: ${nomeCliente(q.cliente_id) || 'cliente'}`, sub: 'Ver na Consultoria', ir: () => onNavegar('consultoria') }));
    return itens;
  }, [conversas, os, agenda, tarefas, quizEnvios, clientes, hoje]);

  const doDia = useMemo(() => agenda
    .filter(a => a.data_hora && new Date(a.data_hora).toLocaleDateString('sv-SE') === hoje && a.status !== 'cancelado')
    .sort((a, b) => new Date(a.data_hora) - new Date(b.data_hora)), [agenda, hoje]);
  const tarefasHoje = tarefas.filter(t => t.status !== 'concluida' && t.departamento !== 'financeira' && t.prazo === hoje);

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
          <h3 style={st.titulo}>Precisa de você {pendencias.length > 0 && <span style={{ color: '#9a7a2c' }}>({pendencias.length})</span>}</h3>
          {pendencias.length ? pendencias.slice(0, 12).map(p => <Linha key={p.chave} item={p} />) : <div style={st.vazio}>Nada pendente agora.</div>}
        </Card>

        <Card>
          <h3 style={st.titulo}>Agenda de hoje</h3>
          {doDia.length ? doDia.map(a => (
            <Linha key={a.id} item={{ texto: `${hora(a.data_hora)} · ${a.titulo || a.tipo || 'Compromisso'}`, sub: [nomeCliente(a.cliente_id), a.local].filter(Boolean).join(' · '), ir: () => onNavegar('agenda') }} />
          )) : <div style={st.vazio}>Nenhum compromisso hoje.</div>}
          {tarefasHoje.length > 0 && <>
            <h3 style={{ ...st.titulo, marginTop: 16 }}>Tarefas para hoje</h3>
            {tarefasHoje.map(t => <Linha key={t.id} item={{ texto: t.titulo, sub: nomeCliente(t.cliente_id), ir: () => onNavegar('notas') }} />)}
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
