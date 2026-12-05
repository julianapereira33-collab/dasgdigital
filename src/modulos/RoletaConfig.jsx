import { useEffect, useState } from 'react';
import Icone from './Icone.jsx';

// Cada login escolhe quais atalhos ficam na roleta e em que ordem.
const mini = { width: 30, height: 30, borderRadius: 6, border: '1px solid #e5e7eb', background: '#fff', color: '#111', fontSize: 14, flexShrink: 0 };
const linha = { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 14 };

export default function RoletaConfig({ opcoes, escolhidos, padrao, onSalvar, onFechar }) {
  const [lista, setLista] = useState(escolhidos);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onFechar();
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onFechar]);
  const nome = (id) => opcoes.find(o => o.id === id)?.nome || id;
  const mover = (i, d) => setLista(l => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const salvar = async () => {
    setSalvando(true); setErro('');
    try { await onSalvar(lista); onFechar(); }
    catch (e) { setErro('Não consegui salvar: ' + (e.message || e)); setSalvando(false); }
  };
  const fora = opcoes.filter(o => !lista.includes(o.id));

  return (
    <div onClick={onFechar} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div role="dialog" aria-modal="true" aria-label="Meus atalhos" onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: 'min(420px, 100%)', maxHeight: '85vh', display: 'flex', flexDirection: 'column', borderTop: '5px solid #d7bd96' }}>
        <div style={{ padding: '16px 18px 8px' }}>
          <div style={{ fontSize: 18, fontWeight: 800 }}>Meus atalhos</div>
          <div style={{ fontSize: 12, color: '#6b7280' }}>Vale só para o seu login. A roleta mostra 7 por vez; gire para ver os outros.</div>
        </div>
        <div style={{ overflowY: 'auto', padding: '0 18px 8px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#6b7280', marginTop: 8 }}>NA ROLETA ({lista.length})</div>
          {lista.map((id, i) => (
            <div key={id} style={linha}>
              <Icone nome={id} tam={20} /><span style={{ flex: 1 }}>{nome(id)}</span>
              <button type="button" aria-label={`Subir ${nome(id)}`} disabled={i === 0} onClick={() => mover(i, -1)} style={{ ...mini, opacity: i === 0 ? .3 : 1 }}>↑</button>
              <button type="button" aria-label={`Descer ${nome(id)}`} disabled={i === lista.length - 1} onClick={() => mover(i, 1)} style={{ ...mini, opacity: i === lista.length - 1 ? .3 : 1 }}>↓</button>
              <button type="button" aria-label={`Tirar ${nome(id)}`} disabled={lista.length === 1} onClick={() => setLista(l => l.filter(x => x !== id))} style={{ ...mini, opacity: lista.length === 1 ? .3 : 1 }}>×</button>
            </div>
          ))}
          {fora.length > 0 && <div style={{ fontSize: 12, fontWeight: 700, color: '#6b7280', marginTop: 14 }}>OUTRAS FUNÇÕES</div>}
          {fora.map(o => (
            <div key={o.id} style={linha}>
              <Icone nome={o.id} tam={20} /><span style={{ flex: 1 }}>{o.nome}</span>
              <button type="button" aria-label={`Colocar ${o.nome}`} onClick={() => setLista(l => [...l, o.id])} style={mini}>+</button>
            </div>
          ))}
        </div>
        {erro && <div role="alert" style={{ padding: '0 18px', color: '#b91c1c', fontSize: 12 }}>{erro}</div>}
        <div style={{ display: 'flex', gap: 8, padding: '12px 18px', borderTop: '1px solid #e5e7eb' }}>
          <button type="button" onClick={() => setLista(padrao)} style={{ background: 'none', border: 'none', color: '#6b7280', textDecoration: 'underline', fontSize: 12 }}>Voltar ao padrão</button>
          <span style={{ flex: 1 }} />
          <button type="button" onClick={onFechar} style={{ ...mini, width: 'auto', padding: '0 14px' }}>Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando} style={{ ...mini, width: 'auto', padding: '0 16px', background: '#111', color: '#fff', borderColor: '#111', fontWeight: 700 }}>{salvando ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  );
}
