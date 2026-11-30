import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { enviarMidiaWhatsApp } from '../lib/whatsapp.js';
import { anexarArquivo, CATEGORIAS_ARQUIVO } from './Arquivos.jsx';
import { Card, BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';

// Sugestões de imagem durante a chamada: anexar (botão, arrastar ou colar), marcar e enviar à cliente.
const CATS = ['referencia', 'croqui', 'imagem_ia', 'tecido', 'foto_cliente'];
const ehImagem = (n) => /\.(png|jpe?g|webp|gif)$/i.test(n || '');

export default function EnviarImagens({ osId, cliente }) {
  const [lista, setLista] = useState([]);
  const [urls, setUrls] = useState({});
  const [marcados, setMarcados] = useState([]);
  const [legenda, setLegenda] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const inputRef = useRef(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('os_arquivos').select('*').eq('ordem_servico_id', osId).in('categoria', CATS).order('created_at', { ascending: false });
    if (error) { setErro(error.message); return; }
    setLista(data || []);
    if (data?.length) {
      const { data: s } = await supabase.storage.from('os-arquivos').createSignedUrls(data.map(a => a.caminho), 3600);
      setUrls(Object.fromEntries((s || []).filter(x => x.signedUrl).map(x => [x.path, x.signedUrl])));
    }
  }, [osId]);
  useEffect(() => { setLista([]); setMarcados([]); setErro(''); setAviso(''); setLegenda(''); carregar(); }, [carregar]);

  async function anexar(arquivos) {
    if (!arquivos.length) return;
    setOcupado('anexar'); setErro(''); setAviso('');
    const novos = [];
    for (const f of arquivos) {
      const r = await anexarArquivo({ osId, clienteId: cliente?.id, categoria: 'referencia', arquivo: f, legenda: 'Sugestão da consultoria' });
      if (r.error) setErro('Não consegui anexar ' + f.name + ': ' + r.error.message); else novos.push(r.data.id);
    }
    if (inputRef.current) inputRef.current.value = '';
    await carregar(); setMarcados(m => [...m, ...novos]); setOcupado('');
  }
  function colar(e) {
    const arquivos = Array.from(e.clipboardData?.files || []);
    if (arquivos.length) { e.preventDefault(); anexar(arquivos); }
  }
  async function enviar() {
    const itens = lista.filter(a => marcados.includes(a.id)).reverse();
    if (!itens.length) return;
    if (!window.confirm(`Enviar ${itens.length} arquivo(s) para ${cliente?.nome} pelo WhatsApp da Das G?`)) return;
    setOcupado('enviar'); setErro(''); setAviso('');
    let ok = 0;
    for (const [i, a] of itens.entries()) {
      const { data, error } = await supabase.storage.from('os-arquivos').createSignedUrl(a.caminho, 3600);
      if (error) { setErro(error.message); break; }
      const r = await enviarMidiaWhatsApp({ telefone: cliente?.telefone, nome: cliente?.nome, url: data.signedUrl, nomeArquivo: a.nome, legenda: i === 0 ? legenda.trim() : '' });
      if (!r.ok) { setErro(r.erro); break; }
      ok += 1; setMarcados(m => m.filter(x => x !== a.id));
    }
    setOcupado('');
    if (ok) { setLegenda(''); setAviso(`${ok} arquivo(s) enviado(s) para ${cliente?.nome}.`); }
  }

  return (
    <Card style={{ marginBottom: 16 }}>
      <div onPaste={colar} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); anexar(Array.from(e.dataTransfer.files || [])); }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
          <h3 style={{ fontWeight: 700 }}>Enviar imagens e arquivos à cliente</h3>
          <BtnSecondary small disabled={!!ocupado} onClick={() => inputRef.current?.click()}>{ocupado === 'anexar' ? 'Anexando...' : '+ Anexar'}</BtnSecondary>
          <input ref={inputRef} type="file" multiple accept="image/*,video/*,application/pdf" style={{ display: 'none' }} onChange={e => anexar(Array.from(e.target.files || []))} />
        </div>
        {aviso && <Aviso tipo="ok">{aviso}</Aviso>}{erro && <Aviso tipo="erro">{erro}</Aviso>}
        <input value={legenda} onChange={e => setLegenda(e.target.value)} onPaste={colar} placeholder="Mensagem junto da primeira imagem (opcional). Aqui você também pode colar uma imagem (Ctrl+V)." style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, marginBottom: 10 }} />
        {!lista.length && <div style={{ border: '1px dashed #d1d5db', borderRadius: 8, padding: 18, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>Arraste imagens para cá ou clique em Anexar.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
          {lista.map(a => {
            const sel = marcados.includes(a.id);
            return (
              <button type="button" key={a.id} aria-pressed={sel} onClick={() => setMarcados(m => sel ? m.filter(x => x !== a.id) : [...m, a.id])} style={{ border: sel ? '3px solid #c4a45a' : '1px solid #e5e7eb', borderRadius: 8, padding: 0, background: '#f9fafb', cursor: 'pointer', overflow: 'hidden', position: 'relative' }}>
                <div style={{ height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {ehImagem(a.nome) && urls[a.caminho] ? <img src={urls[a.caminho]} alt={a.legenda || a.nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 11, color: '#6b7280', padding: 4, wordBreak: 'break-all' }}>{a.nome}</span>}
                </div>
                <div style={{ fontSize: 10, color: '#6b7280', padding: '2px 4px' }}>{CATEGORIAS_ARQUIVO[a.categoria] || a.categoria}</div>
                {sel && <span style={{ position: 'absolute', top: 4, right: 6, background: '#c4a45a', color: '#fff', borderRadius: 10, padding: '0 6px', fontSize: 12 }}>✓</span>}
              </button>
            );
          })}
        </div>
        <div style={{ marginTop: 10 }}>
          <BtnPrimary small disabled={!!ocupado || !marcados.length || !cliente?.telefone} onClick={enviar}>{ocupado === 'enviar' ? 'Enviando...' : `Enviar ${marcados.length || ''} pelo WhatsApp`}</BtnPrimary>
        </div>
      </div>
    </Card>
  );
}
