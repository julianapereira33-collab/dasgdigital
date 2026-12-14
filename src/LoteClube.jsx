// Link inteligente do Clube da Costureira (abre em /?clube=<apelido>, sem login).
// Pergunta ao banco qual lote está valendo e manda a aluna direto para a oferta certa da Cakto.
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabaseClient.js';

const vinho = '#6b1630';
const dourado = '#c4a45a';
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function LoteClube({ link }) {
  const [st, setSt] = useState({ fase: 'carregando' });

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error } = await supabase.rpc('escola_lote_clube', { p_link: link });
      if (!vivo) return;
      if (error || !data?.ok) { setSt({ fase: 'erro' }); return; }
      if (data.esgotado) { setSt({ fase: 'esgotado', curso: data.curso }); return; }
      setSt({ fase: 'indo', ...data });
      window.location.replace(data.url);
    })();
    return () => { vivo = false; };
  }, [link]);

  const caixa = { maxWidth: 440, margin: '12vh auto', padding: '32px 24px', background: '#fffaf7', borderRadius: 16, textAlign: 'center', fontFamily: 'Georgia, serif', color: '#2b1419', boxShadow: '0 20px 50px #0003' };
  return (
    <div style={{ minHeight: '100vh', background: vinho, padding: 16 }}>
      <div style={caixa}>
        <div style={{ color: dourado, fontWeight: 700, fontFamily: 'system-ui, sans-serif', fontSize: 14 }}>Clube da Costureira · DAS G Escola</div>
        {st.fase === 'carregando' && <p style={{ fontSize: 20 }}>Conferindo as vagas do seu lote…</p>}
        {st.fase === 'indo' && (<>
          <h1 style={{ fontSize: 30, margin: '12px 0' }}>{st.curso}</h1>
          <p style={{ fontSize: 18 }}>Lote {st.lote} do Clube: <b>{brl(st.valor)}</b></p>
          <p style={{ fontFamily: 'system-ui, sans-serif', fontSize: 15 }}>Abrindo o pagamento… <a href={st.url} style={{ color: vinho }}>toque aqui se não abrir</a>.</p>
        </>)}
        {st.fase === 'esgotado' && (<>
          <h1 style={{ fontSize: 30, margin: '12px 0' }}>Vagas esgotadas</h1>
          <p style={{ fontSize: 18 }}>As vagas de {st.curso || 'este workshop'} já foram preenchidas. Fique de olho no grupo para a próxima turma.</p>
        </>)}
        {st.fase === 'erro' && <p style={{ fontSize: 18 }}>Não foi possível abrir este link agora. Tente de novo em instantes ou chame a DAS G no WhatsApp.</p>}
      </div>
    </div>
  );
}
