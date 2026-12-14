import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Badge, Card, BtnPrimary, BtnSecondary, TabBar, Drawer, Campo, Aviso, SeletorCliente, erroDeSchema, fmtDate, fmtDateTime, NomeCliente } from './ui.jsx';

// Escola de Moda & Costura (Plano Mestre 2027, cap. 07): cursos, preços, turmas, aulas, matrículas e pagamentos.
// Tabelas escola_*. O pagamento da Cakto confirma a matrícula sozinho (cakto_registrar → escola_registrar_pagamento)
// e o fluxo n8n "Das G — Escola" manda boas-vindas e lembretes pela Júlia.
const ST_MAT = {
  interessada: { label: 'Interessada', cor: '#6b7280' },
  pre_matricula: { label: 'Pré-matrícula', cor: '#0284c7' },
  aguardando_pagamento: { label: 'Aguardando pagamento', cor: '#d97706' },
  lista_espera: { label: 'Lista de espera', cor: '#7c3aed' },
  matriculada: { label: 'Matriculada', cor: '#16a34a' },
  cursando: { label: 'Cursando', cor: '#15803d' },
  concluida: { label: 'Concluída', cor: '#0f766e' },
  cancelada: { label: 'Cancelada', cor: '#9ca3af' },
};
const ST_TURMA = {
  planejada: { label: 'Planejada (inscrições fechadas)', cor: '#6b7280' },
  inscricoes_abertas: { label: 'Inscrições abertas', cor: '#16a34a' },
  confirmada: { label: 'Confirmada', cor: '#0284c7' },
  em_andamento: { label: 'Em andamento', cor: '#c4a45a' },
  encerrada: { label: 'Encerrada', cor: '#0f766e' },
  cancelada: { label: 'Cancelada', cor: '#9ca3af' },
};
const ST_AULA = { prevista: 'Prevista', a_confirmar: 'A confirmar', realizada: 'Realizada', cancelada: 'Cancelada', reposicao: 'Reposição' };
const MODALIDADE = { taxa_matricula: 'Taxa de matrícula', particular: 'Aula particular', mensal: 'Mensal', trimestral: 'Trimestre', trimestral_desconto: 'Trimestre −20%', cartao_3x: 'Trimestre 3x', avulso: 'Oficina avulsa' };
const DESTINO = { grupo_turma: 'Grupo da turma (WhatsApp)', alunas_turma: 'Cada aluna da turma', lista_espera_curso: 'Fila / lista de espera do curso' };
const brl = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = (t) => (t || '').slice(0, 5);
const opts = (o) => Object.entries(o).map(([value, v]) => ({ value, label: typeof v === 'string' ? v : v.label }));

export default function Escola({ clientes = [], onRecarregar }) {
  const [aba, setAba] = useState('turmas');
  const [d, setD] = useState({ cursos: [], precos: [], turmas: [], ocup: [], aulas: [], mats: [], pags: [], parc: [], certs: [], coms: [], pres: [] });
  const [fase2, setFase2] = useState(true);
  const [novaPre, setNovaPre] = useState(null);
  const [novoCom, setNovoCom] = useState(null);
  const [pendente, setPendente] = useState(false);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [turmaSel, setTurmaSel] = useState(null);
  const [matSel, setMatSel] = useState(null);
  const [nova, setNova] = useState(null);
  const [novoCurso, setNovoCurso] = useState(null);
  const [filtro, setFiltro] = useState('');
  const [busca, setBusca] = useState('');
  const [finTurma, setFinTurma] = useState('');
  const [finStatus, setFinStatus] = useState('');

  const carregar = async () => {
    const q = await Promise.all([
      supabase.from('escola_cursos').select('*').order('ordem'),
      supabase.from('escola_precos').select('*'),
      supabase.from('escola_turmas').select('*').order('data_inicio'),
      supabase.from('escola_turmas_ocupacao').select('*'),
      supabase.from('escola_aulas').select('*').order('data_hora'),
      supabase.from('escola_matriculas').select('*').order('created_at', { ascending: false }),
      supabase.from('escola_pagamentos').select('*').order('pago_em', { ascending: false }).limit(500),
    ]);
    if (q.some(r => erroDeSchema(r.error))) { setPendente(true); return; }
    const e = q.find(r => r.error); if (e) { setErro(e.error.message); return; }
    const [cursos, precos, turmas, ocup, aulas, mats, pags] = q.map(r => r.data || []);
    // Fase 2 (pré-matrícula, mensalidades, certificados, mensagens): tabelas novas podem ainda não existir no banco.
    const q2 = await Promise.all([
      supabase.from('financeiro_receber').select('*').not('escola_matricula_id', 'is', null).order('data_vencimento'),
      supabase.from('escola_certificados').select('*').order('emitido_em', { ascending: false }),
      supabase.from('escola_comunicados').select('*').order('agendado_para', { ascending: false }).limit(200),
    ]);
    const qp = await supabase.from('escola_presencas').select('*');
    const tem2 = !q2.some(r => r.error);
    setFase2(tem2);
    const [parc, certs, coms] = tem2 ? q2.map(r => r.data || []) : [[], [], []];
    setPendente(false); setErro(''); setD({ cursos, precos, turmas, ocup, aulas, mats, pags, parc, certs, coms, pres: qp.data || [] });
  };
  useEffect(() => { carregar(); }, []);

  const curso = (id) => d.cursos.find(c => c.id === id);
  const turma = (id) => d.turmas.find(t => t.id === id);
  const ocup = (id) => d.ocup.find(o => o.id === id) || {};
  const cliente = (id) => clientes.find(c => c.id === id);
  const taxa = d.precos.find(p => !p.curso_id && p.modalidade === 'taxa_matricula');
  // Financeiro e frequência de uma matrícula (cobranças em financeiro_receber + presenças nas aulas dadas da turma).
  const finDe = (mid) => resumoFin(d.parc.filter(p => p.escola_matricula_id === mid));
  const freqDe = (m) => {
    const dadas = d.aulas.filter(a => a.turma_id === m.turma_id && ['realizada', 'reposicao'].includes(a.status));
    const pres = dadas.filter(a => d.pres.some(p => p.aula_id === a.id && p.matricula_id === m.id && p.presente)).length;
    return { dadas: dadas.length, pres, pct: dadas.length ? Math.round(100 * pres / dadas.length) : null };
  };
  const baixar = (p, forma) => exec(() => supabase.from('financeiro_receber').update({ status: 'pago', pago_em: new Date().toISOString(), valor_pago: p.valor, forma: forma || p.forma || null }).eq('id', p.id), 'Baixa registrada.');
  const estornar = (p) => exec(() => supabase.from('financeiro_receber').update({ status: 'pendente', pago_em: null, valor_pago: null }).eq('id', p.id), 'Baixa desfeita.');
  const salvarChamada = async (aula, presentes, mats) => {
    const rows = mats.map(m => ({ aula_id: aula.id, matricula_id: m.id, presente: presentes.includes(m.id) }));
    const ok1 = await exec(() => supabase.from('escola_presencas').upsert(rows, { onConflict: 'aula_id,matricula_id' }));
    if (ok1 && ['prevista', 'a_confirmar'].includes(aula.status)) await exec(() => supabase.from('escola_aulas').update({ status: 'realizada' }).eq('id', aula.id));
    if (ok1) setOk('Chamada salva.');
  };

  const resumo = useMemo(() => {
    const ativas = d.mats.filter(m => ['matriculada', 'cursando'].includes(m.status));
    const mes = new Date().toISOString().slice(0, 7);
    return {
      matriculadas: ativas.length,
      reservas: d.mats.filter(m => ['pre_matricula', 'aguardando_pagamento'].includes(m.status)).length,
      interessadas: d.mats.filter(m => m.status === 'interessada').length,
      espera: d.mats.filter(m => m.status === 'lista_espera').length,
      semTurma: ativas.filter(m => !m.turma_id).length,
      receitaMes: d.pags.filter(p => (p.pago_em || '').startsWith(mes)).reduce((s, p) => s + Number(p.valor || 0), 0),
      precosPendentes: d.precos.filter(p => !p.aprovado).length,
    };
  }, [d]);

  const exec = async (fn, msg) => {
    setOcupado(true); setErro(''); setOk('');
    const r = await fn();
    setOcupado(false);
    if (r?.error) { setErro(r.error.message); return false; }
    if (msg) setOk(msg);
    await carregar(); return true;
  };

  // Troca rápida de status (listas de Pré-matrículas, Matrículas e turma). Ao voltar para fila/cancelar, o banco apaga as cobranças não pagas.
  const EFETIVAS = ['aguardando_pagamento', 'matriculada', 'cursando', 'concluida'];
  const mudarStatus = async (m, novo) => {
    if (!novo || novo === m.status) return;
    const nome = cliente(m.cliente_id)?.nome || 'a aluna';
    const de = ST_MAT[m.status]?.label || m.status, para = ST_MAT[novo]?.label || novo;
    let aviso = `Mudar ${nome} de "${de}" para "${para}"?`;
    if (['aguardando_pagamento', 'matriculada', 'cursando'].includes(m.status) && ['interessada', 'pre_matricula', 'lista_espera', 'cancelada'].includes(novo))
      aviso += '\n\nAs cobranças em aberto dessa matrícula serão apagadas (as já pagas ficam).';
    if (!confirm(aviso)) return;
    const patch = { status: novo };
    if (['matriculada', 'cursando'].includes(novo) && !m.pago_em) patch.pago_em = new Date().toISOString();
    if (novo === 'cancelada') { const mot = prompt('Motivo do cancelamento (opcional):') ; patch.motivo_cancelamento = mot || null; }
    await exec(() => supabase.from('escola_matriculas').update(patch).eq('id', m.id), `${nome}: agora ${para}.`);
  };
  const SeletorStatus = ({ m }) => {
    const st = ST_MAT[m.status] || {};
    return (
      <select value={m.status} disabled={ocupado} onClick={e => e.stopPropagation()} onChange={e => mudarStatus(m, e.target.value)} title="Mudar status"
        style={{ padding: '4px 8px', borderRadius: 20, border: `1px solid ${(st.cor || '#6b7280')}66`, background: (st.cor || '#6b7280') + '18', color: st.cor || '#374151', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
        {opts(ST_MAT).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>);
  };

  if (pendente) return <Aviso tipo="atencao">As tabelas da Escola ainda não existem neste banco (migração escola_estrutura).</Aviso>;

  const turmasCurso = d.turmas.filter(t => t.status !== 'cancelada');
  const matsFiltradas = d.mats.filter(m => (filtro === 'todas' ? true : filtro ? m.status === filtro : EFETIVAS.includes(m.status)) && (!busca.trim() || [cliente(m.cliente_id)?.nome, cliente(m.cliente_id)?.telefone].some(v => (v || '').toLowerCase().includes(busca.trim().toLowerCase()))));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>Escola de Moda & Costura</h2>
          <div style={{ color: '#6b7280', fontSize: 13 }}>Cursos, turmas, matrículas e pagamentos. O pagamento na Cakto confirma a matrícula automaticamente.</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {fase2 && <BtnSecondary onClick={() => setNovaPre({ cliente_id: '', curso_slug: '', preferencia_horario: '', experiencia: '', tem_maquina: '' })}>+ Pré-matrícula</BtnSecondary>}
          <BtnPrimary onClick={() => setNova({ cliente_id: '', turma_id: '', modalidade: '' })}>+ Nova matrícula</BtnPrimary>
        </div>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {ok && <Aviso tipo="ok">{ok}</Aviso>}
      {!fase2 && <Aviso tipo="atencao">Pré-matrícula, mensalidades, certificados e mensagens do grupo precisam da migração escola_fase2 no banco.</Aviso>}
      {resumo.precosPendentes > 0 && <Aviso tipo="atencao">{resumo.precosPendentes} preços ainda são proposta do Plano Mestre (não aprovados). Aprove na aba Cursos e preços antes de abrir as inscrições.</Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        {[['Matriculadas', resumo.matriculadas], ['Reservas a pagar', resumo.reservas], ['Interessadas', resumo.interessadas], ['Lista de espera', resumo.espera], ['Pagas sem turma', resumo.semTurma], ['Recebido no mês', brl(resumo.receitaMes)]].map(([l, v]) => (
          <Card key={l} style={{ padding: 14 }}><div style={{ fontSize: 11, color: '#6b7280', textTransform: 'uppercase' }}>{l}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div></Card>))}
      </div>

      <TabBar active={aba} onChange={setAba} tabs={[
        { id: 'fila', label: 'Pré-matrículas', count: d.mats.filter(m => ['interessada', 'pre_matricula', 'lista_espera'].includes(m.status)).length },
        { id: 'turmas', label: 'Turmas', count: d.turmas.length },
        { id: 'matriculas', label: 'Matrículas', count: d.mats.filter(m => ['aguardando_pagamento', 'matriculada', 'cursando'].includes(m.status)).length },
        { id: 'cursos', label: 'Cursos e preços' },
        { id: 'pagamentos', label: 'Pagamentos', count: d.pags.length },
        ...(fase2 ? [
          { id: 'mensalidades', label: 'Mensalidades', count: d.parc.filter(p => p.status !== 'pago').length },
          { id: 'mensagens', label: 'Mensagens', count: d.coms.filter(c => c.status === 'agendado').length },
          { id: 'certificados', label: 'Certificados', count: d.certs.length },
        ] : []),
      ]} />

      {aba === 'fila' && (
        <div>
          <Aviso tipo="info">Pré-matrícula é sem custo e entra na fila do curso por ordem de chegada. Quando a turma fechar, abra a turma e use “Fechar turma e chamar para pagar”: as primeiras da fila recebem o link da matrícula e o resto fica na lista de espera.</Aviso>
          {d.cursos.filter(c => d.mats.some(m => m.curso_id === c.id && ['interessada', 'pre_matricula', 'lista_espera'].includes(m.status))).map(c => {
            const fila = d.mats.filter(m => m.curso_id === c.id && ['interessada', 'pre_matricula', 'lista_espera'].includes(m.status)).sort((a, b) => a.created_at.localeCompare(b.created_at));
            return (
              <Card key={c.id} style={{ marginBottom: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>{c.nome} · {fila.length} na fila</div>
                {fila.map((m, i) => {
                  const cl = cliente(m.cliente_id); const st = ST_MAT[m.status] || {};
                  return (
                    <div key={m.id} onClick={() => setMatSel({ ...m })} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderTop: '1px solid #f3f4f6', cursor: 'pointer', fontSize: 13, flexWrap: 'wrap' }}>
                      <div style={{ width: 26, color: '#9ca3af' }}>{i + 1}º</div>
                      <div style={{ flex: 1, minWidth: 200 }}><b><NomeCliente cliente={cl} fallback="Cliente" /></b> <span style={{ color: '#9ca3af' }}>{cl?.telefone || ''}</span>
                        <div style={{ color: '#6b7280', fontSize: 12 }}>{[m.preferencia_horario && 'prefere ' + m.preferencia_horario, m.experiencia, m.tem_maquina === true ? 'tem máquina' : m.tem_maquina === false ? 'sem máquina' : null, m.origem, fmtDate(m.created_at)].filter(Boolean).join(' · ')}</div></div>
                      {m.turma_id && <span style={{ fontSize: 12, color: '#6b7280' }}>{turma(m.turma_id)?.nome}</span>}
                      <SeletorStatus m={m} />
                    </div>);
                })}
              </Card>);
          })}
          {!d.mats.some(m => ['interessada', 'pre_matricula', 'lista_espera'].includes(m.status)) && <Card><div style={{ color: '#9ca3af', fontSize: 14 }}>Ninguém na fila ainda.</div></Card>}
        </div>)}

      {aba === 'mensalidades' && (() => {
        const linhas = d.parc.filter(p => {
          const m = d.mats.find(x => x.id === p.escola_matricula_id);
          if (finTurma && m?.turma_id !== finTurma) return false;
          if (finStatus === 'aberto') return p.status !== 'pago';
          if (finStatus === 'vencido') return p.status !== 'pago' && p.data_vencimento < new Date().toISOString().slice(0, 10);
          if (finStatus === 'pago') return p.status === 'pago';
          return true;
        });
        const tot = resumoFin(linhas);
        const sel = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 };
        return (
          <Card>
            <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 10 }}>Cobranças da Escola. Também aparecem no Financeiro (categoria Escola). O pagamento confirmado pelo gateway dá baixa sozinho na mais antiga.</div>
            <div style={{ display: 'flex', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
              <select value={finTurma} onChange={e => setFinTurma(e.target.value)} style={sel}><option value="">Todas as turmas</option>{d.turmas.filter(t => t.status !== 'cancelada').map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
              <select value={finStatus} onChange={e => setFinStatus(e.target.value)} style={sel}><option value="">Todas</option><option value="aberto">Em aberto</option><option value="vencido">Vencidas</option><option value="pago">Pagas</option></select>
              <div style={{ marginLeft: 'auto', fontSize: 13, alignSelf: 'center' }}>Pago <b style={{ color: '#16a34a' }}>{brl(tot.pago)}</b> · Em aberto <b>{brl(tot.aberto)}</b> · Vencido <b style={{ color: '#dc2626' }}>{brl(tot.vencido)}</b></div>
            </div>
            {linhas.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhuma cobrança aqui. Elas são criadas quando a aluna é chamada para pagar ou matriculada.</div>}
            {linhas.map(p => (
              <div key={p.id}>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 6, cursor: 'pointer' }} onClick={() => { const m = d.mats.find(x => x.id === p.escola_matricula_id); if (m) setMatSel({ ...m }); }}><NomeCliente id={p.cliente_id} fallback="—" /></div>
                <ParcelaLinha p={p} ocupado={ocupado} onBaixar={baixar} onEstornar={estornar} />
              </div>))}
          </Card>);
      })()}

      {aba === 'mensagens' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13, color: '#6b7280' }}>Mensagens para o grupo de WhatsApp da turma, para cada aluna ou para a lista de espera. O fluxo da Escola no n8n envia na hora marcada.</div>
            <BtnPrimary small onClick={() => setNovoCom({ turma_id: '', curso_id: '', destino: 'grupo_turma', mensagem: '', agendado_para: '' })}>+ Nova mensagem</BtnPrimary>
          </div>
          <Card>
            {d.coms.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhuma mensagem ainda.</div>}
            {d.coms.map(k => (
              <div key={k.id} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ width: 120 }}>{fmtDateTime(k.agendado_para)}</div>
                <div style={{ flex: 1, minWidth: 220 }}><b>{DESTINO[k.destino]}</b> · {turma(k.turma_id)?.nome || curso(k.curso_id)?.nome || ''}<div style={{ whiteSpace: 'pre-wrap', color: '#374151' }}>{k.mensagem}</div>{k.erro && <div style={{ color: '#dc2626' }}>{k.erro}</div>}</div>
                <Badge label={k.status} color={k.status === 'enviado' ? '#16a34a' : k.status === 'erro' ? '#dc2626' : '#d97706'} />
                {k.status === 'agendado' && <BtnSecondary small onClick={() => exec(() => supabase.from('escola_comunicados').update({ status: 'cancelado' }).eq('id', k.id), 'Mensagem cancelada.')}>Cancelar</BtnSecondary>}
              </div>))}
          </Card>
        </div>)}

      {aba === 'certificados' && (
        <Card>
          {d.certs.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum certificado emitido. Emita pela matrícula da aluna (exige 75% de presença nas aulas realizadas).</div>}
          {d.certs.map(c => (
            <div key={c.id} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13, alignItems: 'center', flexWrap: 'wrap', opacity: c.cancelado ? 0.5 : 1 }}>
              <div style={{ width: 130, fontFamily: 'monospace' }}>{c.codigo}</div>
              <div style={{ flex: 1, minWidth: 200 }}><b><NomeCliente id={c.cliente_id} nome={c.nome_aluna} /></b> · {c.curso_nome} · {c.carga_horaria_h}h · {c.frequencia_pct != null ? c.frequencia_pct + '% presença' : 'emitido manualmente'}</div>
              <div>{fmtDate(c.data_conclusao)}</div>
              <BtnSecondary small onClick={() => imprimirCertificado(c)}>Imprimir / PDF</BtnSecondary>
            </div>))}
        </Card>)}

      {aba === 'turmas' && (() => {
        const ABERTAS = ['inscricoes_abertas', 'confirmada', 'em_andamento'];
        const cont = (tid, sts) => d.mats.filter(m => m.turma_id === tid && sts.includes(m.status)).length;
        const ordenar = (a, b) => (a.data_inicio || '9999').localeCompare(b.data_inicio || '9999');
        const grupos = [
          { id: 'abertas', titulo: 'Inscrições abertas', lista: d.turmas.filter(t => ABERTAS.includes(t.status)).sort(ordenar), aberta: true },
          { id: 'proximas', titulo: 'Próximas turmas (inscrições fechadas)', lista: d.turmas.filter(t => t.status === 'planejada').sort(ordenar) },
          { id: 'passadas', titulo: 'Encerradas e canceladas', lista: d.turmas.filter(t => ['encerrada', 'cancelada'].includes(t.status)).sort((a, b) => ordenar(b, a)) },
        ];
        const cols = 'minmax(200px,2.4fr) 90px 120px 150px repeat(5, 78px) 90px';
        const th = { fontSize: 11, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 };
        const num = { textAlign: 'right' };
        const Cab = () => (
          <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, padding: '8px 12px', borderBottom: '1px solid #e5e7eb', ...th }}>
            <span>Turma</span><span>Início</span><span>Horário</span><span>Status</span>
            <span style={num}>Pré-matr.</span><span style={num}>A pagar</span><span style={num}>Matric.</span><span style={num}>Vagas livres</span><span style={num}>Espera</span><span />
          </div>);
        const Linha = ({ t, aberta }) => {
          const o = ocup(t.id); const st = ST_TURMA[t.status] || {};
          const cel = { fontWeight: aberta ? 700 : 400 };
          return (
            <div onClick={aberta ? () => setTurmaSel(t) : undefined} title={aberta ? 'Abrir turma' : 'Inscrições fechadas'}
              style={{ display: 'grid', gridTemplateColumns: cols, gap: 8, alignItems: 'center', padding: '10px 12px', borderBottom: '1px solid #f3f4f6', fontSize: 13,
                cursor: aberta ? 'pointer' : 'default', color: aberta ? '#111827' : '#9ca3af', background: aberta ? '#fff' : '#fafafa' }}
              onMouseEnter={e => { if (aberta) e.currentTarget.style.background = '#fbf8f1'; }} onMouseLeave={e => { if (aberta) e.currentTarget.style.background = '#fff'; }}>
              <span style={cel}>{t.nome}<div style={{ fontSize: 12, fontWeight: 400, color: aberta ? '#6b7280' : '#b0b4bb' }}>{curso(t.curso_id)?.nome}</div></span>
              <span style={cel}>{fmtDate(t.data_inicio)}</span>
              <span style={cel}>{t.dia_semana} {hora(t.hora_inicio)}–{hora(t.hora_fim)}</span>
              <span><Badge label={st.label || t.status} color={aberta ? st.cor : '#9ca3af'} /></span>
              <span style={{ ...num, ...cel }}>{cont(t.id, ['interessada', 'pre_matricula'])}</span>
              <span style={{ ...num, ...cel }}>{cont(t.id, ['aguardando_pagamento'])}</span>
              <span style={{ ...num, ...cel, color: aberta ? '#16a34a' : undefined }}>{o.matriculadas || 0}/{t.vagas_max}</span>
              <span style={{ ...num, ...cel }}>{o.vagas_livres ?? t.vagas_max}</span>
              <span style={{ ...num, ...cel }}>{o.lista_espera || 0}</span>
              <span style={{ textAlign: 'right' }}>{!aberta && <button onClick={(e) => { e.stopPropagation(); setTurmaSel(t); }} title="Editar a turma (por exemplo, abrir as inscrições)"
                style={{ background: 'none', border: '1px solid #e5e7eb', borderRadius: 6, padding: '3px 8px', fontSize: 11, color: '#6b7280', cursor: 'pointer' }}>Gerenciar</button>}</span>
            </div>);
        };
        return (
          <div>
            {grupos.map(g => g.lista.length > 0 && (
              <Card key={g.id} style={{ padding: 0, marginBottom: 14, overflowX: 'auto' }}>
                {g.id === 'passadas' ? (
                  <details><summary style={{ padding: '12px 14px', cursor: 'pointer', fontWeight: 600, color: '#6b7280' }}>{g.titulo} ({g.lista.length})</summary>
                    <div style={{ minWidth: 980 }}><Cab />{g.lista.map(t => <Linha key={t.id} t={t} aberta={false} />)}</div></details>
                ) : (<>
                  <div style={{ padding: '12px 14px', fontWeight: 700, color: g.aberta ? '#111827' : '#6b7280' }}>{g.titulo} ({g.lista.length})</div>
                  <div style={{ minWidth: 980 }}><Cab />{g.lista.map(t => <Linha key={t.id} t={t} aberta={!!g.aberta} />)}</div>
                </>)}
              </Card>))}
            {d.turmas.length === 0 && <Card><div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhuma turma cadastrada.</div></Card>}
          </div>);
      })()}

      {aba === 'matriculas' && (
        <Card>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar aluna..." style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, flex: 1, minWidth: 200 }} />
            <select value={filtro} onChange={e => setFiltro(e.target.value)} style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
              <option value="">Matrículas (a pagar, matriculadas, cursando, concluídas)</option><option value="todas">Todas, inclusive pré-matrículas e canceladas</option>{opts(ST_MAT).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {matsFiltradas.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhuma matrícula ainda.</div>}
          {matsFiltradas.map(m => {
            const c = cliente(m.cliente_id); const st = ST_MAT[m.status] || {};
            return (
              <div key={m.id} onClick={() => setMatSel({ ...m })} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontWeight: 600 }}><NomeCliente cliente={c} fallback="Cliente" /> <span style={{ color: '#9ca3af', fontWeight: 400, fontSize: 12 }}>{c?.telefone || ''}</span></div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{curso(m.curso_id)?.nome} · {turma(m.turma_id)?.nome || 'sem turma'} · {MODALIDADE[m.modalidade] || m.modalidade || '—'} · {fmtDate(m.created_at)} · {m.origem || ''}</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{brl(m.valor_primeiro_pagamento)}</div>
                <SeletorStatus m={m} />
              </div>);
          })}
        </Card>)}

      {aba === 'cursos' && (
        <div>
          {taxa && <Card style={{ marginBottom: 14 }}><PrecoLinha p={taxa} titulo="Taxa de matrícula (isenta para quem já fez curso)" onSalvar={(patch) => exec(() => supabase.from('escola_precos').update(patch).eq('id', taxa.id), 'Preço salvo.')} /></Card>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
            <BtnSecondary small onClick={() => setNovoCurso({ nome: '', tipo: 'workshop', area: 'costura', descricao: '' })}>+ Oficina ou workshop (rascunho)</BtnSecondary>
          </div>
          {d.cursos.map(c => (
            <Card key={c.id} style={{ marginBottom: 14, opacity: c.ativo ? 1 : 0.85, borderStyle: c.status_aprovacao === 'rascunho' ? 'dashed' : 'solid' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div><b style={{ fontSize: 16 }}>{c.nome}</b>{' '}
                  <Badge label={c.tipo === 'curso' ? `${c.modulos} módulos · ${c.aulas_por_modulo} aulas cada` : c.tipo === 'workshop' ? 'Workshop' : 'Oficina'} color="#c4a45a" />{' '}
                  <Badge label={c.area === 'imagem_pessoal' ? 'Imagem pessoal' : 'Costura'} color="#0284c7" />{' '}
                  {c.status_aprovacao === 'rascunho' && <Badge label="Rascunho" color="#6b7280" />}
                  {!c.ativo && <Badge label="Fora da venda" color="#9ca3af" />}
                </div>
                <span style={{ fontSize: 12, color: '#6b7280' }}>{c.observacoes || ''}</span>
              </div>
              <div style={{ fontSize: 13, color: '#6b7280', margin: '6px 0 10px' }}>{c.descricao}</div>
              {(c.conteudo || []).length > 0 && (
                <details style={{ marginBottom: 10 }}><summary style={{ cursor: 'pointer', fontSize: 13, color: '#c4a45a', fontWeight: 600 }}>Conteúdo das aulas</summary>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 8 }}>
                    {c.conteudo.map(mo => <div key={mo.modulo} style={{ fontSize: 13 }}><b>Módulo {mo.modulo} — {mo.titulo}</b><ol style={{ margin: '4px 0', paddingLeft: 18 }}>{mo.aulas.map(a => <li key={a}>{a}</li>)}</ol></div>)}
                  </div></details>)}
              {c.tipo !== 'curso' && !d.precos.some(p => p.curso_id === c.id) && (
                <div style={{ fontSize: 13, color: '#6b7280', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>Sem preço definido.
                  <BtnSecondary small onClick={() => { const v = prompt('Valor da inscrição (R$):'); if (v && !isNaN(Number(v.replace(',', '.')))) exec(() => supabase.from('escola_precos').insert({ curso_id: c.id, modalidade: 'avulso', descricao: 'Inscrição avulsa', valor: Number(v.replace(',', '.')), cakto_nome: 'Escola DAS G — ' + (c.tipo === 'workshop' ? 'Workshop ' : 'Oficina ') + c.nome }), 'Preço criado (não aprovado).'); }}>Definir preço</BtnSecondary>
                </div>)}
              <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
                <BtnSecondary small onClick={() => { const nome = prompt('Nome / tema:', c.nome); if (nome) exec(() => supabase.from('escola_cursos').update({ nome }).eq('id', c.id), 'Nome salvo.'); }}>Renomear</BtnSecondary>
                <BtnSecondary small onClick={() => exec(() => supabase.from('escola_cursos').update({ ativo: !c.ativo, status_aprovacao: !c.ativo && c.status_aprovacao === 'rascunho' ? 'proposta' : c.status_aprovacao }).eq('id', c.id), c.ativo ? 'Retirado da venda.' : 'Liberado para a Júlia oferecer.')}>{c.ativo ? 'Tirar da venda' : 'Colocar à venda'}</BtnSecondary>
              </div>
              {d.precos.filter(p => p.curso_id === c.id).sort((a, b) => a.valor - b.valor).map(p => (
                <PrecoLinha key={p.id} p={p} titulo={MODALIDADE[p.modalidade] + (p.parcelas > 1 ? ` (${p.parcelas}x de ${brl(p.valor / p.parcelas)})` : '')}
                  onSalvar={(patch) => exec(() => supabase.from('escola_precos').update(patch).eq('id', p.id), 'Preço salvo.')} />))}
            </Card>))}
        </div>)}

      {aba === 'pagamentos' && (
        <Card>
          {d.pags.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum pagamento da Escola ainda. Eles chegam sozinhos da Cakto.</div>}
          {d.pags.map(p => (
            <div key={p.id} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13, flexWrap: 'wrap' }}>
              <div style={{ width: 130 }}>{fmtDateTime(p.pago_em)}</div>
              <div style={{ flex: 1, minWidth: 200 }}><b><NomeCliente id={p.cliente_id} fallback="—" /></b> · {p.produto}</div>
              <div>{p.referencia === 'mensalidade' ? 'Mensalidade' : p.referencia === 'primeiro_pagamento' ? '1º pagamento' : 'Sem matrícula'}</div>
              <div style={{ fontWeight: 700, width: 100, textAlign: 'right' }}>{brl(p.valor)}</div>
            </div>))}
        </Card>)}

      <Drawer open={!!turmaSel} onClose={() => setTurmaSel(null)} title={turmaSel?.nome || 'Turma'} width={620}>
        {turmaSel && <TurmaDetalhe t={turmaSel} curso={curso(turmaSel.curso_id)} aulas={d.aulas.filter(a => a.turma_id === turmaSel.id)}
          mats={d.mats.filter(m => m.turma_id === turmaSel.id && m.status !== 'cancelada')} cliente={cliente} ocupado={ocupado}
          onSalvarTurma={async (patch) => { if (await exec(() => supabase.from('escola_turmas').update(patch).eq('id', turmaSel.id), 'Turma salva.')) setTurmaSel(s => ({ ...s, ...patch })); }}
          onSalvarAula={(id, patch) => exec(() => supabase.from('escola_aulas').update(patch).eq('id', id), 'Aula salva.')}
          onAbrirMat={(m) => { setTurmaSel(null); setMatSel({ ...m }); }} seletor={(m) => <SeletorStatus m={m} />} fase2={fase2} finDe={finDe} freqDe={freqDe} pres={d.pres} onChamada={salvarChamada}
          filaCurso={d.mats.filter(m => m.curso_id === turmaSel.curso_id && ['interessada', 'pre_matricula', 'lista_espera'].includes(m.status) && (!m.turma_id || m.turma_id === turmaSel.id)).length}
          onFechar={async () => {
            if (!confirm('Fechar a turma? As primeiras da fila (até completar as vagas) recebem o link para pagar a matrícula; as demais ficam na lista de espera.')) return;
            setOcupado(true); setErro(''); setOk('');
            const { data, error } = await supabase.rpc('escola_fechar_turma', { p_turma_id: turmaSel.id });
            setOcupado(false);
            if (error || !data?.ok) { setErro(error?.message || 'Não foi possível fechar: ' + (data?.erro || '')); return; }
            setOk(`Turma fechada: ${data.chamadas_para_pagar} chamadas para pagar, ${data.lista_espera} na lista de espera.`);
            setTurmaSel(null); await carregar();
          }} />}
      </Drawer>

      <Drawer open={!!matSel} onClose={() => setMatSel(null)} title="Matrícula" width={520}>
        {matSel && (
          <div>
            <Campo label="Aluna" readonly value={`${cliente(matSel.cliente_id)?.nome || ''} ${cliente(matSel.cliente_id)?.telefone || ''}`} />
            {cliente(matSel.cliente_id) && <div style={{ margin: '-8px 0 14px', fontSize: 13 }}><NomeCliente id={matSel.cliente_id} nome="Abrir cadastro da aluna" /></div>}
            <Campo label="Curso" readonly value={curso(matSel.curso_id)?.nome} />
            <Campo label="Turma" value={matSel.turma_id || ''} onChange={v => setMatSel({ ...matSel, turma_id: v || null })}
              options={turmasCurso.filter(t => t.curso_id === matSel.curso_id).map(t => ({ value: t.id, label: `${t.nome} (${ocup(t.id).vagas_livres ?? '?'} vagas)` }))} />
            <Campo label="Status" value={matSel.status} onChange={v => setMatSel({ ...matSel, status: v })} options={opts(ST_MAT)} />
            {matSel.status === 'cancelada' && <Campo label="Motivo do cancelamento" value={matSel.motivo_cancelamento} onChange={v => setMatSel({ ...matSel, motivo_cancelamento: v })} />}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Campo label="Modalidade" readonly value={MODALIDADE[matSel.modalidade] || matSel.modalidade} />
              <Campo label="1º pagamento" readonly value={`${brl(matSel.valor_primeiro_pagamento)}${matSel.isenta_taxa ? ' (isenta de taxa)' : matSel.valor_taxa ? ` (inclui taxa ${brl(matSel.valor_taxa)})` : ''}`} />
            </div>
            {matSel.link_pagamento && <Campo label="Link de pagamento" readonly value={matSel.link_pagamento} />}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Campo label="Contrato aceito em" type="date" value={(matSel.contrato_aceito_em || '').slice(0, 10)} onChange={v => setMatSel({ ...matSel, contrato_aceito_em: v || null })} />
              <Campo label="Autoriza uso de imagem" value={matSel.autoriza_imagem == null ? '' : String(matSel.autoriza_imagem)} onChange={v => setMatSel({ ...matSel, autoriza_imagem: v === '' ? null : v === 'true' })} options={[{ value: 'true', label: 'Sim' }, { value: 'false', label: 'Não' }]} />
            </div>
            <Campo label="Observações" type="textarea" value={matSel.observacoes} onChange={v => setMatSel({ ...matSel, observacoes: v })} />
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 14 }}>
              Pago em: {fmtDateTime(matSel.pago_em)} · Boas-vindas: {fmtDateTime(matSel.boas_vindas_enviada_em)} · Lembrete de pagamento: {fmtDateTime(matSel.lembrete_pagamento_em)}
            </div>
            <BtnPrimary disabled={ocupado} onClick={async () => {
              const patch = { turma_id: matSel.turma_id, status: matSel.status, motivo_cancelamento: matSel.motivo_cancelamento || null, contrato_aceito_em: matSel.contrato_aceito_em, autoriza_imagem: matSel.autoriza_imagem, observacoes: matSel.observacoes || null };
              if (['matriculada', 'cursando'].includes(matSel.status) && !matSel.pago_em) patch.pago_em = new Date().toISOString();
              if (await exec(() => supabase.from('escola_matriculas').update(patch).eq('id', matSel.id), 'Matrícula salva.')) setMatSel(null);
            }}>Salvar</BtnPrimary>
            {fase2 && (() => {
              const f = finDe(matSel.id); const fr = freqDe(matSel);
              return (
                <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #f3f4f6' }}>
                  <b style={{ fontSize: 13 }}>Financeiro da aluna</b>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, margin: '8px 0' }}>
                    {[['Pago', f.pago, '#16a34a'], ['Em aberto', f.aberto, '#374151'], ['Vencido', f.vencido, '#dc2626']].map(([l, v, c]) => (
                      <div key={l} style={{ background: '#f9fafb', borderRadius: 6, padding: '6px 8px' }}><div style={{ fontSize: 11, color: '#6b7280' }}>{l}</div><div style={{ fontWeight: 700, color: c }}>{brl(v)}</div></div>))}
                  </div>
                  {f.linhas.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>Nenhuma cobrança ainda. Elas são criadas quando a aluna é chamada para pagar ou matriculada.</div>}
                  {f.linhas.map(p => <ParcelaLinha key={p.id} p={p} ocupado={ocupado} onBaixar={baixar} onEstornar={estornar} />)}
                  {matSel.turma_id && <div style={{ fontSize: 13, marginTop: 12 }}><b>Frequência:</b> {fr.dadas ? `${fr.pres} de ${fr.dadas} aulas dadas (${fr.pct}%)` : 'nenhuma aula dada ainda'}{fr.pct != null && fr.pct < 75 && <span style={{ color: '#dc2626' }}> · abaixo de 75%</span>}</div>}
                </div>);
            })()}
            {fase2 && ['matriculada', 'cursando', 'concluida'].includes(matSel.status) && (
              <div style={{ marginTop: 16, paddingTop: 12, borderTop: '1px solid #f3f4f6' }}>
                <b style={{ fontSize: 13 }}>Certificado</b>
                {d.certs.filter(c => c.matricula_id === matSel.id && !c.cancelado).map(c => (
                  <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, margin: '6px 0' }}>{c.codigo} · {c.curso_nome}<BtnSecondary small onClick={() => imprimirCertificado(c)}>Imprimir / PDF</BtnSecondary></div>))}
                <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                  <BtnSecondary small disabled={ocupado} onClick={async () => {
                    setOcupado(true); setErro(''); setOk('');
                    let { data, error } = await supabase.rpc('escola_emitir_certificado', { p_matricula_id: matSel.id });
                    if (!error && data?.erro === 'frequencia_insuficiente' && confirm(`Presença de ${data.frequencia_pct ?? 0}% (${data.presencas} de ${data.aulas_realizadas} aulas realizadas). Emitir mesmo assim?`))
                      ({ data, error } = await supabase.rpc('escola_emitir_certificado', { p_matricula_id: matSel.id, p_forcar: true }));
                    setOcupado(false);
                    if (error || !data?.ok) { setErro(error?.message || 'Certificado não emitido: ' + (data?.erro || '')); return; }
                    setOk(data.ja_existia ? 'Esse certificado já existia.' : 'Certificado ' + data.codigo + ' emitido.'); await carregar();
                  }}>Emitir certificado do módulo</BtnSecondary>
                </div>
              </div>)}
            {['matriculada', 'cursando'].includes(matSel.status) && !matSel.boas_vindas_enviada_em && <div style={{ fontSize: 12, color: '#6b7280', marginTop: 10 }}>Ao marcar como matriculada, a Júlia envia as boas-vindas automaticamente (quando o fluxo da Escola estiver ligado).</div>}
          </div>)}
      </Drawer>

      <Drawer open={!!novoCurso} onClose={() => setNovoCurso(null)} title="Nova oficina ou workshop" width={460}>
        {novoCurso && (
          <div>
            <Campo label="Nome / tema" value={novoCurso.nome} onChange={v => setNovoCurso({ ...novoCurso, nome: v })} placeholder="Ex.: Workshop de imagem pessoal — tema a definir" />
            <Campo label="Tipo" value={novoCurso.tipo} onChange={v => setNovoCurso({ ...novoCurso, tipo: v })} options={[{ value: 'workshop', label: 'Workshop' }, { value: 'oficina', label: 'Oficina' }]} />
            <Campo label="Área" value={novoCurso.area} onChange={v => setNovoCurso({ ...novoCurso, area: v })} options={[{ value: 'costura', label: 'Costura' }, { value: 'imagem_pessoal', label: 'Imagem pessoal' }]} />
            <Campo label="Descrição" type="textarea" value={novoCurso.descricao} onChange={v => setNovoCurso({ ...novoCurso, descricao: v })} />
            <Aviso tipo="info">Fica como rascunho, fora da venda e sem preço. A Júlia só oferece depois que você colocar à venda.</Aviso>
            <BtnPrimary disabled={ocupado || !novoCurso.nome.trim() || !novoCurso.area || !novoCurso.tipo} onClick={async () => {
              const slug = (novoCurso.tipo + '-' + novoCurso.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + Date.now().toString(36).slice(-4);
              if (await exec(() => supabase.from('escola_cursos').insert({ slug, nome: novoCurso.nome.trim(), tipo: novoCurso.tipo, area: novoCurso.area, descricao: novoCurso.descricao || null, modulos: 1, aulas_por_modulo: 1, ativo: false, status_aprovacao: 'rascunho', ordem: 30 }), 'Rascunho criado.')) setNovoCurso(null);
            }}>Criar rascunho</BtnPrimary>
          </div>)}
      </Drawer>

      <Drawer open={!!novaPre} onClose={() => setNovaPre(null)} title="Pré-matrícula (sem custo)" width={480}>
        {novaPre && (
          <div>
            <SeletorCliente clientes={clientes} value={novaPre.cliente_id} onChange={v => setNovaPre({ ...novaPre, cliente_id: v })} label="Interessada" />
            <Campo label="Curso" value={novaPre.curso_slug} onChange={v => setNovaPre({ ...novaPre, curso_slug: v })} options={d.cursos.filter(c => c.ativo).map(c => ({ value: c.slug, label: c.nome }))} />
            <Campo label="Preferência de horário" value={novaPre.preferencia_horario} onChange={v => setNovaPre({ ...novaPre, preferencia_horario: v })} placeholder="Ex.: terça à tarde, sábado de manhã" />
            <Campo label="O que já sabe de costura" value={novaPre.experiencia} onChange={v => setNovaPre({ ...novaPre, experiencia: v })} placeholder="Ex.: nunca costurou; faz barras" />
            <Campo label="Tem máquina em casa?" value={novaPre.tem_maquina} onChange={v => setNovaPre({ ...novaPre, tem_maquina: v })} options={[{ value: 'true', label: 'Sim' }, { value: 'false', label: 'Não' }]} />
            <BtnPrimary disabled={ocupado || !novaPre.cliente_id || !novaPre.curso_slug} onClick={async () => {
              const cl = cliente(novaPre.cliente_id);
              if (!cl?.telefone && !cl?.email) { setErro('A cliente precisa ter telefone ou e-mail.'); return; }
              setOcupado(true); setErro(''); setOk('');
              const { data, error } = await supabase.rpc('escola_pre_matricula_lista', { p_telefone: cl.telefone || null, p_nome: cl.nome, p_curso_slug: novaPre.curso_slug, p_email: cl.email || null,
                p_preferencia_horario: novaPre.preferencia_horario || null, p_experiencia: novaPre.experiencia || null, p_tem_maquina: novaPre.tem_maquina === '' ? null : novaPre.tem_maquina === 'true', p_origem: 'CRM' });
              setOcupado(false);
              if (error || !data?.ok) { setErro(error?.message || 'Não foi possível: ' + (data?.erro || '')); return; }
              setOk(`${cl.nome} está na fila de ${data.curso} (${data.posicao_na_fila}º lugar).`); setNovaPre(null); setAba('fila'); await carregar();
            }}>Salvar pré-matrícula</BtnPrimary>
          </div>)}
      </Drawer>

      <Drawer open={!!novoCom} onClose={() => setNovoCom(null)} title="Nova mensagem da Escola" width={500}>
        {novoCom && (
          <div>
            <Campo label="Para quem" value={novoCom.destino} onChange={v => setNovoCom({ ...novoCom, destino: v })} options={opts(DESTINO)} />
            {novoCom.destino === 'lista_espera_curso'
              ? <Campo label="Curso" value={novoCom.curso_id} onChange={v => setNovoCom({ ...novoCom, curso_id: v })} options={d.cursos.map(c => ({ value: c.id, label: c.nome }))} />
              : <Campo label="Turma" value={novoCom.turma_id} onChange={v => setNovoCom({ ...novoCom, turma_id: v })} options={d.turmas.filter(t => t.status !== 'cancelada').map(t => ({ value: t.id, label: t.nome + (t.whatsapp_grupo_id ? '' : ' (sem grupo cadastrado)') }))} />}
            {novoCom.destino === 'grupo_turma' && novoCom.turma_id && !turma(novoCom.turma_id)?.whatsapp_grupo_id && <Aviso tipo="atencao">Essa turma ainda não tem o id do grupo de WhatsApp. Cadastre na turma antes, senão a mensagem não sai.</Aviso>}
            <Campo label="Mensagem" type="textarea" rows={5} value={novoCom.mensagem} onChange={v => setNovoCom({ ...novoCom, mensagem: v })} />
            <Campo label="Enviar em (vazio = agora)" type="datetime-local" value={novoCom.agendado_para} onChange={v => setNovoCom({ ...novoCom, agendado_para: v })} />
            <BtnPrimary disabled={ocupado || !novoCom.mensagem.trim() || (novoCom.destino === 'lista_espera_curso' ? !novoCom.curso_id : !novoCom.turma_id)} onClick={async () => {
              const row = { destino: novoCom.destino, mensagem: novoCom.mensagem.trim(), turma_id: novoCom.destino === 'lista_espera_curso' ? null : novoCom.turma_id, curso_id: novoCom.destino === 'lista_espera_curso' ? novoCom.curso_id : turma(novoCom.turma_id)?.curso_id,
                agendado_para: novoCom.agendado_para ? new Date(novoCom.agendado_para).toISOString() : new Date().toISOString() };
              if (await exec(() => supabase.from('escola_comunicados').insert(row), 'Mensagem agendada.')) setNovoCom(null);
            }}>Agendar</BtnPrimary>
          </div>)}
      </Drawer>

      <Drawer open={!!nova} onClose={() => setNova(null)} title="Nova matrícula" width={480}>
        {nova && (
          <div>
            <SeletorCliente clientes={clientes} value={nova.cliente_id} onChange={v => setNova({ ...nova, cliente_id: v })} label="Aluna" />
            <Campo label="Turma" value={nova.turma_id} onChange={v => setNova({ ...nova, turma_id: v, modalidade: '' })}
              options={turmasCurso.map(t => ({ value: t.id, label: `${t.nome} · ${ocup(t.id).vagas_livres ?? '?'} vagas` }))} />
            {nova.turma_id && (() => {
              const c = curso(turma(nova.turma_id)?.curso_id);
              const ps = d.precos.filter(p => p.curso_id === c?.id && p.ativo);
              return <Campo label="Modalidade" value={nova.modalidade} onChange={v => setNova({ ...nova, modalidade: v })}
                options={ps.map(p => ({ value: p.modalidade, label: `${MODALIDADE[p.modalidade]} — ${brl(p.valor)}${p.aprovado ? '' : ' (proposta)'}` }))}
                ajuda={c?.tipo === 'curso' ? `A taxa de matrícula (${brl(taxa?.valor)}) é somada, salvo se a aluna já fez curso conosco.` : 'Oficina: sem taxa de matrícula (proposta).'} />;
            })()}
            <Aviso tipo="info">Se a turma estiver lotada, a aluna entra na lista de espera. Se o preço tiver link da Cakto, a matrícula fica aguardando pagamento e confirma sozinha quando ela pagar.</Aviso>
            <BtnPrimary disabled={ocupado || !nova.cliente_id || !nova.turma_id} onClick={async () => {
              setOcupado(true); setErro(''); setOk('');
              const { data, error } = await supabase.rpc('escola_matricular_crm', { p_cliente_id: nova.cliente_id, p_turma_id: nova.turma_id, p_modalidade: nova.modalidade || null });
              setOcupado(false);
              if (error || !data?.ok) { setErro(error?.message || 'Não foi possível matricular: ' + (data?.erro || '')); return; }
              setOk(data.ja_existia ? 'Essa aluna já tinha matrícula nessa turma.' : `Matrícula criada: ${ST_MAT[data.status]?.label}. 1º pagamento ${brl(data.valor_primeiro_pagamento)}${data.link_pagamento ? ' · link: ' + data.link_pagamento : ''}`);
              setNova(null); await carregar(); onRecarregar && onRecarregar();
            }}>Matricular</BtnPrimary>
          </div>)}
      </Drawer>
    </div>
  );
}

function PrecoLinha({ p, titulo, onSalvar }) {
  const [f, setF] = useState({ valor: p.valor, checkout_url: p.checkout_url || '', cakto_nome: p.cakto_nome || '', aprovado: p.aprovado });
  useEffect(() => { setF({ valor: p.valor, checkout_url: p.checkout_url || '', cakto_nome: p.cakto_nome || '', aprovado: p.aprovado }); }, [p]);
  const mudou = Number(f.valor) !== Number(p.valor) || f.checkout_url !== (p.checkout_url || '') || f.cakto_nome !== (p.cakto_nome || '') || f.aprovado !== p.aprovado;
  const inp = { padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box' };
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(160px,1.2fr) 90px minmax(160px,1.5fr) minmax(160px,1.5fr) auto auto', gap: 8, alignItems: 'center', padding: '6px 0', borderTop: '1px solid #f3f4f6', fontSize: 13 }}>
      <div><b>{titulo}</b></div>
      <input type="number" value={f.valor} onChange={e => setF({ ...f, valor: e.target.value })} style={inp} title="Valor total (R$)" />
      <input value={f.checkout_url} onChange={e => setF({ ...f, checkout_url: e.target.value })} placeholder="Link de pagamento Cakto" style={inp} />
      <input value={f.cakto_nome} onChange={e => setF({ ...f, cakto_nome: e.target.value })} placeholder="Nome do produto na Cakto" style={inp} title="O CRM reconhece o pagamento por este nome" />
      <label style={{ display: 'flex', gap: 4, alignItems: 'center', whiteSpace: 'nowrap' }}><input type="checkbox" checked={!!f.aprovado} onChange={e => setF({ ...f, aprovado: e.target.checked })} /> Aprovado</label>
      <BtnSecondary small disabled={!mudou} onClick={() => onSalvar({ valor: Number(f.valor), checkout_url: f.checkout_url.trim() || null, cakto_nome: f.cakto_nome.trim() || null, aprovado: f.aprovado })}>Salvar</BtnSecondary>
    </div>);
}

function TurmaDetalhe({ t, curso, aulas, mats, cliente, ocupado, onSalvarTurma, onSalvarAula, onAbrirMat, seletor, fase2, filaCurso, onFechar, finDe, freqDe, pres = [], onChamada }) {
  const ativas = mats.filter(m => ['matriculada', 'cursando', 'concluida'].includes(m.status));
  const [f, setF] = useState({ status: t.status, vagas_min: t.vagas_min, vagas_max: t.vagas_max, local: t.local || '', observacoes: t.observacoes || '', whatsapp_grupo_id: t.whatsapp_grupo_id || '', whatsapp_grupo_link: t.whatsapp_grupo_link || '', carga_horaria_h: t.carga_horaria_h ?? '' });
  return (
    <div>
      <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>{curso?.nome} · Módulo {t.modulo} · {t.dia_semana} {hora(t.hora_inicio)}–{hora(t.hora_fim)} · {fmtDate(t.data_inicio)} a {fmtDate(t.data_fim)} · código {t.codigo}</div>
      <Campo label="Status" value={f.status} onChange={v => setF({ ...f, status: v })} options={opts(ST_TURMA)}
        ajuda="Enquanto estiver Planejada, a Júlia não faz pré-matrícula nessa turma. Mude para Inscrições abertas quando a direção liberar." />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: 10 }}>
        <Campo label="Vagas mín." type="number" value={f.vagas_min} onChange={v => setF({ ...f, vagas_min: v })} />
        <Campo label="Vagas máx." type="number" value={f.vagas_max} onChange={v => setF({ ...f, vagas_max: v })} />
        <Campo label="Local" value={f.local} onChange={v => setF({ ...f, local: v })} />
      </div>
      <Campo label="Observações" type="textarea" rows={2} value={f.observacoes} onChange={v => setF({ ...f, observacoes: v })} />
      {fase2 && (<>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr', gap: 10 }}>
          <Campo label="Id do grupo WhatsApp" value={f.whatsapp_grupo_id} onChange={v => setF({ ...f, whatsapp_grupo_id: v })} placeholder="1203...@g.us" />
          <Campo label="Link de convite do grupo" value={f.whatsapp_grupo_link} onChange={v => setF({ ...f, whatsapp_grupo_link: v })} placeholder="https://chat.whatsapp.com/..." />
          <Campo label="Carga horária (h)" type="number" value={f.carga_horaria_h} onChange={v => setF({ ...f, carga_horaria_h: v })} />
        </div>
      </>)}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <BtnPrimary small disabled={ocupado} onClick={() => onSalvarTurma({ status: f.status, vagas_min: Number(f.vagas_min), vagas_max: Number(f.vagas_max), local: f.local || null, observacoes: f.observacoes || null,
          ...(fase2 ? { whatsapp_grupo_id: f.whatsapp_grupo_id.trim() || null, whatsapp_grupo_link: f.whatsapp_grupo_link.trim() || null, carga_horaria_h: f.carga_horaria_h === '' ? null : Number(f.carga_horaria_h) } : {}) })}>Salvar turma</BtnPrimary>
        {fase2 && !['encerrada', 'cancelada'].includes(t.status) && <BtnSecondary small disabled={ocupado || !filaCurso} onClick={onFechar}>Fechar turma e chamar para pagar ({filaCurso} na fila)</BtnSecondary>}
      </div>

      <h4 style={{ margin: '22px 0 8px' }}>Aulas</h4>
      {aulas.map(a => <AulaLinha key={a.id} a={a} onSalvar={(patch) => onSalvarAula(a.id, patch)}
        alunas={fase2 ? ativas : []} cliente={cliente} pres={pres} ocupado={ocupado} onChamada={(presentes) => onChamada(a, presentes, ativas)} />)}

      <h4 style={{ margin: '22px 0 8px' }}>Alunas ({mats.length})</h4>
      {mats.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nenhuma aluna nesta turma ainda.</div>}
      {mats.length > 0 && fase2 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,2fr) repeat(4, 1fr)', gap: 6, fontSize: 11, color: '#6b7280', textTransform: 'uppercase', padding: '4px 0', borderBottom: '1px solid #e5e7eb' }}>
          <span>Aluna</span><span style={{ textAlign: 'right' }}>Pago</span><span style={{ textAlign: 'right' }}>Em aberto</span><span style={{ textAlign: 'right' }}>Vencido</span><span style={{ textAlign: 'right' }}>Frequência</span>
        </div>)}
      {mats.map(m => {
        const f = fase2 ? finDe(m.id) : null; const fr = fase2 ? freqDe(m) : null;
        return (
          <div key={m.id} onClick={() => onAbrirMat(m)} style={{ display: 'grid', gridTemplateColumns: fase2 ? 'minmax(140px,2fr) repeat(4, 1fr)' : '1fr auto', gap: 6, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', fontSize: 13 }}>
            <span><b><NomeCliente id={m.cliente_id} fallback="Cliente" /></b><br />{seletor ? seletor(m) : <Badge label={ST_MAT[m.status]?.label || m.status} color={ST_MAT[m.status]?.cor} />}</span>
            {fase2 ? (<>
              <span style={{ textAlign: 'right', color: '#16a34a' }}>{brl(f.pago)}</span>
              <span style={{ textAlign: 'right' }}>{brl(f.aberto)}</span>
              <span style={{ textAlign: 'right', color: f.vencido ? '#dc2626' : '#9ca3af', fontWeight: f.vencido ? 700 : 400 }}>{brl(f.vencido)}</span>
              <span style={{ textAlign: 'right', color: fr.pct != null && fr.pct < 75 ? '#dc2626' : undefined }}>{fr.dadas ? `${fr.pres}/${fr.dadas} (${fr.pct}%)` : '—'}</span>
            </>) : <span />}
          </div>);
      })}
      {mats.length > 0 && fase2 && (() => {
        const tot = mats.reduce((s, m) => { const f = finDe(m.id); return { pago: s.pago + f.pago, aberto: s.aberto + f.aberto, vencido: s.vencido + f.vencido }; }, { pago: 0, aberto: 0, vencido: 0 });
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px,2fr) repeat(4, 1fr)', gap: 6, padding: '8px 0', fontSize: 13, fontWeight: 700 }}>
            <span>Total da turma</span><span style={{ textAlign: 'right', color: '#16a34a' }}>{brl(tot.pago)}</span><span style={{ textAlign: 'right' }}>{brl(tot.aberto)}</span><span style={{ textAlign: 'right', color: tot.vencido ? '#dc2626' : undefined }}>{brl(tot.vencido)}</span><span />
          </div>);
      })()}
    </div>);
}

function AulaLinha({ a, onSalvar, alunas = [], cliente, pres = [], ocupado, onChamada }) {
  const [chamada, setChamada] = useState(null);
  const abrirChamada = () => {
    const marcadas = pres.filter(p => p.aula_id === a.id);
    // Sem chamada feita ainda: começa com todas presentes, que é o mais comum.
    setChamada(marcadas.length ? alunas.filter(m => marcadas.some(p => p.matricula_id === m.id && p.presente)).map(m => m.id) : alunas.map(m => m.id));
  };
  const feitas = pres.filter(p => p.aula_id === a.id);
  const local = (iso) => { const x = new Date(iso); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const [f, setF] = useState({ data_hora: local(a.data_hora), status: a.status, observacoes: a.observacoes || '' });
  const mudou = f.data_hora !== local(a.data_hora) || f.status !== a.status || f.observacoes !== (a.observacoes || '');
  const inp = { padding: '5px 7px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 };
  return (
    <div style={{ padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13 }}>
      <div><b>Aula {a.numero}</b> — {a.titulo}</div>
      <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="datetime-local" value={f.data_hora} onChange={e => setF({ ...f, data_hora: e.target.value })} style={inp} />
        <select value={f.status} onChange={e => setF({ ...f, status: e.target.value })} style={inp}>{Object.entries(ST_AULA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input value={f.observacoes} onChange={e => setF({ ...f, observacoes: e.target.value })} placeholder="Observação" style={{ ...inp, flex: 1, minWidth: 120 }} />
        <BtnSecondary small disabled={!mudou} onClick={() => onSalvar({ data_hora: new Date(f.data_hora).toISOString(), status: f.status, observacoes: f.observacoes || null })}>Salvar</BtnSecondary>
        {alunas.length > 0 && <BtnSecondary small onClick={() => chamada ? setChamada(null) : abrirChamada()}>{feitas.length ? `Chamada (${feitas.filter(p => p.presente).length}/${feitas.length})` : 'Fazer chamada'}</BtnSecondary>}
      </div>
      {chamada && (
        <div style={{ background: '#f9fafb', borderRadius: 6, padding: 8, marginTop: 6 }}>
          {alunas.map(m => (
            <label key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={chamada.includes(m.id)} onChange={e => setChamada(e.target.checked ? [...chamada, m.id] : chamada.filter(x => x !== m.id))} />
              {cliente(m.cliente_id)?.nome || 'Aluna'}
            </label>))}
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <BtnPrimary small disabled={ocupado} onClick={async () => { await onChamada(chamada); setChamada(null); }}>Salvar chamada</BtnPrimary>
            <span style={{ fontSize: 11, color: '#6b7280', alignSelf: 'center' }}>Marcada = presente. Ao salvar, a aula fica como realizada.</span>
          </div>
        </div>)}
    </div>);
}

// Certificado em A4 paisagem, aberto numa janela para imprimir ou salvar em PDF.
function imprimirCertificado(c) {
  const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const data = new Date((c.data_conclusao || '') + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const w = window.open('', '_blank');
  if (!w) { alert('Libere pop-ups para imprimir o certificado.'); return; }
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Certificado ${esc(c.codigo)}</title>
<style>@page{size:A4 landscape;margin:0}body{margin:0;font-family:Georgia,serif;color:#2b2b2b}
.f{box-sizing:border-box;width:297mm;height:210mm;padding:18mm;display:flex}
.b{flex:1;border:2px solid #c4a45a;outline:1px solid #c4a45a;outline-offset:-8px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:16mm}
.m{letter-spacing:.35em;font-size:13px;color:#c4a45a}h1{font-weight:400;font-size:40px;margin:10px 0 24px;letter-spacing:.08em}
.n{font-size:32px;font-style:italic;margin:10px 0 14px}.t{font-size:16px;line-height:1.7;max-width:190mm}
.a{margin-top:22mm;display:flex;gap:40mm;font-size:13px}.a div{border-top:1px solid #2b2b2b;padding-top:6px;min-width:60mm}
.c{position:absolute;bottom:22mm;right:26mm;font-family:monospace;font-size:11px;color:#888}</style></head>
<body><div class="f"><div class="b"><div class="m">ESCOLA DE MODA &amp; COSTURA · DAS G</div><h1>Certificado</h1>
<div class="t">Certificamos que</div><div class="n">${esc(c.nome_aluna)}</div>
<div class="t">concluiu o curso <b>${esc(c.curso_nome)}</b>, com carga horária de ${esc(c.carga_horaria_h)} horas${c.frequencia_pct != null ? ` e ${esc(c.frequencia_pct)}% de presença` : ''}, em ${esc(data)}.</div>
<div class="a"><div>Juliana Pereira<br>Direção</div><div>Professora responsável</div></div></div></div>
<div class="c">Código de validação: ${esc(c.codigo)}</div><script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}

const FORMAS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência'];
function resumoFin(linhas) {
  const hoje = new Date().toISOString().slice(0, 10);
  const n = (v) => Number(v || 0);
  return {
    linhas,
    pago: linhas.filter(p => p.status === 'pago').reduce((s, p) => s + n(p.valor_pago ?? p.valor), 0),
    aberto: linhas.filter(p => p.status !== 'pago').reduce((s, p) => s + n(p.valor), 0),
    vencido: linhas.filter(p => p.status !== 'pago' && p.data_vencimento && p.data_vencimento < hoje).reduce((s, p) => s + n(p.valor), 0),
  };
}

// Uma cobrança da aluna: dar baixa escolhendo a forma de pagamento, ou desfazer.
function ParcelaLinha({ p, ocupado, onBaixar, onEstornar }) {
  const [forma, setForma] = useState(p.forma && FORMAS.includes(p.forma) ? p.forma : 'Pix');
  const vencida = p.status !== 'pago' && p.data_vencimento < new Date().toISOString().slice(0, 10);
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 12, flexWrap: 'wrap' }}>
      <span style={{ width: 70, color: vencida ? '#dc2626' : undefined, fontWeight: vencida ? 700 : 400 }}>{fmtDate(p.data_vencimento)}</span>
      <span style={{ flex: 1, minWidth: 120 }}>{p.parcela ? p.parcela + ' · ' : ''}{(p.descricao || '').replace(/^Escola — /, '')}</span>
      <b style={{ width: 80, textAlign: 'right' }}>{brl(p.valor)}</b>
      {p.status === 'pago'
        ? <><Badge label={`Pago ${fmtDate(p.pago_em)}${p.forma ? ' · ' + p.forma : ''}`} color="#16a34a" /><BtnSecondary small disabled={ocupado} onClick={() => { if (confirm('Desfazer a baixa desta cobrança?')) onEstornar(p); }}>Desfazer</BtnSecondary></>
        : <><select value={forma} onChange={e => setForma(e.target.value)} style={{ padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 12 }}>{FORMAS.map(f => <option key={f}>{f}</option>)}</select>
          <BtnSecondary small disabled={ocupado} onClick={() => onBaixar(p, forma)}>Dar baixa</BtnSecondary></>}
    </div>);
}
