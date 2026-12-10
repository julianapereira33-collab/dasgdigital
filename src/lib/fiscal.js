// Regras de cadastro fiscal da cliente (padrão NF-e / Bling), usadas em Clientes e no pedido de venda.
const soDig = (s) => String(s || '').replace(/\D/g, '');
// CPF/CNPJ num campo só: o cadastro mostra um documento; por baixo vai para cpf ou cnpj (como no Bling).
export const docDe = (c) => (c?.tipo_pessoa === 'J' ? c.cnpj || c.cpf : c?.cpf || c?.cnpj) || '';
// Converte o campo "doc" do formulário em cpf/cnpj (14 dígitos = CNPJ e pessoa jurídica).
export const comDoc = (form) => {
  const { doc, ...resto } = form;
  if (doc === undefined) return resto;
  const d = soDig(doc);
  if (d.length === 14) return { ...resto, cnpj: doc, tipo_pessoa: resto.tipo_pessoa === 'E' ? 'E' : 'J' };
  if (resto.tipo_pessoa === 'J' && !d) return { ...resto, cnpj: null };
  return { ...resto, cpf: doc || null, ...(resto.tipo_pessoa === 'J' && d.length === 11 ? { tipo_pessoa: 'F' } : {}) };
};
// Cadastro pronto para nota fiscal/etiqueta: documento + endereço estruturado (padrão NF-e/Bling).
export const faltasFiscais = (c) => {
  const f = [];
  const doc = soDig(c.doc !== undefined ? c.doc : docDe(c));
  if (c.tipo_pessoa !== 'E' && !(doc.length === 11 || doc.length === 14)) f.push(c.tipo_pessoa === 'J' ? 'CNPJ' : 'CPF');
  if (c.tipo_pessoa === 'J' && !c.razao_social) f.push('razão social');
  if (soDig(c.cep).length !== 8) f.push('CEP');
  if (!c.logradouro) f.push('rua');
  if (!c.numero) f.push('número');
  if (!c.bairro) f.push('bairro');
  if (!c.cidade) f.push('cidade');
  if (!c.uf) f.push('UF');
  return f;
};
