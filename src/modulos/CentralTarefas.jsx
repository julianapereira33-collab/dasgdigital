import { finLiberada } from './PortaoFinanceira.jsx';
import { Card, BtnSecondary } from './ui.jsx';
import { depsDe, ehNota } from '../lib/atribuicao.js';

export const AGENDAS = {
  adm: { label: 'ADM', cor: '#c4a45a' },
  clientes: { label: 'Clientes', cor: '#d97706' },
  atelie: { label: 'Ateliê', cor: '#0ea5e9' },
  marketing: { label: 'Marketing', cor: '#e11d48' },
  financeira: { label: 'Financeira', cor: '#0f766e', privada: true },
  tissu: { label: 'Das G Tissu (tecidos)', cor: '#7c3aed' },
};
const depsValidos = (t) => { const d = depsDe(t).filter(k => AGENDAS[k]); return d.length ? d : ['adm']; };
const atrasada = (t) => t.status !== 'concluida' && t.prazo && new Date(t.prazo + 'T23:59:59') < new Date();
// Status em 3 cores: vermelho = falta fazer, amarelo = sendo feita, verde = executada.
export const STATUS_TAREFA = {
  pendente: { label: 'A fazer', cor: '#ef4444', texto: '#fff' },
  em_andamento: { label: 'Fazendo', cor: '#eab308', texto: '#422006' },
  concluida: { label: 'Feito', cor: '#16a34a', texto: '#fff' },
};

// Setores, cores de andamento e o resumo por setor (Painel > Mapa geral).
// A tela de tarefas em si é o Mural.jsx.
export function TarefasPorAgenda({ tarefas, onAbrir }) {
  const liberada = finLiberada();
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h3 style={{ fontSize: 15 }}>Tarefas por setor</h3>
        {onAbrir && <BtnSecondary small onClick={onAbrir}>Abrir painel dos departamentos</BtnSecondary>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        {Object.entries(AGENDAS).map(([k, a]) => {
          const trancada = a.privada && !liberada;
          const pend = tarefas.filter(t => !ehNota(t) && depsValidos(t).includes(k) && t.status !== 'concluida').sort((x, y) => (x.prazo || '9999').localeCompare(y.prazo || '9999'));
          const atr = pend.filter(atrasada).length;
          return (
            <Card key={k} onClick={onAbrir} style={{ borderTop: `3px solid ${a.cor}`, padding: 14, cursor: onAbrir ? 'pointer' : 'default' }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: a.cor }}>Tarefas {a.label}{trancada ? ' (bloqueada)' : ''}</div>
              {trancada ? <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 8 }}>Abra com a senha</div> : (
                <>
                  <div style={{ fontSize: 26, fontWeight: 800 }}>{pend.length}{atr > 0 && <span style={{ fontSize: 12, color: '#ef4444', marginLeft: 8 }}>{atr} atrasada{atr > 1 ? 's' : ''}</span>}</div>
                  {pend.slice(0, 3).map(t => <div key={t.id} style={{ fontSize: 12, color: atrasada(t) ? '#dc2626' : '#4b5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {t.titulo}</div>)}
                  {pend.length === 0 && <div style={{ fontSize: 12, color: '#9ca3af' }}>Nada pendente</div>}
                </>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
