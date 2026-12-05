import { ETAPAS_HORAS } from './precoPeca.js';
import { Card, BtnSecondary, Aviso, Badge } from './ui.jsx';

// Formulário de formação de preço (depois dos materiais): mão de obra, terceiros, custos do ateliê, venda e resultado.
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const inp = { width: '100%', padding: '7px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
const rotulo = { fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 3 };
const grade = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 };
const TIPOS_PECA = ['Vestido de festa', 'Vestido de noiva', 'Vestido casual', 'Conjunto', 'Blusa / camisa', 'Saia', 'Calça', 'Blazer / casaco', 'Kaftan', 'Ajuste / reforma', 'Outra'];

export default function FichaPreco({ orc, set, calc, bloqueada, materiais, children }) {
  const f = orc.ficha || {};
  const setF = (k, v) => set('ficha', { ...f, [k]: v });
  const terceiros = f.terceiros || [];
  const mudarTerceiro = (i, k, v) => setF('terceiros', terceiros.map((t, j) => j === i ? { ...t, [k]: v } : t));

  // campo numérico; "extra" = guardado na ficha
  const num = (k, l, extra, ajuda) => (
    <label style={{ display: 'block' }}>
      <div style={rotulo}>{l}</div>
      <input type="number" step="0.01" min="0" aria-label={l} disabled={bloqueada} value={(extra ? f[k] : orc[k]) ?? ''} onChange={e => extra ? setF(k, e.target.value) : set(k, e.target.value)} style={inp} />
      {ajuda && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>{ajuda}</div>}
    </label>
  );
  const bloco = (titulo, conteudo, subtotal) => (
    <Card style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}><h3 style={{ fontWeight: 700 }}>{titulo}</h3>{subtotal != null && <b>{brl(subtotal)}</b>}</div>
      {conteudo}
    </Card>
  );
  const linha = (l, v, forte) => <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontWeight: forte ? 700 : 400, fontSize: forte ? 16 : 14 }}><span>{l}</span><span style={{ whiteSpace: 'nowrap' }}>{v}</span></div>;
  const parcelas = Number(orc.parcelas) || 1;

  return (
    <div>
      {bloco('1. A peça', (<>
        <div style={grade}>
          <label><div style={rotulo}>Tipo de peça</div><select aria-label="Tipo de peça" disabled={bloqueada} value={f.tipo_peca || ''} onChange={e => setF('tipo_peca', e.target.value)} style={inp}><option value="">Selecionar...</option>{TIPOS_PECA.map(t => <option key={t}>{t}</option>)}</select></label>
          {num('prazo_dias', 'Prazo de entrega (dias)', true)}
          <label><div style={rotulo}>Orçamento válido até</div><input type="date" aria-label="Validade" disabled={bloqueada} value={orc.validade || ''} onChange={e => set('validade', e.target.value)} style={inp} /></label>
        </div>
        <div style={{ ...rotulo, marginTop: 10 }}>Descrição da peça (vai no texto da cliente)</div>
        <textarea aria-label="Descrição da peça" rows={2} disabled={bloqueada} value={orc.descricao || ''} onChange={e => set('descricao', e.target.value)} style={{ ...inp, resize: 'vertical' }} />
      </>))}

      <h3 style={{ fontWeight: 700, margin: '4px 0 8px' }}>2. Materiais</h3>
      {materiais}
      <Card style={{ marginBottom: 14, marginTop: -8 }}>
        <div style={grade}>{num('perda_pct', 'Sobra e perda de corte %', true, `Acrescenta ${brl(calc.perda)} aos materiais`)}</div>
      </Card>

      {bloco('3. Mão de obra (horas)', (<>
        <div style={grade}>
          {num('valor_hora', 'Valor da hora (R$)')}
          {ETAPAS_HORAS.map(([k, l, onde]) => <div key={k}>{num(k, l, !!onde)}</div>)}
        </div>
        <div style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>{calc.horas} h × {brl(orc.valor_hora)}</div>
      </>), calc.maoDeObra)}

      {bloco('4. Serviços de terceiros', (<>
        {terceiros.length === 0 && <div style={{ fontSize: 13, color: '#9ca3af', marginBottom: 8 }}>Bordado, plissado, costureira externa, forrar botões...</div>}
        {terceiros.map((t, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <input aria-label={`Serviço ${i + 1}`} placeholder="Serviço / quem faz" disabled={bloqueada} value={t.descricao || ''} onChange={e => mudarTerceiro(i, 'descricao', e.target.value)} style={{ ...inp, flex: 1 }} />
            <input aria-label={`Valor do serviço ${i + 1}`} type="number" step="0.01" min="0" placeholder="R$" disabled={bloqueada} value={t.valor ?? ''} onChange={e => mudarTerceiro(i, 'valor', e.target.value)} style={{ ...inp, width: 120 }} />
            {!bloqueada && <BtnSecondary small onClick={() => setF('terceiros', terceiros.filter((_, j) => j !== i))}>Tirar</BtnSecondary>}
          </div>
        ))}
        {!bloqueada && <BtnSecondary small onClick={() => setF('terceiros', [...terceiros, { descricao: '', valor: '' }])}>+ Serviço</BtnSecondary>}
      </>), calc.terceiros)}

      {bloco('5. Custos do ateliê e outros', (
        <div style={grade}>
          {num('custo_fixo_mensal', 'Custo fixo do mês (R$)', true, 'Aluguel, luz, internet, sistemas, contador...')}
          {num('horas_mes', 'Horas de produção no mês', true, `${brl(calc.fixoHora)} por hora; nesta peça ${brl(calc.fixo)}`)}
          {num('embalagem', 'Embalagem, cabide, capa (R$)', true)}
          {num('transporte', 'Transporte / frete (R$)', true)}
          {num('outros_custos', 'Outros custos (R$)')}
        </div>), calc.fixo + calc.outros)}

      {bloco('6. Venda: lucro, taxas e pagamento', (
        <div style={grade}>
          {num('margem_lucro_pct', 'Lucro desejado %')}
          <label><div style={rotulo}>Lucro calculado sobre</div><select aria-label="Lucro calculado sobre" disabled={bloqueada} value={f.margem_sobre || 'custo'} onChange={e => setF('margem_sobre', e.target.value)} style={inp}><option value="custo">o custo da peça</option><option value="venda">o preço de venda</option></select></label>
          {num('taxa_cartao_pct', 'Taxa do cartão %')}
          {num('nota_pct', 'Imposto / nota fiscal %')}
          {num('comissao_pct', 'Comissão %', true)}
          {num('desconto_dinheiro_pct', 'Desconto à vista %')}
          {num('parcelas', 'Parcelas no cartão')}
        </div>))}

      <Card style={{ marginBottom: 14, border: '2px solid #c4a45a' }}>
        <h3 style={{ fontWeight: 700, marginBottom: 8 }}>Preço da peça</h3>
        {calc.invalido && <Aviso tipo="erro">Lucro e taxas somam 100% ou mais: não dá para formar o preço. Reduza algum percentual.</Aviso>}
        {linha('Materiais (com sobra)', brl(calc.materiais + calc.perda))}
        {linha(`Mão de obra (${calc.horas} h)`, brl(calc.maoDeObra))}
        {linha('Terceiros', brl(calc.terceiros))}
        {linha('Custo fixo do ateliê', brl(calc.fixo))}
        {linha('Outros custos', brl(calc.outros))}
        {linha('Custo total', brl(calc.custoTotal), true)}
        {linha('Preço mínimo (sem lucro)', brl(calc.precoMinimo))}
        {linha('Preço de venda (cartão)', brl(calc.precoFinal), true)}
        {linha(`À vista com ${Number(orc.desconto_dinheiro_pct) || 0}% de desconto`, brl(calc.precoDinheiro), true)}
        {parcelas > 1 && linha(`${parcelas}x de`, brl(calc.precoFinal / parcelas))}
        {linha(`Lucro no cartão (${calc.lucroPctVenda.toFixed(1).replace('.', ',')}% da venda)`, brl(calc.lucro))}
        {linha('Lucro à vista', brl(calc.lucroDinheiro))}
        {!calc.invalido && calc.lucroDinheiro < 0 && <div style={{ marginTop: 8 }}><Badge label="Atenção: à vista dá prejuízo" color="#dc2626" /></div>}
        <div style={{ marginTop: 14 }}>{children}</div>
      </Card>
    </div>
  );
}
