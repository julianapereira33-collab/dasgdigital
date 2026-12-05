import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import LeitorCor from './LeitorCor.jsx';
import { Badge, Card, BtnPrimary, BtnSecondary, Campo, Aviso, Drawer, erroDeSchema } from './ui.jsx';

// Cadastro de tecidos (produtos vendidos por metro). Grava em public.produtos, nunca em public.tecidos
// (a loja exibe tudo de public.tecidos em público). Desenho do banco: /mnt/project-files/tecidos/README_cadastro_produtos.md
// Tecido = categoria_produto 'Tecidos>>Tipo', unidade MT, modalidade venda_metro. Rascunho = situacao Inativo + status_geral rascunho.

const WEBHOOK = import.meta.env.VITE_N8N_WEBHOOK_CADASTRO_URL;
const brl = (v) => v == null || v === '' ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
const msgErro = (e) => erroDeSchema(e) ? 'O banco ainda não tem os campos novos do cadastro (migração da paleta e campos legais). ' + e.message : (e?.message || String(e));
const TIPOS = ['Crepe', 'Seda', 'Cetim', 'Zibeline', 'Mikado', 'Renda', 'Tule', 'Chiffon', 'Musseline', 'Malha', 'Linho', 'Alfaiataria', 'Paetê e bordados', 'Forro', 'Outros'];
const ORIGENS = [['0', '0 · Nacional'], ['1', '1 · Estrangeira (importação direta)'], ['2', '2 · Estrangeira (mercado interno)'], ['3', '3 · Nacional, conteúdo importado 40-70%'], ['5', '5 · Nacional, conteúdo importado até 40%'], ['8', '8 · Nacional, conteúdo importado acima de 70%']];
const ehTecido = (p) => (p.categoria_produto || '').startsWith('Tecidos>>') || (p.codigo || '').startsWith('TEC-');

// O que a lei pede (Inmetro 118/2021, NF-e, CDC). Usado se a view produtos_cadastro não existir.
function pendenciasLocais(p) {
  const f = [];
  if (!p.composicao) f.push('composição'); if (!p.fabricante_nome) f.push('fabricante'); if (!p.fabricante_cnpj) f.push('CNPJ do fabricante');
  if (!p.pais_origem) f.push('país de origem'); if (!p.cuidados) f.push('cuidados'); if (!p.largura_cm) f.push('largura');
  if (!p.ncm) f.push('NCM'); if (p.origem == null || p.origem === '') f.push('origem fiscal'); if (!p.gtin) f.push('GTIN ou SEM GTIN'); if (!p.preco_venda) f.push('preço/m');
  return f;
}

export default function CadastroTecidos() {
  const [lista, setLista] = useState([]);
  const [paleta, setPaleta] = useState([]);
  const [pend, setPend] = useState({});
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [edit, setEdit] = useState(null);

  const carregar = useCallback(async () => {
    const [p, c, v] = await Promise.all([
      supabase.from('produtos').select('*').or('categoria_produto.like.Tecidos>>*,codigo.like.TEC-*').order('codigo'),
      supabase.from('paleta_cores').select('*').order('ordem'),
      supabase.from('produtos_cadastro').select('id,pendencias'),
    ]);
    if (p.error) setErro(msgErro(p.error));
    setLista((p.data || []).filter(ehTecido));
    setPaleta(c.error ? [] : (c.data || []).filter(x => x.ativo !== false));
    setPend(v.error ? {} : Object.fromEntries((v.data || []).map(x => [x.id, x.pendencias || []])));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const pendDe = (p) => pend[p.id] || pendenciasLocais(p);
  const rascunho = (p) => p.status_geral === 'rascunho' || p.situacao === 'Inativo';
  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    return lista.filter(p => (filtro === 'todos' || (filtro === 'pendentes' ? pendDe(p).length > 0 : filtro === 'rascunho' ? rascunho(p) : !rascunho(p)))
      && (!t || [p.codigo, p.nome, p.composicao, p.cor, p.categoria_produto, p.fornecedor].filter(Boolean).join(' ').toLowerCase().includes(t)));
  }, [lista, q, filtro, pend]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(f, publicar) {
    const tipo = f.tipo || (f.categoria_produto || '').split('>>')[1] || 'Outros';
    const cor = paleta.find(c => c.id === f.cor_id);
    const linha = {
      codigo: (f.codigo || '').trim() || null, nome: (f.nome || '').trim(), categoria_produto: `Tecidos>>${tipo}`, tecido: tipo,
      composicao: f.composicao || null, largura_cm: num(f.largura_cm), gramatura_gm2: num(f.gramatura_gm2), cuidados: f.cuidados || null,
      fabricante_nome: f.fabricante_nome || null, fabricante_cnpj: f.fabricante_cnpj || null, pais_origem: f.pais_origem || null,
      ncm: f.ncm || null, origem: f.origem === '' || f.origem == null ? null : Number(f.origem), gtin: f.gtin || null, unidade: 'MT', modalidade: 'venda_metro',
      preco_custo: num(f.preco_custo), preco_venda: num(f.preco_venda), estoque: num(f.estoque), fornecedor: f.fornecedor || null,
      descricao_curta: f.descricao_curta || null, foto_original_url: f.foto_original_url || null,
      cor_id: f.cor_id || null, cor_hex: cor?.hex || f.cor_hex || null, cor_lida_hex: f.cor_lida_hex || null, cor: cor?.nome || f.cor || null,
      atualizado_em: new Date().toISOString(),
    };
    if (publicar) { linha.situacao = 'Ativo'; if (f.status_geral !== 'aprovado') linha.status_geral = 'em_aprovacao'; }
    else if (!f.id) { linha.situacao = 'Inativo'; linha.status_geral = 'rascunho'; }
    if (!linha.nome) return 'Informe o nome do tecido.';
    if (publicar) { const falta = pendenciasLocais({ ...f, ...linha }); if (falta.length) return 'Para ativar, falta: ' + falta.join(', ') + '.'; }
    const { data, error } = f.id ? await supabase.from('produtos').update(linha).eq('id', f.id).select().single() : await supabase.from('produtos').insert(linha).select().single();
    if (error) return msgErro(error);
    setAviso(publicar ? 'Tecido salvo e ativado.' : 'Tecido salvo.'); setEdit({ ...data, tipo }); carregar(); return null;
  }

  async function subirFoto(file) {
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `produtos/originais/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('dasg-fotos').upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return supabase.storage.from('dasg-fotos').getPublicUrl(path).data.publicUrl;
  }

  async function gerarVitrine(p, phone, obs) {
    if (!WEBHOOK) return 'A Vitrine IA só funciona no CRM publicado (o endereço do fluxo não está configurado neste link).';
    if (!p.codigo) return 'Salve o tecido com um código antes.';
    if (!p.foto_original_url) return 'Envie a foto original antes.';
    if (!phone) return 'Informe o WhatsApp que vai receber as fotos para aprovar.';
    try { localStorage.setItem('dasg_vitrine_phone', phone); } catch { /* sem storage */ }
    await supabase.from('produtos').update({ phone, status_fotos: 'aguardando' }).eq('id', p.id);
    const r = await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ comando: 'refazer_fotos', codigo: p.codigo, phone, obs: obs || '' }) }).catch(e => ({ ok: false, statusText: e.message }));
    if (!r.ok) return 'O fluxo da Vitrine IA não respondeu (' + (r.status || r.statusText) + ').';
    setAviso('Pedido enviado à Vitrine IA. As imagens chegam no WhatsApp informado e aparecem em Cadastro de Produto para aprovar.'); carregar(); return null;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700 }}>Cadastro de Tecidos</h1>
          <p style={{ color: '#6b7280', fontSize: 13 }}>{lista.length} tecido(s) · {lista.filter(p => pendDe(p).length).length} com dado obrigatório faltando · {lista.filter(rascunho).length} em rascunho</p>
        </div>
        <BtnPrimary onClick={() => setEdit({ tipo: 'Crepe', pais_origem: 'Brasil', origem: '0', gtin: 'SEM GTIN' })}>Novo tecido</BtnPrimary>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso} <button onClick={() => setAviso('')} style={{ border: 'none', background: 'none', cursor: 'pointer' }}>×</button></Aviso>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por código, nome, cor, composição..." style={{ flex: 1, minWidth: 220, padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6 }} />
        {[['todos', 'Todos'], ['pendentes', 'Faltando dado'], ['rascunho', 'Rascunho'], ['ativos', 'Ativos']].map(([id, l]) => (
          <button key={id} onClick={() => setFiltro(id)} style={{ padding: '6px 14px', borderRadius: 20, border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer', background: filtro === id ? '#111' : '#f3f4f6', color: filtro === id ? '#c4a45a' : '#374151' }}>{l}</button>))}
      </div>
      {filtrados.length === 0 && <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nenhum tecido encontrado.</Card>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
        {filtrados.map(p => { const falta = pendDe(p); const img = p.mosaico_url || p.foto_original_url; return (
          <Card key={p.id} onClick={() => setEdit({ ...p, tipo: (p.categoria_produto || '').split('>>')[1] || p.tecido })} style={{ padding: 0, overflow: 'hidden', cursor: 'pointer' }}>
            <div style={{ height: 120, background: img ? `url(${img}) center/cover` : (p.cor_hex || '#f3f4f6'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28 }}>{img ? '' : '🧵'}</div>
            <div style={{ padding: 12 }}>
              <div style={{ fontWeight: 700 }}>{p.nome}<span style={{ color: '#9ca3af', fontWeight: 400 }}> · {p.codigo}</span></div>
              <div style={{ fontSize: 12, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 6 }}>
                {p.cor_hex && <span style={{ width: 12, height: 12, borderRadius: 3, background: p.cor_hex, border: '1px solid #0002' }} />}
                {[p.cor, p.composicao, p.largura_cm ? `${p.largura_cm} cm` : ''].filter(Boolean).join(' · ')}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, alignItems: 'center', gap: 6 }}>
                <b>{brl(p.preco_venda)}<span style={{ fontSize: 11, color: '#9ca3af', fontWeight: 400 }}>/m</span></b>
                {falta.length ? <Badge label={`falta ${falta.length}`} color="#ef4444" /> : rascunho(p) ? <Badge label="rascunho" color="#9ca3af" /> : <Badge label="ok" color="#22c55e" />}
              </div>
            </div>
          </Card>); })}
      </div>
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Tecido ${edit.codigo || ''}` : 'Novo tecido'} width={560}>
        {edit && <FormTecido key={edit.id || 'novo'} inicial={edit} paleta={paleta} pendencias={edit.id ? pendDe(edit) : []} onSalvar={salvar} onFoto={subirFoto} onVitrine={gerarVitrine} />}
      </Drawer>
    </div>
  );
}

function FormTecido({ inicial, paleta, pendencias, onSalvar, onFoto, onVitrine }) {
  const [f, setF] = useState({ ...inicial, origem: inicial.origem == null ? '' : String(inicial.origem) });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [phone, setPhone] = useState(() => { try { return localStorage.getItem('dasg_vitrine_phone') || ''; } catch { return ''; } });
  const [obs, setObs] = useState('');
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const rodar = async (fn) => { setOcupado(true); setErro(''); const e = await fn(); if (e) setErro(e); setOcupado(false); };
  const sec = (t) => <div style={{ fontSize: 13, fontWeight: 700, margin: '16px 0 8px', color: '#111' }}>{t}</div>;
  return (
    <div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {pendencias.length > 0 && <Aviso tipo="atencao">Obrigatório por lei e ainda faltando: {pendencias.join(', ')}.</Aviso>}

      {sec('Identificação')}
      <Campo label="Código" value={f.codigo} onChange={v => set('codigo', v)} placeholder="TEC-071" />
      <Campo label="Nome" value={f.nome} onChange={v => set('nome', v)} placeholder="Ex.: Crepe Amanda" />
      <Campo label="Tipo" value={f.tipo} onChange={v => set('tipo', v)} options={TIPOS.map(t => ({ value: t, label: t }))} />
      <Campo label="Descrição curta" type="textarea" rows={2} value={f.descricao_curta} onChange={v => set('descricao_curta', v)} />

      {sec('Cor')}
      <LeitorCor paleta={paleta} valor={f.cor_id} onEscolher={(c, lido) => setF(x => ({ ...x, cor_id: c.id, cor_hex: c.hex, cor: c.nome, cor_lida_hex: lido || x.cor_lida_hex }))} />
      {f.cor_id && <div style={{ fontSize: 13, marginTop: -8, marginBottom: 12, display: 'flex', gap: 6, alignItems: 'center' }}><span style={{ width: 16, height: 16, borderRadius: 3, background: f.cor_hex, border: '1px solid #0002' }} /> Escolhida: <b>{f.cor}</b>{f.cor_lida_hex ? <span style={{ color: '#9ca3af' }}> (câmera leu {f.cor_lida_hex})</span> : null}</div>}

      {sec('Etiqueta têxtil (Inmetro)')}
      <Campo label="Composição com % das fibras" value={f.composicao} onChange={v => set('composicao', v)} placeholder="95% poliéster, 5% elastano" />
      <Campo label="Largura (cm)" type="number" value={f.largura_cm} onChange={v => set('largura_cm', v)} />
      <Campo label="Gramatura (g/m²)" type="number" value={f.gramatura_gm2} onChange={v => set('gramatura_gm2', v)} />
      <Campo label="Cuidados de conservação" type="textarea" rows={2} value={f.cuidados} onChange={v => set('cuidados', v)} placeholder="Lavar à mão, não usar alvejante, passar em temperatura baixa..." />
      <Campo label="Fabricante ou importador" value={f.fabricante_nome} onChange={v => set('fabricante_nome', v)} />
      <Campo label="CNPJ do fabricante" value={f.fabricante_cnpj} onChange={v => set('fabricante_cnpj', v)} />
      <Campo label="País de origem" value={f.pais_origem} onChange={v => set('pais_origem', v)} />

      {sec('Fiscal (NF-e / Bling)')}
      <Campo label="NCM" value={f.ncm} onChange={v => set('ncm', v)} placeholder="Ex.: 5407.52.00" />
      <Campo label="Origem da mercadoria" value={f.origem} onChange={v => set('origem', v)} options={ORIGENS.map(([value, label]) => ({ value, label }))} />
      <Campo label="GTIN / código de barras" value={f.gtin} onChange={v => set('gtin', v)} ajuda='Sem código de barras: escreva "SEM GTIN".' />

      {sec('Preço e estoque')}
      <Campo label="Custo por metro (R$)" type="number" value={f.preco_custo} onChange={v => set('preco_custo', v)} />
      <Campo label="Preço de venda por metro (R$)" type="number" value={f.preco_venda} onChange={v => set('preco_venda', v)} />
      {num(f.preco_venda) != null && num(f.preco_custo) != null && num(f.preco_venda) < num(f.preco_custo) && <Aviso tipo="atencao">Preço de venda abaixo do custo.</Aviso>}
      <Campo label="Estoque (metros)" type="number" value={f.estoque} onChange={v => set('estoque', v)} />
      <Campo label="Fornecedor" value={f.fornecedor} onChange={v => set('fornecedor', v)} />

      {sec('Imagem e Vitrine IA')}
      {(f.mosaico_url || f.foto_original_url) && <img src={f.mosaico_url || f.foto_original_url} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 8, marginBottom: 8 }} />}
      <label style={{ fontSize: 13, display: 'block', marginBottom: 10 }}>{ocupado ? 'Enviando...' : 'Foto original do tecido: '}
        <input type="file" accept="image/*" capture="environment" disabled={ocupado} onChange={e => { const file = e.target.files?.[0]; if (file) rodar(async () => { try { set('foto_original_url', await onFoto(file)); return null; } catch (err) { return 'Não consegui enviar a foto: ' + err.message; } }); }} />
      </label>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <BtnSecondary onClick={() => rodar(() => onSalvar(f, false))} disabled={ocupado}>Salvar rascunho</BtnSecondary>
        <BtnPrimary onClick={() => rodar(() => onSalvar(f, true))} disabled={ocupado}>Salvar e ativar</BtnPrimary>
      </div>
      {f.id && (
        <div style={{ background: '#fafafa', border: '1px solid #e5e7eb', borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>Gerar imagens de vitrine com IA a partir da foto original (salve antes). Status: <b>{f.status_fotos || '—'}</b></div>
          <Campo label="WhatsApp que recebe as imagens para aprovar" value={phone} onChange={setPhone} placeholder="5514999999999" />
          <Campo label="Observação para a IA (opcional)" value={obs} onChange={setObs} placeholder="Ex.: fundo neutro, destacar o brilho" />
          <BtnPrimary small onClick={() => rodar(() => onVitrine(f, phone.replace(/\D/g, ''), obs))} disabled={ocupado}>✨ Gerar vitrine IA</BtnPrimary>
        </div>)}
    </div>
  );
}
