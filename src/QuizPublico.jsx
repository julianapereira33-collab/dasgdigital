// Página pública do quiz da Consultoria Express (abre em /?quiz=<token>, sem login) e do Raio X (/?raiox=<token>).
// No modo "raiox" a página usa o visual da marca (bordô, ouro e creme) e o seletor visual dos 7 estilos universais.
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseClient.js';
import { secoesDoQuiz } from './modulos/quizConsultoria.js';
import { CampoAnexo } from './modulos/AnexosQuiz.jsx';

const TITULO_POR_TIPO = { completo: 'Feito para Mim · Questionário', consultivo: 'Meu Look Ideal · Questionário', orcamento: 'Meu Orçamento', mps: 'Minha Estilista · Questionário', raiox: 'Raio X do Estilo · Questionário', tecido: 'Curadoria de Tecidos', cerimonial: 'Minha Assessora de Imagem · Questionário' };
const chaveRascunho = (t) => 'dasg_quiz_' + t;

// Paletas: padrão (outros quizzes, como antes) e marca (Raio X)
const TEMA_PADRAO = { fundo: '#faf7f2', topo: '#111', ouro: '#c4a45a', texto: '#1f2937', suave: '#6b7280', titulo: '#1f2937', fonteTitulo: 'inherit', fonte: 'system-ui, sans-serif', btn: '#111', btnTxt: '#c4a45a', borda: '#d1d5db', marcado: '#fef9f0', raio: 8 };
const TEMA_MARCA = { fundo: 'linear-gradient(180deg,#fbf5ec,#f3e8d8)', topo: '#4a0d19', ouro: '#c4a45a', texto: '#3b1a20', suave: '#7d5a5f', titulo: '#4a0d19', fonteTitulo: "'Playfair Display', Georgia, serif", fonte: "Georgia, 'Times New Roman', serif", btn: 'linear-gradient(180deg,#e2c682,#c4a45a 55%,#9c7a30)', btnTxt: '#4a0d19', borda: '#e4d3bd', marcado: '#fbeef0', raio: 14 };

// Os 7 estilos universais (mesma numeração e textos das artes da marca)
const IMG_ESTILOS = '/raiox/';
const ESTILOS_RAIOX = [
  { id: 'natural_esportivo', n: '01', nome: 'Natural Esportivo', desc: 'Conforto, praticidade e liberdade são suas prioridades.', pecas: 'Jeans, malhas, tecidos naturais, tênis', img: 'tile-natural.jpg' },
  { id: 'classico_tradicional', n: '02', nome: 'Clássico Tradicional', desc: 'Valoriza peças atemporais, discrição e linhas tradicionais.', pecas: 'Alfaiataria, camisas, blazers, cores neutras', img: 'tile-classico.jpg' },
  { id: 'elegante', n: '03', nome: 'Elegante', desc: 'Valoriza o caimento, a qualidade dos tecidos e a harmonia dos detalhes.', pecas: 'Tecidos nobres, monocromáticos, acabamentos refinados', img: 'tile-elegante.jpg' },
  { id: 'romantico', n: '04', nome: 'Romântico', desc: 'Encanta-se com a feminilidade, a fluidez e a delicadeza dos detalhes.', pecas: 'Rendas, florais, babados, tecidos fluidos', img: 'tile-romantico.jpg' },
  { id: 'sensual', n: '05', nome: 'Sensual', desc: 'Valoriza suas formas e explora sua feminilidade com equilíbrio.', pecas: 'Modelagens que desenham a silhueta, decotes, fendas', img: 'tile-sensual.jpg' },
  { id: 'criativo', n: '06', nome: 'Criativo', desc: 'Gosta de experimentar cores, estampas, texturas e combinações inesperadas.', pecas: 'Cores marcantes, mix de estampas, acessórios de impacto', img: 'tile-criativo.jpg' },
  { id: 'dramatico_urbano', n: '07', nome: 'Dramático Urbano', desc: 'Valoriza contrastes, assimetrias, peças estruturadas e produções modernas.', pecas: 'Peças de impacto, alfaiataria moderna, assimetrias', img: 'tile-dramatico.jpg' },
];

function SeletorEstilos({ valor, onChange, T, permitirNenhum, rotuloNenhum }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
      {ESTILOS_RAIOX.map(e => {
        const marcado = valor === e.id;
        return (
          <button key={e.id} type="button" onClick={() => onChange(e.id)} style={{ padding: 0, overflow: 'hidden', textAlign: 'left', cursor: 'pointer', borderRadius: 16, background: '#fff', border: marcado ? `3px solid ${T.titulo}` : `1.5px solid ${T.borda}`, boxShadow: marcado ? '0 8px 22px rgba(74,13,25,.25)' : 'none', fontFamily: T.fonte }}>
            <div style={{ position: 'relative', aspectRatio: '4/5', background: '#e4d3bd' }}>
              <img src={IMG_ESTILOS + e.img} alt={e.nome} loading="lazy" onError={ev => { ev.currentTarget.style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 12%', display: 'block' }} />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg,transparent 50%,rgba(40,6,14,.85))' }} />
              <div style={{ position: 'absolute', left: 10, right: 10, bottom: 8, color: '#fff' }}>
                <div style={{ fontSize: 10, letterSpacing: 3, color: '#e2c682' }}>{e.n}</div>
                <div style={{ fontFamily: T.fonteTitulo, fontStyle: 'italic', fontWeight: 700, fontSize: 18, lineHeight: 1.1 }}>{e.nome}</div>
              </div>
              {marcado && <div style={{ position: 'absolute', top: 8, right: 8, background: T.titulo, color: '#e2c682', borderRadius: 20, fontSize: 12, padding: '3px 9px', fontWeight: 700 }}>✓ Meu estilo</div>}
            </div>
            <div style={{ padding: '10px 11px 12px' }}>
              <div style={{ fontSize: 12.5, lineHeight: 1.4, color: T.texto }}>{e.desc}</div>
              <div style={{ fontSize: 11.5, lineHeight: 1.4, color: T.suave, marginTop: 5, fontStyle: 'italic' }}>{e.pecas}</div>
            </div>
          </button>
        );
      })}
      {permitirNenhum && (
        <button type="button" onClick={() => onChange('')} style={{ gridColumn: '1 / -1', padding: '13px 12px', borderRadius: 14, cursor: 'pointer', fontSize: 15, fontFamily: T.fonte, border: valor === '' ? `3px solid ${T.titulo}` : `1.5px solid ${T.borda}`, background: valor === '' ? T.marcado : '#fff', color: T.texto }}>{rotuloNenhum}</button>
      )}
    </div>
  );
}

export default function QuizPublico({ token, modo }) {
  const rpcObter = modo === 'raiox' ? 'raiox_quiz_obter' : 'quiz_obter';
  const rpcResponder = modo === 'raiox' ? 'raiox_quiz_responder' : 'quiz_responder';
  const marca = modo === 'raiox';
  const T = marca ? TEMA_MARCA : TEMA_PADRAO;
  const dourado = T.ouro;
  const [estado, setEstado] = useState('carregando'); // carregando | invalido | pronto | enviado | erro
  const [nome, setNome] = useState('');
  const [tipoQuiz, setTipoQuiz] = useState('completo');
  const [resp, setResp] = useState({});
  const [passo, setPasso] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [msgErro, setMsgErro] = useState('');
  const [precisaContato, setPrecisaContato] = useState(false);

  // fonte da marca (só no Raio X)
  useEffect(() => {
    if (!marca || document.getElementById('fonte-marca-dasg')) return;
    const l = document.createElement('link'); l.id = 'fonte-marca-dasg'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;1,700&display=swap';
    document.head.appendChild(l);
  }, [marca]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error } = await supabase.rpc(rpcObter, { p_token: token });
      if (!vivo) return;
      if (error) { setEstado('erro'); setMsgErro(error.message); return; }
      if (!data) { setEstado('invalido'); return; }
      setNome(data.nome || ''); setTipoQuiz(modo === 'raiox' ? 'raiox' : (data.tipo_quiz || 'completo'));
      if (data.status === 'respondido') { setEstado('enviado'); return; }
      let rascunho = {};
      try { rascunho = JSON.parse(localStorage.getItem(chaveRascunho(token)) || '{}'); } catch { /* sem storage: segue em branco */ }
      setResp({ ...(data.respostas || {}), ...rascunho });
      setPrecisaContato(!!data.precisa_contato);
      setEstado('pronto');
    })();
    return () => { vivo = false; };
  }, [token]);

  function mudar(id, v) {
    setResp(prev => {
      const novo = { ...prev, [id]: v };
      try { localStorage.setItem(chaveRascunho(token), JSON.stringify(novo)); } catch { /* ignora */ }
      return novo;
    });
  }

  const contatoOk = () => !precisaContato || ((resp.contato_nome || '').trim().length > 1 && (resp.contato_whatsapp || '').replace(/\D/g, '').length >= 10);

  async function enviar() {
    if (!contatoOk()) { setMsgErro('Informe seu nome e WhatsApp com DDD (na primeira etapa) para a Juliana receber suas respostas.'); return; }
    setEnviando(true); setMsgErro('');
    const { data, error } = await supabase.rpc(rpcResponder, { p_token: token, p_respostas: resp });
    setEnviando(false);
    if (error || !data?.ok) { setMsgErro(error?.message || 'Não consegui enviar agora. Tente de novo em instantes.'); return; }
    try { localStorage.removeItem(chaveRascunho(token)); } catch { /* ignora */ }
    setEstado('enviado');
  }

  const casca = (children) => (
    <div style={{ minHeight: '100vh', background: T.fundo, fontFamily: T.fonte, color: T.texto }}>
      <div style={{ background: T.topo, padding: marca ? '16px 20px 14px' : '18px 20px', textAlign: 'center', borderBottom: marca ? `1px solid ${dourado}` : 'none' }}>
        <div style={{ color: marca ? '#e2c682' : dourado, fontSize: 13, letterSpacing: marca ? 8 : 3, fontWeight: marca ? 500 : 700, fontFamily: marca ? T.fonteTitulo : 'inherit' }}>DAS G</div>
        <div style={{ color: marca ? '#d9c79b' : '#fff', fontSize: marca ? 11 : 15, marginTop: 2, letterSpacing: marca ? 3 : 0, textTransform: marca ? 'uppercase' : 'none' }}>{marca ? 'Raio X do Estilo · by Ju Pereira' : (TITULO_POR_TIPO[tipoQuiz] || 'DAS G · Atendimento')}</div>
      </div>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '24px 18px 60px' }}>{children}</div>
    </div>
  );

  if (estado === 'carregando') return casca(<p style={{ textAlign: 'center', color: '#9ca3af' }}>Carregando...</p>);
  if (estado === 'invalido') return casca(<p style={{ textAlign: 'center' }}>Este link não é válido ou expirou. Peça um novo link para a Juliana pelo WhatsApp.</p>);
  if (estado === 'erro') return casca(<p style={{ textAlign: 'center', color: '#b91c1c' }}>Não consegui abrir o questionário: {msgErro}</p>);
  if (estado === 'enviado') return casca(marca ? (
    <div style={{ textAlign: 'center', paddingTop: 30 }}>
      <div style={{ fontSize: 11, letterSpacing: 4, color: '#9c7a30', textTransform: 'uppercase' }}>Recebido com carinho</div>
      <h2 style={{ margin: '10px 0 6px', fontFamily: T.fonteTitulo, fontStyle: 'italic', color: T.titulo, fontSize: 32 }}>Obrigada{nome ? ', ' + nome.split(' ')[0] : ''}!</h2>
      <div style={{ width: 120, height: 2, background: dourado, margin: '12px auto' }} />
      <p style={{ color: T.suave, fontSize: 17, lineHeight: 1.6 }}>Suas respostas chegaram. Agora eu olho para você com calma: o seu estilo, o seu corpo e o jeito que você quer ser vista.</p>
      <div style={{ background: '#fff', border: `1px solid ${T.borda}`, borderRadius: 18, padding: '18px 20px', margin: '22px 0', textAlign: 'left' }}>
        <div style={{ fontFamily: T.fonteTitulo, fontStyle: 'italic', fontWeight: 700, color: T.titulo, fontSize: 18, marginBottom: 10 }}>O que acontece agora</div>
        {[['1', 'Eu preparo o seu dossiê personalizado.'], ['2', 'Ele passa por uma revisão de qualidade.'], ['3', 'Você recebe tudo por e-mail e WhatsApp, em breve.']].map(([n, t]) => (
          <div key={n} style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '8px 0' }}>
            <span style={{ width: 26, height: 26, borderRadius: 13, background: T.titulo, color: '#e2c682', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, flex: 'none' }}>{n}</span>
            <span style={{ fontSize: 15 }}>{t}</span>
          </div>
        ))}
      </div>
      <div style={{ fontFamily: T.fonteTitulo, fontStyle: 'italic', fontSize: 28, color: T.titulo }}>Ju Pereira</div>
      <div style={{ fontSize: 11, letterSpacing: 3, color: '#9c7a30', textTransform: 'uppercase' }}>Stylist · DAS G</div>
    </div>
  ) : (
    <div style={{ textAlign: 'center', paddingTop: 40 }}>
      <div style={{ fontSize: 44 }}>✨</div>
      <h2 style={{ margin: '12px 0 8px' }}>Obrigada{nome ? ', ' + nome.split(' ')[0] : ''}!</h2>
      <p style={{ color: '#4b5563' }}>Suas respostas chegaram. {tipoQuiz === 'cerimonial' ? 'A Juliana vai usá-las para organizar o seu dia.' : 'A Juliana vai usá-las para preparar a nossa conversa e criar uma peça com a sua cara.'}</p>
    </div>
  ));

  const QUIZ_SECOES = secoesDoQuiz(tipoQuiz);
  const secao = QUIZ_SECOES[passo];
  const ultimo = passo === QUIZ_SECOES.length - 1;
  const campoBase = { width: '100%', padding: '12px 14px', border: `1.5px solid ${T.borda}`, borderRadius: T.raio, fontSize: 16, boxSizing: 'border-box', background: '#fff', fontFamily: 'inherit', color: T.texto };
  const rotuloP = { display: 'block', fontWeight: 600, fontSize: marca ? 15 : 14, marginBottom: 8, color: marca ? T.titulo : 'inherit' };

  // No Raio X, a pergunta de estilo vira o seletor visual e ganha a pergunta do toque secundário
  const perguntas = marca
    ? secao.perguntas.flatMap(p => p.id === 'estilo'
      ? [{ ...p, tipo: 'estilo_visual', label: 'Qual destes estilos mais combina com você?', ajuda: 'Toque na foto que mais te representa. Não existe resposta certa.' },
         { id: 'estilo_secundario', tipo: 'estilo_visual', secundario: true, label: 'E qual deles seria o seu toque secundário? (opcional)', ajuda: 'Um segundo estilo com o qual você também se identifica.' }]
      : [p])
    : secao.perguntas;

  return casca(
    <>
      {marca ? (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 5, marginBottom: 8 }}>
            {QUIZ_SECOES.map((_, i) => <div key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i <= passo ? 'linear-gradient(90deg,#9c7a30,#e2c682)' : 'rgba(74,13,25,.12)' }} />)}
          </div>
          <div style={{ fontSize: 12, letterSpacing: 3, color: '#9c7a30', textTransform: 'uppercase' }}>Etapa {passo + 1} de {QUIZ_SECOES.length}</div>
        </div>
      ) : (
        <>
          <div style={{ height: 6, background: '#e5e7eb', borderRadius: 3, marginBottom: 6 }}>
            <div style={{ height: 6, width: `${((passo + 1) / QUIZ_SECOES.length) * 100}%`, background: dourado, borderRadius: 3, transition: 'width .3s' }} />
          </div>
          <div style={{ fontSize: 12, color: '#9ca3af', marginBottom: 18 }}>Etapa {passo + 1} de {QUIZ_SECOES.length}</div>
        </>
      )}
      {passo === 0 && nome && <p style={{ margin: '0 0 14px', fontSize: 17 }}>Olá, <b>{nome.split(' ')[0]}</b>! {marca ? 'Responda no seu tempo. Eu vou ler cada resposta com carinho.' : 'Responda no seu tempo — leva poucos minutos.'}</p>}
      <h2 style={{ margin: '0 0 4px', fontFamily: T.fonteTitulo, color: marca ? T.titulo : 'inherit', fontSize: marca ? 29 : undefined, fontStyle: marca ? 'italic' : 'normal' }}>{secao.titulo}</h2>
      {marca && <div style={{ width: 64, height: 2, background: dourado, margin: '8px 0 10px' }} />}
      <p style={{ color: T.suave, margin: '0 0 18px', fontSize: 14 }}>{secao.intro}</p>

      {precisaContato && passo === 0 && [['contato_nome', 'Seu nome completo', 'text'], ['contato_whatsapp', 'Seu WhatsApp com DDD', 'tel']].map(([id, label, tipo]) => (
        <div key={id} style={{ marginBottom: 20 }}>
          <label style={rotuloP}>{label}</label>
          <input type={tipo} value={resp[id] || ''} onChange={e => mudar(id, e.target.value)} style={campoBase} />
        </div>
      ))}

      {perguntas.map(p => (
        <div key={p.id} style={{ marginBottom: 22 }}>
          <label style={rotuloP}>{p.label}</label>
          {p.ajuda && <div style={{ fontSize: 13, color: T.suave, margin: '-4px 0 8px' }}>{p.ajuda}</div>}
          {p.tipo === 'texto' && <input value={resp[p.id] || ''} onChange={e => mudar(p.id, e.target.value)} style={campoBase} />}
          {p.tipo === 'numero' && <input type="number" inputMode="decimal" value={resp[p.id] || ''} onChange={e => mudar(p.id, e.target.value)} style={campoBase} />}
          {p.tipo === 'data' && <input type="date" value={resp[p.id] || ''} onChange={e => mudar(p.id, e.target.value)} style={campoBase} />}
          {p.tipo === 'anexo' && <CampoAnexo token={token} campo={p.id} valor={resp[p.id]} onChange={v => mudar(p.id, v)} estiloCampo={campoBase} cor={dourado} video={!!p.video} max={p.max} />}
          {p.tipo === 'longo' && <textarea rows={4} value={resp[p.id] || ''} onChange={e => mudar(p.id, e.target.value)} style={{ ...campoBase, resize: 'vertical' }} />}
          {p.tipo === 'estilo_visual' && <SeletorEstilos T={T} valor={p.id in resp ? resp[p.id] : null} onChange={v => mudar(p.id, v)} permitirNenhum rotuloNenhum={p.secundario ? 'Nenhum, o meu estilo é um só' : 'Não sei dizer'} />}
          {p.tipo === 'escolha' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {p.opcoes.map(([v, l]) => {
                const marcado = (resp[p.id] ?? null) === v && (v !== '' || p.id in resp);
                return (
                  <button key={l} type="button" onClick={() => mudar(p.id, v)} style={{ textAlign: 'left', padding: '12px 14px', borderRadius: T.raio, fontSize: 15, cursor: 'pointer', fontFamily: 'inherit', color: T.texto, border: marcado ? `2px solid ${marca ? T.titulo : dourado}` : `1.5px solid ${T.borda}`, background: marcado ? T.marcado : '#fff' }}>{l}</button>
                );
              })}
            </div>
          )}
        </div>
      ))}

      {msgErro && <p style={{ color: '#b91c1c', fontSize: 14 }}>{msgErro}</p>}
      <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
        {passo > 0 && <button type="button" onClick={() => { setPasso(passo - 1); window.scrollTo(0, 0); }} style={{ flex: 1, padding: 14, borderRadius: marca ? 40 : 8, border: `1.5px solid ${marca ? T.titulo : '#d1d5db'}`, background: 'transparent', color: marca ? T.titulo : 'inherit', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}>Voltar</button>}
        {!ultimo && <button type="button" onClick={() => { if (!contatoOk()) { setMsgErro('Informe seu nome e WhatsApp com DDD para continuar.'); return; } setMsgErro(''); setPasso(passo + 1); window.scrollTo(0, 0); }} style={{ flex: 2, padding: 14, borderRadius: marca ? 40 : 8, border: 'none', background: T.btn, color: T.btnTxt, fontSize: 16, fontWeight: 700, cursor: 'pointer', fontFamily: marca ? T.fonteTitulo : 'inherit', boxShadow: marca ? '0 8px 20px rgba(156,122,48,.3)' : 'none' }}>Continuar</button>}
        {ultimo && <button type="button" disabled={enviando} onClick={enviar} style={{ flex: 2, padding: 14, borderRadius: marca ? 40 : 8, border: 'none', background: marca ? T.btn : dourado, color: marca ? T.btnTxt : '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer', fontFamily: marca ? T.fonteTitulo : 'inherit', opacity: enviando ? .6 : 1 }}>{enviando ? 'Enviando...' : 'Enviar respostas'}</button>}
      </div>
    </>
  );
}
