import { erroDeSchema } from '../modulos/ui.jsx';

// Quem faz cada tarefa: uma ou várias pessoas e/ou um ou vários departamentos.
// Tarefas antigas só têm "responsavel" e "departamento" (um de cada): as funções abaixo leem os dois jeitos.

export const ehNota = (t) => t?.tipo === 'nota' || t?.origem === 'nota';
export const depsDe = (t) => (Array.isArray(t?.departamentos) && t.departamentos.length ? t.departamentos : [t?.departamento || 'adm']);
export const respsDe = (t) => (Array.isArray(t?.responsaveis) && t.responsaveis.length ? t.responsaveis : (t?.responsavel ? [t.responsavel] : []));

// A colaboradora ligada ao login (Cadastros > Usuários e departamentos > e-mail de acesso).
export const euColaboradora = (colaboradores = [], email = '') =>
  email ? colaboradores.find(c => c.ativo !== false && c.email && c.email.trim().toLowerCase() === email.trim().toLowerCase()) || null : null;

// "Minha" tarefa: estou entre as responsáveis, ou a tarefa foi dada ao meu departamento.
export const tarefaMinha = (t, eu) => !!eu && (respsDe(t).includes(eu.nome) || (!!eu.departamento && depsDe(t).includes(eu.departamento)));

// Nota é pessoal: cada login vê as suas (as antigas sem autor aparecem para todas).
export const notaMinha = (t, email = '') => !t.autor || !email || t.autor === email;

// Monta as colunas de atribuição. As listas novas só vão quando o banco já tem a migração 20261211180000.
export function linhaAtribuicao(departamentos = [], responsaveis = []) {
  const deps = departamentos.filter(Boolean), resps = responsaveis.filter(Boolean);
  return { departamento: deps[0] || 'adm', responsavel: resps[0] || null, departamentos: deps.length ? deps : ['adm'], responsaveis: resps };
}

// Salva e, se o banco ainda não tiver as colunas novas, tenta de novo sem elas (fica só o primeiro de cada).
export async function salvarComAtribuicao(montar, linha) {
  let r = await montar(linha);
  if (r.error && erroDeSchema(r.error)) {
    const { departamentos, responsaveis, ...antiga } = linha; // eslint-disable-line no-unused-vars
    r = await montar(antiga);
    if (!r.error) r.semListas = true;
  }
  return r;
}
