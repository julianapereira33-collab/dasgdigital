import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Badge, Card, BtnPrimary, BtnSecondary, TabBar, Drawer, Campo, Aviso, SeletorCliente, erroDeSchema, fmtDate, fmtDateTime } from './ui.jsx';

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
const brl = (v) => v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = (t) => (t || '').slice(0, 5);
const opts = (o) => Object.entries(o).map(([value, v]) => ({ value, label: typeof v === 'string' ? v : v.label }));

export default function Escola({ clientes = [], onRecarregar }) {
  const [aba, setAba] = useState('turmas');
  const [d, setD] = useState({ cursos: [], precos: [], turmas: [], ocup: [], aulas: [], mats: [], pags: [] });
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
    setPendente(false); setErro(''); setD({ cursos, precos, turmas, ocup, aulas, mats, pags });
  };
  useEffect(() => { carregar(); }, []);

  const curso = (id) => d.cursos.find(c => c.id === id);
  const turma = (id) => d.turmas.find(t => t.id === id);
  const ocup = (id) => d.ocup.find(o => o.id === id) || {};
  const cliente = (id) => clientes.find(c => c.id === id);
  const taxa = d.precos.find(p => !p.curso_id && p.modalidade === 'taxa_matricula');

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

  if (pendente) return <Aviso tipo="atencao">As tabelas da Escola ainda não existem neste banco (migração escola_estrutura).</Aviso>;

  const turmasCurso = d.turmas.filter(t => t.status !== 'cancelada');
  const matsFiltradas = d.mats.filter(m => (!filtro || m.status === filtro) && (!busca.trim() || [cliente(m.cliente_id)?.nome, cliente(m.cliente_id)?.telefone].some(v => (v || '').toLowerCase().includes(busca.trim().toLowerCase()))));

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 22 }}>Escola de Moda & Costura</h2>
          <div style={{ color: '#6b7280', fontSize: 13 }}>Cursos, turmas, matrículas e pagamentos. O pagamento na Cakto confirma a matrícula automaticamente.</div>
        </div>
        <BtnPrimary onClick={() => setNova({ cliente_id: '', turma_id: '', modalidade: '' })}>+ Nova matrícula</BtnPrimary>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {ok && <Aviso tipo="ok">{ok}</Aviso>}
      {resumo.precosPendentes > 0 && <Aviso tipo="atencao">{resumo.precosPendentes} preços ainda são proposta do Plano Mestre (não aprovados). Aprove na aba Cursos e preços antes de abrir as inscrições.</Aviso>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
        {[['Matriculadas', resumo.matriculadas], ['Reservas a pagar', resumo.reservas], ['Interessadas', resumo.interessadas], ['Lista de espera', resumo.espera], ['Pagas sem turma', resumo.semTurma], ['Recebido no mês', brl(resumo.receitaMes)]].map(([l, v]) => (
          <Card key={l} style={{ padding: 14 }}><div style={{ fontSize: 11, color: '#6b7280', textTransform: 'uppercase' }}>{l}</div><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div></Card>))}
      </div>

      <TabBar active={aba} onChange={setAba} tabs={[
        { id: 'turmas', label: 'Turmas', count: d.turmas.length },
        { id: 'matriculas', label: 'Matrículas', count: d.mats.filter(m => !['cancelada', 'concluida'].includes(m.status)).length },
        { id: 'cursos', label: 'Cursos e preços' },
        { id: 'pagamentos', label: 'Pagamentos', count: d.pags.length },
      ]} />

      {aba === 'turmas' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
          {d.turmas.map(t => {
            const o = ocup(t.id); const st = ST_TURMA[t.status] || {};
            const pct = Math.min(100, Math.round(100 * (o.matriculadas || 0) / (t.vagas_max || 1)));
            return (
              <Card key={t.id} onClick={() => setTurmaSel(t)} style={{ cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ fontWeight: 700 }}>{t.nome}</div><Badge label={st.label || t.status} color={st.cor} />
                </div>
                <div style={{ fontSize: 13, color: '#6b7280', margin: '6px 0' }}>{curso(t.curso_id)?.nome} · {t.dia_semana} {hora(t.hora_inicio)}–{hora(t.hora_fim)} · início {fmtDate(t.data_inicio)}</div>
                <div style={{ height: 8, background: '#f3f4f6', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: pct + '%', height: '100%', background: o.atingiu_minimo ? '#16a34a' : '#c4a45a' }} /></div>
                <div style={{ fontSize: 12, color: '#374151', marginTop: 6 }}>
                  {o.matriculadas || 0} matriculadas de {t.vagas_max} (mín. {t.vagas_min}) · {o.reservas || 0} reservas · {o.vagas_livres ?? t.vagas_max} vagas livres{o.lista_espera ? ` · ${o.lista_espera} na espera` : ''}
                </div>
              </Card>);
          })}
        </div>)}

      {aba === 'matriculas' && (
        <Card>
          <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar aluna..." style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, flex: 1, minWidth: 200 }} />
            <select value={filtro} onChange={e => setFiltro(e.target.value)} style={{ padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }}>
              <option value="">Todos os status</option>{opts(ST_MAT).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          {matsFiltradas.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhuma matrícula ainda.</div>}
          {matsFiltradas.map(m => {
            const c = cliente(m.cliente_id); const st = ST_MAT[m.status] || {};
            return (
              <div key={m.id} onClick={() => setMatSel({ ...m })} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontWeight: 600 }}>{c?.nome || 'Cliente'} <span style={{ color: '#9ca3af', fontWeight: 400, fontSize: 12 }}>{c?.telefone || ''}</span></div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>{curso(m.curso_id)?.nome} · {turma(m.turma_id)?.nome || 'sem turma'} · {MODALIDADE[m.modalidade] || m.modalidade || '—'} · {fmtDate(m.created_at)} · {m.origem || ''}</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{brl(m.valor_primeiro_pagamento)}</div>
                <Badge label={st.label || m.status} color={st.cor} />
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
              <div style={{ flex: 1, minWidth: 200 }}><b>{cliente(p.cliente_id)?.nome || '—'}</b> · {p.produto}</div>
              <div>{p.referencia === 'mensalidade' ? 'Mensalidade' : p.referencia === 'primeiro_pagamento' ? '1º pagamento' : 'Sem matrícula'}</div>
              <div style={{ fontWeight: 700, width: 100, textAlign: 'right' }}>{brl(p.valor)}</div>
            </div>))}
        </Card>)}

      <Drawer open={!!turmaSel} onClose={() => setTurmaSel(null)} title={turmaSel?.nome || 'Turma'} width={620}>
        {turmaSel && <TurmaDetalhe t={turmaSel} curso={curso(turmaSel.curso_id)} aulas={d.aulas.filter(a => a.turma_id === turmaSel.id)}
          mats={d.mats.filter(m => m.turma_id === turmaSel.id && m.status !== 'cancelada')} cliente={cliente} ocupado={ocupado}
          onSalvarTurma={async (patch) => { if (await exec(() => supabase.from('escola_turmas').update(patch).eq('id', turmaSel.id), 'Turma salva.')) setTurmaSel(s => ({ ...s, ...patch })); }}
          onSalvarAula={(id, patch) => exec(() => supabase.from('escola_aulas').update(patch).eq('id', id), 'Aula salva.')}
          onAbrirMat={(m) => { setTurmaSel(null); setMatSel({ ...m }); }} />}
      </Drawer>

      <Drawer open={!!matSel} onClose={() => setMatSel(null)} title="Matrícula" width={520}>
        {matSel && (
          <div>
            <Campo label="Aluna" readonly value={`${cliente(matSel.cliente_id)?.nome || ''} ${cliente(matSel.cliente_id)?.telefone || ''}`} />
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

function TurmaDetalhe({ t, curso, aulas, mats, cliente, ocupado, onSalvarTurma, onSalvarAula, onAbrirMat }) {
  const [f, setF] = useState({ status: t.status, vagas_min: t.vagas_min, vagas_max: t.vagas_max, local: t.local || '', observacoes: t.observacoes || '' });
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
      <BtnPrimary small disabled={ocupado} onClick={() => onSalvarTurma({ status: f.status, vagas_min: Number(f.vagas_min), vagas_max: Number(f.vagas_max), local: f.local || null, observacoes: f.observacoes || null })}>Salvar turma</BtnPrimary>

      <h4 style={{ margin: '22px 0 8px' }}>Aulas</h4>
      {aulas.map(a => <AulaLinha key={a.id} a={a} onSalvar={(patch) => onSalvarAula(a.id, patch)} />)}

      <h4 style={{ margin: '22px 0 8px' }}>Alunas ({mats.length})</h4>
      {mats.length === 0 && <div style={{ color: '#9ca3af', fontSize: 13 }}>Nenhuma aluna nesta turma ainda.</div>}
      {mats.map(m => (
        <div key={m.id} onClick={() => onAbrirMat(m)} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid #f3f4f6', cursor: 'pointer', fontSize: 13 }}>
          <span><b>{cliente(m.cliente_id)?.nome || 'Cliente'}</b> {cliente(m.cliente_id)?.telefone || ''}</span>
          <Badge label={ST_MAT[m.status]?.label || m.status} color={ST_MAT[m.status]?.cor} />
        </div>))}
    </div>);
}

function AulaLinha({ a, onSalvar }) {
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
      </div>
    </div>);
}
