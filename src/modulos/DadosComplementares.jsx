import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { BriefingQuiz } from './Consultoria.jsx';
import { Card } from './ui.jsx';

// o resultado pode ser texto ou JSON salvo como texto (Minha Paleta)
function legivel(t) {
  try { const j = JSON.parse(t); if (j && typeof j === 'object') return Object.entries(j).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('\n'); } catch { /* texto simples */ }
  return t;
}

// Raio X comprado à parte e resultado da Minha Paleta: complementam o dossiê do atendimento.
export default function DadosComplementares({ clienteId }) {
  const [itens, setItens] = useState([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    setItens([]); setErro('');
    if (!clienteId) return;
    let vivo = true;
    supabase.from('infoproduto_clientes').select('id, respostas, resultado, infoprodutos(nome, slug)').eq('cliente_id', clienteId).order('created_at', { ascending: false })
      .then(({ data, error }) => { if (!vivo) return; if (error) setErro(error.message); else setItens((data || []).filter(i => i.respostas || i.resultado)); });
    return () => { vivo = false; };
  }, [clienteId]);
  if (erro) return <div style={{ color: '#b91c1c', fontSize: 13 }}>{erro}</div>;
  if (!itens.length) return null;
  return (
    <Card style={{ marginBottom: 14 }}>
      <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Raio X e Minha Paleta desta cliente</h3>
      {itens.map(i => (
        <details key={i.id} style={{ marginBottom: 6 }}>
          <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>{i.infoprodutos?.nome || 'Produto'}</summary>
          {i.infoprodutos?.slug === 'minha_paleta'
            ? <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', marginTop: 6 }}>{legivel(i.resultado) || 'Sem resultado ainda.'}</div>
            : <div style={{ marginTop: 8 }}><BriefingQuiz respostas={i.respostas} compacto /></div>}
        </details>
      ))}
    </Card>
  );
}
