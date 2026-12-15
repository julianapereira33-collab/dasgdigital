import { useState, useEffect } from 'react';
import { TOTAL_ETAPAS } from '../lib/etapas.js';
import { MEDIDAS_CLIENTE } from './medidas.js';
import { BriefingQuiz } from './Consultoria.jsx';
import ArquivosCliente from './ArquivosCliente.jsx';
import PedidosVenda from './PedidosVenda.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, TabBar, Drawer, Campo, Aviso, fmtDate, erroDeSchema, BotaoWhatsApp } from './ui.jsx';
import { supabase } from '../lib/supabaseClient.js';
import { normalizarInstagram, linkInstagram, usuarioInstagram, telefoneValido, mesmoTelefone } from '../lib/contato.js';
import { criarCliente, criarOS, enviarQuizPorWhatsApp, ROTULO_ETAPA, SLUGS_ETAPA } from '../lib/api.js';
import { linkDoQuiz } from './quizConsultoria.js';
import { DossiesDaCliente, ColorimetriaDaCliente } from './FichaDossie.jsx';
import ChecklistAtendimento from './ChecklistAtendimento.jsx';
import ImportarBling from './ImportarBling.jsx';
import { docDe, comDoc, faltasFiscais } from '../lib/fiscal.js';
export { docDe, comDoc, faltasFiscais };

const OPCOES_ORIGEM = [['instagram', 'Instagram'], ['indicacao', 'Indicação'], ['loja_fisica', 'Loja física'], ['google', 'Google'], ['whatsapp', 'WhatsApp'], ['outro', 'Outro']].map(([value, label]) => ({ value, label }));
const OPCOES_BIOTIPO = [['ampulheta', 'Ampulheta'], ['triangulo', 'Triângulo'], ['triangulo_invertido', 'Triângulo invertido'], ['retangulo', 'Retângulo'], ['oval', 'Oval']].map(([value, label]) => ({ value, label }));
const OPCOES_COLORIMETRIA = [['primavera', 'Primavera'], ['verao', 'Verão'], ['outono', 'Outono'], ['inverno', 'Inverno']].map(([value, label]) => ({ value, label }));
const OPCOES_ESTILO = [['classico', 'Clássico'], ['romantico', 'Romântico'], ['dramatico', 'Dramático'], ['esportivo', 'Esportivo'], ['criativo', 'Criativo'], ['natural', 'Natural']].map(([value, label]) => ({ value, label }));
// Se o valor salvo não está na lista (veio do quiz, do WhatsApp, de outro sistema), ele continua aparecendo e não se perde ao editar.
const comAtual = (opcoes, atual) => (!atual || opcoes.some(o => o.value === atual) ? opcoes : [...opcoes, { value: atual, label: atual }]);
const rotuloDe = (opcoes, v) => opcoes.find(o => o.value === v)?.label || v;

// Tabelas que guardam histórico da cliente e impedem excluir o cadastro (o banco não deixa apagar com vínculo).
const VINCULOS_QUE_IMPEDEM = [['ordens_servico', 'ordens de serviço'], ['orcamentos', 'orçamentos'], ['agenda', 'compromissos na agenda'], ['tarefas', 'tarefas'], ['financeiro_receber', 'contas a receber'], ['pedidos_venda', 'vendas'], ['consultoria_quiz_envios', 'quizzes da consultoria'], ['os_arquivos', 'fotos e arquivos'], ['briefings', 'briefings'], ['feedback', 'feedbacks'], ['escola_matriculas', 'matrículas na Escola'], ['escola_pagamentos', 'pagamentos da Escola']];

// Mostra o Instagram como link e botão para abrir o perfil (para pedir para seguir / se conectar).
// O CRM não segue ninguém sozinho: o botão abre o perfil no Instagram, em outra aba.
function InstagramLink({ valor }) {
  const url = linkInstagram(valor);
  if (!valor) return null;
  if (!url) return <div style={{ fontSize: 12, color: '#b45309', margin: '-8px 0 12px' }}>Não reconheci um usuário do Instagram. Use @usuario ou cole o link do perfil.</div>;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', margin: '-8px 0 14px', padding: '8px 10px', border: '1px solid #e5e7eb', borderRadius: 6, background: '#fafafa', fontSize: 13 }}>
      <a href={url} target="_blank" rel="noopener noreferrer" style={{ color: '#111', fontWeight: 600 }}>@{usuarioInstagram(valor)}</a>
      <a href={url} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 'auto', padding: '4px 12px', background: '#111', color: '#c4a45a', borderRadius: 6, fontWeight: 600, textDecoration: 'none', fontSize: 12 }}>Abrir perfil para seguir</a>
    </div>
  );
}

// Aviso (não bloqueia) quando outra cliente já tem o mesmo telefone, e-mail ou Instagram.
function AvisoDuplicado({ clientes, atual }) {
  if (!atual) return null;
  const ig = usuarioInstagram(atual.instagram); const em = (atual.email || '').trim().toLowerCase();
  const iguais = clientes.filter(c => c.id !== atual.id && (
    mesmoTelefone(c.telefone, atual.telefone) || (em && (c.email || '').trim().toLowerCase() === em) || (ig && usuarioInstagram(c.instagram) === ig)));
  if (!iguais.length) return null;
  return <Aviso tipo="atencao">Atenção: {iguais.map(c => c.nome).join(', ')} já tem o mesmo telefone, e-mail ou Instagram. Pode ser cadastro repetido; se for, exclua o que sobrou.</Aviso>;
}

const ETAPAS_INICIAIS = SLUGS_ETAPA.slice(0, 8).map(s => ({ value: s, label: ROTULO_ETAPA[s] }));
function SugestoesCadastro({ clientes, nome, telefone, email, instagram, onAbrir }) {
  const n = (nome || '').trim().toLowerCase(); const d = (telefone || '').replace(/\D/g, ''); const e = (email || '').trim().toLowerCase(); const ig = usuarioInstagram(instagram);
  if (n.length < 2 && d.length < 4 && e.length < 4 && !ig) return null;
  const partes = n.split(/\s+/).filter(x => x.length >= 2);
  const lista = clientes.filter(c => {
    const cn = (c.nome || '').toLowerCase();
    return (partes.length && partes.every(p => cn.includes(p))) || (d.length >= 4 && (c.telefone || '').replace(/\D/g, '').includes(d)) || (e.length >= 4 && (c.email || '').toLowerCase().includes(e)) || (ig && usuarioInstagram(c.instagram) === ig);
  }).slice(0, 5);
  if (!lista.length) return <div style={{ fontSize: 12, color: '#16a34a', margin: '-6px 0 12px' }}>✓ Nenhum cadastro parecido — pode seguir com o novo.</div>;
  return (
    <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: 10, margin: '-6px 0 14px' }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#92400e', marginBottom: 6 }}>Já existe cadastro parecido. É a mesma pessoa?</div>
      {lista.map(c => (
        <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 13 }}>
          <span><b>{c.nome}</b>{c.telefone ? ' · ' + c.telefone : ''}{c.email ? ' · ' + c.email : ''}</span>
          <button type="button" onClick={() => onAbrir(c)} style={{ border: '1px solid #c4a45a', background: '#fff', color: '#92400e', borderRadius: 6, padding: '2px 10px', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>Abrir ficha</button>
        </div>))}
    </div>
  );
}
const FORM_VAZIO = { nome: '', doc: '', nascimento: '', telefone: '', email: '', instagram: '', endereco: '', origem: '', obs: '' };
const OS_VAZIA = { descricao: '', data_evento: '', servico: '', ocasiao: '', data_entrega_prevista: '', valor_total: '', etapaInicial: 'atendimento' };
const PECAS = ['Vestido de festa', 'Vestido de madrinha', 'Vestido de noiva', 'Vestido de formatura', 'Conjunto / alfaiataria', 'Saia e blusa', 'Macacão', 'Outro'].map(v => ({ value: v, label: v }));

const soDig = (s) => String(s || '').replace(/\D/g, '');
const formDe = (c) => ({ ...c, doc: docDe(c) });
const ROTULO_PESSOA = { F: 'Física', J: 'Jurídica', E: 'Estrangeira' };
function msgErro(error) {
  if (!error) return '';
  if (erroDeSchema(error)) return 'O banco ainda não tem as colunas novas. Aplique a migração 20261102000000 no Supabase e tente de novo. (' + error.message + ')';
  return error.message || String(error);
}

export default function Clientes({ clientes, os, quizEnvios = [], agenda = [], produtos = [], onRecarregar, onSalvar, onIrFluxo, onNavegar, onAbrirOS, onAbrirCom, soFicha = false, abrirId = null, abrirTick = 0, onFecharFicha }) {
  const [vendaTick, setVendaTick] = useState(0);
  const [importarAberto, setImportarAberto] = useState(false);
  const [quizAberto, setQuizAberto] = useState(null);
  const [checklistAberto, setChecklistAberto] = useState(null);
  const [busca, setBusca] = useState('');
  const [filtroNota, setFiltroNota] = useState('todas'); // todas | incompleto | completo
  const [sel, setSel] = useState(null);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({});
  const [aba, setAba] = useState('dados');

  const [novoAberto, setNovoAberto] = useState(false);
  const [novo, setNovo] = useState(FORM_VAZIO);
  const [novaOS, setNovaOS] = useState(OS_VAZIA);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [mostrarFormOS, setMostrarFormOS] = useState(false);
  const [osForm, setOsForm] = useState(OS_VAZIA);

  const [excluindo, setExcluindo] = useState(null); // null | { carregando } | { impedem: [...] } | { ok: true }

  const termo = busca.trim().toLowerCase(); const termoDig = termo.replace(/\D/g, '');
  const filtrados = clientes.filter(c => filtroNota === 'todas' || (faltasFiscais(c).length > 0) === (filtroNota === 'incompleto')).filter(c => !termo || (c.nome || '').toLowerCase().includes(termo) || (c.codigo || '').toLowerCase().includes(termo) || (termoDig.length >= 5 && (soDig(c.cpf).includes(termoDig) || soDig(c.cnpj).includes(termoDig))) || (termoDig.length >= 3 && (c.telefone || '').replace(/\D/g, '').includes(termoDig))
    || (c.email || '').toLowerCase().includes(termo) || (c.instagram || '').toLowerCase().includes(termo.replace(/^@/, '')));

  const abrirFicha = (c, abaInicial = 'dados') => { setSel(c); setForm(formDe(c)); setEditando(false); setAba(abaInicial); setErro(''); setAviso(''); setMostrarFormOS(false); setExcluindo(null); };
  const fecharFicha = () => { setSel(null); setErro(''); setAviso(''); setExcluindo(null); onFecharFicha?.(); };
  // Ficha aberta de qualquer tela (clicando no nome da cliente/aluna): abre direto a ficha pelo id.
  useEffect(() => {
    if (!abrirId) return;
    const c = clientes.find(x => x.id === abrirId);
    if (c) abrirFicha(c);
  }, [abrirId, abrirTick]); // eslint-disable-line react-hooks/exhaustive-deps
  // Mantém a ficha aberta em dia quando a lista de clientes recarrega.
  useEffect(() => { if (sel && !editando) { const c = clientes.find(x => x.id === sel.id); if (c && c !== sel) setSel(c); } }, [clientes]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvarFicha() {
    setErro(''); setAviso('');
    if (!(form.nome || '').trim()) { setErro('O nome não pode ficar em branco.'); return; }
    if (!telefoneValido(form.telefone)) { setErro('Telefone incompleto: use DDD + número, ex.: (14) 99999-9999.'); return; }
    const dados = comDoc({ ...form, nome: form.nome.trim(), instagram: normalizarInstagram(form.instagram) || null });
    setSalvando(true);
    const e = await onSalvar(dados);
    setSalvando(false);
    if (e) { setErro(msgErro(e)); return; }
    setSel(prev => ({ ...prev, ...dados })); setForm(formDe({ ...sel, ...dados })); setEditando(false); setAviso('Alterações salvas.');
  }

  // Excluir: primeiro confere se há histórico ligado. Se houver, explica o que impede; se não, pede confirmação.
  async function prepararExclusao() {
    setErro(''); setAviso(''); setExcluindo({ carregando: true });
    const contagens = await Promise.all(VINCULOS_QUE_IMPEDEM.map(async ([t, rotulo]) => {
      const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true }).eq('cliente_id', sel.id);
      return error ? 0 : (count || 0) && { rotulo, count };
    }));
    setExcluindo({ impedem: contagens.filter(Boolean) });
  }
  async function confirmarExclusao() {
    setSalvando(true); setErro('');
    // o lead de origem só aponta para a cliente: desfaz o vínculo para o banco deixar excluir
    await supabase.from('leads').update({ cliente_id: null }).eq('cliente_id', sel.id);
    const { error } = await supabase.from('clientes').delete().eq('id', sel.id);
    setSalvando(false);
    if (error) { setErro('Não consegui excluir: ' + msgErro(error)); return; }
    const nome = sel.nome;
    setSel(null); setExcluindo(null);
    await onRecarregar();
    setAviso(`Cadastro de ${nome} excluído.`);
  }

  // destino: 'so' (só salvar) | 'atendimento' | 'os' | 'venda'
  async function salvarNovo(destino = 'so') {
    if (!novo.nome.trim()) { setErro('Informe o nome da cliente.'); return; }
    if (!telefoneValido(novo.telefone)) { setErro('Telefone incompleto: use DDD + número, ex.: (14) 99999-9999.'); return; }
    setSalvando(true); setErro('');
    const { data: cliente, error } = await criarCliente(comDoc({ ...novo, nome: novo.nome.trim(), instagram: normalizarInstagram(novo.instagram) }));
    if (error) { setSalvando(false); setErro(msgErro(error)); return; }
    let osCriada = null;
    if (destino === 'os') {
      const r = await criarOS({ cliente, listaOS: os, ...novaOS, etapaInicial: novaOS.etapaInicial || 'os' });
      if (r.error) {
        setSalvando(false);
        await onRecarregar();
        setErro('Cliente cadastrada, mas não consegui abrir a OS: ' + msgErro(r.error));
        return;
      }
      osCriada = r.data;
    }
    await onRecarregar();
    setSalvando(false);
    setNovoAberto(false); setNovo(FORM_VAZIO); setNovaOS(OS_VAZIA);
    if (destino === 'os' && osCriada) onAbrirOS?.(osCriada.id);
    else if (destino === 'atendimento') onAbrirCom?.('atendimento', cliente.id);
    else if (destino === 'venda') onAbrirCom?.('pedidosvenda', cliente.id);
    else setAviso(`${cliente.nome} cadastrada.`);
  }

  async function abrirOSDaCliente() {
    setSalvando(true); setErro('');
    const r = await criarOS({ cliente: sel, listaOS: os, ...osForm });
    setSalvando(false);
    if (r.error) { setErro(msgErro(r.error)); return; }
    await onRecarregar();
    setMostrarFormOS(false); setOsForm(OS_VAZIA);
    setAviso(`OS ${r.data.numero} aberta na etapa "${ROTULO_ETAPA[r.data.status]}". Ela já aparece no Fluxo de Atendimento.`);
  }

  async function enviarQuiz(osDoQuiz) {
    setSalvando(true); setErro(''); setAviso('');
    const r = await enviarQuizPorWhatsApp({ cliente: sel, os: osDoQuiz });
    setSalvando(false);
    await onRecarregar();
    if (r.error) { setErro(r.error + (r.envio ? ` O link já foi criado: ${linkDoQuiz(r.envio.token)}` : '')); return; }
    setAviso('Quiz enviado pelo WhatsApp. As respostas vão aparecer aqui e na Consultoria.');
  }

  const osDaCliente = sel ? os.filter(o => o.cliente_id === sel.id) : [];
  const quizzesDaCliente = sel ? quizEnvios.filter(q => q.cliente_id === sel.id) : [];

  return (
    <div>
      {!soFicha && <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Clientes</h1>
          <p style={{ color: '#6b7280', marginTop: 4 }}>{clientes.length} clientes cadastradas</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <BtnSecondary onClick={() => setImportarAberto(true)}>Importar do Bling</BtnSecondary>
          <BtnPrimary onClick={() => { setNovo(FORM_VAZIO); setNovaOS(OS_VAZIA); setErro(''); setNovoAberto(true); }}>Nova cliente</BtnPrimary>
        </div>
      </div>
      <ImportarBling open={importarAberto} onClose={() => setImportarAberto(false)} onConcluido={onRecarregar} />

      {!sel && aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ marginBottom: 16, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {[['todas', 'Todas'], ['incompleto', '🧾 Nota incompleta'], ['completo', '🧾 Pronta para nota']].map(([k, r]) => <button key={k} type="button" onClick={() => setFiltroNota(k)} style={{ border: '1px solid ' + (filtroNota === k ? '#111' : '#d1d5db'), background: filtroNota === k ? '#111' : '#fff', color: filtroNota === k ? '#c4a45a' : '#374151', borderRadius: 16, padding: '6px 12px', fontSize: 13, cursor: 'pointer' }}>{r}</button>)}
        </div>
        <input value={busca} onChange={e => setBusca(e.target.value)}  placeholder="Buscar por nome, código, CPF, telefone, e-mail ou Instagram..." style={{ width: '100%', maxWidth: 400, padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }} />
      </div>

      {/* Lista única: dados do cadastro + situação da nota. O ícone 🧾 abre o cadastro completo para nota fiscal. */}
      <div style={{ border: '1px solid #e5e7eb', borderRadius: 10, overflow: 'auto', background: '#fff' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: '#111' }}>
              {['Código', 'Nome', 'CPF / CNPJ', 'Nascimento', 'Telefone', 'Instagram', 'Cidade / UF', 'OS ativas', 'Nota', 'Ações'].map(h => <th key={h} style={{ padding: '12px 14px', textAlign: 'left', color: '#c4a45a', fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap' }}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {filtrados.map((c, i) => {
              const ativas = os.filter(o => o.cliente_id === c.id && o.status_idx < TOTAL_ETAPAS);
              const faltas = faltasFiscais(c);
              const td = { padding: '10px 14px', fontSize: 14 };
              return (
                <tr key={c.id} style={{ borderBottom: '1px solid #f3f4f6', background: i % 2 === 0 ? '#fff' : '#fafafa' }}>
                  <td style={{ ...td, fontSize: 12, fontFamily: 'monospace', color: '#6b7280' }}>{c.codigo || '—'}</td>
                  <td style={{ ...td, fontWeight: 600 }}><span role="button" tabIndex={0} onClick={() => abrirFicha(c)} onKeyDown={e => e.key === 'Enter' && abrirFicha(c)} style={{ cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: 3 }}>{c.nome}</span></td>
                  <td style={{ ...td, whiteSpace: 'nowrap' }}>{docDe(c) || '—'}</td>
                  <td style={{ ...td, color: '#6b7280' }}>{c.nascimento ? fmtDate(c.nascimento) : '—'}</td>
                  <td style={{ ...td, color: '#6b7280', whiteSpace: 'nowrap' }}>{c.telefone ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><BotaoWhatsApp telefone={c.telefone} />{c.telefone}</span> : '—'}</td>
                  <td style={td}>{linkInstagram(c.instagram) ? <a href={linkInstagram(c.instagram)} target="_blank" rel="noopener noreferrer" style={{ color: '#111' }}>@{usuarioInstagram(c.instagram)}</a> : (c.instagram || '—')}</td>
                  <td style={{ ...td, color: '#6b7280' }}>{c.cidade ? `${c.cidade}${c.uf ? ' / ' + c.uf : ''}` : '—'}</td>
                  <td style={td}>{ativas.length > 0 ? <Badge label={`${ativas.length} OS`} color="#c4a45a" /> : <span style={{ color: '#9ca3af', fontSize: 13 }}>—</span>}</td>
                  <td style={td}>
                    <button type="button" onClick={() => abrirFicha(c, 'nota')} title={faltas.length ? 'Cadastro para nota incompleto — falta ' + faltas.join(', ') + '. Clique para completar.' : 'Cadastro para nota completo. Clique para ver.'}
                      style={{ border: '1px solid ' + (faltas.length ? '#fcd34d' : '#86efac'), background: faltas.length ? '#fffbeb' : '#f0fdf4', borderRadius: 6, padding: '3px 8px', cursor: 'pointer', fontSize: 14, whiteSpace: 'nowrap' }}>
                      🧾 <span style={{ fontSize: 11, fontWeight: 700, color: faltas.length ? '#b45309' : '#15803d' }}>{faltas.length ? 'falta ' + faltas.length : 'ok'}</span>
                    </button>
                  </td>
                  <td style={td}><button onClick={() => abrirFicha(c)} style={{ padding: '5px 14px', background: '#111', color: '#c4a45a', border: 'none', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>Ver ficha</button></td>
                </tr>
              );
            })}
            {filtrados.length === 0 && <tr><td colSpan={10} style={{ padding: 32, textAlign: 'center', color: '#9ca3af' }}>{clientes.length === 0 ? 'Nenhuma cliente cadastrada ainda. Use "Nova cliente" para começar.' : 'Nenhuma cliente encontrada.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {/* ── Nova cliente ── */}
      <Drawer open={novoAberto} onClose={() => setNovoAberto(false)} title="Nova cliente" width={520}>
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <Campo label="Nome completo *" value={novo.nome} onChange={v => setNovo(p => ({ ...p, nome: v }))} />
        <SugestoesCadastro clientes={clientes} nome={novo.nome} telefone={novo.telefone} email={novo.email} instagram={novo.instagram} onAbrir={(c) => { setNovoAberto(false); abrirFicha(c); }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Campo label="CPF / CNPJ" value={novo.doc} onChange={v => setNovo(p => ({ ...p, doc: v }))} placeholder="Só números ou com pontos" />
          <Campo label="Data de nascimento" value={novo.nascimento} onChange={v => setNovo(p => ({ ...p, nascimento: v }))} type="date" />
        </div>
        <Campo label="Telefone (WhatsApp)" value={novo.telefone} onChange={v => setNovo(p => ({ ...p, telefone: v }))} placeholder="(14) 99999-9999" ajuda="Usado para confirmar agenda e enviar o quiz pelo WhatsApp." />
        <Campo label="E-mail" value={novo.email} onChange={v => setNovo(p => ({ ...p, email: v }))} type="email" />
        <Campo label="Instagram" value={novo.instagram} onChange={v => setNovo(p => ({ ...p, instagram: v, origem: p.origem || (usuarioInstagram(v) ? 'instagram' : '') }))} placeholder="@usuario ou link do perfil" />
        <InstagramLink valor={novo.instagram} />
        <Campo label="Como chegou até nós" value={novo.origem} onChange={v => setNovo(p => ({ ...p, origem: v }))} options={OPCOES_ORIGEM} />
        <Campo label="Observações" value={novo.obs} onChange={v => setNovo(p => ({ ...p, obs: v }))} type="textarea" />

        <div style={{ margin: '8px 0 8px', fontWeight: 600, fontSize: 14 }}>Se for abrir uma OS, preencha (opcional):</div>
        {(
          <Card style={{ background: '#fef9f0', marginBottom: 16 }}>
            <Campo label="O que ela procura" value={novaOS.descricao} onChange={v => setNovaOS(p => ({ ...p, descricao: v }))} placeholder="Ex.: vestido de madrinha, azul petróleo" />
            <Campo label="Data do evento" value={novaOS.data_evento} onChange={v => setNovaOS(p => ({ ...p, data_evento: v }))} type="date" />
            <Campo label="Etapa inicial no fluxo" value={novaOS.etapaInicial} onChange={v => setNovaOS(p => ({ ...p, etapaInicial: v }))} options={ETAPAS_INICIAIS} ajuda="A OS entra no Fluxo de Atendimento nesta etapa e já cria a tarefa correspondente." />
          </Card>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <BtnPrimary onClick={() => salvarNovo('so')} disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</BtnPrimary>
          <BtnSecondary onClick={() => salvarNovo('atendimento')} disabled={salvando}>Salvar e abrir atendimento</BtnSecondary>
          <BtnSecondary onClick={() => salvarNovo('os')} disabled={salvando}>Salvar e abrir OS</BtnSecondary>
          <BtnSecondary onClick={() => salvarNovo('venda')} disabled={salvando}>Salvar e abrir venda</BtnSecondary>
          <BtnSecondary onClick={() => setNovoAberto(false)}>Cancelar</BtnSecondary>
        </div>
      </Drawer>

      </>}
      {/* ── Ficha ── */}
      <Drawer open={!!sel} onClose={fecharFicha} title={sel?.nome || ''} width={580} zIndex={soFicha ? 300 : undefined}>
        {sel && (
          <div>
            {sel.telefone && <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 14 }}>
              <BotaoWhatsApp telefone={sel.telefone} rotulo="Mandar mensagem no WhatsApp" />
              <span style={{ color: '#6b7280' }}>{sel.telefone}</span>
            </div>}
            <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <BtnPrimary small onClick={() => { setAba('historico'); setMostrarFormOS(true); setOsForm(OS_VAZIA); }}>+ Abrir encomenda (OS)</BtnPrimary>
              <BtnSecondary small onClick={() => { setAba('vendas'); setVendaTick(t => t + 1); }}>+ Abrir venda (produtos prontos)</BtnSecondary>
            </div>
            <TabBar tabs={[{ id: 'dados', label: 'Cadastro' }, { id: 'nota', label: '🧾 Cadastro p/ nota fiscal' }, { id: 'medidas', label: 'Medidas' }, { id: 'fotos', label: 'Fotos e arquivos' }, { id: 'historico', label: 'OS, quiz e dossiê' }, { id: 'vendas', label: 'Vendas' }]} active={aba} onChange={setAba} />
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
            {(aba === 'dados' || aba === 'nota' || aba === 'medidas') && (
              <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                {editando ? (
                  <>
                    <BtnSecondary small onClick={() => { setForm(formDe(sel)); setEditando(false); setErro(''); }}>Cancelar</BtnSecondary>
                    <BtnPrimary small onClick={salvarFicha} disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar'}</BtnPrimary>
                  </>
                ) : <BtnSecondary small onClick={() => { setForm(formDe(sel)); setEditando(true); setAviso(''); setExcluindo(null); }}>Editar cadastro</BtnSecondary>}
              </div>
            )}
            {editando && <AvisoDuplicado clientes={clientes} atual={form} />}

            {aba === 'dados' && (() => {
              const f = (k) => editando ? form[k] : k === 'doc' ? docDe(sel) : sel[k];
              const set = (k) => (v) => setForm(p => ({ ...p, [k]: v }));
              const ro = !editando;
              const secao = { fontSize: 11, fontWeight: 700, color: '#c4a45a', textTransform: 'uppercase', letterSpacing: 1, margin: '14px 0 8px' };
              return (
                <div>
                  <div style={secao}>Dados básicos</div>
                  <Campo label="Nome completo" value={f('nome')} onChange={set('nome')} readonly={ro} />
                  <Campo label="Apelido / Como chamar" value={f('apelido')} onChange={set('apelido')} readonly={ro} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="CPF / CNPJ" value={f('doc')} onChange={set('doc')} readonly={ro} placeholder="Só números ou com pontos" />
                    <Campo label="Data de nascimento" value={ro ? fmtDate(sel.nascimento) : form.nascimento} onChange={set('nascimento')} readonly={ro} type="date" />
                  </div>
                  <div style={secao}>Contato</div>
                  <Campo label="Telefone (WhatsApp)" value={f('telefone')} onChange={set('telefone')} readonly={ro} placeholder="(14) 99999-9999" />
                  <Campo label="E-mail" value={f('email')} onChange={set('email')} readonly={ro} type="email" />
                  <Campo label="Instagram" value={f('instagram')} onChange={set('instagram')} readonly={ro} placeholder="@usuario ou link do perfil" />
                  <InstagramLink valor={f('instagram')} />
                  <Campo label="Como chegou até nós" value={ro ? rotuloDe(OPCOES_ORIGEM, sel.origem) : form.origem} onChange={set('origem')} readonly={ro} options={comAtual(OPCOES_ORIGEM, form.origem)} />
                  {(() => {
                    const fl = faltasFiscais(editando ? form : sel); const atual = editando ? form : sel;
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px', margin: '6px 0 4px', borderRadius: 8, border: '1px solid ' + (fl.length ? '#fcd34d' : '#86efac'), background: fl.length ? '#fffbeb' : '#f0fdf4', fontSize: 13 }}>
                        <span style={{ fontSize: 18 }}>🧾</span>
                        <span style={{ flex: 1 }}>
                          <b>Cadastro para nota fiscal:</b> {fl.length ? <span style={{ color: '#b45309' }}>falta {fl.join(', ')}</span> : <span style={{ color: '#15803d' }}>completo</span>}
                          {atual.cidade && <span style={{ color: '#6b7280' }}> · {[atual.logradouro, atual.numero].filter(Boolean).join(', ')}{atual.logradouro ? ' — ' : ''}{atual.cidade}{atual.uf ? '/' + atual.uf : ''}</span>}
                        </span>
                        <button type="button" onClick={() => setAba('nota')} style={{ border: 'none', background: '#111', color: '#c4a45a', borderRadius: 6, padding: '5px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Abrir cadastro completo</button>
                      </div>);
                  })()}
                  <div style={secao}>Perfil de estilo</div>
                  <Campo label="Biotipo" value={ro ? rotuloDe(OPCOES_BIOTIPO, sel.biotipo) : form.biotipo} onChange={set('biotipo')} readonly={ro} options={comAtual(OPCOES_BIOTIPO, form.biotipo)} />
                  <Campo label="Colorimetria" value={ro ? rotuloDe(OPCOES_COLORIMETRIA, sel.colorimetria) : form.colorimetria} onChange={set('colorimetria')} readonly={ro} options={comAtual(OPCOES_COLORIMETRIA, form.colorimetria)} />
                  <Campo label="Estilo predominante" value={ro ? rotuloDe(OPCOES_ESTILO, sel.estilo) : form.estilo} onChange={set('estilo')} readonly={ro} options={comAtual(OPCOES_ESTILO, form.estilo)} />
                  <Campo label="Restrições de modelagem" value={f('restricoes_modelagem')} onChange={set('restricoes_modelagem')} readonly={ro} type="textarea" />
                  <Campo label="Preferências de tecidos" value={f('preferencias_tecidos')} onChange={set('preferencias_tecidos')} readonly={ro} type="textarea" />
                  <Campo label="Observações gerais" value={f('obs')} onChange={set('obs')} readonly={ro} type="textarea" />

                  {!editando && (
                    <div style={{ marginTop: 24, paddingTop: 14, borderTop: '1px solid #e5e7eb' }}>
                      {!excluindo && <button type="button" onClick={prepararExclusao} style={{ background: 'none', border: '1px solid #fca5a5', color: '#b91c1c', borderRadius: 6, padding: '6px 14px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>Excluir cadastro</button>}
                      {excluindo?.carregando && <div style={{ fontSize: 13, color: '#6b7280' }}>Conferindo o histórico da cliente...</div>}
                      {excluindo?.impedem?.length > 0 && (
                        <Aviso tipo="atencao">
                          Não dá para excluir: {sel.nome} tem {excluindo.impedem.map(i => `${i.count} ${i.rotulo}`).join(', ')}. Apague ou passe esses itens para outra cliente antes, ou só corrija os dados com "Editar cadastro".
                          <div style={{ marginTop: 8 }}><BtnSecondary small onClick={() => setExcluindo(null)}>Fechar</BtnSecondary></div>
                        </Aviso>
                      )}
                      {excluindo?.impedem?.length === 0 && (
                        <Aviso tipo="erro">
                          Excluir o cadastro de <b>{sel.nome}</b> de vez? Não tem como desfazer. Pagamentos da Cakto e resultados de Raio X / Minha Paleta continuam guardados, só sem o nome dela ligado.
                          <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
                            <button type="button" onClick={confirmarExclusao} disabled={salvando} style={{ background: '#b91c1c', color: '#fff', border: 'none', borderRadius: 6, padding: '6px 14px', fontSize: 13, cursor: 'pointer', fontWeight: 600 }}>{salvando ? 'Excluindo...' : 'Sim, excluir'}</button>
                            <BtnSecondary small onClick={() => setExcluindo(null)}>Cancelar</BtnSecondary>
                          </div>
                        </Aviso>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {aba === 'nota' && (() => {
              const f = (k) => editando ? form[k] : k === 'doc' ? docDe(sel) : sel[k];
              const set = (k) => (v) => setForm(p => ({ ...p, [k]: v }));
              const ro = !editando;
              const atual = editando ? form : sel;
              const pj = atual.tipo_pessoa === 'J';
              const secao = { fontSize: 11, fontWeight: 700, color: '#c4a45a', textTransform: 'uppercase', letterSpacing: 1, margin: '14px 0 8px' };
              const fl = faltasFiscais(atual);
              return (
                <div>
                  <Aviso tipo={fl.length ? 'atencao' : 'ok'}>{fl.length ? <>Para emitir nota fiscal falta: <b>{fl.join(', ')}</b>.{ro && ' Clique em "Editar cadastro" para completar.'}</> : 'Cadastro completo para nota fiscal e etiqueta de envio.'}</Aviso>
                  <div style={{ fontSize: 12, color: '#6b7280', margin: '-4px 0 10px' }}>Código {sel.codigo || '—'} (gerado sozinho). Nome, CPF/CNPJ e e-mail são os mesmos da aba Cadastro.</div>
                  <div style={secao}>Identificação</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="Tipo de pessoa" value={ro ? (ROTULO_PESSOA[sel.tipo_pessoa] || 'Física') : (form.tipo_pessoa || 'F')} onChange={set('tipo_pessoa')} readonly={ro} options={[{ value: 'F', label: 'Física' }, { value: 'J', label: 'Jurídica' }, { value: 'E', label: 'Estrangeira' }]} />
                    <Campo label={pj ? 'CNPJ' : atual.tipo_pessoa === 'E' ? 'Documento (passaporte)' : 'CPF'} value={f('doc')} onChange={set('doc')} readonly={ro} />
                  </div>
                  <Campo label={pj ? 'Nome do contato' : 'Nome completo'} value={f('nome')} onChange={set('nome')} readonly={ro} />
                  {pj && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="Razão social" value={f('razao_social')} onChange={set('razao_social')} readonly={ro} />
                    <Campo label="Nome fantasia" value={f('nome_fantasia')} onChange={set('nome_fantasia')} readonly={ro} />
                  </div>}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="Contribuinte ICMS" value={ro ? ({ 1: 'Contribuinte', 2: 'Isento', 9: 'Não contribuinte' }[sel.contribuinte_icms] || 'Não contribuinte') : (form.contribuinte_icms || '9')} onChange={set('contribuinte_icms')} readonly={ro} options={[{ value: '9', label: 'Não contribuinte' }, { value: '1', label: 'Contribuinte' }, { value: '2', label: 'Isento' }]} ajuda="Pessoa física quase sempre é “Não contribuinte”." />
                    {pj ? <Campo label="Inscrição estadual" value={f('ie')} onChange={set('ie')} readonly={ro} placeholder="ou ISENTO" />
                      : <Campo label="RG" value={f('rg')} onChange={set('rg')} readonly={ro} />}
                  </div>
                  {pj && <Campo label="Inscrição municipal" value={f('inscricao_municipal')} onChange={set('inscricao_municipal')} readonly={ro} />}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="Data de nascimento" value={ro ? fmtDate(sel.nascimento) : form.nascimento} onChange={set('nascimento')} readonly={ro} type="date" />
                    <Campo label="Telefone fixo" value={f('telefone_fixo')} onChange={set('telefone_fixo')} readonly={ro} />
                  </div>
                  <div style={secao}>Contato para a nota</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <Campo label="Celular / WhatsApp" value={f('telefone')} onChange={set('telefone')} readonly={ro} />
                    <Campo label="E-mail" value={f('email')} onChange={set('email')} readonly={ro} type="email" />
                  </div>
                  <Campo label="E-mail para envio da nota (XML/DANFE)" value={f('email_nf')} onChange={set('email_nf')} readonly={ro} type="email" placeholder="Se ficar vazio, usa o e-mail acima" />
                  <div style={secao}>Endereço (nota e etiqueta)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <Campo label="CEP" value={f('cep')} onChange={set('cep')} readonly={ro} placeholder="00000-000" />
                      {!ro && soDig(form.cep).length === 8 && <button type="button" onClick={async () => {
                        try {
                          const r = await fetch(`https://viacep.com.br/ws/${soDig(form.cep)}/json/`); const j = await r.json();
                          if (j.erro) { setErro('CEP não encontrado.'); return; }
                          setForm(p => ({ ...p, logradouro: p.logradouro || j.logradouro, bairro: p.bairro || j.bairro, cidade: j.localidade, uf: j.uf, codigo_ibge: j.ibge }));
                        } catch { setErro('Não consegui buscar o CEP agora. Preencha à mão.'); }
                      }} style={{ marginTop: -8, marginBottom: 10, border: 'none', background: 'none', color: '#9a7a2c', textDecoration: 'underline', cursor: 'pointer', fontSize: 12, padding: 0 }}>Preencher endereço pelo CEP</button>}
                    </div>
                    <Campo label="País" value={f('pais') || (ro ? 'Brasil' : '')} onChange={set('pais')} readonly={ro} placeholder="Brasil" />
                  </div>
                  <Campo label="Rua / logradouro" value={f('logradouro')} onChange={set('logradouro')} readonly={ro} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                    <Campo label="Número" value={f('numero')} onChange={set('numero')} readonly={ro} placeholder="ou S/N" />
                    <Campo label="Complemento" value={f('complemento')} onChange={set('complemento')} readonly={ro} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr', gap: 10 }}>
                    <Campo label="Bairro" value={f('bairro')} onChange={set('bairro')} readonly={ro} />
                    <Campo label="Cidade" value={f('cidade')} onChange={set('cidade')} readonly={ro} />
                    <Campo label="UF" value={f('uf')} onChange={v => set('uf')(v.toUpperCase().slice(0, 2))} readonly={ro} />
                  </div>
                  <Campo label="Código IBGE da cidade" value={f('codigo_ibge')} onChange={set('codigo_ibge')} readonly={ro} ajuda="Vem sozinho quando busca pelo CEP." />
                  {(sel.endereco || (editando && form.endereco)) && <Campo label="Endereço antigo (texto livre)" value={f('endereco')} onChange={set('endereco')} readonly={ro} type="textarea" rows={2} ajuda="Cadastro antigo. Passe para os campos acima e depois pode apagar." />}
                </div>
              );
            })()}

            {aba === 'medidas' && (
              <div>
                {MEDIDAS_CLIENTE.map(([grupo, campos]) => (
                  <div key={grupo} style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#c4a45a', textTransform: 'uppercase', letterSpacing: 1, margin: '8px 0 4px' }}>{grupo}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
                      {campos.map(([k, l]) => <Campo key={k} label={l + ' (cm)'} value={editando ? form[k] : sel[k]} onChange={v => setForm(p => ({ ...p, [k]: v }))} readonly={!editando} type="number" />)}
                    </div>
                  </div>
                ))}
                <Campo label="Peso (kg)" value={editando ? form.peso : sel.peso} onChange={v => setForm(p => ({ ...p, peso: v }))} readonly={!editando} type="number" />
                <Campo label="Observações de medidas" value={editando ? form.obs_medidas : sel.obs_medidas} onChange={v => setForm(p => ({ ...p, obs_medidas: v }))} readonly={!editando} type="textarea" />
              </div>
            )}

            {aba === 'fotos' && <ArquivosCliente clienteId={sel.id} osDaCliente={osDaCliente} />}
            {aba === 'vendas' && <PedidosVenda clientes={clientes} os={os} produtos={produtos} abrirTick={vendaTick} clienteId={sel.id} onRecarregar={onRecarregar} />}

            {aba === 'historico' && (
              <div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
                  <BtnPrimary small onClick={() => { setMostrarFormOS(v => !v); setOsForm(OS_VAZIA); }}>{mostrarFormOS ? 'Fechar' : 'Abrir nova OS'}</BtnPrimary>
                  <BtnSecondary small disabled={salvando || !sel.telefone} onClick={() => enviarQuiz(osDaCliente.find(o => o.status_idx < TOTAL_ETAPAS) || null)}>{salvando ? 'Enviando...' : 'Enviar quiz da consultoria'}</BtnSecondary>
                </div>
                {!sel.telefone && <Aviso tipo="atencao">Cadastre o telefone para enviar o quiz pelo WhatsApp.</Aviso>}

                {mostrarFormOS && (
                  <Card style={{ background: '#fef9f0', marginBottom: 16 }}>
                    <h4 style={{ margin: '0 0 8px', fontSize: 13 }}>Nova encomenda (ordem de serviço)</h4>
                    <Campo label="Peça" value={osForm.servico} onChange={v => setOsForm(p => ({ ...p, servico: v }))} options={PECAS} />
                    <Campo label="O que ela procura / descrição" value={osForm.descricao} onChange={v => setOsForm(p => ({ ...p, descricao: v }))} placeholder="Ex.: vestido longo azul petróleo, decote em V" />
                    <Campo label="Ocasião" value={osForm.ocasiao} onChange={v => setOsForm(p => ({ ...p, ocasiao: v }))} placeholder="Casamento, formatura, aniversário..." />
                    <Campo label="Data do evento" value={osForm.data_evento} onChange={v => setOsForm(p => ({ ...p, data_evento: v }))} type="date" />
                    <Campo label="Entrega prevista" value={osForm.data_entrega_prevista} onChange={v => setOsForm(p => ({ ...p, data_entrega_prevista: v }))} type="date" ajuda="Normalmente alguns dias antes do evento." />
                    <Campo label="Valor estimado (R$)" value={osForm.valor_total} onChange={v => setOsForm(p => ({ ...p, valor_total: v }))} type="number" />
                    <Campo label="Etapa inicial no fluxo" value={osForm.etapaInicial} onChange={v => setOsForm(p => ({ ...p, etapaInicial: v }))} options={ETAPAS_INICIAIS} />
                    <BtnPrimary small onClick={abrirOSDaCliente} disabled={salvando}>{salvando ? 'Abrindo...' : 'Abrir OS'}</BtnPrimary>
                  </Card>
                )}

                <h4 style={{ margin: '8px 0 10px', fontSize: 13, color: '#6b7280', textTransform: 'uppercase' }}>Ordens de serviço</h4>
                {osDaCliente.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14, marginBottom: 12 }}>Nenhuma OS ainda.</div>}
                {osDaCliente.map(o => (
                  <Card key={o.id} style={{ marginBottom: 10 }}>
                    <div style={{ fontWeight: 700 }}>{o.numero || 'OS sem número'}</div>
                    <div style={{ fontSize: 13, color: '#6b7280' }}>{o.descricao || '—'}</div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Badge label={ROTULO_ETAPA[o.status] || o.status} color="#c4a45a" />
                      <span style={{ fontSize: 12, color: '#9ca3af' }}>Evento: {fmtDate(o.data_evento)}</span>
                      {onAbrirOS && <BtnSecondary small onClick={() => onAbrirOS(o.id)}>Abrir OS</BtnSecondary>}
                      <button onClick={() => setChecklistAberto(checklistAberto === o.id ? null : o.id)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#c4a45a', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>{checklistAberto === o.id ? 'Fechar checklist' : 'Checklist do atendimento'}</button>
                    </div>
                    {checklistAberto === o.id && <ChecklistAtendimento os={o} cliente={sel} agenda={agenda} quizEnvios={quizEnvios} onRecarregar={onRecarregar} onNavegar={onNavegar} />}
                  </Card>
                ))}

                <h4 style={{ margin: '18px 0 10px', fontSize: 13, color: '#6b7280', textTransform: 'uppercase' }}>Quiz da consultoria (respostas)</h4>
                {quizzesDaCliente.length === 0 && <div style={{ color: '#9ca3af', fontSize: 14 }}>Nenhum quiz enviado.</div>}
                {quizzesDaCliente.map(q => (
                  <Card key={q.id} style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Badge label={q.status === 'respondido' ? 'Respondido' : q.status === 'enviado' ? 'Enviado' : 'Link criado'} color={q.status === 'respondido' ? '#22c55e' : '#f59e0b'} />
                      <span style={{ fontSize: 12, color: '#9ca3af' }}>{fmtDate(q.respondido_em || q.enviado_em || q.criado_em)}</span>
                    </div>
                    {q.status === 'respondido' && <div style={{ marginTop: 6 }}><button onClick={() => setQuizAberto(quizAberto === 'fechado-' + q.id ? null : 'fechado-' + q.id)} style={{ background: 'none', border: 'none', color: '#c4a45a', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>{quizAberto === 'fechado-' + q.id ? 'Ver respostas do quiz' : 'Esconder respostas'}</button>{quizAberto !== 'fechado-' + q.id && <BriefingQuiz respostas={q.respostas} compacto />}</div>}
                  </Card>
                ))}

                <h4 style={{ margin: '22px 0 10px', fontSize: 13, color: '#6b7280', textTransform: 'uppercase' }}>Dossiê do vestido</h4>
                <DossiesDaCliente osDaCliente={osDaCliente} onNavegar={onNavegar} />
                <h4 style={{ margin: '22px 0 10px', fontSize: 13, color: '#6b7280', textTransform: 'uppercase' }}>Resultado do teste de colorimetria</h4>
                <ColorimetriaDaCliente cliente={sel} quizEnvios={quizEnvios} />
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
