import { useEffect, useState } from 'react';

// Menu em texto, sem ícones. 1ª linha: itens principais (e Cadastros/Ajustes no canto).
// 2ª linha: abas do item escolhido, só quando ele tem mais de uma tela.
export default function MenuTopo({ grupos, pagina, onNavegar, logo, email, onSair, onDuvidas }) {
  const grupoDaPagina = grupos.find(g => g.itens.some(n => n.id === pagina))?.titulo || grupos[0]?.titulo;
  const [aberto, setAberto] = useState(grupoDaPagina);
  useEffect(() => { setAberto(grupoDaPagina); }, [pagina, grupoDaPagina]);
  const atual = grupos.find(g => g.titulo === aberto) || grupos[0];
  const contador = (n) => n > 0 && <span style={{ color: '#c4a45a', fontWeight: 700, marginLeft: 4 }}>({n})</span>;
  const abrir = (g) => { setAberto(g.titulo); if (!g.itens.some(n => n.id === pagina) && g.itens[0]) onNavegar(g.itens[0].id); };
  const itemTopo = (g) => {
    const sel = g.titulo === atual.titulo;
    return (
      <button key={g.titulo} type="button" aria-current={sel ? 'page' : undefined} onClick={() => abrir(g)}
        style={{ whiteSpace: 'nowrap', padding: '10px 4px', border: 'none', borderBottom: sel ? '2px solid #c4a45a' : '2px solid transparent', background: 'none', color: sel ? '#fff' : '#cfcfcf', fontSize: 14, fontWeight: sel ? 700 : 500, cursor: 'pointer' }}>
        {g.titulo}{!sel && contador(g.itens.reduce((t, n) => t + (n.dot || 0), 0))}
      </button>
    );
  };
  const textoCanto = { background: 'none', border: 'none', color: '#bdbdbd', fontSize: 13, cursor: 'pointer', padding: '10px 2px', whiteSpace: 'nowrap' };

  return (
    <header style={{ position: 'sticky', top: 0, zIndex: 20, boxShadow: '0 2px 8px rgba(0,0,0,.12)' }}>
      <div style={{ background: '#111', display: 'flex', alignItems: 'center', gap: 18, padding: '4px 16px', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => onNavegar('hoje')} aria-label="Ir para Hoje" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 0, cursor: 'pointer' }}>
          <img src={logo} alt="Das G" style={{ height: 36, objectFit: 'contain' }} />
        </button>
        <nav aria-label="Menu principal" style={{ flex: '1 1 300px', minWidth: 0, display: 'flex', gap: 18, overflowX: 'auto' }}>
          {grupos.filter(g => !g.canto).map(itemTopo)}
        </nav>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          {grupos.filter(g => g.canto).map(itemTopo)}
          {onDuvidas && <button type="button" onClick={onDuvidas} style={textoCanto}>Dúvidas</button>}
          <button type="button" onClick={onSair} title={`Sair de ${email}`} style={{ ...textoCanto, color: '#c4a45a' }}>Sair</button>
        </div>
      </div>
      {atual.itens.length > 1 && (
        <nav aria-label={`Abas de ${atual.titulo}`} style={{ background: '#fff', borderBottom: '1px solid #e5e7eb', display: 'flex', gap: 4, padding: '0 12px', overflowX: 'auto' }}>
          {atual.itens.map(n => (
            <button key={n.id} type="button" aria-current={pagina === n.id ? 'page' : undefined} onClick={() => onNavegar(n.id)}
              style={{ whiteSpace: 'nowrap', padding: '10px 12px', border: 'none', background: 'none', fontSize: 13, cursor: 'pointer', fontWeight: pagina === n.id ? 700 : 500, color: pagina === n.id ? '#111' : '#6b7280', borderBottom: pagina === n.id ? '3px solid #c4a45a' : '3px solid transparent' }}>
              {n.label}{contador(n.dot)}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
