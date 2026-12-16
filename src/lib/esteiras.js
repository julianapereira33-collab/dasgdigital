import { supabase } from './supabaseClient.js';

// Esteiras de procedimento: cada atendimento (qualquer departamento, serviço ou produto)
// copia as etapas do modelo do seu tipo. A Ju marca feito, pula, anota, declina com motivo ou exclui,
// e o tempo de cada etapa fica registrado para análise.

export const DEPS_ESTEIRA = {
  atelie: 'Ateliê',
  consultoria: 'Consultoria',
  aluguel: 'Aluguel',
  textil: 'Têxtil',
  couture: 'Couture',
  pret_a_porter: 'Venda pronta entrega',
  escola: 'Escola',
  digital: 'Digital',
};

export const STATUS_ETAPA = {
  pendente: { rotulo: 'A fazer', cor: '#9ca3af' },
  andamento: { rotulo: 'Fazendo', cor: '#ca8a04' },
  feito: { rotulo: 'Feito', cor: '#16a34a' },
  pulado: { rotulo: 'Pulado', cor: '#6b7280' },
  declinado: { rotulo: 'Declinado', cor: '#b91c1c' },
};

export const ACOES = {
  agenda: 'Agendar',
  notas: 'Anotar',
  orcamento: 'Abrir orçamento',
  mensagem: 'Mandar WhatsApp',
  venda: 'Gerar venda',
  os: 'Abrir OS',
  compra: 'Compras',
  financeiro: 'Financeiro',
  feedback: 'Lembrete de feedback',
};

export const hojeISO = () => new Date().toLocaleDateString('sv-SE');
export const etapaAtual = (etapas) => etapas.find(e => e.status === 'andamento') || etapas.find(e => e.status === 'pendente') || null;
export const etapasFechadas = (etapas) => etapas.filter(e => ['feito', 'pulado', 'declinado'].includes(e.status)).length;
export const minutosEntre = (ini, fim = new Date()) => ini ? Math.max(0, Math.round((new Date(fim) - new Date(ini)) / 60000)) : null;
export const fmtMin = (m) => m == null ? '' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;

// Lista do que pode ser atendido: catálogo (serviços, infoprodutos, cursos) + produtos/tecidos cadastrados.
export async function carregarItensAtendimento() {
  const [cat, prod] = await Promise.all([
    supabase.from('catalogo_mestre').select('codigo,slug,nome,tipo_catalogo,grupo,preco,ativo').order('nome'),
    supabase.from('produtos').select('id,codigo,nome,categoria_produto').order('nome').limit(500),
  ]);
  const itens = [];
  (cat.data || []).forEach(c => itens.push({ chave: 'cat:' + (c.codigo || c.slug), tipo: c.tipo_catalogo === 'infoproduto' ? 'infoproduto' : ['curso', 'oficina', 'workshop'].includes(c.tipo_catalogo) ? 'curso' : 'servico', ref: c.codigo || c.slug, nome: c.nome, grupo: c.grupo, ativo: c.ativo, preco: c.preco }));
  (prod.data || []).forEach(p => itens.push({ chave: 'prod:' + p.id, tipo: 'produto', ref: p.codigo || p.id, nome: p.nome, grupo: p.categoria_produto || 'produto', ativo: true }));
  return { itens, erro: cat.error?.message || prod.error?.message || '' };
}

// Curadoria de Marcação e Curadoria Criativa: serviços do Ateliê no catálogo
const SERVICOS_DO_ATELIE = ['SRV-018', 'SRV-030'];
// Departamento sugerido pelo item escolhido
export function depSugerido(item) {
  if (!item) return '';
  if (item.tipo === 'infoproduto') return 'digital';
  if (item.tipo === 'curso') return 'escola';
  if (item.tipo === 'produto') return /tecido|tec-/i.test(`${item.grupo} ${item.ref}`) ? 'textil' : 'pret_a_porter';
  if (item.grupo === 'atelie' || SERVICOS_DO_ATELIE.includes(item.ref)) return 'atelie';
  return 'consultoria';
}

export async function abrirAtendimento({ cliente_id, departamento, modelo_id, item, titulo, data_evento, prioridade, obs }) {
  const { data: at, error } = await supabase.from('atendimentos').insert({
    cliente_id: cliente_id || null, departamento, modelo_id: modelo_id || null,
    item_tipo: item?.tipo || null, item_ref: item?.ref || null, item_nome: item?.nome || null,
    titulo: titulo || item?.nome || null, data_evento: data_evento || null, prioridade: prioridade || 'normal', obs: obs || null,
  }).select().single();
  if (error) return { error };
  if (modelo_id) {
    const { data: mods, error: e2 } = await supabase.from('esteira_modelo_etapas').select('*').eq('modelo_id', modelo_id).order('ordem');
    if (e2) return { data: at, error: e2 };
    const agora = new Date().toISOString();
    const linhas = (mods || []).map((m, i) => ({
      atendimento_id: at.id, ordem: i + 1, nome: m.nome, acao: m.acao, opcional: m.opcional,
      status: i === 0 ? 'andamento' : 'pendente', iniciado_em: i === 0 ? agora : null,
    }));
    if (linhas.length) {
      const { error: e3 } = await supabase.from('atendimento_etapas').insert(linhas);
      if (e3) return { data: at, error: e3 };
    }
  }
  return { data: at, error: null };
}

// Fecha uma etapa (feito/pulado/declinado) e já começa a próxima a fazer, para o tempo contar sozinho.
export async function fecharEtapa(etapa, etapas, status, extra = {}) {
  const agora = new Date().toISOString();
  const minutos = extra.minutos != null ? extra.minutos : (status === 'feito' ? minutosEntre(etapa.iniciado_em, agora) : null);
  const { error } = await supabase.from('atendimento_etapas').update({ status, concluido_em: agora, minutos, ...extra }).eq('id', etapa.id);
  if (error) return { error };
  const prox = etapas.filter(e => e.ordem > etapa.ordem && e.status === 'pendente').sort((a, b) => a.ordem - b.ordem)[0];
  if (prox && !etapas.some(e => e.id !== etapa.id && e.status === 'andamento')) {
    await supabase.from('atendimento_etapas').update({ status: 'andamento', iniciado_em: agora }).eq('id', prox.id);
  }
  await supabase.from('atendimentos').update({ updated_at: agora }).eq('id', etapa.atendimento_id);
  return { error: null, proxima: prox || null };
}
