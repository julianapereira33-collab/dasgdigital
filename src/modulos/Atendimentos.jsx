import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { criarOS } from '../lib/api.js';
import { DEPS_ESTEIRA, STATUS_ETAPA, ACOES, hojeISO, etapaAtual, etapasFechadas, minutosEntre, fmtMin, carregarItensAtendimento, depSugerido, abrirAtendimento, fecharEtapa } from '../lib/esteiras.js';
import { Badge, Card, BtnPrimary, BtnSecondary, BtnDanger, Campo, Aviso, Drawer, ClienteRapido, TabBar, fmtDate, erroDeSchema, NomeCliente } from './ui.jsx';

// Atendimentos: abre qualquer departamento, serviço ou produto e acompanha a esteira de procedimento.
// Cada etapa: iniciar, feito, pular, observação, declinar com motivo ou excluir. O tempo fica gravado.

const PRIOR = { alta: { rotulo: 'Prioridade alta', cor: '#b91c1c' }, normal: { rotulo: 'Normal', cor: '#6b7280' }, baixa: { rotulo: 'Baixa', cor: '#9ca3af' } };
const STATUS_AT = { aberto: 'Em andamento', concluido: 'Concluído', declinado: 'Declinado', cancelado: 'Cancelado' };
// Cliente em dúvida (marcada pela Júlia ou pela Ju): ícone vermelho para conduzir a conversão. Não gera link de pagamento.
const Duvida = ({ titulo }) => <span title={titulo || 'Cliente em dúvida: conduzir a conversão'} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', background: '#dc2626', color: '#fff', fontSize: 12, fontWeight: 800, marginRight: 6, flex: '0 0 auto' }}>?</span>;
const soDig = (s) => String(s || '').replace(/\D/g, '');
const emDias = (base, n) => { const d = new Date((base || hojeISO()) + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };

export default function Atendimentos({ clientes = [], os = [], onRecarregar, onNavegar, onAbrirOS, onRapido, focoId, focoTick, novoTick }) {
  const [lista, setLista] = useState([]);
  const [etapas, setEtapas] = useState([]);
  const [modelos, setModelos] = useState([]);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('lista');
  const [dep, setDep] = useState('');
  const [filtro, setFiltro] = useState('aberto');
  const [soDuvida, setSoDuvida] = useState(false);
  const [busca, setBusca] = useState('');
  const [abertoId, setAbertoId] = useState(null);
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(async () => {
    const [a, e, m] = await Promise.all([
      supabase.from('atendimentos').select('*').order('created_at', { ascending: false }).limit(500),
      supabase.from('atendimento_etapas').select('*').order('ordem'),
      supabase.from('esteira_modelos').select('*').eq('ativo', true).order('ordem'),
    ]);
    const err = a.error || e.error || m.error;
    if (err) { setErro(erroDeSchema(err) ? 'Falta aplicar a atualização do banco dos atendimentos.' : err.message); return; }
    setErro(''); setLista(a.data || []); setEtapas(e.data || []); setModelos(m.data || []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { if (focoId) setAbertoId(focoId); }, [focoId, focoTick]);
  useEffect(() => { if (novoTick) setNovo(true); }, [novoTick]);

  const nomeCli = (id) => clientes.find(c => c.id === id)?.nome || '';
  const etapasDe = (id) => etapas.filter(e => e.atendimento_id === id).sort((a, b) => a.ordem - b.ordem);
  const hoje = hojeISO();

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return lista.filter(a => (!dep || a.departamento === dep) && (filtro === 'todos' || a.status === filtro) && (!soDuvida || a.em_duvida)
      && (!q || `${a.numero} ${a.titulo || ''} ${a.item_nome || ''} ${nomeCli(a.cliente_id)}`.toLowerCase().includes(q)));
  }, [lista, dep, filtro, busca, clientes, soDuvida]); // eslint-disable-line react-hooks/exhaustive-deps

  const nDuvida = lista.filter(a => a.status === 'aberto' && a.em_duvida).length;
  const contagemDep = (d) => lista.filter(a => a.status === 'aberto' && (!d || a.departamento === d)).length;
  const aberto = lista.find(a => a.id === abertoId) || null;

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Atendimentos</h1>
          <p style={{ color: '#6b7280', marginTop: 4 }}>Qualquer departamento, serviço ou produto, cada um com a sua esteira de procedimento.</p>
        </div>
        <BtnPrimary onClick={() => setNovo(true)}>Novo atendimento</BtnPrimary>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <TabBar active={aba} onChange={setAba} tabs={[{ id: 'lista', label: 'Esteiras', count: contagemDep('') }, { id: 'tempo', label: 'Tempo por etapa' }]} />

      {aba === 'lista' && <>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {[['', 'Todos'], ...Object.entries(DEPS_ESTEIRA)].map(([k, v]) => (
            <button key={k || 'todos'} type="button" onClick={() => setDep(k)} style={{ border: '1px solid ' + (dep === k ? '#111' : '#d1d5db'), background: dep === k ? '#111' : '#fff', color: dep === k ? '#c4a45a' : '#374151', borderRadius: 16, padding: '5px 12px', fontSize: 13, cursor: 'pointer' }}>
              {v}{contagemDep(k) > 0 && ` (${contagemDep(k)})`}
            </button>))}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <select value={filtro} onChange={e => setFiltro(e.target.value)} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #d1d5db' }}>
            <option value="aberto">Em andamento</option><option value="concluido">Concluídos</option><option value="declinado">Declinados</option><option value="cancelado">Cancelados</option><option value="todos">Todos</option>
          </select>
          <button type="button" onClick={() => setSoDuvida(v => !v)} style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid ' + (soDuvida ? '#dc2626' : '#d1d5db'), background: soDuvida ? '#fef2f2' : '#fff', color: '#b91c1c', borderRadius: 6, padding: '6px 10px', fontSize: 13, cursor: 'pointer' }}><Duvida />Em dúvida{nDuvida > 0 && ` (${nDuvida})`}</button>
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por cliente, número ou item" style={{ flex: '1 1 240px', padding: '8px 10px', borderRadius: 6, border: '1px solid #d1d5db' }} />
        </div>
        <Card style={{ padding: 0 }}>
          {filtrados.length === 0 && <div style={{ padding: 24, color: '#9ca3af', textAlign: 'center' }}>Nenhum atendimento aqui. Clique em "Novo atendimento".</div>}
          {filtrados.map(a => {
            const ets = etapasDe(a.id), atual = etapaAtual(ets), feitas = etapasFechadas(ets);
            const atrasada = ets.some(e => ['pendente', 'andamento'].includes(e.status) && e.prazo && e.prazo < hoje);
            return (
              <button key={a.id} type="button" onClick={() => setAbertoId(a.id)} style={{ display: 'grid', gridTemplateColumns: 'minmax(180px,1.3fr) minmax(160px,1.2fr) minmax(120px,.8fr) auto', gap: 12, alignItems: 'center', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid #f3f4f6', padding: '12px 16px', cursor: 'pointer' }}>
                <div><div style={{ display: 'flex', alignItems: 'center' }}>{a.em_duvida && <Duvida titulo={'Cliente em dúvida' + (a.duvida_motivo ? ': ' + a.duvida_motivo : '')} />}<b>{a.cliente_id ? <NomeCliente id={a.cliente_id} fallback={a.titulo || 'Sem cliente'} /> : (a.titulo || 'Sem cliente')}</b></div><div style={{ fontSize: 12, color: '#6b7280' }}>{a.numero}{a.origem === 'julia' ? ' · Júlia' : ''} · {DEPS_ESTEIRA[a.departamento] || a.departamento}{a.item_nome ? ' · ' + a.item_nome : ''}</div></div>
                <div style={{ fontSize: 13 }}>{a.status === 'aberto' ? (atual ? <>Agora: <b>{atual.nome}</b></> : 'Todas as etapas fechadas') : STATUS_AT[a.status]}{atrasada && <div style={{ color: '#b91c1c', fontSize: 12 }}>Etapa atrasada</div>}</div>
                <div>
                  <div style={{ height: 6, background: '#f3f4f6', borderRadius: 4 }}><div style={{ height: 6, width: `${ets.length ? (feitas / ets.length) * 100 : 0}%`, background: '#c4a45a', borderRadius: 4 }} /></div>
                  <div style={{ fontSize: 11, color: '#6b7280', marginTop: 3 }}>{feitas} de {ets.length} etapas</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {a.prioridade !== 'normal' && <Badge label={PRIOR[a.prioridade]?.rotulo} color={PRIOR[a.prioridade]?.cor} />}
                  {a.data_evento && <Badge label={'Evento ' + fmtDate(a.data_evento)} color="#9a7a2c" />}
                </div>
              </button>);
          })}
        </Card>
      </>}

      {aba === 'tempo' && <TempoPorEtapa lista={lista} etapas={etapas} modelos={modelos} />}

      <Drawer open={novo} onClose={() => setNovo(false)} title="Novo atendimento" width={560}>
        <NovoAtendimento clientes={clientes} modelos={modelos} onRecarregar={onRecarregar} onCriado={async (at) => { setNovo(false); await carregar(); setAbertoId(at.id); }} />
      </Drawer>
      <Drawer open={!!aberto} onClose={() => setAbertoId(null)} title={aberto ? `${aberto.numero} · ${nomeCli(aberto.cliente_id) || aberto.titulo || 'Atendimento'}` : ''} width={780}>
        {aberto && <DetalheAtendimento at={aberto} etapas={etapasDe(aberto.id)} cliente={clientes.find(c => c.id === aberto.cliente_id)} clientes={clientes} os={os} modelos={modelos}
          onMudou={carregar} onFechar={() => setAbertoId(null)} onRecarregar={onRecarregar} onNavegar={onNavegar} onAbrirOS={onAbrirOS} onRapido={onRapido} />}
      </Drawer>
    </div>
  );
}

function NovoAtendimento({ clientes, modelos, onRecarregar, onCriado }) {
  const [itens, setItens] = useState([]);
  const [f, setF] = useState({ cliente_id: '', departamento: '', modelo_id: '', item: '', titulo: '', data_evento: '', prioridade: 'normal', obs: '' });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { carregarItensAtendimento().then(r => { setItens(r.itens); if (r.erro) setErro(r.erro); }); }, []);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const item = itens.find(i => i.chave === f.item) || null;
  const escolherItem = (chave) => {
    const it = itens.find(i => i.chave === chave);
    const d = depSugerido(it) || f.departamento;
    const mod = modelos.find(m => m.departamento === d);
    setF(p => ({ ...p, item: chave, departamento: d, modelo_id: mod?.id || p.modelo_id }));
  };
  const grupos = useMemo(() => {
    const g = { servico: 'Serviços', infoproduto: 'Infoprodutos', curso: 'Escola', produto: 'Produtos e tecidos' };
    return Object.entries(g).map(([k, rot]) => ({ rot, itens: itens.filter(i => i.tipo === k) })).filter(x => x.itens.length);
  }, [itens]);
  const modelo = modelos.find(m => m.id === f.modelo_id);

  async function salvar() {
    if (!f.modelo_id || !f.departamento) { setErro('Escolha o tipo de atendimento.'); return; }
    setOcupado(true); setErro('');
    const r = await abrirAtendimento({ ...f, item });
    setOcupado(false);
    if (r.error) { setErro(r.error.message); if (r.data) onCriado(r.data); return; }
    onCriado(r.data);
  }

  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ marginBottom: 14 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>Tipo de atendimento *</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
          {modelos.map(m => (
            <button key={m.id} type="button" aria-pressed={f.modelo_id === m.id} onClick={() => setF(p => ({ ...p, modelo_id: m.id, departamento: m.departamento }))}
              style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 13, border: '1px solid ' + (f.modelo_id === m.id ? '#111' : '#e5e7eb'), background: f.modelo_id === m.id ? '#111' : '#fff', color: f.modelo_id === m.id ? '#fff' : '#111' }}>
              <b>{DEPS_ESTEIRA[m.departamento] || m.departamento}</b><div style={{ fontSize: 11, opacity: 0.75, marginTop: 2 }}>{m.nome}</div>
            </button>))}
        </div>
      </div>
      <ClienteRapido clientes={clientes} value={f.cliente_id} onChange={v => set('cliente_id', v)} onRecarregar={onRecarregar} label="Cliente (opcional)" origem="atendimento" />
      <div style={{ marginBottom: 14 }}>
        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>Serviço ou produto</label>
        <select value={f.item} onChange={e => escolherItem(e.target.value)} style={{ width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }}>
          <option value="">Escolha (ou deixe em branco e descreva no título)</option>
          {grupos.map(g => <optgroup key={g.rot} label={g.rot}>{g.itens.map(i => <option key={i.chave} value={i.chave}>{i.ref ? i.ref + ' · ' : ''}{i.nome}{i.ativo ? '' : ' (inativo)'}</option>)}</optgroup>)}
        </select>
      </div>
      <div style={{ fontSize: 12, color: '#6b7280', margin: '-6px 0 14px' }}>Os passos de cada tipo se ajustam em Ajustes &gt; Esteiras.</div>
      <Campo label="Título" value={f.titulo} onChange={v => set('titulo', v)} placeholder={item?.nome || 'Ex.: Vestido de madrinha azul'} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <Campo label="Data do evento" type="date" value={f.data_evento} onChange={v => set('data_evento', v)} />
        <Campo label="Prioridade" value={f.prioridade} onChange={v => set('prioridade', v || 'normal')} options={Object.entries(PRIOR).map(([value, p]) => ({ value, label: p.rotulo }))} />
      </div>
      <Campo label="O que a cliente quer" type="textarea" value={f.obs} onChange={v => set('obs', v)} />
      {modelo && <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 14 }}>A esteira "{modelo.nome}" será copiada para este atendimento; você pode pular, excluir ou acrescentar etapas depois.</div>}
      <BtnPrimary disabled={ocupado} onClick={salvar}>{ocupado ? 'Abrindo...' : 'Abrir atendimento'}</BtnPrimary>
    </div>
  );
}

function DetalheAtendimento({ at, etapas, cliente, clientes, os, modelos, onMudou, onFechar, onRecarregar, onNavegar, onAbrirOS, onRapido }) {
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [obsAberta, setObsAberta] = useState(null);
  const [cab, setCab] = useState({ prioridade: at.prioridade, data_evento: at.data_evento || '', obs: at.obs || '', cliente_id: at.cliente_id || '' });
  const [novaEtapa, setNovaEtapa] = useState('');
  useEffect(() => { setCab({ prioridade: at.prioridade, data_evento: at.data_evento || '', obs: at.obs || '', cliente_id: at.cliente_id || '' }); setErro(''); setAviso(''); }, [at.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const exec = async (p, ok) => { setErro(''); const { error } = await p; if (error) { setErro(error.message); return false; } if (ok) setAviso(ok); await onMudou(); return true; };
  const upd = (e, campos, ok) => exec(supabase.from('atendimento_etapas').update(campos).eq('id', e.id), ok);

  async function fechar(e, status) {
    let extra = {};
    if (status === 'declinado') {
      const motivo = window.prompt('Por que declinou? (fica registrado para análise)');
      if (motivo == null) return;
      extra.motivo = motivo || 'Sem motivo informado';
    }
    setErro('');
    const r = await fecharEtapa(e, etapas, status, extra);
    if (r.error) { setErro(r.error.message); return; }
    if (status === 'declinado' && window.confirm('Declinar também o atendimento inteiro?')) {
      await supabase.from('atendimentos').update({ status: 'declinado', motivo_declinio: extra.motivo, concluido_em: new Date().toISOString() }).eq('id', at.id);
    }
    const restantes = etapas.filter(x => x.id !== e.id && ['pendente', 'andamento'].includes(x.status));
    if (!restantes.length && status !== 'declinado' && at.status === 'aberto' && window.confirm('Todas as etapas foram fechadas. Concluir o atendimento?')) {
      await supabase.from('atendimentos').update({ status: 'concluido', concluido_em: new Date().toISOString() }).eq('id', at.id);
    }
    await onMudou();
  }
  const iniciar = (e) => upd(e, { status: 'andamento', iniciado_em: e.iniciado_em || new Date().toISOString() });
  const reabrir = (e) => upd(e, { status: 'pendente', concluido_em: null, minutos: null, motivo: null });
  const excluir = (e) => { if (window.confirm(`Excluir a etapa "${e.nome}" deste atendimento?`)) exec(supabase.from('atendimento_etapas').delete().eq('id', e.id)); };
  const mover = async (e, d) => {
    const viz = etapas[etapas.findIndex(x => x.id === e.id) + d]; if (!viz) return;
    await supabase.from('atendimento_etapas').update({ ordem: viz.ordem }).eq('id', e.id);
    await exec(supabase.from('atendimento_etapas').update({ ordem: e.ordem }).eq('id', viz.id));
  };
  const acrescentar = async () => {
    if (!novaEtapa.trim()) return;
    if (await exec(supabase.from('atendimento_etapas').insert({ atendimento_id: at.id, ordem: (etapas.at(-1)?.ordem || 0) + 1, nome: novaEtapa.trim() }))) setNovaEtapa('');
  };
  const salvarCab = () => exec(supabase.from('atendimentos').update({ prioridade: cab.prioridade || 'normal', data_evento: cab.data_evento || null, obs: cab.obs || null, cliente_id: cab.cliente_id || null, updated_at: new Date().toISOString() }).eq('id', at.id), 'Atendimento salvo.');
  const mudarStatus = async (status) => {
    let motivo = null;
    if (status === 'declinado') { motivo = window.prompt('Por que a cliente declinou?'); if (motivo == null) return; }
    await exec(supabase.from('atendimentos').update({ status, motivo_declinio: motivo, concluido_em: status === 'aberto' ? null : new Date().toISOString() }).eq('id', at.id), 'Situação atualizada.');
  };
  const marcarDuvida = async (valor) => {
    let motivo = at.duvida_motivo || null;
    if (valor) { motivo = window.prompt('Qual é a dúvida da cliente? (ajuda a conduzir a conversão)', motivo || ''); if (motivo == null) return; }
    await exec(supabase.from('atendimentos').update({ em_duvida: valor, duvida_motivo: motivo || null, updated_at: new Date().toISOString() }).eq('id', at.id), valor ? 'Marcado como cliente em dúvida.' : 'Dúvida resolvida.');
  };
  const excluirAt = async () => {
    if (!window.confirm(`Excluir o atendimento ${at.numero} e todas as etapas? A OS, o orçamento e a cliente não são apagados.`)) return;
    if (await exec(supabase.from('atendimentos').delete().eq('id', at.id))) onFechar();
  };

  async function acao(e) {
    const nome = cliente?.nome || '';
    switch (e.acao) {
      case 'agenda': return onRapido?.('agenda', { cliente_id: at.cliente_id, titulo: `${e.nome}${nome ? ' · ' + nome : ''}`, ordem_servico_id: at.ordem_servico_id });
      case 'notas': return onRapido?.('nota', { cliente_id: at.cliente_id, titulo: `${at.numero}: ${e.nome}` });
      case 'orcamento': return onNavegar?.('orcamentos');
      case 'venda': return onNavegar?.('pedidosvenda');
      case 'compra': return onNavegar?.('compras');
      case 'financeiro': return onNavegar?.('financeiro');
      case 'mensagem': {
        const tel = soDig(cliente?.telefone);
        if (!tel) { setErro('A cliente não tem telefone no cadastro.'); return; }
        window.open(`https://wa.me/${tel.length <= 11 ? '55' + tel : tel}`, '_blank', 'noopener');
        return;
      }
      case 'os': {
        if (at.ordem_servico_id) return onAbrirOS?.(at.ordem_servico_id);
        if (!cliente) { setErro('Escolha a cliente do atendimento antes de abrir a OS.'); return; }
        const r = await criarOS({ cliente, listaOS: os, descricao: at.titulo || at.item_nome, data_evento: at.data_evento, servico: at.item_nome, etapaInicial: 'os' });
        if (r.error) { setErro(r.error.message); return; }
        await supabase.from('atendimentos').update({ ordem_servico_id: r.data.id }).eq('id', at.id);
        await onRecarregar?.(); await onMudou(); setAviso(`OS ${r.data.numero} aberta e ligada a este atendimento.`);
        return;
      }
      case 'feedback': {
        const prazo = emDias(at.data_evento || hojeISO(), 2);
        await exec(supabase.from('tarefas').insert({ titulo: `Pedir feedback e foto${nome ? ' de ' + nome : ''} (${at.numero})`, descricao: 'Mensagem pós-evento: agradecer, pedir avaliação e foto usando a peça. Envie pela Central de conversas.', prazo, departamento: 'clientes', prioridade: 'normal', status: 'pendente', origem: 'esteira', cliente_id: at.cliente_id || null, ordem_servico_id: at.ordem_servico_id || null }), `Lembrete criado para ${fmtDate(prazo)} na agenda de Clientes.`);
        return;
      }
      default: return;
    }
  }

  const modelo = modelos.find(m => m.id === at.modelo_id);
  const totalMin = etapas.reduce((t, e) => t + (e.minutos || 0), 0);
  const osLig = os.find(o => o.id === at.ordem_servico_id);
  const btn = { border: '1px solid #d1d5db', background: '#fff', borderRadius: 5, padding: '3px 8px', fontSize: 12, cursor: 'pointer' };

  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>
        {DEPS_ESTEIRA[at.departamento] || at.departamento}{at.item_nome ? ' · ' + at.item_nome : ''}{modelo ? ' · esteira ' + modelo.nome : ''} · aberto em {fmtDate(at.created_at)} · {STATUS_AT[at.status]}
        {at.motivo_declinio && <div style={{ color: '#b91c1c' }}>Motivo: {at.motivo_declinio}</div>}
        {at.em_duvida && <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 8, padding: '8px 10px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, color: '#991b1b' }}>
          <Duvida /><span><b>Cliente em dúvida.</b>{at.duvida_motivo ? ' ' + at.duvida_motivo + '.' : ''} Sem link de pagamento: conduza a conversão.</span></div>}
        {osLig && <div><button type="button" onClick={() => onAbrirOS?.(osLig.id)} style={{ ...btn, marginTop: 6 }}>Abrir {osLig.numero}</button></div>}
        {totalMin > 0 && <div>Tempo registrado: <b>{fmtMin(totalMin)}</b></div>}
      </div>

      <Card style={{ marginBottom: 16, padding: 16 }}>
        <ClienteRapido clientes={clientes} value={cab.cliente_id} onChange={v => setCab(c => ({ ...c, cliente_id: v }))} onRecarregar={onRecarregar} origem="atendimento" />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Campo label="Prioridade" value={cab.prioridade} onChange={v => setCab(c => ({ ...c, prioridade: v || 'normal' }))} options={Object.entries(PRIOR).map(([value, p]) => ({ value, label: p.rotulo }))} />
          <Campo label="Data do evento" type="date" value={cab.data_evento} onChange={v => setCab(c => ({ ...c, data_evento: v }))} />
        </div>
        <Campo label="Anotações do atendimento" type="textarea" value={cab.obs} onChange={v => setCab(c => ({ ...c, obs: v }))} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <BtnPrimary small onClick={salvarCab}>Salvar</BtnPrimary>
          {at.status === 'aberto' ? <>
            <BtnSecondary small onClick={() => mudarStatus('concluido')}>Concluir</BtnSecondary>
            <BtnSecondary small onClick={() => mudarStatus('declinado')}>Cliente declinou</BtnSecondary>
            <BtnSecondary small onClick={() => marcarDuvida(!at.em_duvida)}>{at.em_duvida ? 'Dúvida resolvida' : 'Marcar cliente em dúvida'}</BtnSecondary>
          </> : <BtnSecondary small onClick={() => mudarStatus('aberto')}>Reabrir</BtnSecondary>}
          <BtnDanger small onClick={excluirAt}>Excluir</BtnDanger>
        </div>
      </Card>

      <h3 style={{ fontWeight: 700, margin: '0 0 8px' }}>Esteira</h3>
      {etapas.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13, marginBottom: 10 }}>Sem etapas. Acrescente abaixo.</div>}
      {etapas.map((e, i) => {
        const s = STATUS_ETAPA[e.status] || STATUS_ETAPA.pendente;
        const fechada = ['feito', 'pulado', 'declinado'].includes(e.status);
        const correndo = e.status === 'andamento' ? minutosEntre(e.iniciado_em) : null;
        return (
          <div key={e.id} style={{ borderLeft: `4px solid ${s.cor}`, background: e.status === 'andamento' ? '#fffdf5' : '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px', marginBottom: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ minWidth: 200, flex: 1 }}>
                <span style={{ color: '#9ca3af', marginRight: 6 }}>{i + 1}.</span>
                <b style={{ textDecoration: e.status === 'pulado' ? 'line-through' : 'none' }}>{e.nome}</b>{e.opcional && <span style={{ color: '#9ca3af', fontSize: 12 }}> (opcional)</span>}
                <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                  <Badge label={s.rotulo} color={s.cor} />
                  {e.minutos != null && <> · {fmtMin(e.minutos)}</>}
                  {correndo != null && <> · fazendo há {fmtMin(correndo)}</>}
                  {e.concluido_em && <> · {fmtDate(e.concluido_em)}</>}
                  {e.motivo && <span style={{ color: '#b91c1c' }}> · motivo: {e.motivo}</span>}
                </div>
                {e.obs && obsAberta !== e.id && <div style={{ fontSize: 13, marginTop: 4, whiteSpace: 'pre-wrap' }}>Obs.: {e.obs}</div>}
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                <input type="date" value={e.prazo || ''} onChange={ev => upd(e, { prazo: ev.target.value || null })} title="Prazo" style={{ ...btn, padding: '2px 4px', borderColor: e.prazo && e.prazo < hojeISO() && !fechada ? '#b91c1c' : '#d1d5db' }} />
                {e.acao && ACOES[e.acao] && <button type="button" style={{ ...btn, borderColor: '#c4a45a', color: '#7a5f1f' }} onClick={() => acao(e)}>{ACOES[e.acao]}</button>}
                {!fechada && e.status !== 'andamento' && <button type="button" style={btn} onClick={() => iniciar(e)}>Iniciar</button>}
                {!fechada && <button type="button" style={{ ...btn, borderColor: '#16a34a', color: '#166534' }} onClick={() => fechar(e, 'feito')}>Feito</button>}
                {!fechada && <button type="button" style={btn} onClick={() => fechar(e, 'pulado')}>Pular</button>}
                {!fechada && <button type="button" style={{ ...btn, color: '#b91c1c' }} onClick={() => fechar(e, 'declinado')}>Declinou</button>}
                {fechada && <button type="button" style={btn} onClick={() => reabrir(e)}>Reabrir</button>}
                <button type="button" style={btn} onClick={() => setObsAberta(obsAberta === e.id ? null : e.id)}>Obs.</button>
                <button type="button" style={btn} onClick={() => mover(e, -1)} aria-label="Subir etapa">Subir</button>
                <button type="button" style={btn} onClick={() => mover(e, 1)} aria-label="Descer etapa">Descer</button>
                <button type="button" style={{ ...btn, color: '#b91c1c' }} onClick={() => excluir(e)}>Excluir</button>
              </div>
            </div>
            {obsAberta === e.id && <ObsEtapa e={e} onSalvar={async (obs, minutos) => { if (await upd(e, { obs: obs || null, ...(minutos !== '' ? { minutos: Number(minutos) } : {}) })) setObsAberta(null); }} />}
          </div>);
      })}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input value={novaEtapa} onChange={e => setNovaEtapa(e.target.value)} onKeyDown={e => e.key === 'Enter' && acrescentar()} placeholder="Acrescentar etapa neste atendimento" style={{ flex: 1, padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
        <BtnSecondary small onClick={acrescentar}>Acrescentar</BtnSecondary>
      </div>
    </div>
  );
}

function ObsEtapa({ e, onSalvar }) {
  const [obs, setObs] = useState(e.obs || '');
  const [min, setMin] = useState(e.minutos ?? '');
  return (
    <div style={{ marginTop: 8 }}>
      <textarea value={obs} onChange={ev => setObs(ev.target.value)} rows={3} placeholder="Observação desta etapa" style={{ width: '100%', padding: 8, border: '1px solid #d1d5db', borderRadius: 6, fontFamily: 'inherit', boxSizing: 'border-box' }} />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
        <label style={{ fontSize: 12, color: '#6b7280' }}>Tempo gasto (min) <input type="number" min="0" value={min} onChange={ev => setMin(ev.target.value)} style={{ width: 80, padding: 4, border: '1px solid #d1d5db', borderRadius: 4 }} /></label>
        <BtnPrimary small onClick={() => onSalvar(obs, min)}>Salvar</BtnPrimary>
      </div>
    </div>
  );
}

function TempoPorEtapa({ lista, etapas, modelos }) {
  const [modeloId, setModeloId] = useState('');
  const linhas = useMemo(() => {
    const ats = new Set(lista.filter(a => !modeloId || a.modelo_id === modeloId).map(a => a.id));
    const m = {};
    etapas.filter(e => ats.has(e.atendimento_id)).forEach(e => {
      const k = e.nome;
      m[k] = m[k] || { nome: k, ordem: e.ordem, feitas: 0, minutos: 0, comTempo: 0, puladas: 0, declinadas: 0, motivos: [] };
      if (e.status === 'feito') { m[k].feitas++; if (e.minutos != null) { m[k].minutos += e.minutos; m[k].comTempo++; } }
      if (e.status === 'pulado') m[k].puladas++;
      if (e.status === 'declinado') { m[k].declinadas++; if (e.motivo) m[k].motivos.push(e.motivo); }
    });
    return Object.values(m).sort((a, b) => a.ordem - b.ordem);
  }, [lista, etapas, modeloId]);
  const declinados = lista.filter(a => a.status === 'declinado' && (!modeloId || a.modelo_id === modeloId));
  const th = { textAlign: 'left', padding: '8px 10px', fontSize: 12, color: '#6b7280', borderBottom: '1px solid #e5e7eb' };
  const td = { padding: '8px 10px', fontSize: 13, borderBottom: '1px solid #f3f4f6' };
  return (
    <div>
      <select value={modeloId} onChange={e => setModeloId(e.target.value)} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #d1d5db', marginBottom: 12 }}>
        <option value="">Todas as esteiras</option>
        {modelos.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
      </select>
      <Card style={{ padding: 0, overflowX: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Etapa</th><th style={th}>Feitas</th><th style={th}>Tempo médio</th><th style={th}>Puladas</th><th style={th}>Declinadas</th><th style={th}>Motivos</th></tr></thead>
          <tbody>
            {linhas.length === 0 && <tr><td style={td} colSpan={6}>Ainda sem etapas registradas.</td></tr>}
            {linhas.map(l => <tr key={l.nome}><td style={td}>{l.nome}</td><td style={td}>{l.feitas}</td><td style={td}>{l.comTempo ? fmtMin(Math.round(l.minutos / l.comTempo)) : '-'}</td><td style={td}>{l.puladas || '-'}</td><td style={td}>{l.declinadas || '-'}</td><td style={{ ...td, color: '#6b7280' }}>{l.motivos.slice(0, 3).join('; ')}</td></tr>)}
          </tbody>
        </table>
      </Card>
      {declinados.length > 0 && <Card><h3 style={{ fontWeight: 700, marginBottom: 8 }}>Atendimentos declinados</h3>
        {declinados.slice(0, 20).map(a => <div key={a.id} style={{ fontSize: 13, padding: '4px 0' }}>{a.numero} · {a.item_nome || a.titulo || ''}: <span style={{ color: '#b91c1c' }}>{a.motivo_declinio || 'sem motivo'}</span></div>)}
      </Card>}
    </div>
  );
}
