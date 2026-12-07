// Planilha de formação de preço por peça (pedido da Ju, 07/12/2026).
// Duas planilhas, porque a formação de preço é diferente:
//  - Moda casual: material (tecidos + aviamentos) × fator (ela usa 3) ou (material + mão de obra) ÷ margem (ela usa 0,3).
//  - Moda festa: tecidos + aviamentos + horas (molde, corte, produção, atendimento, provas/consultorias, ajustes por prova)
//    + embalagens; + custo operacional (× 0,2); ÷ margem (0,3).
// Nas duas, o preço final pode ser digitado e a conta "de cima para baixo" mostra o que sobra de verdade:
// preço − taxa do cartão − imposto − material − confecção (− embalagens − operacional na festa) = lucro real.

export const num = (v) => Number(String(v ?? '').replace(',', '.')) || 0;

export const HORAS_FESTA = [
  ['molde', 'Hora molde'],
  ['corte', 'Hora corte'],
  ['producao', 'Hora produção'],
  ['atendimento', 'Hora atendimento'],
  ['provas', 'Horas provas e consultorias'],
];

const uid = () => Math.random().toString(36).slice(2, 9);
export const novoTecido = () => ({ id: uid(), produto_id: '', nome: '', cor: '', metros: '', valor_m: '' });
export const novoAviamento = () => ({ id: uid(), nome: '', qtd: 1, valor: '' });

export function novaPeca(modelo = 'festa', n = 1) {
  return {
    id: uid(), descricao: `Peça ${n}`, modelo,
    tecidos: modelo === 'festa' ? [novoTecido(), novoTecido(), novoTecido()] : [novoTecido(), novoTecido()],
    aviamentos: [novoAviamento()],
    // casual
    mao_obra: '', fator: 3, divisor_casual: 0.3, base_casual: 'fator',
    // festa
    horas: { molde: '', corte: '', producao: '', atendimento: '', provas: '' },
    ajustes: ['', '', ''], embalagens: '', op_fator: 0.2, divisor_festa: 0.3,
    preco_final: '',
  };
}

export function calcPeca(p, g) {
  const tecidos = (p.tecidos || []).reduce((s, t) => s + num(t.metros) * num(t.valor_m), 0);
  const aviamentos = (p.aviamentos || []).reduce((s, a) => s + num(a.qtd || 1) * num(a.valor), 0);
  const material = tecidos + aviamentos;
  const metros = (p.tecidos || []).reduce((s, t) => s + num(t.metros), 0);
  const taxaPct = num(g.taxa_cartao_pct) / 100, impostoPct = num(g.imposto_pct) / 100;
  let r;
  if (p.modelo === 'casual') {
    const confeccao = num(p.mao_obra);
    const porFator = material * num(p.fator);
    const custo = material + confeccao;
    const porMargem = num(p.divisor_casual) > 0 ? custo / num(p.divisor_casual) : 0;
    const sugerido = p.base_casual === 'margem' ? porMargem : porFator;
    r = { tecidos, aviamentos, material, metros, confeccao, custo, porFator, porMargem, sugerido, embalagens: 0, operacional: 0, horas: 0 };
  } else {
    const horasAjuste = (p.ajustes || []).reduce((s, h) => s + num(h), 0);
    const horas = HORAS_FESTA.reduce((s, [k]) => s + num(p.horas?.[k]), 0) + horasAjuste;
    const confeccao = horas * num(g.valor_hora);
    const embalagens = num(p.embalagens);
    const direto = material + confeccao + embalagens;
    const operacional = direto * num(p.op_fator);
    const custo = direto + operacional;
    const sugerido = num(p.divisor_festa) > 0 ? custo / num(p.divisor_festa) : 0;
    r = { tecidos, aviamentos, material, metros, horas, horasAjuste, confeccao, embalagens, direto, operacional, custo, sugerido };
  }
  const preco = num(p.preco_final) > 0 ? num(p.preco_final) : r.sugerido;
  const taxa = preco * taxaPct, imposto = preco * impostoPct;
  const lucro = preco - taxa - imposto - r.material - r.confeccao - r.embalagens - r.operacional;
  return { ...r, preco, taxa, imposto, lucro, margemReal: preco ? lucro / preco * 100 : 0, custoReal: preco - lucro };
}

export function calcOrcamento(orc) {
  const g = { taxa_cartao_pct: orc.taxa_cartao_pct, imposto_pct: orc.nota_pct, valor_hora: orc.valor_hora };
  const pecas = orc.ficha?.pecas || [];
  const cs = pecas.map(p => calcPeca(p, g));
  const soma = (k) => cs.reduce((s, c) => s + (c[k] || 0), 0);
  const precoFinal = soma('preco');
  return {
    porPeca: cs, materiais: soma('material'), maoDeObra: soma('confeccao'), custoTotal: soma('custoReal') - soma('taxa') - soma('imposto'),
    precoFinal, precoDinheiro: precoFinal * (1 - num(orc.desconto_dinheiro_pct) / 100), lucro: soma('lucro'), perda: 0, invalido: false,
  };
}
