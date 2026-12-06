import { useEffect, useState } from 'react';
import Icone, { ICONE_DO_SETOR } from './Icone.jsx';

// Menu horizontal: 1ª linha = setores, 2ª linha = funções do setor escolhido.
export default function MenuTopo({ grupos, pagina, onNavegar, logo, email, onSair }) {
  const grupoDaPagina = grupos.find(g => g.itens.some(n => n.id === pagina))?.titulo || grupos[0]?.titulo;
  const [aberto, setAberto] = useState(grupoDaPagina);
  useEffect(() => { setAberto(grupoDaPagina); }, [pagina, grupoDaPagina]);
  const atual = grupos.find(g => g.titulo === aberto) || grupos[0];
  // Clicar no setor abre as funções dele e já troca a tela (se ela ainda não estiver nesse setor).
  const abrirGrupo = (g) => {
    setAberto(g.titulo);
    if (g.itens.length && !g.itens.some(n => n.id === pagina)) onNavegar(g.itens[0].id);
  };
  const bolinha = (n) => n > 0 && <span style={{ background: '#c4a45a', color: '#111', borderRadius: 10, padding: '1px 7px', fontSize: 11, fontWeight: 700, marginLeft: 6 }}>{n}</span>;

  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 20, boxShadow: '0 2px 8px rgba(0,0,0,.12)' }}>
      <div style={{ background: '#111', display: 'flex', alignItems: 'center', gap: 12, padding: '8px 16px', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => onNavegar('dashboard')} aria-label="Ir para o Painel" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 0 }}>
          <img src={logo} alt="Das G" style={{ height: 40, objectFit: 'contain' }} />
        </button>
        <nav aria-label="Setores" style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', gap: 4, overflowX: 'auto' }}>
          {grupos.filter(g => !g.engrenagem).map(g => {
            const sel = g.titulo === atual.titulo;
            return (
              <button key={g.titulo} type="button" aria-expanded={sel} onClick={() => abrirGrupo(g)} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', padding: '8px 10px', border: 'none', borderRadius: 6, background: sel ? '#c4a45a' : 'transparent', color: sel ? '#111' : '#d1d5db', fontSize: 13, fontWeight: 700 }}>
                <span style={{ display: 'flex', padding: 3, borderRadius: '50%', background: '#fff' }}><Icone nome={ICONE_DO_SETOR[g.itens[0]?.id]} tam={15} traco={1.8} /></span>{g.titulo}{!sel && bolinha(g.itens.reduce((t, n) => t + (n.dot || 0), 0))}
              </button>
            );
          })}
        </nav>
        <div style={{ fontSize: 12, color: '#9ca3af', display: 'flex', gap: 10, alignItems: 'center' }}>
          {grupos.filter(g => g.engrenagem).map(g => {
            const sel = g.titulo === atual.titulo;
            return (
              <button key={g.titulo} type="button" aria-label={g.titulo} title={g.titulo} aria-expanded={sel} onClick={() => abrirGrupo(g)} style={{ display: 'flex', padding: 7, border: 'none', borderRadius: 6, background: sel ? '#c4a45a' : 'transparent' }}>
                <span style={{ display: 'flex', padding: 3, borderRadius: '50%', background: '#fff' }}><Icone nome="engrenagem" tam={18} traco={1.8} /></span>
              </button>
            );
          })}
          <button type="button" onClick={onSair} title={`Sair de ${email}`} style={{ background: 'none', border: 'none', color: '#c4a45a', textDecoration: 'underline', fontSize: 12 }}>Sair</button>
        </div>
      </div>
      <nav aria-label="Funções" style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', display: 'flex', gap: 2, padding: '0 12px', overflowX: 'auto' }}>
        {atual.itens.map(n => (
          <button key={n.id} type="button" aria-current={pagina === n.id ? 'page' : undefined} onClick={() => onNavegar(n.id)} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', padding: '10px 14px', border: 'none', background: 'none', fontSize: 13, fontWeight: pagina === n.id ? 700 : 500, color: pagina === n.id ? '#111' : '#6b7280', borderBottom: pagina === n.id ? '3px solid #c4a45a' : '3px solid transparent' }}>
            <Icone nome={n.id} tam={18} traco={1.8} />{n.label}{bolinha(n.dot)}
          </button>
        ))}
      </nav>
    </header>
  );
}
