import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnPrimary, BtnSecondary, Aviso, Campo, erroDeSchema } from './ui.jsx';

// Links para enviar nas conversas: quizzes, infoprodutos, checkouts, serviços e páginas de venda.
// Os do catálogo vêm sozinhos (cadastro único no CRM); os demais a Ju cadastra aqui.
const SITE = 'https://dasgcouture.com.br';
const PAGINAS_SITE = [
  { titulo: 'Site DAS G Couture', url: SITE },
  { titulo: 'Serviços (todos)', url: `${SITE}/servicos` },
  { titulo: 'Ateliê', url: `${SITE}/atelie` },
  { titulo: 'Escola DAS G', url: `${SITE}/escola` },
  { titulo: 'Workshop O Universo dos Tecidos (página de venda, R$ 250)', url: `https://www.dasgcouture.com.br/escola/workshop-tecidos` },
  { titulo: 'Loja', url: `${SITE}/loja` },
];
const GRUPOS = ['Quizzes', 'Infoprodutos', 'Checkouts', 'Serviços', 'Páginas de venda', 'Escola', 'Outros'];

export default function LinksVenda() {
  const [catalogo, setCatalogo] = useState([]);
  const [proprios, setProprios] = useState([]);
  const [erro, setErro] = useState('');
  const [copiado, setCopiado] = useState('');
  const [busca, setBusca] = useState('');
  const [inativos, setInativos] = useState(false);
  const [form, setForm] = useState(null);

  const carregar = useCallback(async () => {
    const [c, l] = await Promise.all([
      supabase.from('catalogo_mestre').select('codigo,nome,tipo_catalogo,preco,checkout_url,url_funil,ativo').order('nome'),
      supabase.from('links_venda').select('*').order('grupo').order('ordem'),
    ]);
    if (c.error) setErro(c.error.message);
    if (l.error) setErro(erroDeSchema(l.error) ? 'Falta aplicar a atualização do banco dos links.' : l.error.message);
    setCatalogo(c.data || []); setProprios(l.data || []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const todos = useMemo(() => {
    const out = [];
    catalogo.forEach(c => {
      const ativo = c.ativo;
      if (c.url_funil) out.push({ chave: 'q' + c.codigo, grupo: c.tipo_catalogo === 'infoproduto' ? 'Quizzes' : 'Páginas de venda', titulo: `${c.nome} (página/quiz)`, url: c.url_funil, ativo, origem: c.codigo });
      if (c.checkout_url) out.push({ chave: 'k' + c.codigo, grupo: 'Checkouts', titulo: `${c.nome} (checkout)`, url: c.checkout_url, ativo, origem: c.codigo });
    });
    PAGINAS_SITE.forEach((p, i) => out.push({ chave: 's' + i, grupo: 'Páginas de venda', ...p, ativo: true, origem: 'site' }));
    proprios.forEach(p => out.push({ chave: 'p' + p.id, id: p.id, grupo: p.grupo, titulo: p.titulo, url: p.url, mensagem: p.mensagem, ativo: p.ativo, origem: 'cadastrado' }));
    const q = busca.trim().toLowerCase();
    return out.filter(x => (inativos || x.ativo) && (!q || `${x.titulo} ${x.url} ${x.grupo}`.toLowerCase().includes(q)));
  }, [catalogo, proprios, busca, inativos]);

  const copiar = async (x) => {
    const texto = x.mensagem ? `${x.mensagem}\n${x.url}` : x.url;
    try { await navigator.clipboard.writeText(texto); setCopiado(x.chave); setTimeout(() => setCopiado(''), 1800); }
    catch { window.prompt('Copie o link:', texto); }
  };
  const salvar = async () => {
    if (!form.titulo?.trim() || !/^https?:\/\//.test(form.url || '')) { setErro('Preencha o título e um link começando com https://'); return; }
    const linha = { grupo: form.grupo || 'Outros', titulo: form.titulo.trim(), url: form.url.trim(), mensagem: form.mensagem || null, ativo: form.ativo !== false };
    const { error } = form.id ? await supabase.from('links_venda').update(linha).eq('id', form.id) : await supabase.from('links_venda').insert(linha);
    if (error) { setErro(error.message); return; }
    setForm(null); setErro(''); carregar();
  };
  const excluir = async (id) => { if (!window.confirm('Excluir este link?')) return; const { error } = await supabase.from('links_venda').delete().eq('id', id); if (error) setErro(error.message); else carregar(); };
  const grupos = GRUPOS.filter(g => todos.some(x => x.grupo === g)).concat([...new Set(todos.map(x => x.grupo))].filter(g => !GRUPOS.includes(g)));

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Links para enviar</h1>
          <p style={{ color: '#6b7280', margin: '4px 0 0' }}>Clique em Copiar e cole na conversa. Os links do catálogo atualizam sozinhos.</p>
        </div>
        <BtnPrimary onClick={() => setForm({ grupo: 'Outros', titulo: '', url: '', mensagem: '' })}>Cadastrar link</BtnPrimary>
      </div>
      {erro && <div style={{ marginTop: 12 }}><Aviso tipo="erro">{erro}</Aviso></div>}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', margin: '14px 0', flexWrap: 'wrap' }}>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar link" style={{ flex: '1 1 240px', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
        <label style={{ fontSize: 13, color: '#6b7280' }}><input type="checkbox" checked={inativos} onChange={e => setInativos(e.target.checked)} /> mostrar produtos inativos</label>
      </div>
      {form && <Card style={{ marginBottom: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
          <Campo label="Grupo" value={form.grupo} onChange={v => setForm(f => ({ ...f, grupo: v }))} options={GRUPOS.map(g => ({ value: g, label: g }))} />
          <Campo label="Título" value={form.titulo} onChange={v => setForm(f => ({ ...f, titulo: v }))} />
        </div>
        <Campo label="Link" value={form.url} onChange={v => setForm(f => ({ ...f, url: v }))} placeholder="https://" />
        <Campo label="Texto que vai junto (opcional)" type="textarea" rows={2} value={form.mensagem} onChange={v => setForm(f => ({ ...f, mensagem: v }))} />
        <div style={{ display: 'flex', gap: 8 }}><BtnPrimary small onClick={salvar}>Salvar</BtnPrimary><BtnSecondary small onClick={() => setForm(null)}>Cancelar</BtnSecondary></div>
      </Card>}
      {grupos.map(g => (
        <Card key={g} style={{ marginBottom: 14, padding: 16 }}>
          <h3 style={{ fontWeight: 700, margin: '0 0 6px' }}>{g}</h3>
          {todos.filter(x => x.grupo === g).map(x => (
            <div key={x.chave} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid #f3f4f6', flexWrap: 'wrap' }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600, color: x.ativo ? '#111' : '#9ca3af' }}>{x.titulo}{!x.ativo && ' (inativo)'}</div>
                <a href={x.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: '#6b7280', wordBreak: 'break-all' }}>{x.url}</a>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <BtnSecondary small onClick={() => copiar(x)}>{copiado === x.chave ? 'Copiado' : 'Copiar'}</BtnSecondary>
                {x.id && <BtnSecondary small onClick={() => setForm({ ...x })}>Editar</BtnSecondary>}
                {x.id && <BtnSecondary small onClick={() => excluir(x.id)}>Excluir</BtnSecondary>}
              </div>
            </div>))}
        </Card>))}
    </div>
  );
}
