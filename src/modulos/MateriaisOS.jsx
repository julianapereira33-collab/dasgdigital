// Contas dos materiais da OS (os_materiais). A tela fica em PlanilhaMateriais.jsx.
// As colunas cot2/cot3 são de registros antigos, quando havia até 3 cotações por item.

export const TIPOS_MATERIAL = { tecido: 'Tecido', forro: 'Forro', aviamento: 'Aviamento', enchimento: 'Enchimento / entretela', outro: 'Outro' };

// valor unitário usado no cálculo: a cotação escolhida; se não houver, a menor cotação preenchida
export function valorUnitario(m) {
  const cots = [m.cot1_valor, m.cot2_valor, m.cot3_valor];
  if (m.escolhida && cots[m.escolhida - 1] != null) return Number(cots[m.escolhida - 1]);
  const preenchidas = cots.filter(v => v != null && v !== '').map(Number);
  return preenchidas.length ? Math.min(...preenchidas) : 0;
}
export const custoMaterial = (m) => Number(m.metragem || 0) * valorUnitario(m);
export const fornecedorEscolhido = (m) => {
  const i = m.escolhida || [m.cot1_valor, m.cot2_valor, m.cot3_valor].map((v, k) => [v, k + 1]).filter(([v]) => v != null && v !== '').sort((a, b) => a[0] - b[0])[0]?.[1];
  return i ? m['cot' + i + '_fornecedor'] : null;
};
