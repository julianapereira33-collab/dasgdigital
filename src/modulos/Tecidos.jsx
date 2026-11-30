import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnPrimary, BtnSecondary, Aviso, erroDeSchema } from './ui.jsx';

// Planilha de tecidos: catálogo com preço salvo, usado na busca da ficha de custo. Importa/exporta CSV no formato do Bling.

const COLUNAS = [ // campo, título na tela, título no CSV, largura, número?
  ['codigo', 'Código', 'Código', 90], ['nome', 'Tecido', 'Descrição', 210], ['grupo', 'Grupo', 'Grupo de produtos', 110], ['unidade', 'Unid.', 'Unidade', 55],
  ['preco_custo', 'Custo (R$)', 'Preço de custo', 90, true], ['preco_venda', 'Venda (R$)', 'Preço', 90, true], ['fornecedor', 'Fornecedor', 'Fornecedor', 140],
  ['largura_cm', 'Largura', 'Largura do Produto', 75, true], ['detalhes', 'Detalhes', 'Informações Adicionais', 200], ['link', 'Link', 'Link Externo', 140],
];
const NOVO = { codigo: '', nome: '', grupo: '', unidade: 'm', preco_custo: '', preco_venda: '', fornecedor: '' };
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const numero = (v) => {
  let t = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  return Number.isFinite(Number(t)) ? Number(t) : null;
};
const inp = { width: '100%', padding: '6px 8px', border: '1px solid #e5e7eb', borderRadius: 4, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };

export function lerCSV(texto) {
  const t = texto.replace(/^﻿/, '');
  const cab = t.split(/\r?\n/)[0] || '';
  const sep = [';', '\t', ','].sort((a, b) => cab.split(b).length - cab.split(a).length)[0];
  const linhas = []; let linha = [], campo = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; }
    else if (c === '"' && campo === '') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo !== '' || linha.length) { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); }
  return linhas.filter(l => l.some(v => v.trim()));
}

// Converte o CSV em registros; repetidos (mesmo código ou mesmo nome) são ignorados.
export function prepararImportacao(texto, atuais) {
  const [cab, ...dados] = lerCSV(texto);
  const indice = Object.fromEntries(COLUNAS.map(([k, , csv]) => [k, (cab || []).findIndex(h => semAcento(h) === semAcento(csv))]));
  if (indice.nome < 0) return { erro: 'Não encontrei a coluna "Descrição". Use o CSV no formato do Bling (ou o arquivo baixado por esta tela).' };
  const porCodigo = new Map(atuais.map(a => [semAcento(a.codigo), a]));
  const porNome = new Map(atuais.map(a => [semAcento(a.nome), a]));
  const vistos = new Set(); const novos = [], mudancas = []; let repetidos = 0;
  dados.forEach((l, n) => {
    const reg = {};
    COLUNAS.forEach(([k, , , , ehNum]) => { const v = indice[k] >= 0 ? (l[indice[k]] || '').trim() : ''; if (v) { const x = ehNum ? numero(v) : v; if (x != null) reg[k] = x; } });
    if (!reg.nome) return;
    if (reg.unidade && /^(mt|mts|m|metro|metros)$/i.test(reg.unidade)) reg.unidade = 'm';
    const chaves = [reg.codigo && 'c:' + semAcento(reg.codigo), 'n:' + semAcento(reg.nome)].filter(Boolean);
    if (chaves.some(c => vistos.has(c))) { repetidos++; return; }
    chaves.forEach(c => vistos.add(c));
    const atual = (reg.codigo && porCodigo.get(semAcento(reg.codigo))) || porNome.get(semAcento(reg.nome));
    if (atual) mudancas.push({ id: atual.id, dados: { ...reg, codigo: atual.codigo, ativo: true } });
    else novos.push({ unidade: 'm', preco_custo: 0, ...reg, codigo: reg.codigo || `IMP-${Date.now().toString(36)}-${n}` });
  });
  return { novos, mudancas, repetidos };
}

export default function Tecidos() {
  const [rows, setRows] = useState([]);
  const [novo, setNovo] = useState(NOVO);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const originais = useRef(new Map());
  const arquivo = useRef(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('tecidos_catalogo').select('*').eq('ativo', true).order('nome');
    if (error) { setErro(erroDeSchema(error) ? 'A planilha de tecidos ainda não foi gravada no banco de dados.' : error.message); return; }
    originais.current = new Map(data.map(r => [r.id, r])); setRows(data);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const mudar = (id, k, v) => setRows(rs => rs.map(r => r.id === id ? { ...r, [k]: v } : r));
  async function gravar(r, k, ehNum) {
    const antes = originais.current.get(r.id);
    const valor = ehNum ? (r[k] === '' || r[k] == null ? (k === 'preco_custo' ? 0 : null) : Number(r[k])) : (String(r[k] ?? '').trim() || null);
    if ((antes?.[k] ?? null) === valor) return;
    if ((k === 'nome' || k === 'codigo' || k === 'unidade') && !valor) { mudar(r.id, k, antes[k]); return; }
    setErro(''); setAviso('');
    const { error } = await supabase.from('tecidos_catalogo').update({ [k]: valor, updated_at: new Date().toISOString() }).eq('id', r.id);
    if (error) { setErro(error.message); mudar(r.id, k, antes[k]); return; }
    originais.current.set(r.id, { ...antes, [k]: valor }); setAviso(`${r.nome}: salvo.`);
  }
  async function adicionar() {
    if (!novo.nome.trim()) { setErro('Informe o nome do tecido.'); return; }
    if (rows.some(r => semAcento(r.nome) === semAcento(novo.nome))) { setErro('Já existe um tecido com esse nome. Edite o preço na lista.'); return; }
    setErro(''); setAviso('');
    const { error } = await supabase.from('tecidos_catalogo').insert({
      codigo: novo.codigo.trim() || `TEC-${Date.now().toString(36).toUpperCase()}`, nome: novo.nome.trim(), grupo: novo.grupo || null, unidade: novo.unidade || 'm',
      preco_custo: Number(novo.preco_custo) || 0, preco_venda: novo.preco_venda === '' ? null : Number(novo.preco_venda), fornecedor: novo.fornecedor || null,
    });
    if (error) { setErro(error.message); return; }
    setNovo(NOVO); setAviso('Tecido cadastrado.'); carregar();
  }
  async function arquivar(r) {
    if (!window.confirm(`Tirar "${r.nome}" da lista de tecidos? Os orçamentos que já usaram continuam iguais.`)) return;
    const { error } = await supabase.from('tecidos_catalogo').update({ ativo: false }).eq('id', r.id);
    if (error) setErro(error.message); else carregar();
  }
  async function importar(f) {
    setErro(''); setAviso('');
    let texto = await f.text();
    if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(await f.arrayBuffer());
    // inclui os arquivados, para reativar em vez de duplicar o código
    const { data: todos, error: e0 } = await supabase.from('tecidos_catalogo').select('id,codigo,nome');
    if (e0) { setErro(e0.message); return; }
    const p = prepararImportacao(texto, todos);
    if (p.erro) { setErro(p.erro); return; }
    if (!window.confirm(`Importar ${f.name}?\n\n${p.novos.length} tecidos novos\n${p.mudancas.length} já cadastrados (os valores preenchidos no arquivo substituem os salvos)\n${p.repetidos} linhas repetidas ignoradas`)) return;
    setOcupado(true);
    let falha = null;
    if (p.novos.length) { const { error } = await supabase.from('tecidos_catalogo').insert(p.novos); falha = error; }
    for (const m of p.mudancas) {
      if (falha) break;
      const { error } = await supabase.from('tecidos_catalogo').update({ ...m.dados, updated_at: new Date().toISOString() }).eq('id', m.id); falha = error;
    }
    setOcupado(false);
    if (falha) setErro('A importação parou: ' + falha.message); else setAviso(`Importação concluída: ${p.novos.length} novos, ${p.mudancas.length} atualizados.`);
    carregar();
  }
  function exportar() {
    const cel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [COLUNAS.map(c => cel(c[2])).join(';'), ...rows.map(r => COLUNAS.map(([k, , , , ehNum]) => cel(ehNum && r[k] != null ? String(r[k]).replace('.', ',') : r[k])).join(';'))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'tecidos-dasg.csv'; a.click(); URL.revokeObjectURL(url);
  }

  const visiveis = rows.filter(r => semAcento(`${r.nome} ${r.codigo} ${r.grupo} ${r.fornecedor}`).includes(semAcento(busca)));
  const revisar = (r) => !Number(r.preco_custo) || (r.preco_venda != null && Number(r.preco_venda) > 0 && (Number(r.preco_venda) < Number(r.preco_custo) || Number(r.preco_venda) > Number(r.preco_custo) * 8));
  const qtdRevisar = rows.filter(revisar).length;

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700 }}>Tecidos (planilha)</h1>
      <p style={{ color: '#6b7280', margin: '4px 0 16px' }}>Preços salvos para a ficha de custo. Altere na própria célula; salva ao sair do campo.</p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {qtdRevisar > 0 && <Aviso tipo="atencao">{qtdRevisar} tecido(s) com preço para conferir (em amarelo): sem custo, venda menor que o custo ou mais de 8 vezes o custo.</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="🔎 Buscar tecido, código ou fornecedor" style={{ ...inp, flex: '1 1 240px', width: 'auto', padding: '9px 10px' }} />
        <input ref={arquivo} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); }} />
        <BtnSecondary disabled={ocupado} onClick={() => arquivo.current.click()}>{ocupado ? 'Importando...' : 'Importar planilha (CSV)'}</BtnSecondary>
        <BtnSecondary disabled={!rows.length} onClick={exportar}>Baixar planilha</BtnSecondary>
      </div>
      <Card style={{ padding: 12, marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {[['nome', 'Nome do novo tecido', 200], ['grupo', 'Grupo', 110], ['unidade', 'Unid.', 60], ['preco_custo', 'Custo (R$)', 100, 'number'], ['preco_venda', 'Venda (R$)', 100, 'number'], ['fornecedor', 'Fornecedor', 150]].map(([k, l, w, tipo]) => (
            <input key={k} type={tipo || 'text'} step="0.01" aria-label={l} placeholder={l} value={novo[k]} onChange={e => setNovo(n => ({ ...n, [k]: e.target.value }))} style={{ ...inp, flex: `1 1 ${w}px`, width: 'auto' }} />
          ))}
          <BtnPrimary small onClick={adicionar}>+ Cadastrar</BtnPrimary>
        </div>
      </Card>
      <Card style={{ padding: 0, overflow: 'auto', maxHeight: '65vh' }}>
        <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
          <thead><tr>{COLUNAS.map(([k, l, , w]) => <th key={k} style={{ position: 'sticky', top: 0, background: '#111', color: '#c4a45a', textAlign: 'left', padding: '8px 6px', minWidth: w, fontSize: 11, textTransform: 'uppercase' }}>{l}</th>)}<th style={{ position: 'sticky', top: 0, background: '#111' }} /></tr></thead>
          <tbody>
            {visiveis.map(r => (
              <tr key={r.id} style={{ background: revisar(r) ? '#fffbeb' : '#fff', borderBottom: '1px solid #f3f4f6' }}>
                {COLUNAS.map(([k, l, , , ehNum]) => <td key={k} style={{ padding: 3 }}><input type={ehNum ? 'number' : 'text'} step="0.01" aria-label={`${l}: ${r.nome}`} value={r[k] ?? ''} onChange={e => mudar(r.id, k, e.target.value)} onBlur={() => gravar(r, k, ehNum)} style={{ ...inp, background: 'transparent' }} /></td>)}
                <td style={{ padding: 3 }}><button type="button" title="Tirar da lista" onClick={() => arquivar(r)} style={{ border: 'none', background: 'none', color: '#dc2626', cursor: 'pointer' }}>✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: '#9ca3af' }}>Nenhum tecido encontrado.</div>}
      </Card>
      <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>{visiveis.length} de {rows.length} tecidos</div>
    </div>
  );
}
