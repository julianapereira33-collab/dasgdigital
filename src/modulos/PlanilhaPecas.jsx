import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { HORAS_FESTA, calcPeca, novaPeca, novoTecido, novoAviamento, num } from './precoPlanilha.js';

// Orçamento em linhas, como planilha. Uma ou mais peças; cada peça é Moda festa ou Moda casual.
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v) => `${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

const td = { padding: '4px 8px', borderBottom: '1px solid #eef0f2', fontSize: 13, verticalAlign: 'middle' };
const tdNum = { ...td, textAlign: 'right', whiteSpace: 'nowrap' };
const inp = { width: '100%', padding: '5px 7px', border: '1px solid #d1d5db', borderRadius: 4, fontSize: 13, background: '#fff' };
const inpNum = { ...inp, textAlign: 'right' };
const secao = { ...td, background: '#111', color: '#c4a45a', fontWeight: 700, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 };
const sub = { ...td, background: '#f9fafb', fontWeight: 700 };
const btnMini = { border: '1px dashed #c4a45a', background: '#fff', color: '#9a7a2c', borderRadius: 4, padding: '3px 10px', fontSize: 12, cursor: 'pointer' };
const btnX = { border: 'none', background: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 14 };

function Num({ value, onChange, dis, w }) {
  return <input inputMode="decimal" value={value ?? ''} disabled={dis} onChange={e => onChange(e.target.value)} style={{ ...inpNum, width: w || '100%' }} />;
}

export default function PlanilhaPecas({ orc, set, bloqueada }) {
  const [tecidosCad, setTecidosCad] = useState([]);
  useEffect(() => {
    supabase.from('produtos').select('id,codigo,nome,cor,preco_custo,preco_venda,categoria_produto')
      .or('categoria_produto.like.Tecidos>>*,codigo.like.TEC-*').order('nome')
      .then(({ data }) => setTecidosCad(data || []));
  }, []);

  const ficha = orc.ficha || {};
  const pecas = ficha.pecas || [];
  const g = { taxa_cartao_pct: orc.taxa_cartao_pct, imposto_pct: orc.nota_pct, valor_hora: orc.valor_hora };
  const salvarPecas = (lista) => set('ficha', { ...ficha, pecas: lista });
  const mudarPeca = (id, fn) => salvarPecas(pecas.map(p => p.id === id ? fn(p) : p));
  const dis = bloqueada;

  const calcs = pecas.map(p => calcPeca(p, g));
  const total = calcs.reduce((s, c) => s + c.preco, 0);
  const lucroTotal = calcs.reduce((s, c) => s + c.lucro, 0);

  return (
    <div>
      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #e5e7eb', marginBottom: 14 }}>
        <tbody>
          <tr><td colSpan={4} style={secao}>Parâmetros do orçamento (valem para todas as peças)</td></tr>
          <tr>
            <td style={td}>Valor da hora (R$)</td><td style={td}><Num value={orc.valor_hora} onChange={v => set('valor_hora', v)} dis={dis} w={110} /></td>
            <td style={td}>Taxa do cartão (%)</td><td style={td}><Num value={orc.taxa_cartao_pct} onChange={v => set('taxa_cartao_pct', v)} dis={dis} w={110} /></td>
          </tr>
          <tr>
            <td style={td}>Imposto / nota (%)</td><td style={td}><Num value={orc.nota_pct} onChange={v => set('nota_pct', v)} dis={dis} w={110} /></td>
            <td style={td}>Desconto à vista (%)</td><td style={td}><Num value={orc.desconto_dinheiro_pct} onChange={v => set('desconto_dinheiro_pct', v)} dis={dis} w={110} /></td>
          </tr>
          <tr>
            <td style={td}>Parcelas no cartão</td><td style={td}><Num value={orc.parcelas} onChange={v => set('parcelas', v)} dis={dis} w={110} /></td>
            <td style={td}>Validade</td><td style={td}><input type="date" value={orc.validade || ''} disabled={dis} onChange={e => set('validade', e.target.value)} style={{ ...inp, width: 150 }} /></td>
          </tr>
          <tr><td style={td}>Descrição geral (vai no texto)</td><td colSpan={3} style={td}><input value={orc.descricao || ''} disabled={dis} onChange={e => set('descricao', e.target.value)} style={inp} /></td></tr>
        </tbody>
      </table>

      {pecas.map((p, i) => <Peca key={p.id} p={p} c={calcs[i]} g={g} n={i + 1} tecidosCad={tecidosCad} dis={dis}
        mudar={(fn) => mudarPeca(p.id, fn)} remover={() => { if (window.confirm(`Tirar "${p.descricao}" do orçamento?`)) salvarPecas(pecas.filter(x => x.id !== p.id)); }} />)}

      {!dis && <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <button type="button" style={btnMini} onClick={() => salvarPecas([...pecas, novaPeca('festa', pecas.length + 1)])}>+ Peça moda festa</button>
        <button type="button" style={btnMini} onClick={() => salvarPecas([...pecas, novaPeca('casual', pecas.length + 1)])}>+ Peça moda casual</button>
      </div>}

      {pecas.length > 0 && <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #e5e7eb', marginBottom: 14 }}>
        <tbody>
          <tr><td colSpan={3} style={secao}>Total do orçamento</td></tr>
          {pecas.map((p, i) => <tr key={p.id}><td style={td}>{p.descricao || `Peça ${i + 1}`}</td><td style={{ ...td, color: '#6b7280' }}>{p.modelo === 'casual' ? 'Moda casual' : 'Moda festa'} · margem real {pct(calcs[i].margemReal)}</td><td style={tdNum}>{brl(calcs[i].preco)}</td></tr>)}
          <tr><td style={sub}>Total no cartão</td><td style={sub} /><td style={{ ...sub, textAlign: 'right' }}>{brl(total)}</td></tr>
          <tr><td style={td}>À vista (−{pct(orc.desconto_dinheiro_pct)})</td><td style={td} /><td style={tdNum}>{brl(total * (1 - num(orc.desconto_dinheiro_pct) / 100))}</td></tr>
          <tr><td style={td}>Lucro real somado</td><td style={{ ...td, color: '#6b7280' }}>{total ? pct(lucroTotal / total * 100) : ''}</td><td style={{ ...tdNum, fontWeight: 700, color: lucroTotal < 0 ? '#b91c1c' : '#15803d' }}>{brl(lucroTotal)}</td></tr>
        </tbody>
      </table>}
    </div>
  );
}

function Peca({ p, c, g, n, tecidosCad, dis, mudar, remover }) {
  const festa = p.modelo !== 'casual';
  const setP = (k, v) => mudar(x => ({ ...x, [k]: v }));
  const setLinha = (lista, id, k, v) => mudar(x => ({ ...x, [lista]: x[lista].map(l => l.id === id ? { ...l, [k]: v } : l) }));
  const escolherTecido = (id, prodId) => {
    const t = tecidosCad.find(x => x.id === prodId);
    mudar(x => ({ ...x, tecidos: x.tecidos.map(l => l.id !== id ? l : t ? { ...l, produto_id: t.id, nome: t.nome || t.codigo, cor: l.cor || t.cor || '', valor_m: l.valor_m || t.preco_custo || t.preco_venda || '' } : { ...l, produto_id: '' }) }));
  };

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', border: '1px solid #e5e7eb', marginBottom: 14 }}>
      <colgroup><col /><col style={{ width: 120 }} /><col style={{ width: 90 }} /><col style={{ width: 110 }} /><col style={{ width: 120 }} /><col style={{ width: 30 }} /></colgroup>
      <tbody>
        <tr>
          <td colSpan={6} style={{ ...secao, padding: '8px' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>Peça {n}</span>
              <input value={p.descricao} disabled={dis} onChange={e => setP('descricao', e.target.value)} placeholder="Descrição da peça" style={{ ...inp, flex: '1 1 240px', textTransform: 'none', fontWeight: 600 }} />
              <select value={p.modelo} disabled={dis} onChange={e => setP('modelo', e.target.value)} style={{ ...inp, width: 150, textTransform: 'none' }}>
                <option value="festa">Moda festa</option><option value="casual">Moda casual</option>
              </select>
              {!dis && <button type="button" onClick={remover} style={{ ...btnX, color: '#c4a45a' }} title="Tirar a peça">✕</button>}
            </div>
          </td>
        </tr>

        <tr style={{ color: '#6b7280', fontSize: 11, textTransform: 'uppercase' }}>
          <td style={td}>Tecido (do cadastro ou manual)</td><td style={td}>Cor</td><td style={{ ...td, textAlign: 'right' }}>Metros</td><td style={{ ...td, textAlign: 'right' }}>R$ / metro</td><td style={{ ...td, textAlign: 'right' }}>Total</td><td style={td} />
        </tr>
        {p.tecidos.map((t, i) => (
          <tr key={t.id}>
            <td style={td}>
              <div style={{ display: 'flex', gap: 6 }}>
                <select value={t.produto_id || ''} disabled={dis} onChange={e => escolherTecido(t.id, e.target.value)} style={{ ...inp, width: 150 }} aria-label={`Tecido ${i + 1} do cadastro`}>
                  <option value="">Manual</option>
                  {tecidosCad.map(x => <option key={x.id} value={x.id}>{x.codigo ? x.codigo + ' · ' : ''}{x.nome}</option>)}
                </select>
                <input value={t.nome} disabled={dis} onChange={e => setLinha('tecidos', t.id, 'nome', e.target.value)} placeholder={`Tecido ${i + 1}`} style={inp} />
              </div>
            </td>
            <td style={td}><input value={t.cor} disabled={dis} onChange={e => setLinha('tecidos', t.id, 'cor', e.target.value)} style={inp} /></td>
            <td style={td}><Num value={t.metros} onChange={v => setLinha('tecidos', t.id, 'metros', v)} dis={dis} /></td>
            <td style={td}><Num value={t.valor_m} onChange={v => setLinha('tecidos', t.id, 'valor_m', v)} dis={dis} /></td>
            <td style={tdNum}>{brl(num(t.metros) * num(t.valor_m))}</td>
            <td style={td}>{!dis && <button type="button" style={btnX} onClick={() => mudar(x => ({ ...x, tecidos: x.tecidos.filter(l => l.id !== t.id) }))}>✕</button>}</td>
          </tr>
        ))}
        {!dis && <tr><td colSpan={6} style={td}><button type="button" style={btnMini} onClick={() => mudar(x => ({ ...x, tecidos: [...x.tecidos, novoTecido()] }))}>+ Tecido</button></td></tr>}

        <tr style={{ color: '#6b7280', fontSize: 11, textTransform: 'uppercase' }}>
          <td style={td}>Aviamentos</td><td style={td} /><td style={{ ...td, textAlign: 'right' }}>Qtd</td><td style={{ ...td, textAlign: 'right' }}>R$ unitário</td><td style={{ ...td, textAlign: 'right' }}>Total</td><td style={td} />
        </tr>
        {p.aviamentos.map(a => (
          <tr key={a.id}>
            <td colSpan={2} style={td}><input value={a.nome} disabled={dis} onChange={e => setLinha('aviamentos', a.id, 'nome', e.target.value)} placeholder="Zíper, botões, renda, bojo..." style={inp} /></td>
            <td style={td}><Num value={a.qtd} onChange={v => setLinha('aviamentos', a.id, 'qtd', v)} dis={dis} /></td>
            <td style={td}><Num value={a.valor} onChange={v => setLinha('aviamentos', a.id, 'valor', v)} dis={dis} /></td>
            <td style={tdNum}>{brl(num(a.qtd || 1) * num(a.valor))}</td>
            <td style={td}>{!dis && <button type="button" style={btnX} onClick={() => mudar(x => ({ ...x, aviamentos: x.aviamentos.filter(l => l.id !== a.id) }))}>✕</button>}</td>
          </tr>
        ))}
        {!dis && <tr><td colSpan={6} style={td}><button type="button" style={btnMini} onClick={() => mudar(x => ({ ...x, aviamentos: [...x.aviamentos, novoAviamento()] }))}>+ Aviamento</button></td></tr>}
        <tr><td colSpan={2} style={sub}>Material (tecidos + aviamentos)</td><td style={{ ...sub, textAlign: 'right' }}>{c.metros ? c.metros.toLocaleString('pt-BR') + ' m' : ''}</td><td style={sub} /><td style={{ ...sub, textAlign: 'right' }}>{brl(c.material)}</td><td style={sub} /></tr>

        {festa ? <>
          <tr style={{ color: '#6b7280', fontSize: 11, textTransform: 'uppercase' }}>
            <td colSpan={2} style={td}>Mão de obra</td><td style={{ ...td, textAlign: 'right' }}>Horas</td><td style={{ ...td, textAlign: 'right' }}>R$ / hora</td><td style={{ ...td, textAlign: 'right' }}>Total</td><td style={td} />
          </tr>
          {HORAS_FESTA.map(([k, rot]) => (
            <tr key={k}>
              <td colSpan={2} style={td}>{rot}</td>
              <td style={td}><Num value={p.horas?.[k]} onChange={v => mudar(x => ({ ...x, horas: { ...x.horas, [k]: v } }))} dis={dis} /></td>
              <td style={tdNum}>{brl(g.valor_hora)}</td>
              <td style={tdNum}>{brl(num(p.horas?.[k]) * num(g.valor_hora))}</td><td style={td} />
            </tr>
          ))}
          {(p.ajustes || []).map((h, i) => (
            <tr key={'aj' + i}>
              <td colSpan={2} style={td}>Horas de ajuste na {i + 1}ª prova</td>
              <td style={td}><Num value={h} onChange={v => mudar(x => ({ ...x, ajustes: x.ajustes.map((y, j) => j === i ? v : y) }))} dis={dis} /></td>
              <td style={tdNum}>{brl(g.valor_hora)}</td>
              <td style={tdNum}>{brl(num(h) * num(g.valor_hora))}</td>
              <td style={td}>{!dis && <button type="button" style={btnX} onClick={() => mudar(x => ({ ...x, ajustes: x.ajustes.filter((_, j) => j !== i) }))}>✕</button>}</td>
            </tr>
          ))}
          {!dis && <tr><td colSpan={6} style={td}><button type="button" style={btnMini} onClick={() => mudar(x => ({ ...x, ajustes: [...(x.ajustes || []), ''] }))}>+ Prova</button></td></tr>}
          <tr><td colSpan={2} style={sub}>Mão de obra</td><td style={{ ...sub, textAlign: 'right' }}>{c.horas.toLocaleString('pt-BR')} h</td><td style={sub} /><td style={{ ...sub, textAlign: 'right' }}>{brl(c.confeccao)}</td><td style={sub} /></tr>
          <tr><td colSpan={4} style={td}>Embalagens</td><td style={td}><Num value={p.embalagens} onChange={v => setP('embalagens', v)} dis={dis} /></td><td style={td} /></tr>
          <tr><td colSpan={4} style={sub}>Custo direto (material + mão de obra + embalagens)</td><td style={{ ...sub, textAlign: 'right' }}>{brl(c.direto)}</td><td style={sub} /></tr>
          <tr><td colSpan={3} style={td}>Custo operacional (× sobre o custo direto)</td><td style={td}><Num value={p.op_fator} onChange={v => setP('op_fator', v)} dis={dis} /></td><td style={tdNum}>{brl(c.operacional)}</td><td style={td} /></tr>
          <tr><td colSpan={4} style={sub}>Custo total</td><td style={{ ...sub, textAlign: 'right' }}>{brl(c.custo)}</td><td style={sub} /></tr>
          <tr><td colSpan={3} style={td}>Preço sugerido = custo total ÷ margem</td><td style={td}><Num value={p.divisor_festa} onChange={v => setP('divisor_festa', v)} dis={dis} /></td><td style={{ ...tdNum, fontWeight: 700 }}>{brl(c.sugerido)}</td><td style={td} /></tr>
        </> : <>
          <tr><td colSpan={4} style={td}>Mão de obra (confecção)</td><td style={td}><Num value={p.mao_obra} onChange={v => setP('mao_obra', v)} dis={dis} /></td><td style={td} /></tr>
          <tr>
            <td colSpan={3} style={td}><label><input type="radio" checked={p.base_casual !== 'margem'} disabled={dis} onChange={() => setP('base_casual', 'fator')} /> Material × fator</label></td>
            <td style={td}><Num value={p.fator} onChange={v => setP('fator', v)} dis={dis} /></td><td style={tdNum}>{brl(c.porFator)}</td><td style={td} />
          </tr>
          <tr>
            <td colSpan={3} style={td}><label><input type="radio" checked={p.base_casual === 'margem'} disabled={dis} onChange={() => setP('base_casual', 'margem')} /> (Material + mão de obra) ÷ margem</label></td>
            <td style={td}><Num value={p.divisor_casual} onChange={v => setP('divisor_casual', v)} dis={dis} /></td><td style={tdNum}>{brl(c.porMargem)}</td><td style={td} />
          </tr>
          <tr><td colSpan={4} style={sub}>Preço sugerido</td><td style={{ ...sub, textAlign: 'right' }}>{brl(c.sugerido)}</td><td style={sub} /></tr>
        </>}

        <tr><td colSpan={6} style={{ ...secao, background: '#374151', color: '#fff' }}>Preço final e custo real (de cima para baixo)</td></tr>
        <tr><td colSpan={4} style={{ ...td, fontWeight: 700 }}>Preço final <span style={{ fontWeight: 400, color: '#6b7280' }}>(vazio = usa o sugerido; digite para recalcular)</span></td>
          <td style={td}><input inputMode="decimal" value={p.preco_final ?? ''} disabled={dis} placeholder={c.sugerido.toFixed(2)} onChange={e => setP('preco_final', e.target.value)} style={{ ...inpNum, fontWeight: 700 }} /></td><td style={td} /></tr>
        <tr><td colSpan={4} style={td}>− Taxa do cartão ({pct(g.taxa_cartao_pct)})</td><td style={tdNum}>{brl(c.taxa)}</td><td style={td} /></tr>
        <tr><td colSpan={4} style={td}>− Imposto ({pct(g.imposto_pct)})</td><td style={tdNum}>{brl(c.imposto)}</td><td style={td} /></tr>
        <tr><td colSpan={4} style={td}>− Material</td><td style={tdNum}>{brl(c.material)}</td><td style={td} /></tr>
        <tr><td colSpan={4} style={td}>− Confecção (mão de obra)</td><td style={tdNum}>{brl(c.confeccao)}</td><td style={td} /></tr>
        {festa && <tr><td colSpan={4} style={td}>− Embalagens</td><td style={tdNum}>{brl(c.embalagens)}</td><td style={td} /></tr>}
        {festa && <tr><td colSpan={4} style={td}>− Custo operacional</td><td style={tdNum}>{brl(c.operacional)}</td><td style={td} /></tr>}
        <tr><td colSpan={4} style={sub}>Custo real da peça</td><td style={{ ...sub, textAlign: 'right' }}>{brl(c.custoReal)}</td><td style={sub} /></tr>
        <tr><td colSpan={4} style={{ ...sub, background: c.lucro < 0 ? '#fef2f2' : '#f0fdf4' }}>= Lucro real · margem real {pct(c.margemReal)}</td>
          <td style={{ ...sub, textAlign: 'right', background: c.lucro < 0 ? '#fef2f2' : '#f0fdf4', color: c.lucro < 0 ? '#b91c1c' : '#15803d' }}>{brl(c.lucro)}</td><td style={{ ...sub, background: c.lucro < 0 ? '#fef2f2' : '#f0fdf4' }} /></tr>
      </tbody>
    </table>
  );
}
