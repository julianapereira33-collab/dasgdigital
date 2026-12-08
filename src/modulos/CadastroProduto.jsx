import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import CategoriasVitrine, { VITRINES } from './CategoriasVitrine.jsx';
import CadastroTecidos from './CadastroTecidos.jsx';

// ── Helpers locais (duplicados de DasGCRMv4.jsx deliberadamente — módulo novo em
// arquivo próprio, não puxa do monólito pra não criar acoplamento cruzado) ──
const fmt = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0);
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('pt-BR') : '—';

const GRADE_TAMANHOS = ['34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'];

const STATUS_PRODUTO = [
  { id: 'em_aprovacao', label: 'Aguardando aprovação', cor: '#f59e0b' },
  { id: 'aprovado', label: 'Aprovado', cor: '#22c55e' },
];

function StatusProdutoBadge({ status }) {
  const s = STATUS_PRODUTO.find(s => s.id === status) || STATUS_PRODUTO[0];
  return (
    <span style={{ background: s.cor + '22', color: s.cor, border: `1px solid ${s.cor}55`, borderRadius: 20, padding: '2px 8px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {s.label}
    </span>
  );
}

function Campo({ label, value, onChange, type = 'text', options, readonly }) {
  const style = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, background: readonly ? '#f9fafb' : '#fff' };
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</label>
      {readonly ? (
        <div style={{ ...style, color: '#374151' }}>{value || '—'}</div>
      ) : options ? (
        <select value={value} onChange={e => onChange(e.target.value)} style={style}>
          <option value="">Selecionar...</option>
          {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : type === 'textarea' ? (
        <textarea value={value} onChange={e => onChange(e.target.value)} rows={3} style={style} />
      ) : (
        <input type={type} value={value ?? ''} onChange={e => onChange(e.target.value)} style={style} />
      )}
    </div>
  );
}

function Drawer({ open, onClose, title, children, width = 560 }) {
  return (
    <>
      {open && <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex: 100 }} />}
      <div style={{
        position: 'fixed', top: 0, right: 0, height: '100vh', width,
        background: '#fff', zIndex: 101, boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
        transform: open ? 'translateX(0)' : 'translateX(100%)',
        transition: 'transform 0.3s ease', display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111' }}>
          <span style={{ color: '#fff', fontWeight: 700, fontSize: 16 }}>{title}</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#c4a45a', fontSize: 22, lineHeight: 1, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>{children}</div>
      </div>
    </>
  );
}

function BtnPrimary({ children, onClick, small, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      background: disabled ? '#d1d5db' : '#c4a45a', color: '#fff', border: 'none',
      borderRadius: 6, padding: small ? '6px 14px' : '10px 20px',
      fontSize: small ? 13 : 14, fontWeight: 600,
      cursor: disabled ? 'not-allowed' : 'pointer',
    }}>{children}</button>
  );
}

function BtnSecondary({ children, onClick, small, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      background: '#fff', color: disabled ? '#9ca3af' : '#374151', border: '1px solid #d1d5db',
      borderRadius: 6, padding: small ? '6px 14px' : '10px 20px',
      fontSize: small ? 13 : 14, fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer',
    }}>{children}</button>
  );
}

// ── MÓDULO: CADASTRO DE PRODUTO (Vitrine IA) ─────────────────
// Campos para nota fiscal, frete, marketplaces e site (auditoria 08/12/2026).
const CAMPOS_EXTRA = [
  ['unidade', 'Unidade (UN, MT, PC)', 'text', 'fiscal'],
  ['origem', 'Origem fiscal (0 nacional, 1 ou 2 importado)', 'text', 'fiscal'],
  ['gtin_tributavel', 'GTIN da embalagem / tributável (ou SEM GTIN)', 'text', 'fiscal'],
  ['tipo_item_sped', 'Tipo do item SPED (00 revenda, 04 produto acabado)', 'text', 'fiscal'],
  ['cst_csosn', 'CST / CSOSN padrão', 'text', 'fiscal'],
  ['peso_liquido', 'Peso líquido (kg)', 'number', 'frete'],
  ['peso_bruto', 'Peso bruto (kg)', 'number', 'frete'],
  ['emb_altura_cm', 'Embalagem: altura (cm)', 'number', 'frete'],
  ['emb_largura_cm', 'Embalagem: largura (cm)', 'number', 'frete'],
  ['emb_comprimento_cm', 'Embalagem: comprimento (cm)', 'number', 'frete'],
  ['volumes', 'Volumes (caixas)', 'number', 'frete'],
  ['cuidados', 'Instruções de cuidado (etiqueta)', 'text', 'etiqueta'],
  ['pais_origem', 'País de origem', 'text', 'etiqueta'],
  ['fabricante_nome', 'Fabricante / importador', 'text', 'etiqueta'],
  ['fabricante_cnpj', 'CNPJ do fabricante / importador', 'text', 'etiqueta'],
  ['genero', 'Gênero (feminino, unissex)', 'text', 'anuncio'],
  ['condicao', 'Condição (novo)', 'text', 'anuncio'],
  ['garantia', 'Garantia', 'text', 'anuncio'],
  ['slug', 'Endereço no site (slug)', 'text', 'anuncio'],
  ['titulo_seo', 'Título para busca (SEO)', 'text', 'anuncio'],
  ['estoque_minimo', 'Estoque mínimo', 'number', 'estoque'],
  ['estoque_maximo', 'Estoque máximo', 'number', 'estoque'],
  ['localizacao_estoque', 'Localização no estoque', 'text', 'estoque'],
  ['fornecedor', 'Fornecedor', 'text', 'estoque'],
  ['codigo_fornecedor', 'Código no fornecedor', 'text', 'estoque'],
  ['caucao', 'Caução do aluguel (R$)', 'number', 'aluguel'],
  ['prazo_devolucao_dias', 'Prazo de devolução do aluguel (dias)', 'number', 'aluguel'],
];
const GRUPOS_EXTRA = { fiscal: 'Nota fiscal', frete: 'Peso e frete', etiqueta: 'Etiqueta (Inmetro)', anuncio: 'Site e marketplaces', estoque: 'Estoque e compras', aluguel: 'Aluguel' };
const ATRIBUTOS = ['modelo', 'comprimento', 'estilo', 'ocasiao', 'estampa', 'decote', 'manga'];
const vazio = (v) => v === null || v === undefined || String(v).trim() === '';

// O que falta no cadastro, conforme o tipo da peça (tecido a metro, pronta entrega, sob demanda, aluguel).
export function faltasProduto(p, { vitrine, variantes = [], temFoto } = {}) {
  const tecido = /^TEC-/i.test(p.codigo || '') || /^Tecidos/i.test(p.categoria_produto || '') || vitrine === 'tecido_metro';
  const aluguel = p.modalidade === 'locacao' || p.modalidade === 'ambos';
  const f = [];
  const req = (cond, rot) => { if (cond) f.push(rot); };
  req(vazio(p.ncm), 'NCM'); req(!p.ncm_confirmado, 'NCM confirmado'); req(vazio(p.origem), 'origem fiscal'); req(vazio(p.unidade), 'unidade');
  req(vazio(p.gtin), 'GTIN/EAN (ou SEM GTIN)'); req(vazio(p.marca), 'marca'); req(vazio(p.categoria_produto), 'categoria Bling');
  req(!(Number(p.preco_custo) > 0), 'preço de custo'); req(!(Number(p.preco_venda) > 0) && !aluguel, 'preço de venda');
  req(vazio(p.peso_liquido) || vazio(p.peso_bruto), 'peso líquido e bruto');
  req(!/[0-9]+ ?%/.test(p.composicao || ''), 'composição com % das fibras'); req(vazio(p.cuidados), 'cuidados');
  req(vazio(p.pais_origem), 'país de origem'); req(vazio(p.fabricante_cnpj), 'CNPJ do fabricante');
  req(vazio(p.descricao_curta), 'descrição curta'); req(!temFoto, 'foto');
  if (tecido) { req(vazio(p.largura_cm), 'largura do tecido'); req(vazio(p.gramatura_gm2), 'gramatura'); }
  else {
    req(vazio(p.emb_altura_cm) || vazio(p.emb_largura_cm) || vazio(p.emb_comprimento_cm), 'medidas da embalagem');
    req(!variantes.length, 'variações de tamanho/cor'); req(vazio(p.genero), 'gênero'); req(!p.categoria_id, 'categoria de vitrine');
  }
  if (aluguel) { req(!(Number(p.preco_locacao) > 0), 'preço do aluguel'); req(vazio(p.caucao), 'caução'); }
  return f;
}

export default function CadastroProduto({
  produtos, produtoFotos, produtoVariantes,
  onAprovar, onRefazerFotos, onSalvarProduto,
  onSalvarVariante, onRemoverVariante, onEscolherMosaico,
}) {
  const [selecionado, setSelecionado] = useState(null);
  const [form, setForm] = useState(null);
  const [obsRefazer, setObsRefazer] = useState('');
  const [enviandoRefazer, setEnviandoRefazer] = useState(false);
  const [novaVariante, setNovaVariante] = useState({ tamanho: '', cor: '', quantidade_estoque: 0 });
  const [produtosSelecionados, setProdutosSelecionados] = useState(() => new Set());
  const [fotosSelecionadas, setFotosSelecionadas] = useState(() => new Set());
  const [baixandoFotos, setBaixandoFotos] = useState(false);
  // Categorias como no Bling: Tecidos é uma categoria de Produto, não um cadastro à parte.
  const [categoria, setCategoria] = useState('todas');
  const [verCategorias, setVerCategorias] = useState(false);
  const [catsVitrine, setCatsVitrine] = useState([]);
  useEffect(() => { supabase.from('produto_categorias').select('*').order('ordem').then(({ data }) => setCatsVitrine(data || [])); }, [verCategorias]);
  const catVitrine = (id) => catsVitrine.find(c => c.id === id);
  const catDe = (p) => (/^TEC-/i.test(p.codigo || '') ? 'Tecidos' : ((p.categoria_produto || '').split('>>')[0].trim() || 'Sem categoria'));
  const categorias = useMemo(() => {
    const m = new Map([['Tecidos', 0]]);
    (produtos || []).forEach(p => { const c = catDe(p); m.set(c, (m.get(c) || 0) + 1); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [produtos]); // eslint-disable-line react-hooks/exhaustive-deps
  const produtosCat = categoria === 'todas' ? (produtos || []) : (produtos || []).filter(p => catDe(p) === categoria);

  const abrirProduto = (p) => {
    setSelecionado(p);
    setForm({ ...p });
    setObsRefazer('');
    setFotosSelecionadas(new Set());
  };

  const fotosDoProduto = (produtoId) =>
    (produtoFotos || []).filter(f => f.produto_id === produtoId).sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

  const mosaicosDoProduto = (produtoId) =>
    (produtoFotos || []).filter(f => f.produto_id === produtoId && f.is_mosaico_bruto);

  const escolherMosaico = (foto) => {
    if (foto.selecionada) return;
    setForm(prev => ({ ...prev, mosaico_url: urlDaFoto(foto.storage_path) }));
    onEscolherMosaico(selecionado.id, foto.id, foto.storage_path);
  };

  const variantesDoProduto = (produtoId) =>
    (produtoVariantes || []).filter(v => v.produto_id === produtoId);

  const salvarCampos = async () => {
    const { id, tecido, composicao, cor, tamanhos, detalhes, preco_custo, preco_venda, ncm,
      ncm_confirmado, marca, cest, gtin, categoria_produto, descricao_curta, descricao_completa, modalidade, preco_locacao } = form;
    const numOuNull = (v) => (v === '' || v === null || v === undefined) ? null : Number(v);
    await onSalvarProduto(id, {
      tecido, composicao, cor, tamanhos, detalhes,
      preco_custo: numOuNull(preco_custo), preco_venda: numOuNull(preco_venda), ncm,
      ncm_confirmado, marca, cest, gtin, categoria_produto, descricao_curta, descricao_completa,
      modalidade: modalidade || 'venda', preco_locacao: numOuNull(preco_locacao),
      ...Object.fromEntries(CAMPOS_EXTRA.map(([k, , t]) => [k, t === 'number' ? numOuNull(form[k]) : (form[k] === '' ? null : form[k] ?? null)])),
      atributos: form.atributos || {},
    });
  };

  const refazer = async () => {
    setEnviandoRefazer(true);
    await onRefazerFotos(selecionado.codigo, selecionado.phone, obsRefazer);
    setEnviandoRefazer(false);
    setObsRefazer('');
  };

  const toggleProdutoSelecionado = (id, e) => {
    e.stopPropagation();
    setProdutosSelecionados(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const exportarProdutosCSV = () => {
    const colunas = ['codigo', 'nome', 'descricao_curta', 'descricao_completa', 'ncm', 'cest', 'gtin',
      'unidade', 'situacao', 'marca', 'categoria_produto', 'preco_custo', 'preco_venda',
      'peso_liquido', 'peso_bruto', 'tecido', 'composicao', 'cor', 'tamanhos'];
    const linhas = (produtos || [])
      .filter(p => produtosSelecionados.has(p.id))
      .map(p => colunas.map(c => csvEscape(p[c])).join(';'));
    const csv = '﻿' + colunas.join(';') + '\n' + linhas.join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `produtos-bling-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const toggleFotoSelecionada = (id) => {
    setFotosSelecionadas(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const urlDaFoto = (storagePath) => `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/dasg-fotos/${storagePath}`;

  const baixarFotosSelecionadas = async () => {
    const fotos = fotosDoProduto(form.id).filter(f => fotosSelecionadas.has(f.id));
    if (!fotos.length) return;
    setBaixandoFotos(true);
    for (const f of fotos) {
      try {
        const resp = await fetch(urlDaFoto(f.storage_path));
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = f.storage_path.split('/').pop();
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      } catch (e) { /* segue pra próxima */ }
    }
    setBaixandoFotos(false);
  };

  const copiarLinksSelecionados = async () => {
    const fotos = fotosDoProduto(form.id).filter(f => fotosSelecionadas.has(f.id));
    const links = fotos.map(f => urlDaFoto(f.storage_path)).join('\n');
    try {
      await navigator.clipboard.writeText(links);
      alert(`${fotos.length} link(s) copiado(s)!`);
    } catch (e) {
      alert('Não consegui copiar automaticamente. Links:\n\n' + links);
    }
  };

  const adicionarVariante = async () => {
    if (!novaVariante.tamanho && !novaVariante.cor) return;
    await onSalvarVariante(selecionado.id, {
      tamanho: novaVariante.tamanho, cor: novaVariante.cor,
      sku: `${selecionado.codigo}-${novaVariante.tamanho}-${novaVariante.cor}`.toUpperCase().replace(/\s+/g, ''),
      quantidade_estoque: Number(novaVariante.quantidade_estoque) || 0,
    });
    setNovaVariante({ tamanho: '', cor: '', quantidade_estoque: 0 });
  };

  const gerarGradeSobDemanda = async () => {
    const jaTem = new Set(variantesDoProduto(form.id).map(v => v.tamanho));
    for (const tam of GRADE_TAMANHOS) {
      if (jaTem.has(tam)) continue;
      await onSalvarVariante(selecionado.id, {
        tamanho: tam, cor: novaVariante.cor || form.cor || '',
        sku: `${selecionado.codigo}-${tam}-${(novaVariante.cor || form.cor || '').toUpperCase().replace(/\s+/g, '')}`,
        quantidade_estoque: 0, sob_demanda: true,
      });
    }
  };

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>Produtos</h1>
      <p style={{ color: '#6b7280', marginBottom: 12 }}>Um cadastro só, separado por categoria (como no Bling). Tecidos é uma categoria de produto.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {[[false, 'Peças'], [true, 'Categorias de vitrine (site)']].map(([v, rot]) => (
          <button key={rot} type="button" aria-pressed={verCategorias === v} onClick={() => setVerCategorias(v)}
            style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid #111', background: verCategorias === v ? '#111' : '#fff', color: verCategorias === v ? '#c4a45a' : '#111', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{rot}</button>))}
      </div>
      {verCategorias ? <CategoriasVitrine produtos={produtos} /> : <>
      <div role="group" aria-label="Categoria" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {[['todas', 'Todas', (produtos || []).length], ...categorias.map(([c, n]) => [c, c, n])].map(([id, rot, n]) => (
          <button key={id} type="button" aria-pressed={categoria === id} onClick={() => setCategoria(id)}
            style={{ padding: '6px 14px', borderRadius: 20, border: '1px solid ' + (categoria === id ? '#111' : '#e5e7eb'), background: categoria === id ? '#111' : '#fff', color: categoria === id ? '#fff' : '#374151', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
            {rot} <span style={{ opacity: 0.6 }}>{n}</span>
          </button>))}
      </div>
      {categoria === 'Tecidos' ? <CadastroTecidos /> : <>

      {produtosSelecionados.size > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, padding: 10, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8 }}>
          <span style={{ fontSize: 13 }}>{produtosSelecionados.size} produto(s) selecionado(s)</span>
          <BtnPrimary onClick={exportarProdutosCSV} small>⬇ Exportar planilha (CSV/Excel)</BtnPrimary>
          <BtnSecondary onClick={() => setProdutosSelecionados(new Set())} small>Limpar seleção</BtnSecondary>
        </div>
      )}

      <div style={{ display: 'flex', gap: 16 }}>
        {STATUS_PRODUTO.map(s => {
          const doStatus = produtosCat.filter(p => (p.status_geral || 'em_aprovacao') === s.id);
          return (
            <div key={s.id} style={{ flex: 1, minWidth: 260 }}>
              <div style={{ background: '#111', color: '#c4a45a', padding: '8px 12px', borderRadius: '8px 8px 0 0', fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>
                {s.label} <span style={{ background: '#c4a45a', color: '#111', borderRadius: 10, padding: '1px 7px', marginLeft: 6 }}>{doStatus.length}</span>
              </div>
              <div style={{ background: '#f9fafb', border: '1px solid #e5e7eb', borderTop: 'none', borderRadius: '0 0 8px 8px', padding: 8, minHeight: 160 }}>
                {doStatus.map(p => (
                  <div key={p.id} onClick={() => abrirProduto(p)} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, marginBottom: 8, cursor: 'pointer', borderLeft: `3px solid ${s.cor}`, display: 'flex', gap: 10 }}>
                    <input type="checkbox" checked={produtosSelecionados.has(p.id)} onClick={e => toggleProdutoSelecionado(p.id, e)} onChange={() => {}}
                      style={{ flexShrink: 0, marginTop: 4 }} />
                    {p.mosaico_url && (
                      <img src={p.mosaico_url} alt="" loading="lazy" decoding="async" style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.nome || p.codigo || 'Sem nome'}</div>
                      <div style={{ fontSize: 11, color: '#6b7280' }}>{p.codigo}</div>
                      <div style={{ fontSize: 12, color: '#c4a45a', fontWeight: 600 }}>{fmt(p.preco_venda)}</div>
                      {(() => { const n = faltasProduto(p, { vitrine: catVitrine(p.categoria_id)?.vitrine, variantes: variantesDoProduto(p.id), temFoto: !!p.mosaico_url || !!p.foto_original_url || fotosDoProduto(p.id).length > 0 }).length; return <div style={{ fontSize: 10, fontWeight: 700, color: n ? '#b45309' : '#16a34a' }}>{n ? `faltam ${n} campos` : 'cadastro completo'}</div>; })()}
                      {p.online_site && <div style={{ fontSize: 10, color: '#16a34a', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>Online no site{catVitrine(p.categoria_id) ? ' · ' + catVitrine(p.categoria_id).nome : ''}</div>}
                    </div>
                  </div>
                ))}
                {doStatus.length === 0 && <div style={{ color: '#9ca3af', fontSize: 12, textAlign: 'center', padding: 20 }}>Nenhum produto</div>}
              </div>
            </div>
          );
        })}
      </div>
      </>}
      </>}

      {selecionado && form && (
        <Drawer open={!!selecionado} onClose={() => setSelecionado(null)} title={form.nome || form.codigo}>
          <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <StatusProdutoBadge status={form.status_geral} />
            {form.bling_produto_id ? (
              <span style={{ fontSize: 11, color: '#22c55e', fontWeight: 600 }}>✓ Sincronizado com a Bling</span>
            ) : (
              <span title="Checagem com a Bling ainda não configurada — falta token de API" style={{ fontSize: 11, color: '#9ca3af', cursor: 'help' }}>
                Não sincronizado com a Bling
              </span>
            )}
          </div>

          {form.foto_original_url ? (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Foto original enviada pela cliente
              </div>
              <img src={form.foto_original_url} alt="Foto original" loading="lazy" decoding="async"
                style={{ width: 160, borderRadius: 8, border: '1px solid #e5e7eb' }} />
            </div>
          ) : (
            <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 12 }}>
              Foto original não disponível (peça cadastrada antes de passarmos a guardá-la — peças novas já guardam).
            </div>
          )}

          {form.mosaico_url ? (
            <>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Mosaico gerado {mosaicosDoProduto(form.id).length > 1 ? '— versão em uso' : ''}
              </div>
              <img src={form.mosaico_url} alt="Mosaico" decoding="async" style={{ width: '100%', borderRadius: 8, marginBottom: 8 }} />
            </>
          ) : (
            <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 12 }}>Mosaico ainda não gerado.</div>
          )}

          {mosaicosDoProduto(form.id).length > 1 && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Todas as versões geradas (refazer nunca apaga — clique pra escolher qual usar)
              </div>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
                {mosaicosDoProduto(form.id).map(f => (
                  <div key={f.id} onClick={() => escolherMosaico(f)} title={f.selecionada ? 'Versão em uso — é esta que vai pra planilha e pro recorte de fotos ao aprovar' : 'Clique pra usar esta versão'}
                    style={{ position: 'relative', flexShrink: 0, width: 90, cursor: f.selecionada ? 'default' : 'pointer' }}>
                    <img src={urlDaFoto(f.storage_path)} alt="" loading="lazy" decoding="async"
                      style={{ width: 90, height: 60, objectFit: 'cover', borderRadius: 6, border: f.selecionada ? '2px solid #22c55e' : '1px solid #d1d5db', opacity: f.selecionada ? 1 : 0.75 }} />
                    {f.selecionada && (
                      <span style={{ position: 'absolute', top: 2, right: 2, background: '#22c55e', color: '#fff', fontSize: 9, fontWeight: 700, borderRadius: 4, padding: '1px 4px' }}>
                        EM USO
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 6 }}>
                Escolha a versão acima e depois clique em "Aprovar" abaixo pra gerar as fotos individuais recortadas dessa versão.
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
            {fotosDoProduto(form.id).filter(f => !f.is_mosaico_bruto).map(f => (
              <label key={f.id} style={{ position: 'relative', display: 'block', cursor: 'pointer' }}>
                <img src={urlDaFoto(f.storage_path)}
                  alt={f.panel_name} title={f.panel_name} loading="lazy" decoding="async"
                  style={{ width: '100%', aspectRatio: '9 / 16', objectFit: 'cover', borderRadius: 6, border: f.aprovada ? '2px solid #22c55e' : '1px solid #e5e7eb' }} />
                <input type="checkbox" checked={fotosSelecionadas.has(f.id)} onChange={() => toggleFotoSelecionada(f.id)}
                  style={{ position: 'absolute', top: 4, left: 4, width: 16, height: 16 }} />
              </label>
            ))}
            {fotosDoProduto(form.id).filter(f => !f.is_mosaico_bruto).length === 0 && (
              <div style={{ gridColumn: '1 / -1', color: '#9ca3af', fontSize: 12, textAlign: 'center', padding: 12 }}>
                Fotos recortadas ainda não geradas
              </div>
            )}
          </div>
          {fotosSelecionadas.size > 0 && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <BtnSecondary onClick={baixarFotosSelecionadas} disabled={baixandoFotos} small>
                {baixandoFotos ? 'Baixando...' : `⬇ Baixar (${fotosSelecionadas.size})`}
              </BtnSecondary>
              <BtnSecondary onClick={copiarLinksSelecionados} small>Copiar link(s)</BtnSecondary>
              <BtnSecondary onClick={() => setFotosSelecionadas(new Set())} small>Limpar</BtnSecondary>
            </div>
          )}

          {(() => {
            const fl = faltasProduto(form, { vitrine: catVitrine(form.categoria_id)?.vitrine, variantes: variantesDoProduto(form.id), temFoto: !!form.mosaico_url || !!form.foto_original_url || fotosDoProduto(form.id).length > 0 });
            return <div style={{ marginBottom: 16, padding: 12, borderRadius: 8, border: '1px solid ' + (fl.length ? '#fde68a' : '#bbf7d0'), background: fl.length ? '#fffbeb' : '#f0fdf4', fontSize: 12 }}>
              <b>{fl.length ? `Falta no cadastro (${fl.length}) para site, marketplace e nota:` : 'Cadastro completo para site, marketplace e nota.'}</b>
              {fl.length > 0 && <div style={{ marginTop: 4, color: '#92400e' }}>{fl.join(' · ')}</div>}
            </div>;
          })()}
          <div style={{ marginBottom: 16, padding: 12, border: '1px solid #e5e7eb', borderRadius: 8, background: form.online_site ? '#f0fdf4' : '#fff' }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Vitrine e online no site
            </div>
            <select aria-label="Categoria de vitrine" value={form.categoria_id || ''} onChange={e => { const v = e.target.value || null; setForm({ ...form, categoria_id: v }); onSalvarProduto(form.id, { categoria_id: v }); }}
              style={{ width: '100%', padding: '7px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, marginBottom: 8, background: '#fff' }}>
              <option value="">Sem categoria de vitrine</option>
              {catsVitrine.filter(c => c.ativo || c.id === form.categoria_id).map(c => <option key={c.id} value={c.id}>{c.nome} · {VITRINES[c.vitrine] || c.vitrine}</option>)}
            </select>
            <div style={{ display: 'flex', gap: 8 }}>
              {[{ v: true, rotulo: 'Sim, mostrar na vitrine' }, { v: false, rotulo: 'Não' }].map(o => (
                <button key={String(o.v)} type="button"
                  onClick={() => { if (!!form.online_site === o.v) return; setForm({ ...form, online_site: o.v }); onSalvarProduto(form.id, { online_site: o.v }); }}
                  style={{ padding: '6px 14px', borderRadius: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    border: !!form.online_site === o.v ? '2px solid #111' : '1px solid #d1d5db',
                    background: !!form.online_site === o.v ? (o.v ? '#111' : '#f3f4f6') : '#fff',
                    color: !!form.online_site === o.v && o.v ? '#c4a45a' : '#111' }}>
                  {o.rotulo}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 8 }}>
              {form.online_site
                ? (!(Number(form.preco_venda) > 0) ? 'Falta o preço de venda para aparecer no site.'
                  : form.situacao && form.situacao !== 'Ativo' ? 'A peça está inativa: ative para aparecer no site.'
                  : !fotosDoProduto(form.id).some(f => f.selecionada || f.aprovada) ? 'Falta escolher uma foto para aparecer no site.'
                  : !form.categoria_id ? 'Escolha a categoria de vitrine (Prêt-à-porter, Coleção...) para saber onde e como a peça aparece.'
                  : `Aparece em até 5 minutos na vitrine "${catVitrine(form.categoria_id)?.nome || ''}": ${catVitrine(form.categoria_id)?.condicao || ''}.`)
                : 'Esta peça não aparece no site.'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
            <BtnPrimary onClick={() => { setForm({ ...form, status_geral: 'aprovado' }); onAprovar(form.id); }} disabled={form.status_geral === 'aprovado'}>
              {form.status_geral === 'aprovado' ? 'Já aprovado' : 'Aprovar'}
            </BtnPrimary>
          </div>

          <div style={{ marginBottom: 20, padding: 12, background: '#f9fafb', borderRadius: 8 }}>
            <Campo label="Pedir pra refazer fotos (obs opcional)" value={obsRefazer} onChange={setObsRefazer} type="textarea" />
            <BtnSecondary onClick={refazer} disabled={enviandoRefazer} small>
              {enviandoRefazer ? 'Enviando...' : 'Refazer fotos'}
            </BtnSecondary>
          </div>

          <Campo label="Nome" value={form.nome} readonly />
          <Campo label="Tecido" value={form.tecido} onChange={v => setForm({ ...form, tecido: v })} />
          <Campo label="Composição" value={form.composicao} onChange={v => setForm({ ...form, composicao: v })} />
          <Campo label="Cor" value={form.cor} onChange={v => setForm({ ...form, cor: v })} />
          <Campo label="Tamanhos" value={form.tamanhos} onChange={v => setForm({ ...form, tamanhos: v })} />
          <Campo label="Detalhes" value={form.detalhes} onChange={v => setForm({ ...form, detalhes: v })} type="textarea" />
          <Campo label="Preço custo" value={form.preco_custo} onChange={v => setForm({ ...form, preco_custo: v })} type="number" />
          <Campo label="Preço venda" value={form.preco_venda} onChange={v => setForm({ ...form, preco_venda: v })} type="number" />
          <Campo label="Este produto é para" value={form.modalidade || 'venda'} onChange={v => setForm({ ...form, modalidade: v })} options={[{ value: 'venda', label: 'Venda' }, { value: 'locacao', label: 'Locação' }, { value: 'ambos', label: 'Venda e locação' }]} />
          {(form.modalidade === 'locacao' || form.modalidade === 'ambos') && <Campo label="Preço da locação" value={form.preco_locacao} onChange={v => setForm({ ...form, preco_locacao: v })} type="number" />}
          <Campo label="NCM" value={form.ncm} onChange={v => setForm({ ...form, ncm: v })} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, marginTop: -8 }}>
            <input type="checkbox" checked={!!form.ncm_confirmado} onChange={e => setForm({ ...form, ncm_confirmado: e.target.checked })} />
            <span style={{ fontSize: 12, color: form.ncm_confirmado ? '#22c55e' : '#ef4444' }}>
              {form.ncm_confirmado ? 'NCM confirmado' : 'NCM sugerido pela IA, ainda não confirmado'}
            </span>
          </div>
          {form.ncm_fonte_url && (
            <a href={form.ncm_fonte_url} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: '#6b7280', display: 'block', marginTop: -10, marginBottom: 14 }}>
              Fonte consultada pela IA ↗
            </a>
          )}
          <Campo label="Marca" value={form.marca} onChange={v => setForm({ ...form, marca: v })} />
          <Campo label="CEST" value={form.cest} onChange={v => setForm({ ...form, cest: v })} />
          <Campo label="GTIN" value={form.gtin} onChange={v => setForm({ ...form, gtin: v })} />
          <Campo label="Categoria (formato Bling: pai>>filha)" value={form.categoria_produto} onChange={v => setForm({ ...form, categoria_produto: v })} />
          <Campo label="Descrição curta" value={form.descricao_curta} onChange={v => setForm({ ...form, descricao_curta: v })} />
          <Campo label="Descrição completa" value={form.descricao_completa} onChange={v => setForm({ ...form, descricao_completa: v })} type="textarea" />
          {Object.entries(GRUPOS_EXTRA).filter(([g]) => g !== 'aluguel' || form.modalidade === 'locacao' || form.modalidade === 'ambos').map(([g, rot]) => (
            <div key={g} style={{ marginTop: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#111', borderBottom: '1px solid #e5e7eb', paddingBottom: 4, marginBottom: 8 }}>{rot}</div>
              {CAMPOS_EXTRA.filter(c => c[3] === g).map(([k, label, t]) => <Campo key={k} label={label} value={form[k] ?? ''} type={t} onChange={v => setForm({ ...form, [k]: v })} />)}
              {g === 'anuncio' && ATRIBUTOS.map(a => <Campo key={a} label={'Atributo: ' + a} value={form.atributos?.[a] || ''} onChange={v => setForm({ ...form, atributos: { ...(form.atributos || {}), [a]: v } })} />)}
            </div>))}
          <Campo label="Criado em" value={fmtDateTime(form.criado_em)} readonly />

          <BtnPrimary onClick={salvarCampos}>Salvar alterações</BtnPrimary>

          <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid #e5e7eb' }}>
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Variações (tamanho / cor / estoque)</h3>
            {variantesDoProduto(form.id).map(v => (
              <div key={v.id} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <span style={{ flex: 1, fontSize: 13 }}>{v.tamanho || '—'} / {v.cor || '—'}</span>
                <span style={{ fontSize: 11, color: '#9ca3af' }}>{v.sku}</span>
                <input type="number" defaultValue={v.quantidade_estoque}
                  onBlur={e => onSalvarVariante(form.id, { id: v.id, quantidade_estoque: Number(e.target.value) || 0 })}
                  style={{ width: 60, padding: '4px 6px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12 }} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#6b7280', cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!v.sob_demanda}
                    onChange={e => onSalvarVariante(form.id, { id: v.id, sob_demanda: e.target.checked })} />
                  sob demanda
                </label>
                <button onClick={() => onRemoverVariante(v.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 12 }}>Remover</button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <input placeholder="Tamanho" value={novaVariante.tamanho} onChange={e => setNovaVariante({ ...novaVariante, tamanho: e.target.value })}
                style={{ width: 70, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12 }} />
              <input placeholder="Cor" value={novaVariante.cor} onChange={e => setNovaVariante({ ...novaVariante, cor: e.target.value })}
                style={{ width: 90, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12 }} />
              <input placeholder="Qtd" type="number" value={novaVariante.quantidade_estoque} onChange={e => setNovaVariante({ ...novaVariante, quantidade_estoque: e.target.value })}
                style={{ width: 60, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 12 }} />
              <BtnSecondary onClick={adicionarVariante} small>+ Variante</BtnSecondary>
            </div>
            <div style={{ marginTop: 10 }}>
              <BtnSecondary onClick={gerarGradeSobDemanda} small>
                Gerar grade 34–54 (sob demanda, cor: {novaVariante.cor || form.cor || '—'})
              </BtnSecondary>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>
                Cria os tamanhos que ainda não existem com estoque 0 e marcados "sob demanda". Digite a
                cor no campo acima antes de clicar, se for diferente da cor principal da peça.
              </div>
            </div>
          </div>
        </Drawer>
      )}
    </div>
  );
}
