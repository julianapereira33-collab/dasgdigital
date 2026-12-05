import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { ETAPAS, ROTULO_ETAPA, SLUGS_ETAPA, idxEtapa } from '../lib/etapas.js';
import { TIPOS_ATENDIMENTO } from './tiposAtendimento.js';
import { calcularAlertas } from './FluxoPainel.jsx';
import { TarefasPorAgenda } from './CentralTarefas.jsx';
import { finLiberada } from './PortaoFinanceira.jsx';
import Notas from './Notas.jsx';
import { Badge, Card, BtnSecondary, fmtDate, fmtDateTime } from './ui.jsx';

// Painel em fluxograma: esteiras (serviços, infoprodutos e produtos), entregas e bancos de dados. Somente leitura.
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const DIA = 86400000;
const diasAte = (d) => { if (!d) return null; const x = new Date(String(d).length <= 10 ? d + 'T12:00:00' : d); const h = new Date(); h.setHours(12, 0, 0, 0); x.setHours(12, 0, 0, 0); return Math.round((x - h) / DIA); };
const quandoTxt = (n) => n < 0 ? `atrasada ${-n} dia${n < -1 ? 's' : ''}` : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
const FIM = idxEtapa('pos_venda'); // a partir daqui a peça já foi entregue

// Cada caixa do fluxograma: etapas da OS que ela soma e a tela onde se trabalha nelas.
const NOS_SERVICO = [
  { id: 'atendimento', titulo: 'Atendimento', etapas: ['cliente', 'atendimento'], tela: 'atendimento', cor: '#6366f1' },
  { id: 'agendamento', titulo: 'Agendamento', etapas: ['agendamento'], tela: 'agenda', cor: '#8b5cf6' },
  { id: 'consultoria', titulo: 'Consultoria', etapas: ['consultoria'], tela: 'consultoria', cor: '#f59e0b' },
  { id: 'criacao', titulo: 'Criação', etapas: ['criacao'], tela: 'criacao', cor: '#0ea5e9' },
  { id: 'venda', titulo: 'Orçamento e venda', etapas: ['orcamento', 'aprovacao', 'venda'], tela: 'orcamentos', cor: '#f97316' },
  { id: 'atelie', titulo: 'Ateliê', etapas: ['os', 'tecido', 'corte', 'montagem'], tela: 'os', cor: '#15803d' },
  { id: 'provas', titulo: 'Provas', etapas: ['prova1', 'ajuste1', 'prova2', 'ajuste2', 'prova_final', 'prova4'], tela: 'provas', cor: '#db2777' },
  { id: 'entrega', titulo: 'Entrega', etapas: ['finalizacao', 'entrega'], tela: 'provas', cor: '#b8860b' },
  { id: 'pos', titulo: 'Pós-venda', etapas: ['pos_venda', 'marketing'], tela: 'marketing', cor: '#78716c' },
];

const BANCOS = [
  { tabela: 'leads', nome: 'Leads', data: 'created_at', tela: 'central' },
  { tabela: 'clientes', nome: 'Clientes', data: 'created_at', tela: 'clientes' },
  { tabela: 'ordens_servico', nome: 'Ordens de serviço', data: 'created_at', tela: 'os' },
  { tabela: 'agenda', nome: 'Agenda', data: 'created_at', tela: 'agenda' },
  { tabela: 'consultoria_quiz_envios', nome: 'Quiz de serviços', data: 'criado_em', tela: 'consultoria' },
  { tabela: 'briefings', nome: 'Briefings', data: 'created_at', tela: 'criacao' },
  { tabela: 'dossies', nome: 'Dossiês', data: 'created_at', tela: 'criacao' },
  { tabela: 'os_arquivos', nome: 'Fotos e arquivos', data: 'created_at', tela: 'os' },
  { tabela: 'infoproduto_clientes', nome: 'Infoprodutos (clientes)', data: 'created_at', tela: 'infoprodutos' },
  { tabela: 'provas', nome: 'Provas', data: 'created_at', tela: 'provas' },
  { tabela: 'financeiro_receber', nome: 'Contas a receber', data: 'created_at', tela: 'financeiro', privado: true },
  { tabela: 'tarefas', nome: 'Tarefas', data: 'created_at', tela: 'notas' },
  { tabela: 'conversas_whatsapp', nome: 'Conversas WhatsApp', data: 'created_at', tela: 'central' },
  { tabela: 'produtos', nome: 'Produtos', data: 'criado_em', tela: 'produtos' },
];

const titulo = { fontSize: 16, fontWeight: 800, margin: '28px 0 4px' };
const sub = { fontSize: 12, color: '#6b7280', marginBottom: 12 };
const linha = { display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '9px 0', borderBottom: '1px solid #f3f4f6' };

function No({ titulo: t, valor, cor, notas = [], alerta = 0, ativo, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={!!ativo} style={{ flex: '1 1 0', minWidth: 120, textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', background: ativo ? cor + '14' : '#fff', border: `2px solid ${ativo ? cor : '#e5e7eb'}`, borderTop: `5px solid ${cor}`, borderRadius: 10, padding: '8px 10px', position: 'relative' }}>
      {alerta > 0 && <span title={`${alerta} com alerta urgente`} style={{ position: 'absolute', top: -9, right: -7, background: '#dc2626', color: '#fff', borderRadius: 12, fontSize: 11, fontWeight: 800, padding: '1px 7px' }}>{alerta}</span>}
      <div style={{ fontSize: 11, fontWeight: 700, color: '#4b5563', lineHeight: 1.25, minHeight: 28 }}>{t}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: valor ? '#111' : '#d1d5db' }}>{valor}</div>
      {notas.filter(Boolean).map(n => <div key={n} style={{ fontSize: 11, color: '#6b7280' }}>{n}</div>)}
    </button>
  );
}

function Fluxo({ children }) {
  const itens = (Array.isArray(children) ? children : [children]).filter(Boolean);
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', flexWrap: 'wrap', rowGap: 14, paddingTop: 8 }}>
      {itens.map((c, i) => (
        <div key={c.key || i} style={{ display: 'flex', alignItems: 'center', flex: '1 1 140px' }}>
          <div style={{ display: 'flex', flex: 1, alignSelf: 'stretch' }}>{c}</div>
          <span aria-hidden="true" style={{ color: '#c4a45a', fontWeight: 800, fontSize: 18, padding: '0 4px', visibility: i === itens.length - 1 ? 'hidden' : 'visible' }}>→</span>
        </div>
      ))}
    </div>
  );
}

export default function Painel({ os = [], clientes = [], leads = [], agenda = [], provas = [], quizEnvios = [], tarefas = [], produtos = [], onNavegar, onAbrirOS, onRecarregar }) {
  const [d, setD] = useState({ fin: [], mat: [], infos: [], ics: [], bancos: {} });
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [atualizadoEm, setAtualizadoEm] = useState(null);
  const [servico, setServico] = useState('');
  const [noAberto, setNoAberto] = useState('');
  const [infoAberto, setInfoAberto] = useState(null); // { produtoId, etapa }
  const financeiro = finLiberada();

  const carregar = useCallback(async () => {
    setCarregando(true);
    const [fin, mat, infos, ics, ...contagens] = await Promise.all([
      supabase.from('financeiro_receber').select('ordem_servico_id,valor,valor_pago,status,data_vencimento,pago_em'),
      supabase.from('os_materiais').select('ordem_servico_id,comprado'),
      supabase.from('infoprodutos').select('id,slug,nome,preco,ativo').order('ordem'),
      supabase.from('infoproduto_clientes').select('id,produto_id,cliente_id,nome,status,comprado_em,respondido_em,entregue_em,ia_status,created_at').order('created_at', { ascending: false }).limit(1000),
      ...BANCOS.map(b => supabase.from(b.tabela).select(b.data, { count: 'exact' }).order(b.data, { ascending: false }).limit(1)),
    ]);
    const falha = [fin, mat, infos, ics].find(r => r.error);
    setErro(falha ? falha.error.message : '');
    setD({
      fin: fin.data || [], mat: mat.data || [], infos: infos.data || [], ics: ics.data || [],
      bancos: Object.fromEntries(BANCOS.map((b, i) => [b.tabela, { total: contagens[i].count, ultimo: contagens[i].data?.[0]?.[b.data], erro: contagens[i].error?.message }])),
    });
    setAtualizadoEm(new Date()); setCarregando(false);
  }, []);
  useEffect(() => { carregar(); }, [carregar, os.length, quizEnvios.length, agenda.length]);

  const nome = (id) => clientes.find(c => c.id === id)?.nome;
  const rotuloServico = (o) => TIPOS_ATENDIMENTO[o.tipo_atendimento]?.label || o.servico || 'Sem serviço definido';

  const linhas = os.map(o => {
    const quiz = quizEnvios.filter(q => q.ordem_servico_id === o.id).sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em))[0] || null;
    const entregue = o.status_idx >= FIM;
    const alertas = entregue ? [] : calcularAlertas({
      o, quiz, provas: provas.filter(p => p.os_id === o.id), agenda: agenda.filter(a => a.ordem_servico_id === o.id),
      fin: d.fin.filter(f => f.ordem_servico_id === o.id), materiais: d.mat.filter(m => m.ordem_servico_id === o.id),
      tarefas: tarefas.filter(t => t.ordem_servico_id === o.id),
    }).alertas.filter(a => financeiro || a.tipo !== 'receber');
    return { o, quiz, entregue, alertas, slug: SLUGS_ETAPA[o.status_idx - 1] };
  });
  const doServico = linhas.filter(l => !servico || l.o.tipo_atendimento === servico);
  const servicos = [...new Set(os.map(o => o.tipo_atendimento).filter(Boolean))];

  const aberto = NOS_SERVICO.find(n => n.id === noAberto);
  const listaNo = aberto ? doServico.filter(l => aberto.etapas.includes(l.slug)) : [];
  const leadsAbertos = leads.filter(l => !clientes.some(c => c.lead_id === l.id));

  // Entregas e provas dos próximos 14 dias (e o que passou do prazo)
  const entregas = [
    ...linhas.filter(l => !l.entregue && l.o.data_entrega_prevista).map(l => ({ chave: 'e' + l.o.id, n: diasAte(l.o.data_entrega_prevista), data: l.o.data_entrega_prevista, tipo: 'Entrega', texto: `${l.o.numero || 'OS'} · ${nome(l.o.cliente_id) || 'Cliente'} · ${rotuloServico(l.o)}`, os: l.o.id, etapa: ROTULO_ETAPA[l.slug] })),
    ...agenda.filter(a => String(a.tipo || '').startsWith('prova') && !['cancelado', 'realizado'].includes(a.status)).map(a => ({ chave: 'a' + a.id, n: diasAte(a.data_hora), data: a.data_hora, tipo: 'Prova', texto: `${nome(a.cliente_id) || a.titulo || 'Cliente'}`, os: a.ordem_servico_id, etapa: a.titulo })).filter(x => x.n >= 0),
  ].filter(x => x.n !== null && x.n <= 14).sort((a, b) => a.n - b.n);

  const agendaHoje = agenda.filter(a => a.status !== 'cancelado' && diasAte(a.data_hora) === 0);
  const abertas = linhas.filter(l => !l.entregue);
  const aReceber = d.fin.filter(f => f.status !== 'pago').reduce((s, f) => s + Number(f.valor || 0), 0);
  const mes = new Date().toISOString().slice(0, 7);
  const recebidoMes = d.fin.filter(f => f.status === 'pago' && String(f.pago_em || '').startsWith(mes)).reduce((s, f) => s + Number(f.valor_pago || f.valor || 0), 0);

  const etapasInfo = [
    { id: 'interesse', titulo: 'Interessadas (não compraram)', cor: '#6b7280', filtro: i => ['lead', 'quiz_respondido'].includes(i.status) },
    { id: 'quiz', titulo: 'Compraram, falta o quiz', cor: '#f59e0b', filtro: i => i.status === 'comprou' && !i.respondido_em },
    { id: 'producao', titulo: 'Respondido, falta entregar', cor: '#0ea5e9', filtro: i => i.status === 'comprou' && !!i.respondido_em },
    { id: 'entregue', titulo: 'Entregues', cor: '#16a34a', filtro: i => i.status === 'entregue' },
  ];

  const semBling = (p) => p.status_geral === 'aprovado' && !p.bling_produto_id;
  const etapasProduto = [
    { id: 'aprovar', titulo: 'Aguardando sua aprovação', cor: '#f59e0b', n: produtos.filter(p => (p.status_geral || 'em_aprovacao') === 'em_aprovacao' && !p.bling_produto_id).length },
    { id: 'outros', titulo: 'Em ajuste ou outro status', cor: '#8b5cf6', n: produtos.filter(p => !p.bling_produto_id && !['em_aprovacao', 'aprovado'].includes(p.status_geral || 'em_aprovacao')).length },
    { id: 'aprovado', titulo: 'Aprovado, falta enviar ao Bling', cor: '#0ea5e9', n: produtos.filter(semBling).length },
    { id: 'bling', titulo: 'No Bling', cor: '#16a34a', n: produtos.filter(p => p.bling_produto_id).length },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Painel</h1>
          <p style={{ color: '#6b7280', fontSize: 13 }}>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}{atualizadoEm ? ` · dados de ${atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
        </div>
        <BtnSecondary small onClick={carregar} disabled={carregando}>{carregando ? 'Atualizando…' : 'Atualizar'}</BtnSecondary>
      </div>
      {erro && <div style={{ background: '#fef2f2', color: '#b91c1c', padding: 10, borderRadius: 6, fontSize: 13, marginTop: 10 }}>Alguns dados não carregaram: {erro}</div>}

      <div style={{ marginTop: 14 }}><Notas tarefas={tarefas} onRecarregar={onRecarregar} resumo onVerTodas={() => onNavegar('notas')} /></div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginTop: 14 }}>
        {[
          ['Serviços em andamento', abertas.length, '#c4a45a'],
          ['Com alerta urgente', abertas.filter(l => l.alertas.some(a => a.nivel === 'alto')).length, '#dc2626'],
          ['Entregas e provas (14 dias)', entregas.length, '#db2777'],
          ['Recebido no mês', financeiro ? brl(recebidoMes) : 'bloqueado', '#16a34a'],
          ['A receber', financeiro ? brl(aReceber) : 'bloqueado', '#f59e0b'],
        ].map(([rot, v, cor]) => (
          <Card key={rot} style={{ borderTop: `4px solid ${cor}`, padding: 14 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: cor }}>{v}</div>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{rot}</div>
          </Card>
        ))}
      </div>

      <h2 style={titulo}>1 · Esteira dos serviços</h2>
      <div style={sub}>Clique em uma caixa para ver quem está ali. O número vermelho mostra quantas têm alerta urgente.</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
        {[['', 'Todos os serviços'], ...servicos.map(s => [s, TIPOS_ATENDIMENTO[s]?.label || s])].map(([k, rot]) => (
          <button type="button" key={k || 'todos'} onClick={() => setServico(k)} style={{ padding: '5px 12px', borderRadius: 16, border: '1px solid ' + (servico === k ? '#c4a45a' : '#e5e7eb'), background: servico === k ? '#c4a45a' : '#fff', color: servico === k ? '#fff' : '#374151', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{rot} ({k ? os.filter(o => o.tipo_atendimento === k).length : os.length})</button>
        ))}
      </div>
      <Fluxo>
        {[
          !servico && <No key="leads" titulo="Leads sem cadastro" valor={leadsAbertos.length} cor="#9ca3af" onClick={() => onNavegar('central')} />,
          ...NOS_SERVICO.map(n => {
            const aqui = doServico.filter(l => n.etapas.includes(l.slug));
            const semPag = aqui.filter(l => TIPOS_ATENDIMENTO[l.o.tipo_atendimento]?.cobra && l.o.pagamento_status !== 'pago').length;
            const semQuiz = aqui.filter(l => l.quiz && !l.quiz.respondido_em).length;
            const inicio = ['atendimento', 'agendamento', 'consultoria'].includes(n.id);
            return <No key={n.id} titulo={n.titulo} valor={aqui.length} cor={n.cor} ativo={noAberto === n.id} onClick={() => setNoAberto(noAberto === n.id ? '' : n.id)}
              alerta={aqui.filter(l => l.alertas.some(a => a.nivel === 'alto')).length}
              notas={inicio ? [semPag > 0 && `${semPag} sem pagamento`, semQuiz > 0 && `${semQuiz} sem quiz respondido`] : []} />;
          }),
        ]}
      </Fluxo>
      {aberto && (
        <Card style={{ marginTop: 12, borderLeft: `4px solid ${aberto.cor}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <b>{aberto.titulo}: {listaNo.length}</b>
            <BtnSecondary small onClick={() => onNavegar(aberto.tela)}>Abrir a tela desta etapa</BtnSecondary>
          </div>
          {listaNo.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13, marginTop: 8 }}>Ninguém nesta etapa agora.</div>}
          {listaNo.map(({ o, slug, alertas }) => (
            <div key={o.id} style={linha}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{o.numero || 'OS'} · {nome(o.cliente_id) || 'Cliente'}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{rotuloServico(o)} · {ROTULO_ETAPA[slug]}{o.data_entrega_prevista ? ` · entrega ${fmtDate(o.data_entrega_prevista)}` : ''}</div>
                {alertas.map(a => <div key={a.texto} style={{ fontSize: 12, fontWeight: 600, color: a.nivel === 'alto' ? '#b91c1c' : '#b45309' }}>{a.texto}</div>)}
              </div>
              <BtnSecondary small onClick={() => onAbrirOS(o.id)}>Abrir OS</BtnSecondary>
            </div>
          ))}
        </Card>
      )}

      <h2 style={titulo}>2 · Esteira dos infoprodutos</h2>
      <div style={sub}>Da interessada à entrega, por produto.</div>
      {d.infos.map(p => {
        const meus = d.ics.filter(i => i.produto_id === p.id);
        const etapaAberta = infoAberto?.produtoId === p.id ? etapasInfo.find(e => e.id === infoAberto.etapa) : null;
        return (
          <Card key={p.id} style={{ marginBottom: 10, padding: 14, opacity: p.ativo ? 1 : 0.65 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b>{p.nome}</b>{p.preco ? <span style={{ fontSize: 13, color: '#6b7280' }}>{brl(p.preco)}</span> : null}
              {!p.ativo && <Badge label="inativo" color="#6b7280" />}
            </div>
            <Fluxo>
              {etapasInfo.map(e => <No key={e.id} titulo={e.titulo} cor={e.cor} valor={meus.filter(e.filtro).length} ativo={etapaAberta?.id === e.id}
                onClick={() => setInfoAberto(etapaAberta?.id === e.id ? null : { produtoId: p.id, etapa: e.id })} />)}
            </Fluxo>
            {etapaAberta && (
              <div style={{ marginTop: 8 }}>
                {meus.filter(etapaAberta.filtro).map(i => (
                  <div key={i.id} style={linha}>
                    <div style={{ fontSize: 13 }}><b>{i.nome || nome(i.cliente_id) || 'Sem nome'}</b> · desde {fmtDate(i.entregue_em || i.comprado_em || i.created_at)}{i.ia_status ? ` · dossiê: ${i.ia_status}` : ''}</div>
                    <BtnSecondary small onClick={() => onNavegar('infoprodutos')}>Abrir Infoprodutos</BtnSecondary>
                  </div>
                ))}
                {meus.filter(etapaAberta.filtro).length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Ninguém nesta etapa agora.</div>}
              </div>
            )}
          </Card>
        );
      })}
      {!carregando && d.infos.length === 0 && <Card style={{ color: '#9ca3af' }}>Nenhum infoproduto carregado.</Card>}

      <h2 style={titulo}>3 · Esteira dos produtos (catálogo)</h2>
      <div style={sub}>Do cadastro por foto até o Bling.</div>
      <Fluxo>
        {etapasProduto.map(e => <No key={e.id} titulo={e.titulo} cor={e.cor} valor={e.n} onClick={() => onNavegar('produtos')} />)}
      </Fluxo>

      <h2 style={titulo}>4 · Entregas, provas e agenda</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, marginTop: 8 }}>
        <Card>
          <b>Próximas entregas e provas</b>
          {entregas.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13, marginTop: 8 }}>Nada nos próximos 14 dias. OS sem data de entrega não aparece aqui.</div>}
          {entregas.map(x => (
            <div key={x.chave} style={linha}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}><span style={{ color: x.n <= 2 ? '#b91c1c' : '#b45309' }}>{x.tipo} {quandoTxt(x.n)}</span> · {fmtDate(String(x.data).slice(0, 10))}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{x.texto}{x.etapa ? ` · ${x.etapa}` : ''}</div>
              </div>
              {x.os && <BtnSecondary small onClick={() => onAbrirOS(x.os)}>Abrir OS</BtnSecondary>}
            </div>
          ))}
        </Card>
        <Card>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>Agenda de hoje</b><BtnSecondary small onClick={() => onNavegar('agenda')}>Abrir agenda</BtnSecondary></div>
          {agendaHoje.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13, marginTop: 8 }}>Sem eventos hoje.</div>}
          {agendaHoje.map(a => (
            <div key={a.id} style={linha}>
              <div style={{ fontSize: 13 }}><b>{fmtDateTime(a.data_hora).slice(-5)}</b> · {nome(a.cliente_id) || a.titulo || 'Compromisso'}</div>
              <span style={{ fontSize: 12, color: '#6b7280' }}>{TIPOS_ATENDIMENTO[a.tipo]?.label || ROTULO_ETAPA[a.tipo] || a.titulo || a.tipo}</span>
            </div>
          ))}
        </Card>
      </div>

      <h2 style={titulo}>5 · Bancos de dados</h2>
      <div style={sub}>Quantos registros há em cada base e quando entrou o último.</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, marginBottom: 28 }}>
        {BANCOS.map(b => {
          const x = d.bancos[b.tabela] || {};
          const trancado = b.privado && !financeiro;
          return (
            <Card key={b.tabela} onClick={() => onNavegar(trancado ? 'notas' : b.tela)} style={{ padding: 12, cursor: 'pointer', borderLeft: `4px solid ${x.erro ? '#dc2626' : '#c4a45a'}` }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#4b5563' }}>{b.nome}</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{trancado ? 'bloqueado' : x.erro ? '—' : x.total ?? '…'}</div>
              <div style={{ fontSize: 11, color: x.erro ? '#b91c1c' : '#9ca3af' }}>{trancado ? 'libere em Notas e Tarefas › Abrir Financeira' : x.erro ? 'não carregou' : x.ultimo ? 'último: ' + fmtDateTime(x.ultimo) : x.total === 0 ? 'vazio' : ''}</div>
            </Card>
          );
        })}
      </div>

      <TarefasPorAgenda tarefas={tarefas} onAbrir={() => onNavegar('notas')} />
    </div>
  );
}
