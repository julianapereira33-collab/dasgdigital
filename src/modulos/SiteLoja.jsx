import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Aviso, BtnDanger, BtnPrimary, BtnSecondary, Campo, Card, TabBar } from './ui.jsx';

// Tela "Site e Loja": a MPH administra o dasgcouture.com.br sem programador.
// Banners da abertura, fotos das páginas, peças online na vitrine e ajustes gerais.
// O site lê tudo pela função site_config_publica() e atualiza em até 5 minutos.
const SITE = 'https://www.dasgcouture.com.br';
const BUCKET = 'site-midia';

async function subirFoto(arquivo, prefixo) {
  const ext = (arquivo.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const caminho = `site/${prefixo}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type || undefined, upsert: false });
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
}

function EscolherFoto({ rotulo = 'Trocar foto', onEscolher, ocupado }) {
  return (
    <label style={{ display: 'inline-block', background: '#111', color: '#c4a45a', borderRadius: 6, padding: '6px 14px', fontSize: 13, fontWeight: 600, cursor: ocupado ? 'wait' : 'pointer' }}>
      {ocupado ? 'Enviando...' : rotulo}
      <input type="file" accept="image/*" style={{ display: 'none' }} disabled={ocupado}
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onEscolher(f); }} />
    </label>
  );
}

function Miniatura({ url, largura = 240, proporcao = '2 / 1' }) {
  return url
    ? <img src={url} alt="" style={{ width: largura, aspectRatio: proporcao, objectFit: 'cover', borderRadius: 6, border: '1px solid #e5e7eb', background: '#111' }} />
    : <div style={{ width: largura, aspectRatio: proporcao, borderRadius: 6, border: '1px dashed #d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: '#9ca3af', textAlign: 'center', padding: 8, boxSizing: 'border-box' }}>Sem foto: o site mostra a ilustração dourada</div>;
}

function Banners({ aviso }) {
  const [lista, setLista] = useState(null);
  const [enviando, setEnviando] = useState(null);
  const carregar = async () => {
    const { data, error } = await supabase.from('site_banners').select('*').order('ordem');
    if (error) aviso('erro', error.message); else setLista(data || []);
  };
  useEffect(() => { carregar(); }, []);
  const mudar = (id, campos) => setLista(l => l.map(b => b.id === id ? { ...b, ...campos, _sujo: true } : b));
  const salvar = async (b) => {
    const { id, _sujo, ...campos } = b;
    const { error } = await supabase.from('site_banners').update({ ...campos, atualizado_em: new Date().toISOString() }).eq('id', id);
    if (error) return aviso('erro', error.message);
    setLista(l => l.map(x => x.id === id ? { ...x, _sujo: false } : x));
    aviso('ok', 'Banner salvo. No site em até 5 minutos.');
  };
  const trocarFoto = async (b, arquivo) => {
    setEnviando(b.id);
    try {
      const url = await subirFoto(arquivo, b.chave_imagem || 'banner');
      const { error } = await supabase.from('site_banners').update({ foto_url: url, atualizado_em: new Date().toISOString() }).eq('id', b.id);
      if (error) throw error;
      setLista(l => l.map(x => x.id === b.id ? { ...x, foto_url: url } : x));
      aviso('ok', 'Foto do banner trocada. No site em até 5 minutos.');
    } catch (e) { aviso('erro', 'Não consegui enviar a foto: ' + e.message); }
    setEnviando(null);
  };
  const mover = async (i, d) => {
    const j = i + d; if (j < 0 || j >= lista.length) return;
    const nova = [...lista]; [nova[i], nova[j]] = [nova[j], nova[i]];
    setLista(nova);
    await Promise.all(nova.map((b, k) => supabase.from('site_banners').update({ ordem: k + 1 }).eq('id', b.id)));
  };
  const novo = async () => {
    const { data, error } = await supabase.from('site_banners').insert({ ordem: (lista?.length || 0) + 1, chave_imagem: `banner-${Date.now()}`, rotulo: 'Novo banner', pergunta: 'Título do banner', cta: 'Saiba mais', href: '/', ativo: false }).select().single();
    if (error) return aviso('erro', error.message);
    setLista(l => [...l, data]);
  };
  const apagar = async (b) => {
    if (!window.confirm(`Apagar o banner "${b.pergunta || b.rotulo}"?`)) return;
    const { error } = await supabase.from('site_banners').delete().eq('id', b.id);
    if (error) return aviso('erro', error.message);
    setLista(l => l.filter(x => x.id !== b.id));
  };
  if (!lista) return <p style={{ color: '#6b7280' }}>Carregando...</p>;
  return (
    <div>
      <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>Os banners passam na abertura do site, na ordem abaixo. Foto ideal: horizontal, 1920 x 960 px, sem texto escrito na imagem.</p>
      {lista.map((b, i) => (
        <Card key={b.id} style={{ marginBottom: 14, opacity: b.ativo ? 1 : 0.6 }}>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <div>
              <Miniatura url={b.foto_url} />
              <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <EscolherFoto onEscolher={f => trocarFoto(b, f)} ocupado={enviando === b.id} />
                {b.foto_url && <BtnSecondary small onClick={() => { mudar(b.id, { foto_url: '' }); }}>Tirar foto</BtnSecondary>}
              </div>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 10, fontSize: 13 }}>
                <input type="checkbox" checked={!!b.ativo} onChange={e => mudar(b.id, { ativo: e.target.checked })} /> Aparece no site
              </label>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <BtnSecondary small onClick={() => mover(i, -1)} disabled={i === 0}>Subir</BtnSecondary>
                <BtnSecondary small onClick={() => mover(i, 1)} disabled={i === lista.length - 1}>Descer</BtnSecondary>
              </div>
            </div>
            <div style={{ flex: '1 1 320px' }}>
              <Campo label="Chamada pequena (acima do título)" value={b.rotulo} onChange={v => mudar(b.id, { rotulo: v })} />
              <Campo label="Título" value={b.pergunta} onChange={v => mudar(b.id, { pergunta: v })} />
              <Campo label="Texto" value={b.texto} onChange={v => mudar(b.id, { texto: v })} type="textarea" rows={2} />
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 160 }}><Campo label="Texto do botão" value={b.cta} onChange={v => mudar(b.id, { cta: v })} /></div>
                <div style={{ flex: 1, minWidth: 160 }}><Campo label="Link do botão" value={b.href} onChange={v => mudar(b.id, { href: v })} ajuda="Ex.: /vitrine, /escola, /servicos/feito-para-mim" /></div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <BtnPrimary small onClick={() => salvar(b)} disabled={!b._sujo}>{b._sujo ? 'Salvar banner' : 'Salvo'}</BtnPrimary>
                <BtnDanger small onClick={() => apagar(b)}>Apagar</BtnDanger>
              </div>
            </div>
          </div>
        </Card>
      ))}
      <BtnSecondary onClick={novo}>+ Novo banner</BtnSecondary>
    </div>
  );
}

function Fotos({ aviso }) {
  const [lista, setLista] = useState(null);
  const [enviando, setEnviando] = useState(null);
  useEffect(() => {
    supabase.from('site_imagens').select('*').order('ordem').then(({ data, error }) => error ? aviso('erro', error.message) : setLista(data || []));
  }, []);
  const gravar = async (chave, campos, msg) => {
    const { error } = await supabase.from('site_imagens').update({ ...campos, atualizado_em: new Date().toISOString() }).eq('chave', chave);
    if (error) return aviso('erro', error.message);
    setLista(l => l.map(x => x.chave === chave ? { ...x, ...campos } : x));
    if (msg) aviso('ok', msg);
  };
  const trocar = async (img, arquivo) => {
    setEnviando(img.chave);
    try { await gravar(img.chave, { foto_url: await subirFoto(arquivo, img.chave) }, 'Foto trocada. No site em até 5 minutos.'); }
    catch (e) { aviso('erro', 'Não consegui enviar a foto: ' + e.message); }
    setEnviando(null);
  };
  if (!lista) return <p style={{ color: '#6b7280' }}>Carregando...</p>;
  return (
    <div>
      <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>Fotos das páginas de serviço, do manifesto e do DAS G Têxtil. Foto ideal: vertical (4 x 5). Fotos de clientes só com autorização de imagem por escrito.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14 }}>
        {lista.map(img => (
          <Card key={img.chave} style={{ padding: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>{img.rotulo}</div>
            <Miniatura url={img.foto_url} largura="100%" proporcao="4 / 5" />
            <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
              <EscolherFoto onEscolher={f => trocar(img, f)} ocupado={enviando === img.chave} />
              {img.foto_url && <BtnSecondary small onClick={() => gravar(img.chave, { foto_url: '' }, 'Foto retirada.')}>Tirar</BtnSecondary>}
            </div>
            <div style={{ marginTop: 10 }}>
              <Campo label="Descrição da foto (para Google e acessibilidade)" value={img.alt} onChange={v => setLista(l => l.map(x => x.chave === img.chave ? { ...x, alt: v } : x))} />
              <BtnSecondary small onClick={() => gravar(img.chave, { alt: img.alt }, 'Descrição salva.')}>Salvar descrição</BtnSecondary>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

function PecasOnline({ aviso }) {
  const [lista, setLista] = useState(null);
  const [fotos, setFotos] = useState({});
  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('produtos').select('id,codigo,nome,preco_venda,situacao,online_site,mosaico_url,modalidade,categoria_produto').eq('situacao', 'Ativo').order('nome');
      if (error) return aviso('erro', error.message);
      const pecas = (data || []).filter(p => !(String(p.categoria_produto || '').startsWith('Tecidos') || p.modalidade === 'venda_metro'));
      setLista(pecas);
      const { data: fs } = await supabase.from('produto_fotos').select('produto_id').in('produto_id', pecas.map(p => p.id)).or('selecionada.eq.true,aprovada.eq.true');
      const m = {}; (fs || []).forEach(f => { m[f.produto_id] = true; }); setFotos(m);
    })();
  }, []);
  const alternar = async (p, v) => {
    setLista(l => l.map(x => x.id === p.id ? { ...x, online_site: v } : x));
    const { error } = await supabase.from('produtos').update({ online_site: v }).eq('id', p.id);
    if (error) { setLista(l => l.map(x => x.id === p.id ? { ...x, online_site: !v } : x)); aviso('erro', error.message); }
  };
  if (!lista) return <p style={{ color: '#6b7280' }}>Carregando...</p>;
  return (
    <div>
      <p style={{ color: '#6b7280', fontSize: 13, marginTop: 0 }}>Escolha quais peças aparecem na vitrine do site. Para aparecer, a peça precisa de preço e de uma foto escolhida no Cadastro de Produto. Tecidos ficam no Cadastro de Tecidos.</p>
      {lista.map(p => {
        const falta = !(Number(p.preco_venda) > 0) ? 'sem preço' : !fotos[p.id] ? 'sem foto escolhida' : null;
        return (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid #f3f4f6', flexWrap: 'wrap' }}>
            {p.mosaico_url ? <img src={p.mosaico_url} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6 }} /> : <div style={{ width: 44, height: 44, borderRadius: 6, background: '#f3f4f6' }} />}
            <div style={{ flex: '1 1 200px' }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{p.nome || p.codigo}</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{p.codigo} · {Number(p.preco_venda) > 0 ? Number(p.preco_venda).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'sem preço'}</div>
              {p.online_site && falta && <div style={{ fontSize: 11, color: '#b45309' }}>Marcada como online, mas {falta}: ainda não aparece.</div>}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[[true, 'Online'], [false, 'Fora do site']].map(([v, r]) => (
                <button key={r} type="button" onClick={() => !!p.online_site !== v && alternar(p, v)}
                  style={{ padding: '6px 12px', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: !!p.online_site === v ? '2px solid #111' : '1px solid #d1d5db', background: !!p.online_site === v ? (v ? '#111' : '#f3f4f6') : '#fff', color: !!p.online_site === v && v ? '#c4a45a' : '#111' }}>{r}</button>
              ))}
            </div>
          </div>
        );
      })}
      {lista.length === 0 && <p style={{ color: '#9ca3af' }}>Nenhuma peça ativa no cadastro.</p>}
    </div>
  );
}

function Ajustes({ aviso }) {
  const [lista, setLista] = useState(null);
  useEffect(() => {
    supabase.from('site_ajustes').select('*').order('chave').then(({ data, error }) => error ? aviso('erro', error.message) : setLista(data || []));
  }, []);
  const salvar = async (a) => {
    const { error } = await supabase.from('site_ajustes').update({ valor: a.valor, atualizado_em: new Date().toISOString() }).eq('chave', a.chave);
    if (error) aviso('erro', error.message); else aviso('ok', 'Ajuste salvo. No site em até 5 minutos.');
  };
  if (!lista) return <p style={{ color: '#6b7280' }}>Carregando...</p>;
  return (
    <div style={{ maxWidth: 560 }}>
      {lista.map(a => (
        <div key={a.chave} style={{ marginBottom: 10 }}>
          <Campo label={a.rotulo} value={a.valor} ajuda={a.ajuda} onChange={v => setLista(l => l.map(x => x.chave === a.chave ? { ...x, valor: v } : x))} />
          <BtnSecondary small onClick={() => salvar(a)}>Salvar</BtnSecondary>
        </div>
      ))}
    </div>
  );
}

export default function SiteLoja() {
  const [aba, setAba] = useState('banners');
  const [msg, setMsg] = useState(null);
  const aviso = (tipo, texto) => { setMsg({ tipo, texto }); if (tipo === 'ok') setTimeout(() => setMsg(m => (m && m.texto === texto ? null : m)), 4000); };
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>Site e Loja</h1>
          <p style={{ color: '#6b7280', marginTop: 0 }}>Troque banners, fotos, peças da vitrine e ajustes do dasgcouture.com.br. As mudanças aparecem no site em até 5 minutos.</p>
        </div>
        <a href={SITE} target="_blank" rel="noreferrer" style={{ color: '#c4a45a', fontWeight: 600, fontSize: 14 }}>Abrir o site ↗</a>
      </div>
      {msg && <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>}
      <TabBar active={aba} onChange={setAba} tabs={[{ id: 'banners', label: 'Banners' }, { id: 'fotos', label: 'Fotos das páginas' }, { id: 'pecas', label: 'Peças online' }, { id: 'ajustes', label: 'Ajustes' }]} />
      {aba === 'banners' && <Banners aviso={aviso} />}
      {aba === 'fotos' && <Fotos aviso={aviso} />}
      {aba === 'pecas' && <PecasOnline aviso={aviso} />}
      {aba === 'ajustes' && <Ajustes aviso={aviso} />}
    </div>
  );
}
