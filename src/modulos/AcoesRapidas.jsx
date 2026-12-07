import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { AGENDAS } from './CentralTarefas.jsx';
import { Drawer, Campo, BtnPrimary, Aviso, SeletorCliente } from './ui.jsx';

// Criação rápida pela roleta ou pelo painel, sem sair da tela. Regra da Ju (07/12/2026):
// - Nota: bilhete do dia, não bloqueia horário, só quem anotou vê.
// - Tarefa: algo a fazer, com responsável (delegar). Se tiver horário e "bloquear", ocupa o período na agenda
//   (ex.: compromisso pessoal como a formatura do filho).
// - Evento: compromisso com cliente ou serviço ligado à cliente, vinculado à OS, na agenda do departamento.
const TITULOS = { nota: 'Nova nota', tarefa: 'Nova tarefa', evento: 'Novo evento com cliente' };
const hojeISO = () => new Date().toLocaleDateString('sv-SE');
const DEPS = Object.entries(AGENDAS).filter(([, a]) => !a.privada).map(([value, a]) => ({ value, label: a.label }));
const SEM_INICIAL = {};
const ALIAS = { lembrete: 'tarefa', agenda: 'evento' };

export default function AcoesRapidas({ tipo: tipoBruto, inicial = SEM_INICIAL, clientes = [], os = [], colaboradores = [], email = '', onFechar, onSalvo }) {
  const tipo = ALIAS[tipoBruto] || tipoBruto;
  const [f, setF] = useState({});
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!tipo) return;
    setErro('');
    setF({ titulo: '', descricao: '', cliente_id: '', ordem_servico_id: '', departamento: tipo === 'evento' ? 'clientes' : 'adm', prioridade: 'normal', responsavel: '', data: hojeISO(), hora: tipo === 'nota' ? '' : '10:00', hora_fim: '', bloquear: false, duracao_min: 60, local: '', ...inicial });
  }, [tipo, inicial]);
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  const osDaCliente = os.filter(o => !f.cliente_id || o.cliente_id === f.cliente_id);

  async function salvar() {
    if (!f.titulo?.trim()) { setErro('Escreva o título.'); return; }
    if (tipo === 'evento' && (!f.data || !f.hora)) { setErro('Escolha a data e a hora do evento.'); return; }
    if (tipo === 'evento' && !f.cliente_id && !f.ordem_servico_id) { setErro('Evento é compromisso com cliente: escolha a cliente (ou use Tarefa para compromisso pessoal).'); return; }
    if (tipo === 'tarefa' && f.bloquear && (!f.data || !f.hora)) { setErro('Para bloquear a agenda, escolha o dia e a hora de início.'); return; }
    setOcupado(true); setErro('');
    let r;
    if (tipo === 'evento') {
      r = await supabase.from('agenda').insert({
        titulo: f.titulo.trim(), tipo: 'outro', departamento: f.departamento || 'clientes', status: 'agendado',
        data_hora: new Date(`${f.data}T${f.hora}:00`).toISOString(), duracao_min: Number(f.duracao_min) || 60,
        local: f.local || null, observacoes: f.descricao || null, cliente_id: f.cliente_id || null, ordem_servico_id: f.ordem_servico_id || null,
      });
    } else {
      const nota = tipo === 'nota';
      r = await supabase.from('tarefas').insert({
        tipo: nota ? 'nota' : 'tarefa', autor: email || null, titulo: f.titulo.trim(), descricao: f.descricao || null,
        departamento: f.departamento || 'adm', prioridade: f.prioridade || 'normal', status: 'pendente', origem: 'rapido',
        prazo: f.data || null, hora: nota ? null : (f.hora || null), hora_fim: nota ? null : (f.hora_fim || null),
        bloqueia_agenda: !nota && !!f.bloquear && !!f.hora, responsavel: nota ? null : (f.responsavel || null),
        cliente_id: f.cliente_id || null, ordem_servico_id: f.ordem_servico_id || null,
      });
    }
    setOcupado(false);
    if (r.error) { setErro(r.error.message); return; }
    onSalvo?.(tipo);
    onFechar();
  }

  const nomesColab = [...new Set(colaboradores.map(c => c.nome).filter(Boolean))];
  return (
    <Drawer open={!!tipo} onClose={onFechar} title={TITULOS[tipo] || ''} width={460}>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo label={tipo === 'evento' ? 'Compromisso' : tipo === 'nota' ? 'Anotação' : 'O que fazer'} value={f.titulo} onChange={v => set('titulo', v)}
        placeholder={tipo === 'nota' ? 'Ex.: Lembrar de confirmar a renda com a fornecedora' : tipo === 'tarefa' ? 'Ex.: Formatura do meu filho / Comprar aviamentos' : 'Ex.: 1ª prova do vestido da Maria'} />
      <Campo label="Detalhes" type="textarea" value={f.descricao} onChange={v => set('descricao', v)} />

      {tipo === 'nota' && <>
        <Campo label="Dia" type="date" value={f.data} onChange={v => set('data', v)} />
        <p style={{ fontSize: 12, color: '#6b7280', margin: '-6px 0 14px' }}>Não ocupa horário: aparece como lembrete do dia, só para você.</p>
      </>}

      {tipo === 'tarefa' && <>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <Campo label="Dia" type="date" value={f.data} onChange={v => set('data', v)} />
          <Campo label="Início" type="time" value={f.hora} onChange={v => set('hora', v)} />
          <Campo label="Fim" type="time" value={f.hora_fim} onChange={v => set('hora_fim', v)} />
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '-4px 0 14px', fontSize: 14, cursor: 'pointer' }}>
          <input type="checkbox" checked={!!f.bloquear} onChange={e => set('bloquear', e.target.checked)} /> Bloquear este período na agenda
        </label>
        <Campo label="Responsável (delegar)" value={f.responsavel} onChange={v => set('responsavel', v)} options={nomesColab.length ? nomesColab.map(n => ({ value: n, label: n })) : undefined} placeholder="Quem vai fazer" />
        <Campo label="Prioridade" value={f.prioridade} onChange={v => set('prioridade', v || 'normal')} options={[{ value: 'alta', label: 'Alta' }, { value: 'normal', label: 'Normal' }, { value: 'baixa', label: 'Baixa' }]} />
      </>}

      {tipo === 'evento' && <>
        <SeletorCliente clientes={clientes} value={f.cliente_id} onChange={v => setF(p => ({ ...p, cliente_id: v, ordem_servico_id: '' }))} label="Cliente *" />
        <Campo label="Ordem de serviço (opcional)" value={f.ordem_servico_id} onChange={v => { const o = os.find(x => x.id === v); setF(p => ({ ...p, ordem_servico_id: v, cliente_id: o ? o.cliente_id : p.cliente_id })); }}
          options={osDaCliente.slice(0, 50).map(o => ({ value: o.id, label: `${o.numero || 'OS'}${o.descricao ? ' · ' + o.descricao : ''}` }))} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <Campo label="Dia" type="date" value={f.data} onChange={v => set('data', v)} />
          <Campo label="Hora" type="time" value={f.hora} onChange={v => set('hora', v)} />
          <Campo label="Duração (min)" type="number" value={f.duracao_min} onChange={v => set('duracao_min', v)} />
        </div>
        <Campo label="Local ou link" value={f.local} onChange={v => set('local', v)} />
      </>}

      {tipo !== 'nota' && <Campo label={tipo === 'evento' ? 'Departamento responsável' : 'Setor'} value={f.departamento} onChange={v => set('departamento', v || 'adm')} options={DEPS} />}
      {tipo === 'tarefa' && <SeletorCliente clientes={clientes} value={f.cliente_id} onChange={v => set('cliente_id', v)} label="Cliente (opcional)" />}
      <BtnPrimary disabled={ocupado} onClick={salvar}>{ocupado ? 'Salvando...' : 'Salvar'}</BtnPrimary>
      <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 12 }}>{tipo === 'evento' ? 'Entra na agenda do departamento. Nenhuma mensagem é enviada à cliente por aqui.' : 'Aparece na Agenda e no painel Hoje.'}</p>
    </Drawer>
  );
}
