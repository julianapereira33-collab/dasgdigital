import { Fragment, useEffect, useRef, useState } from 'react';
import Icone from './Icone.jsx';
import RoletaConfig from './RoletaConfig.jsx';

// Roleta de atalhos no canto inferior direito. Só abre ao passar o mouse (ou tocar) no ícone.
// A rolagem do mouse (ou as setas) gira a roleta; a engrenagem personaliza os atalhos de cada login.
const RAPIDOS = { nova_nota: ['nota', 'Nova nota'], novo_lembrete: ['tarefa', 'Nova tarefa'], novo_agendamento: ['evento', 'Novo evento'] };
const NOMES = { central: 'WhatsApp', produtos: 'Produtos', atendimento: 'Atendimento', agenda: 'Agenda', notas: 'Notas', clientes: 'Cadastro', os: 'Ordem de Serviço', ia: 'Dúvidas (IA)' };
const PADRAO = ['nova_nota', 'novo_lembrete', 'novo_agendamento', 'central', 'agenda', 'notas', 'atendimentos', 'clientes', 'os', 'orcamentos', 'ia', 'atendimento', 'consultoria', 'provas', 'pedidosvenda', 'compras'];
const VISIVEIS = 7;
// Cartela de beges (como na colorimetria): uma fatia por atalho, do mais claro ao mais escuro.
const BEGES = ['#f6efe4', '#efe3d1', '#e8d7bd', '#e0caa9', '#d7bd96', '#cdae84', '#c29f73'];
const DENTRO = 118, FORA = 190, RAIO = 148, PONTO = 176, ITEM = 32, BOTAO = 46, CENTRO = 20 + BOTAO / 2;
const LADO = FORA + CENTRO + 6;
const FATIA = Math.PI / 2 / VISIVEIS;
const OURO = '#c4a45a';
// fatia do arco, medida a partir do botão (0 = para a esquerda, 90 graus = para cima)
const xy = (r, a) => `${LADO - CENTRO - r * Math.cos(a)} ${LADO - CENTRO - r * Math.sin(a)}`;
const fatia = (i) => `M ${xy(FORA, i * FATIA)} A ${FORA} ${FORA} 0 0 1 ${xy(FORA, (i + 1) * FATIA)} L ${xy(DENTRO, (i + 1) * FATIA)} A ${DENTRO} ${DENTRO} 0 0 0 ${xy(DENTRO, i * FATIA)} Z`;
const noArco = (r, graus) => ({ x: CENTRO + r * Math.cos(graus * Math.PI / 180), y: CENTRO + r * Math.sin(graus * Math.PI / 180) });
const posicao = (r, i) => { const a = (i + 0.5) * FATIA; return { x: CENTRO + r * Math.cos(a), y: CENTRO + r * Math.sin(a) }; };
// o botão é uma miniatura da mesma cartela
const CARTELA = `conic-gradient(${BEGES.map((c, i) => `${c} ${i * 360 / BEGES.length}deg ${(i + 1) * 360 / BEGES.length}deg`).join(', ')})`;

export default function Roleta({ pagina, onNavegar, onDuvidas, onRapido, funcoes, salvos, onSalvar }) {
  const opcoes = [...(onRapido ? Object.entries(RAPIDOS).map(([id, [, nome]]) => ({ id, nome })) : []), ...funcoes.map(f => ({ id: f.id, nome: NOMES[f.id] || f.label })), { id: 'ia', nome: NOMES.ia }];
  const existe = (id) => opcoes.some(o => o.id === id);
  const padrao = PADRAO.filter(existe);
  const [gravado, setGravado] = useState(null);
  const meus = (gravado || salvos || []).filter(existe);
  // nota, lembrete e agendamento sempre na roleta (pedido da Ju em 07/12), mesmo em roletas já personalizadas
  const lista = meus.length ? [...Object.keys(RAPIDOS).filter(id => onRapido && !meus.includes(id)), ...meus] : padrao;
  const [volta, setVolta] = useState(0);
  const [configurando, setConfigurando] = useState(false);
  const gira = lista.length > VISIVEIS;
  const girar = (d) => { setFoco(null); setVolta(v => (v + d + lista.length) % lista.length); };
  const visiveis = Array.from({ length: Math.min(VISIVEIS, lista.length) }, (_, i) => {
    const id = lista[gira ? (volta + i) % lista.length : i];
    return opcoes.find(o => o.id === id);
  });
  const [aberta, setAberta] = useState(false);
  const [foco, setFoco] = useState(null);
  const area = useRef(null);
  const mouse = useRef(false);
  const sair = useRef(null);
  const fechar = () => { setAberta(false); setFoco(null); };
  useEffect(() => {
    if (!aberta) return;
    const tecla = (e) => e.key === 'Escape' && fechar();
    const fora = (e) => { if (!area.current?.contains(e.target)) fechar(); };
    document.addEventListener('keydown', tecla); document.addEventListener('pointerdown', fora);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fora); };
  }, [aberta]);
  useEffect(() => () => clearTimeout(sair.current), []);
  // rolagem sobre a roleta gira os atalhos sem mexer a página
  useEffect(() => {
    const el = area.current;
    if (!aberta || !gira || !el) return;
    let ultima = 0;
    const rolar = (e) => {
      e.preventDefault();
      if (!e.deltaY || e.timeStamp - ultima < 90) return;
      ultima = e.timeStamp; girar(e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener('wheel', rolar, { passive: false });
    return () => el.removeEventListener('wheel', rolar);
  }, [aberta, gira, lista.length]);
  const escolher = (id) => { fechar(); if (id === 'ia') onDuvidas(); else if (RAPIDOS[id]) onRapido?.(RAPIDOS[id][0]); else onNavegar(id); };
  const nomeFoco = visiveis.find(a => a.id === foco)?.nome;
  const salvar = async (ids) => { await onSalvar(ids); setGravado(ids); setVolta(0); };
  const controle = (graus, nome, simbolo, acao) => {
    const { x, y } = noArco(74, graus);
    return <button key={nome} type="button" aria-label={nome} title={nome} onClick={acao} style={{ position: 'absolute', right: x - 13, bottom: y - 13, width: 26, height: 26, borderRadius: '50%', border: `1px solid ${BEGES[4]}`, background: '#fff', color: '#111', fontSize: 14, lineHeight: 1, padding: 0, pointerEvents: 'auto', boxShadow: '0 2px 6px rgba(0,0,0,.14)' }}>{simbolo}</button>;
  };
  // pequena folga ao sair, para a roleta não sumir no caminho entre o botão e o arco
  const aoSair = (e) => { if (e.pointerType === 'mouse') sair.current = setTimeout(fechar, 250); };
  const aoEntrar = () => clearTimeout(sair.current);

  return (
    <>
    <div ref={area} onPointerLeave={aoSair} onPointerEnter={aoEntrar} style={{ position: 'fixed', right: 0, bottom: 0, zIndex: 90, width: aberta ? LADO : 74, height: aberta ? LADO : 74, pointerEvents: 'none' }}>
      {aberta && (
        <svg aria-hidden="true" width={LADO} height={LADO} style={{ position: 'absolute', right: 0, bottom: 0, overflow: 'visible', filter: 'drop-shadow(0 4px 12px rgba(0,0,0,.16))' }}>
          {visiveis.map((a, i) => (
            <path key={i} d={fatia(i)} fill={BEGES[i]} stroke="#fff" strokeWidth="2" strokeLinejoin="round" onClick={() => escolher(a.id)} onPointerEnter={() => setFoco(a.id)} style={{ pointerEvents: 'auto', cursor: 'pointer' }} />
          ))}
        </svg>
      )}
      {aberta && visiveis.map((a, i) => {
        const icone = posicao(RAIO, i), marca = posicao(PONTO, i);
        // marcado: o que está sob o mouse; sem mouse em cima, a tela em que você está
        const marcado = foco ? foco === a.id : pagina === a.id;
        return (
          <Fragment key={a.id}>
            <button type="button" aria-label={a.nome} data-marcado={marcado || undefined} onClick={() => escolher(a.id)} onPointerEnter={() => setFoco(a.id)} onFocus={() => setFoco(a.id)} onBlur={() => setFoco(null)}
              style={{ position: 'absolute', right: icone.x - ITEM / 2, bottom: icone.y - ITEM / 2, width: ITEM, height: ITEM, border: 'none', background: 'none', color: '#111', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'auto', padding: 0, transition: 'right .2s, bottom .2s' }}>
              <Icone nome={a.id} tam={marcado ? 26 : 22} traco={marcado ? 2.3 : 1.8} />
            </button>
            {marcado && <span aria-hidden="true" style={{ position: 'absolute', right: marca.x - 4, bottom: marca.y - 4, width: 8, height: 8, borderRadius: '50%', background: '#111' }} />}
          </Fragment>
        );
      })}
      {aberta && [
        gira && controle(14, 'Girar para trás', '‹', () => girar(-1)),
        controle(45, 'Personalizar atalhos', '', () => { fechar(); setConfigurando(true); }),
        gira && controle(76, 'Girar para a frente', '›', () => girar(1)),
      ]}
      {aberta && nomeFoco && (
        <div role="status" style={{ position: 'absolute', right: 20, bottom: LADO + 2, background: '#111', color: '#fff', borderRadius: 14, padding: '5px 12px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{nomeFoco}</div>
      )}
      <button type="button" aria-label="Atalhos" aria-expanded={aberta}
        onPointerDown={(e) => { mouse.current = e.pointerType === 'mouse'; }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') { aoEntrar(); setAberta(true); } }}
        onClick={() => { const comMouse = mouse.current; mouse.current = false; setFoco(null); setAberta(a => comMouse || !a); }}
        style={{ position: 'absolute', right: 20, bottom: 20, width: BOTAO, height: BOTAO, borderRadius: '50%', border: '2px solid #fff', outline: `1px solid ${OURO}`, background: CARTELA, color: '#111', boxShadow: '0 3px 10px rgba(0,0,0,.22)', pointerEvents: 'auto', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: '50%', background: '#111', border: '3px solid #fff', boxSizing: 'content-box', transform: aberta ? 'scale(1.15)' : 'none', transition: 'transform .2s' }} />
      </button>
    </div>
    {configurando && <RoletaConfig opcoes={opcoes} escolhidos={lista} padrao={padrao} onSalvar={salvar} onFechar={() => setConfigurando(false)} />}
    </>
  );
}
