import { useMemo, useState } from 'react';
import { Card, Badge, BtnPrimary, BtnSecondary, Campo, Aviso, NomeCliente } from './ui.jsx';

// Motivo de cancelamento de eventos: registro, indicadores e lista para remarketing.
// Fica em uma linha das observações do evento (não exige coluna nova no banco).

export const MOTIVOS = ['Preço / valor', 'Falta de tempo / imprevisto', 'Vai remarcar', 'Não confirmou / não compareceu', 'Desistiu do serviço', 'Fechou com outro profissional', 'Ocasião dela cancelada ou adiada', 'Cancelado pela DAS G', 'Outro'];
export const SEM_MOTIVO = 'Sem motivo registrado';
const LINHA = /^⛔ Cancelado em (\d{2}\/\d{2}\/\d{4}) · Motivo: (.+?)(?: · Retomar em: (\d{4}-\d{2}-\d{2}))?(?: · Obs: (.*))?$/m;
const dataBR = (d) => new Date(d).toLocaleDateString('pt-BR');

export function lerCancelamento(texto) {
  const m = String(texto || '').match(LINHA);
  return m ? { em: m[1], motivo: m[2], retomar: m[3] || '', obs: m[4] || '' } : null;
}
// Grava ou substitui a linha do cancelamento, preservando o restante das observações.
export function comCancelamento(texto, { em, motivo, retomar, obs }) {
  const resto = String(texto || '').split('\n').filter(l => !l.startsWith('⛔ Cancelado em ')).join('\n').trim();
  const nota = String(obs || '').replace(/\s*\n\s*/g, ' ').trim();
  const linha = `⛔ Cancelado em ${em || dataBR(Date.now())} · Motivo: ${motivo}${retomar ? ' · Retomar em: ' + retomar : ''}${nota ? ' · Obs: ' + nota : ''}`;
  return resto ? `${resto}\n${linha}` : linha;
}

export function FormCancelamento({ inicial, temCliente, salvando, onConfirmar, onVoltar }) {
  const [f, setF] = useState({ motivo: inicial?.motivo || '', obs: inicial?.obs || '', retomar: inicial?.retomar || '', em: inicial?.em });
  const [erro, setErro] = useState('');
  function confirmar() {
    if (!f.motivo) { setErro('Escolha o motivo.'); return; }
    if (f.motivo === 'Outro' && !f.obs.trim()) { setErro('Descreva o motivo na observação.'); return; }
    setErro(''); onConfirmar(f);
  }
  return (
    <div style={{ marginTop: 16, padding: 14, border: '1px solid #fecaca', background: '#fef2f2', borderRadius: 8 }}>
      <div style={{ fontWeight: 700, marginBottom: 10 }}>Motivo do cancelamento</div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo label="Motivo *" value={f.motivo} onChange={v => setF(p => ({ ...p, motivo: v }))} options={MOTIVOS.map(m => ({ value: m, label: m }))} />
      <Campo label="Observação" type="textarea" value={f.obs} onChange={v => setF(p => ({ ...p, obs: v }))} placeholder="O que ela disse, objeção, o que oferecer depois..." />
      {temCliente && <Campo label="Retomar contato em (opcional)" type="date" value={f.retomar} onChange={v => setF(p => ({ ...p, retomar: v }))} ajuda="Cria uma tarefa de remarketing no Marketing nessa data. Nada é enviado à cliente." />}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <BtnPrimary small disabled={salvando} onClick={confirmar}>{salvando ? 'Salvando...' : 'Salvar cancelamento'}</BtnPrimary>
        <BtnSecondary small onClick={onVoltar}>Voltar</BtnSecondary>
      </div>
    </div>
  );
}

export function RelatorioCancelamentos({ agenda, clientes, tipos, onAbrir }) {
  const [dias, setDias] = useState('90');
  const [motivo, setMotivo] = useState('');

  const { lista, base, resumo, recuperadas } = useMemo(() => {
    // período pela data do cancelamento; sem registro, pela data do evento
    const quando = (a, c) => c ? new Date(c.em.split('/').reverse().join('-') + 'T12:00:00') : new Date(a.data_hora);
    const corte = dias === 'tudo' ? 0 : Date.now() - Number(dias) * 86400000;
    const lista = agenda.filter(a => a.status === 'cancelado').map(a => {
      const c = lerCancelamento(a.observacoes);
      const cliente = clientes.find(x => x.id === a.cliente_id);
      // recuperada = a cliente tem outro evento não cancelado criado depois deste
      const recuperada = !!a.cliente_id && agenda.some(b => b.id !== a.id && b.cliente_id === a.cliente_id && b.status !== 'cancelado' && new Date(b.created_at) > new Date(a.created_at));
      return { a, c, cliente, recuperada, motivo: c?.motivo || SEM_MOTIVO, quando: quando(a, c) };
    }).filter(x => x.quando >= corte).sort((x, y) => y.quando - x.quando);
    const base = agenda.filter(a => a.cliente_id && new Date(a.data_hora) >= corte).length;
    const cont = {}; lista.forEach(x => { cont[x.motivo] = (cont[x.motivo] || 0) + 1; });
    return { lista, base, resumo: Object.entries(cont).sort((a, b) => b[1] - a[1]), recuperadas: lista.filter(x => x.recuperada).length };
  }, [agenda, clientes, dias]);

  const comCliente = lista.filter(x => x.a.cliente_id).length;
  const visiveis = lista.filter(x => !motivo || x.motivo === motivo);
  const fone = (t) => { const d = String(t || '').replace(/\D/g, ''); return d ? (d.length <= 11 ? '55' + d : d) : ''; };

  function exportar() {
    const cel = (v) => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const linhas = [['Cancelado em', 'Cliente', 'Telefone', 'E-mail', 'Tipo de evento', 'Data do evento', 'Motivo', 'Observação', 'Retomar em', 'Reagendou'],
      ...visiveis.map(x => [x.c?.em || '', x.cliente?.nome || '', x.cliente?.telefone || '', x.cliente?.email || '', tipos[x.a.tipo]?.label || x.a.tipo, dataBR(x.a.data_hora), x.motivo, x.c?.obs || '', x.c?.retomar ? x.c.retomar.split('-').reverse().join('/') : '', x.recuperada ? 'Sim' : 'Não'])];
    const url = URL.createObjectURL(new Blob(['﻿' + linhas.map(l => l.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const el = document.createElement('a'); el.href = url; el.download = 'cancelamentos-remarketing.csv'; el.click(); URL.revokeObjectURL(url);
  }

  const kpi = (rotulo, valor) => <Card style={{ flex: '1 1 140px', padding: 14 }}><div style={{ fontSize: 22, fontWeight: 800 }}>{valor}</div><div style={{ fontSize: 12, color: '#6b7280' }}>{rotulo}</div></Card>;
  const sel = { padding: '8px 10px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 14 };

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <select aria-label="Período" value={dias} onChange={e => setDias(e.target.value)} style={sel}><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="365">Últimos 12 meses</option><option value="tudo">Tudo</option></select>
        <select aria-label="Motivo" value={motivo} onChange={e => setMotivo(e.target.value)} style={sel}><option value="">Todos os motivos</option>{resumo.map(([m]) => <option key={m} value={m}>{m}</option>)}</select>
        <BtnSecondary small disabled={!visiveis.length} onClick={exportar}>Baixar lista para remarketing (CSV)</BtnSecondary>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        {kpi('Eventos cancelados', lista.length)}
        {kpi('Taxa de cancelamento (eventos com cliente)', base ? Math.round(comCliente / base * 100) + '%' : '—')}
        {kpi('Cancelados em que a cliente reagendou', recuperadas)}
        {kpi('Sem motivo registrado', lista.filter(x => !x.c).length)}
      </div>
      {resumo.length > 0 && <Card style={{ marginBottom: 14, padding: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 8 }}>Por motivo</div>
        {resumo.map(([m, q]) => (
          <button key={m} type="button" onClick={() => setMotivo(motivo === m ? '' : m)} style={{ display: 'block', width: '100%', border: 'none', background: motivo === m ? '#fdf8ec' : 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'left' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}><span>{m}</span><b>{q} · {Math.round(q / lista.length * 100)}%</b></div>
            <div style={{ height: 6, background: '#f3f4f6', borderRadius: 3 }}><div style={{ width: q / lista.length * 100 + '%', height: 6, background: '#c4a45a', borderRadius: 3 }} /></div>
          </button>
        ))}
      </Card>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {visiveis.map(x => (
          <Card key={x.a.id} style={{ padding: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}><NomeCliente cliente={x.cliente} fallback="Sem cliente" zap={false} /> <span style={{ fontWeight: 400, color: '#6b7280' }}>· {tipos[x.a.tipo]?.label || x.a.tipo} de {dataBR(x.a.data_hora)}</span></div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '6px 0' }}><Badge label={x.motivo} color={x.c ? '#b45309' : '#6b7280'} />{x.recuperada && <Badge label="Reagendou" color="#16a34a" />}{x.c?.retomar && <Badge label={'Retomar em ' + x.c.retomar.split('-').reverse().join('/')} color="#3b82f6" />}</div>
                {x.c?.obs && <div style={{ fontSize: 13, color: '#374151' }}>{x.c.obs}</div>}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                {fone(x.cliente?.telefone) && <a href={'https://wa.me/' + fone(x.cliente.telefone)} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 600, color: '#15803d', padding: '6px 0' }}>WhatsApp</a>}
                <BtnSecondary small onClick={() => onAbrir(x.a)}>{x.c ? 'Editar' : 'Registrar motivo'}</BtnSecondary>
              </div>
            </div>
          </Card>
        ))}
        {visiveis.length === 0 && <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nenhum cancelamento no período.</Card>}
      </div>
    </div>
  );
}
