// Importação da planilha de contatos exportada pelo Bling (Cadastros › Clientes e Fornecedores › Exportar, CSV).
// Funções puras: lê o CSV, mapeia as colunas do Bling para a tabela clientes e decide, para cada linha,
// se é cliente nova, se completa um cadastro que já existe ou se fica de fora. Nada aqui grava no banco.
import { digitos, mesmoTelefone } from './contato.js';

// Lê o arquivo como UTF-8; se não for UTF-8 válido (o Bling às vezes exporta em Windows-1252), tenta Latin-1.
export function decodificar(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^﻿/, ''); }
  catch { return new TextDecoder('windows-1252').decode(buffer); }
}

// CSV com aspas, quebra de linha dentro de campo e separador detectado (; , ou tab).
export function lerCSV(texto) {
  const primeira = texto.split(/\r?\n/, 1)[0] || '';
  const conta = (c) => primeira.split(c).length - 1;
  const sep = [';', ',', '\t'].sort((a, b) => conta(b) - conta(a))[0];
  const linhas = []; let linha = []; let campo = ''; let aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (aspas) {
      if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some(v => v.trim() !== '')) linhas.push(linha);
      linha = [];
    } else campo += ch;
  }
  linha.push(campo);
  if (linha.some(v => v.trim() !== '')) linhas.push(linha);
  const [cab = [], ...resto] = linhas;
  return { cabecalho: cab.map(c => c.trim()), linhas: resto };
}

const chave = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Nome da coluna no Bling (sem acento, espaço ou pontuação) → campo interno. A primeira que existir vence.
const COLUNAS = {
  bling_id: ['id', 'idcontato'],
  nome: ['nome', 'nomerazaosocial', 'razaosocial', 'nomecompleto'],
  fantasia: ['fantasia', 'nomefantasia'],
  tipo: ['tipopessoa', 'tipodepessoa', 'pessoa'],
  doc: ['cnpjcpf', 'cpfcnpj', 'cpf', 'cnpj', 'documento', 'numerodocumento'],
  ierg: ['ierg', 'rgie', 'ie', 'rg', 'inscricaoestadual'],
  logradouro: ['endereco', 'logradouro', 'rua'],
  numero: ['numero', 'nro', 'n'],
  complemento: ['complemento'],
  bairro: ['bairro'],
  cep: ['cep'],
  cidade: ['cidade', 'municipio'],
  uf: ['uf', 'estado'],
  celular: ['celular', 'fonecelular', 'whatsapp'],
  fone: ['fone', 'telefone', 'telefone1'],
  email: ['email', 'emailprincipal', 'emailparaenvionfe'],
  nascimento: ['datanascimento', 'datadenascimento', 'nascimento', 'dataaniversario'],
  obs: ['observacoes', 'observacao', 'obs'],
  tipos: ['tiposdecontato', 'tipodecontato', 'tiposcontato', 'tipocontato', 'tipo'],
  situacao: ['situacao', 'status'],
  contribuinte: ['contribuinte', 'indicadorie', 'contribuinteicms'],
};

export function mapearColunas(cabecalho) {
  const idx = {}; const k = cabecalho.map(chave);
  for (const [campo, nomes] of Object.entries(COLUNAS)) {
    for (const n of nomes) { const i = k.indexOf(n); if (i >= 0) { idx[campo] = i; break; } }
  }
  return idx;
}

const limpo = (v) => { const s = String(v ?? '').trim(); return s === '' || s === '-' ? null : s; };
function dataISO(v) {
  const s = limpo(v); if (!s) return null;
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
function tipoPessoa(v, doc) {
  const t = chave(v);
  if (t.startsWith('j')) return 'J';
  if (t.startsWith('e')) return 'E';
  if (t.startsWith('f')) return 'F';
  return doc.length === 14 ? 'J' : 'F';
}
function formatarCEP(v) { const d = digitos(v); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : limpo(v); }

// Uma linha do Bling → campos da tabela clientes (só os preenchidos) + chaves de comparação.
export function linhaParaCliente(linha, idx) {
  const g = (c) => (idx[c] === undefined ? null : limpo(linha[idx[c]]));
  const doc = digitos(g('doc'));
  const tp = tipoPessoa(g('tipo'), doc);
  const tel = g('celular') || g('fone');
  const outroTel = g('celular') && g('fone') && digitos(g('fone')) !== digitos(g('celular')) ? g('fone') : null;
  const contrib = (g('contribuinte') || '').match(/^[129]/)?.[0] || null;
  const endereco = [g('logradouro'), g('numero'), g('complemento'), g('bairro'), g('cidade') && g('uf') ? `${g('cidade')}/${g('uf')}` : g('cidade')].filter(Boolean).join(', ') || null;
  const obs = [g('obs'), outroTel ? `Outro telefone (Bling): ${outroTel}` : null].filter(Boolean).join('\n') || null;
  const c = {
    nome: g('nome') || g('fantasia'),
    apelido: g('fantasia') && g('fantasia') !== g('nome') ? g('fantasia') : null,
    tipo_pessoa: tp,
    cpf: tp !== 'J' && doc.length === 11 ? doc : null,
    cnpj: tp === 'J' && doc.length === 14 ? doc : null,
    razao_social: tp === 'J' ? g('nome') : null,
    rg: tp !== 'J' ? g('ierg') : null,
    ie: tp === 'J' ? g('ierg') : null,
    contribuinte_icms: contrib,
    telefone: tel,
    email: g('email') ? g('email').split(/[;,\s]+/)[0].toLowerCase() : null,
    nascimento: dataISO(g('nascimento')),
    cep: formatarCEP(g('cep')),
    logradouro: g('logradouro'), numero: g('numero'), complemento: g('complemento'), bairro: g('bairro'),
    cidade: g('cidade'), uf: g('uf') ? g('uf').toUpperCase().slice(0, 2) : null,
    endereco, obs,
    bling_id: g('bling_id'),
  };
  for (const k of Object.keys(c)) if (c[k] == null) delete c[k];
  return { cliente: c, tipos: g('tipos') || '', situacao: g('situacao') || '' };
}

// Só cliente: tira quem no Bling é apenas fornecedor ou transportadora (se a coluna existir).
export const ehSoFornecedor = (tipos) => {
  const t = chave(tipos);
  return !!t && !t.includes('cliente') && (t.includes('fornecedor') || t.includes('transportador'));
};

const docDe = (c) => digitos(c.cpf) || digitos(c.cnpj);
const emailDe = (c) => String(c.email || '').trim().toLowerCase();

// Procura a cliente já cadastrada: id do Bling, CPF/CNPJ, e-mail e telefone (8 últimos dígitos, a mesma regra do "Nova cliente").
export function acharExistente(novo, existentes) {
  const d = docDe(novo), e = emailDe(novo);
  const testes = [
    [novo.bling_id, x => x.bling_id && String(x.bling_id) === String(novo.bling_id), 'id do Bling'],
    [d, x => docDe(x) === d, d.length === 14 ? 'CNPJ' : 'CPF'],
    [e, x => emailDe(x) === e, 'e-mail'],
    [novo.telefone, x => mesmoTelefone(x.telefone, novo.telefone), 'telefone'],
  ];
  for (const [tem, igual, por] of testes) {
    if (!tem) continue;
    const c = existentes.find(igual);
    if (c) return { c, por };
  }
  return null;
}

// Campos que o Bling completa num cadastro existente: só os que estão vazios no CRM. Nunca sobrescreve.
const CAMPOS_COMPLETAR = ['tipo_pessoa', 'cpf', 'cnpj', 'razao_social', 'rg', 'ie', 'telefone', 'email', 'nascimento', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'endereco', 'apelido', 'bling_id'];
export function completar(existente, novo) {
  const upd = {};
  for (const k of CAMPOS_COMPLETAR) {
    if (novo[k] == null) continue;
    const atual = existente[k];
    if (k === 'tipo_pessoa') { if (!atual || (atual === 'F' && novo.tipo_pessoa !== 'F' && !existente.cpf)) { if (atual !== novo.tipo_pessoa) upd[k] = novo[k]; } continue; }
    if (atual == null || String(atual).trim() === '') upd[k] = novo[k];
  }
  return upd;
}

// Monta o plano completo, sem gravar nada.
export function planejar(texto, existentes, { incluirFornecedores = false } = {}) {
  const { cabecalho, linhas } = lerCSV(texto);
  const idx = mapearColunas(cabecalho);
  const plano = { colunas: idx, cabecalho, total: linhas.length, novas: [], completar: [], iguais: [], repetidas: [], semNome: [], fornecedores: [] };
  if (idx.nome === undefined) return { ...plano, erro: 'Não encontrei a coluna "Nome" na planilha. Confira se é a exportação de contatos do Bling em CSV.' };
  const jaVistas = []; // linhas já aceitas desta planilha, para não importar a mesma pessoa duas vezes
  for (const linha of linhas) {
    const { cliente, tipos } = linhaParaCliente(linha, idx);
    if (!cliente.nome) { plano.semNome.push(cliente); continue; }
    if (!incluirFornecedores && ehSoFornecedor(tipos)) { plano.fornecedores.push(cliente); continue; }
    const repetida = acharExistente(cliente, jaVistas);
    if (repetida) { plano.repetidas.push({ cliente, igualA: repetida.c, por: repetida.por }); continue; }
    jaVistas.push(cliente);
    const achou = acharExistente(cliente, existentes);
    if (achou) {
      const upd = completar(achou.c, cliente);
      if (Object.keys(upd).length) plano.completar.push({ existente: achou.c, por: achou.por, upd, cliente });
      else plano.iguais.push({ existente: achou.c, por: achou.por, cliente });
    } else plano.novas.push({ ...cliente, origem: 'bling' });
  }
  return plano;
}
