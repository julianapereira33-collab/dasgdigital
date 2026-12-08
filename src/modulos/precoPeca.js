// Contas da ficha de formação de preço de uma peça de ateliê.
const n = (v) => Number(String(v ?? '').replace(',', '.')) || 0;

export const ETAPAS_HORAS = [
  ['horas_criacao', 'Atendimento, criação e croqui', 'ficha'],
  ['horas_molde', 'Modelagem / molde'],
  ['horas_corte', 'Corte'],
  ['horas_montagem', 'Montagem e costura'],
  ['horas_provas', 'Provas e ajustes'],
  ['horas_acabamento', 'Acabamento à mão / bordado próprio', 'ficha'],
  ['horas_passadoria', 'Passadoria e finalização', 'ficha'],
];

export function calcular(o, custoMateriais) {
  const f = o.ficha || {};
  const materiais = custoMateriais;
  const perda = materiais * n(f.perda_pct) / 100;
  const horas = ETAPAS_HORAS.reduce((s, [k, , onde]) => s + n(onde ? f[k] : o[k]), 0);
  const maoDeObra = horas * n(o.valor_hora);
  const terceiros = (f.terceiros || []).reduce((s, t) => s + n(t.valor), 0);
  const fixoHora = n(f.horas_mes) > 0 ? n(f.custo_fixo_mensal) / n(f.horas_mes) : 0;
  const fixo = fixoHora * horas;
  const outros = n(f.embalagem) + n(f.transporte) + n(o.outros_custos);
  const custoTotal = materiais + perda + maoDeObra + terceiros + fixo + outros;

  const imposto = n(o.nota_pct) / 100, comissao = n(f.comissao_pct) / 100;
  const taxas = n(o.taxa_cartao_pct) / 100 + imposto + comissao;
  const margem = n(o.margem_lucro_pct) / 100;
  const sobreVenda = f.margem_sobre === 'venda';
  // margem sobre a venda: o lucro é essa fatia do preço final; sobre o custo: acréscimo em cima do custo
  const divisor = sobreVenda ? 1 - taxas - margem : 1 - taxas;
  const invalido = divisor <= 0;
  const precoFinal = invalido ? 0 : (sobreVenda ? custoTotal : custoTotal * (1 + margem)) / divisor;
  const precoMinimo = taxas < 1 ? custoTotal / (1 - taxas) : 0;
  const precoDinheiro = precoFinal * (1 - n(o.desconto_dinheiro_pct) / 100);
  const lucro = invalido ? 0 : precoFinal * (1 - taxas) - custoTotal;
  const lucroDinheiro = invalido ? 0 : precoDinheiro * (1 - imposto - comissao) - custoTotal;
  const lucroPctVenda = precoFinal ? lucro / precoFinal * 100 : 0;
  return { materiais, perda, horas, maoDeObra, terceiros, fixoHora, fixo, outros, custoTotal, precoFinal, precoMinimo, precoDinheiro, lucro, lucroDinheiro, lucroPctVenda, invalido };
}
