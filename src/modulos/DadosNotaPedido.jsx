import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Aviso, NomeCliente } from './ui.jsx';
import { faltasFiscais, docDe, comDoc } from '../lib/fiscal.js';

// "Dados para nota" do pedido de venda: tudo que a NF-e pede além dos itens (padrão Bling).
// Cliente (destinatário), operação, frete/transporte, volumes, entrega, pagamento e informações adicionais.

export const NATUREZAS = ['Venda de mercadoria', 'Venda de produção do estabelecimento', 'Locação de roupas e acessórios', 'Prestação de serviço', 'Remessa para conserto / ajuste', 'Devolução', 'Remessa em bonificação / brinde'];
export const MODALIDADES_FRETE = [['9', 'Sem frete (retirada na loja)'], ['0', 'Por conta do remetente — CIF (ateliê paga)'], ['1', 'Por conta do destinatário — FOB (cliente paga)'], ['2', 'Por conta de terceiros'], ['3', 'Transporte próprio do remetente'], ['4', 'Transporte próprio do destinatário']];
export const PRESENCA = [['1', 'Presencial (na loja)'], ['2', 'Pela internet'], ['3', 'Por telefone / WhatsApp'], ['4', 'Entrega em domicílio'], ['9', 'Outros']];
export const FORMAS_PAGAMENTO = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Boleto', 'Transferência', 'Link de pagamento', 'Crédito na loja', 'Outro'];
const CANAIS = [['loja', 'Loja física'], ['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['site', 'Site'], ['mercadolivre', 'Mercado Livre'], ['shopee', 'Shopee'], ['outro', 'Outro']];
const SERVICOS_ENVIO = ['Retirada na loja', 'Correios PAC', 'Correios SEDEX', 'Motoboy', 'Transportadora', 'Entrega própria'];

// Campos do pedido que pertencem à nota (os mesmos nomes das colunas de pedidos_venda).
export const CAMPOS_NOTA = ['natureza_operacao', 'consumidor_final', 'presenca_comprador', 'canal_venda', 'intermediador', 'vendedor', 'data_saida',
  'frete_modalidade', 'valor_frete', 'valor_seguro', 'outras_despesas', 'transportadora_nome', 'transportadora_doc', 'transportadora_ie', 'transportadora_endereco',
  'servico_envio', 'codigo_rastreio', 'placa_veiculo', 'volumes_qtd', 'volumes_especie', 'volumes_marca', 'volumes_numeracao', 'peso_bruto', 'peso_liquido',
  'entrega_outro_endereco', 'entrega_endereco', 'forma_pagamento', 'condicao_pagamento', 'parcelas_qtd', 'primeiro_vencimento', 'info_complementar', 'info_fisco'];
const NUMERICOS = ['valor_frete', 'valor_seguro', 'outras_despesas', 'volumes_qtd', 'peso_bruto', 'peso_liquido', 'parcelas_qtd'];

export const notaVazia = (itens = []) => ({
  natureza_operacao: itens.length && itens.every(i => i.modalidade === 'locacao') ? 'Locação de roupas e acessórios' : 'Venda de mercadoria',
  consumidor_final: true, presenca_comprador: '1', canal_venda: 'loja', intermediador: '', vendedor: '', data_saida: '',
  frete_modalidade: '9', valor_frete: '', valor_seguro: '', outras_despesas: '', transportadora_nome: '', transportadora_doc: '', transportadora_ie: '', transportadora_endereco: '',
  servico_envio: 'Retirada na loja', codigo_rastreio: '', placa_veiculo: '', volumes_qtd: '', volumes_especie: '', volumes_marca: '', volumes_numeracao: '', peso_bruto: '', peso_liquido: '',
  entrega_outro_endereco: false, entrega_endereco: null, forma_pagamento: '', condicao_pagamento: 'À vista', parcelas_qtd: '', primeiro_vencimento: '', info_complementar: '', info_fisco: '',
});
// Pedido salvo -> formulário (troca null por '' para os campos de texto).
export const notaDoPedido = (p) => Object.fromEntries(CAMPOS_NOTA.map(k => [k, p[k] ?? (k === 'consumidor_final' ? true : k === 'entrega_outro_endereco' ? false : k === 'entrega_endereco' ? null : '')]));
// Formulário -> colunas do banco.
export const notaParaBanco = (n) => Object.fromEntries(CAMPOS_NOTA.map(k => {
  const v = n[k];
  if (NUMERICOS.includes(k)) return [k, v === '' || v == null ? (['valor_frete', 'valor_seguro', 'outras_despesas'].includes(k) ? 0 : null) : Number(v)];
  if (k === 'entrega_endereco') return [k, n.entrega_outro_endereco ? (v || {}) : null];
  return [k, v === '' ? null : v];
}));
export const extrasNota = (n) => Number(n.valor_frete || 0) + Number(n.valor_seguro || 0) + Number(n.outras_despesas || 0);

// O que falta para emitir a nota deste pedido.
export function faltasNota(nota, cliente) {
  const f = cliente ? faltasFiscais(cliente).map(x => 'cliente: ' + x) : ['cliente'];
  if (!nota.natureza_operacao) f.push('natureza da operação');
  if (!nota.forma_pagamento) f.push('forma de pagamento');
  if (['0', '1', '2'].includes(String(nota.frete_modalidade)) && !nota.transportadora_nome && !nota.servico_envio) f.push('transportadora');
  if (nota.frete_modalidade && nota.frete_modalidade !== '9' && !nota.volumes_qtd) f.push('volumes');
  if (nota.entrega_outro_endereco) { const e = nota.entrega_endereco || {}; if (!e.cep || !e.logradouro || !e.cidade) f.push('endereço de entrega'); }
  return f;
}

// Campos fiscais da cliente que dá para completar daqui (salvam no cadastro dela).
export const CAMPOS_CLIENTE_NF = ['doc', 'tipo_pessoa', 'razao_social', 'ie', 'contribuinte_icms', 'email', 'email_nf', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'codigo_ibge'];
export const clienteNF = (c) => c ? Object.fromEntries(CAMPOS_CLIENTE_NF.map(k => [k, k === 'doc' ? docDe(c) : (c[k] ?? (k === 'tipo_pessoa' ? 'F' : k === 'contribuinte_icms' ? '9' : ''))])) : null;
// Grava no cadastro só o que mudou. Devolve o erro (ou null).
export async function salvarClienteNF(cliente, edit) {
  if (!cliente || !edit) return null;
  const antes = clienteNF(cliente);
  const mudou = CAMPOS_CLIENTE_NF.some(k => String(edit[k] ?? '') !== String(antes[k] ?? ''));
  if (!mudou) return null;
  const dados = comDoc(Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, v === '' ? null : v])));
  const { error } = await supabase.from('clientes').update(dados).eq('id', cliente.id);
  return error || null;
}

async function viaCep(cep) {
  const d = String(cep || '').replace(/\D/g, '');
  if (d.length !== 8) return null;
  try { const j = await (await fetch(`https://viacep.com.br/ws/${d}/json/`)).json(); return j.erro ? null : j; } catch { return null; }
}

const inp = { width: '100%', padding: '7px 9px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
const sec = { fontSize: 11, fontWeight: 700, color: '#c4a45a', textTransform: 'uppercase', letterSpacing: 1, margin: '16px 0 8px' };
function L({ t, children, span }) {
  return <label style={{ display: 'block', fontSize: 11, color: '#6b7280', fontWeight: 600, gridColumn: span ? `span ${span}` : undefined }}>{t}<div style={{ marginTop: 3 }}>{children}</div></label>;
}
const grade = (cols) => ({ display: 'grid', gridTemplateColumns: cols, gap: 8, marginBottom: 8 });
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// nota/onChange: campos do pedido. cliente: cadastro atual. clienteEdit/onClienteEdit: correções do cadastro (opcional).
export default function DadosNotaPedido({ nota, onChange, cliente, clienteEdit, onClienteEdit, itens = [], produtos = [], subtotal = 0, desconto = 0 }) {
  const set = (k) => (e) => onChange({ [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const setC = (k) => (e) => onClienteEdit?.({ ...clienteEdit, [k]: e.target.value });
  const ent = nota.entrega_endereco || {};
  const setE = (k) => (e) => onChange({ entrega_endereco: { ...ent, [k]: e.target.value } });
  const [avisoCep, setAvisoCep] = useState('');
  const comFrete = nota.frete_modalidade && nota.frete_modalidade !== '9';
  const ce = clienteEdit || clienteNF(cliente);
  const pj = ce?.tipo_pessoa === 'J';
  const faltas = faltasNota(nota, ce ? { ...cliente, ...ce } : null);
  const total = Math.max(0, subtotal - Number(desconto || 0)) + extrasNota(nota);
  const parcelas = Math.max(1, Number(nota.parcelas_qtd || 1));

  // Sugere peso e volumes a partir dos produtos do cadastro.
  function calcularPeso() {
    let bruto = 0, liq = 0, vol = 0;
    itens.forEach(i => {
      const pr = produtos.find(p => p.id === i.produto_id); const q = Number(i.quantidade || 1);
      if (!pr) return;
      bruto += Number(pr.peso_bruto || pr.peso_liquido || 0) * q; liq += Number(pr.peso_liquido || pr.peso_bruto || 0) * q; vol += Number(pr.volumes || 0) * q;
    });
    onChange({ peso_bruto: bruto ? bruto.toFixed(3) : nota.peso_bruto, peso_liquido: liq ? liq.toFixed(3) : nota.peso_liquido, volumes_qtd: vol || nota.volumes_qtd || 1, volumes_especie: nota.volumes_especie || 'Caixa' });
  }
  useEffect(() => { setAvisoCep(''); }, [cliente?.id]);

  return (
    <div>
      <Aviso tipo={faltas.length ? 'atencao' : 'ok'}>{faltas.length ? <>Para emitir a nota falta: <b>{faltas.join(', ')}</b>.</> : 'Tudo pronto para emitir a nota deste pedido.'}</Aviso>

      <div style={sec}>Cliente (destinatário da nota)</div>
      {!cliente && <div style={{ fontSize: 13, color: '#9ca3af' }}>Escolha a cliente na aba Itens.</div>}
      {cliente && ce && <>
        {!onClienteEdit && <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 6 }}><NomeCliente cliente={cliente} />{docDe(cliente) ? ' · ' + docDe(cliente) : ''}{cliente.cidade ? ` · ${cliente.cidade}/${cliente.uf || ''}` : ''}</div>}
        {onClienteEdit && <>
          <div style={{ fontSize: 12, color: '#6b7280', margin: '-2px 0 8px' }}><b><NomeCliente cliente={cliente} /></b> — o que você corrigir aqui também atualiza o cadastro dela.</div>
          <div style={grade('110px 1fr 1fr 1fr')}>
            <L t="Pessoa"><select value={ce.tipo_pessoa || 'F'} onChange={setC('tipo_pessoa')} style={inp}><option value="F">Física</option><option value="J">Jurídica</option><option value="E">Estrangeira</option></select></L>
            <L t={pj ? 'CNPJ' : 'CPF'}><input value={ce.doc || ''} onChange={setC('doc')} style={inp} /></L>
            <L t="Contribuinte ICMS"><select value={ce.contribuinte_icms || '9'} onChange={setC('contribuinte_icms')} style={inp}><option value="9">Não contribuinte</option><option value="1">Contribuinte</option><option value="2">Isento</option></select></L>
            <L t="E-mail para a nota"><input value={ce.email_nf || ''} placeholder={ce.email || 'e-mail'} onChange={setC('email_nf')} style={inp} /></L>
          </div>
          {pj && <div style={grade('2fr 1fr')}>
            <L t="Razão social"><input value={ce.razao_social || ''} onChange={setC('razao_social')} style={inp} /></L>
            <L t="Inscrição estadual"><input value={ce.ie || ''} onChange={setC('ie')} placeholder="ou ISENTO" style={inp} /></L>
          </div>}
          <div style={grade('110px 2fr 80px 1fr')}>
            <L t="CEP"><input value={ce.cep || ''} onChange={setC('cep')} onBlur={async () => { const j = await viaCep(ce.cep); if (!j) { if (String(ce.cep || '').replace(/\D/g, '').length === 8) setAvisoCep('CEP não encontrado — preencha à mão.'); return; } setAvisoCep(''); onClienteEdit({ ...ce, logradouro: ce.logradouro || j.logradouro, bairro: ce.bairro || j.bairro, cidade: j.localidade, uf: j.uf, codigo_ibge: j.ibge }); }} style={inp} /></L>
            <L t="Rua"><input value={ce.logradouro || ''} onChange={setC('logradouro')} style={inp} /></L>
            <L t="Número"><input value={ce.numero || ''} onChange={setC('numero')} style={inp} /></L>
            <L t="Complemento"><input value={ce.complemento || ''} onChange={setC('complemento')} style={inp} /></L>
          </div>
          <div style={grade('1fr 1fr 60px 110px')}>
            <L t="Bairro"><input value={ce.bairro || ''} onChange={setC('bairro')} style={inp} /></L>
            <L t="Cidade"><input value={ce.cidade || ''} onChange={setC('cidade')} style={inp} /></L>
            <L t="UF"><input value={ce.uf || ''} maxLength={2} onChange={e => onClienteEdit({ ...ce, uf: e.target.value.toUpperCase() })} style={inp} /></L>
            <L t="Cód. IBGE"><input value={ce.codigo_ibge || ''} onChange={setC('codigo_ibge')} style={inp} /></L>
          </div>
          {avisoCep && <div style={{ fontSize: 12, color: '#b45309' }}>{avisoCep}</div>}
        </>}
      </>}

      <div style={sec}>Operação</div>
      <div style={grade('2fr 1fr 1fr')}>
        <L t="Natureza da operação"><input list="naturezas-nf" value={nota.natureza_operacao || ''} onChange={set('natureza_operacao')} style={inp} /><datalist id="naturezas-nf">{NATUREZAS.map(n => <option key={n} value={n} />)}</datalist></L>
        <L t="Como foi a venda"><select value={nota.presenca_comprador || ''} onChange={set('presenca_comprador')} style={inp}>{PRESENCA.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></L>
        <L t="Canal"><select value={nota.canal_venda || ''} onChange={set('canal_venda')} style={inp}><option value="">—</option>{CANAIS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></L>
      </div>
      <div style={grade('1fr 1fr 1fr')}>
        <L t="Vendedora"><input value={nota.vendedor || ''} onChange={set('vendedor')} style={inp} /></L>
        <L t="Data de saída"><input type="date" value={nota.data_saida || ''} onChange={set('data_saida')} style={inp} /></L>
        <label style={{ fontSize: 12, color: '#374151', display: 'flex', alignItems: 'center', gap: 6, marginTop: 16 }}><input type="checkbox" checked={!!nota.consumidor_final} onChange={set('consumidor_final')} /> Consumidor final</label>
      </div>
      {['mercadolivre', 'shopee', 'site'].includes(nota.canal_venda) && <L t="Intermediador / plataforma (nome e CNPJ)"><input value={nota.intermediador || ''} onChange={set('intermediador')} style={{ ...inp, marginBottom: 8 }} placeholder="Ex.: Shopee — 35.635.824/0001-12" /></L>}

      <div style={sec}>Frete e transporte</div>
      <div style={grade('2fr 1fr')}>
        <L t="Modalidade do frete"><select value={nota.frete_modalidade || '9'} onChange={e => { const v = e.target.value; onChange({ frete_modalidade: v, servico_envio: v === '9' ? 'Retirada na loja' : (nota.servico_envio === 'Retirada na loja' ? '' : nota.servico_envio) }); }} style={inp}>{MODALIDADES_FRETE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></L>
        <L t="Serviço de envio"><input list="servicos-envio" value={nota.servico_envio || ''} onChange={set('servico_envio')} style={inp} /><datalist id="servicos-envio">{SERVICOS_ENVIO.map(n => <option key={n} value={n} />)}</datalist></L>
      </div>
      <div style={grade('1fr 1fr 1fr 1fr')}>
        <L t="Valor do frete (R$)"><input type="number" step="0.01" value={nota.valor_frete ?? ''} onChange={set('valor_frete')} style={inp} /></L>
        <L t="Seguro (R$)"><input type="number" step="0.01" value={nota.valor_seguro ?? ''} onChange={set('valor_seguro')} style={inp} /></L>
        <L t="Outras despesas (R$)"><input type="number" step="0.01" value={nota.outras_despesas ?? ''} onChange={set('outras_despesas')} style={inp} /></L>
        <L t="Código de rastreio"><input value={nota.codigo_rastreio || ''} onChange={set('codigo_rastreio')} style={inp} /></L>
      </div>
      {comFrete && <>
        <div style={grade('2fr 1fr 1fr')}>
          <L t="Transportadora"><input value={nota.transportadora_nome || ''} onChange={set('transportadora_nome')} placeholder="Correios, Jadlog, motoboy..." style={inp} /></L>
          <L t="CNPJ / CPF"><input value={nota.transportadora_doc || ''} onChange={set('transportadora_doc')} style={inp} /></L>
          <L t="Inscrição estadual"><input value={nota.transportadora_ie || ''} onChange={set('transportadora_ie')} style={inp} /></L>
        </div>
        <div style={grade('3fr 1fr')}>
          <L t="Endereço da transportadora"><input value={nota.transportadora_endereco || ''} onChange={set('transportadora_endereco')} style={inp} /></L>
          <L t="Placa do veículo"><input value={nota.placa_veiculo || ''} onChange={set('placa_veiculo')} style={inp} /></L>
        </div>
      </>}

      <div style={{ ...sec, display: 'flex', alignItems: 'center', gap: 10 }}>Volumes {itens.some(i => i.produto_id) && <button type="button" onClick={calcularPeso} style={{ border: 'none', background: 'none', color: '#9a7a2c', textDecoration: 'underline', cursor: 'pointer', fontSize: 11, padding: 0, textTransform: 'none', letterSpacing: 0 }}>calcular pelo cadastro dos produtos</button>}</div>
      <div style={grade('70px 1fr 1fr 1fr 1fr 1fr')}>
        <L t="Qtd."><input type="number" value={nota.volumes_qtd ?? ''} onChange={set('volumes_qtd')} style={inp} /></L>
        <L t="Espécie"><input value={nota.volumes_especie || ''} onChange={set('volumes_especie')} placeholder="Caixa, sacola..." style={inp} /></L>
        <L t="Marca"><input value={nota.volumes_marca || ''} onChange={set('volumes_marca')} style={inp} /></L>
        <L t="Numeração"><input value={nota.volumes_numeracao || ''} onChange={set('volumes_numeracao')} style={inp} /></L>
        <L t="Peso bruto (kg)"><input type="number" step="0.001" value={nota.peso_bruto ?? ''} onChange={set('peso_bruto')} style={inp} /></L>
        <L t="Peso líquido (kg)"><input type="number" step="0.001" value={nota.peso_liquido ?? ''} onChange={set('peso_liquido')} style={inp} /></L>
      </div>

      <div style={sec}>Endereço de entrega</div>
      <label style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}><input type="checkbox" checked={!!nota.entrega_outro_endereco} onChange={set('entrega_outro_endereco')} /> Entregar em outro endereço (diferente do cadastro da cliente)</label>
      {nota.entrega_outro_endereco && <>
        <div style={grade('2fr 110px')}>
          <L t="Recebedor"><input value={ent.nome || ''} onChange={setE('nome')} placeholder={cliente?.nome || ''} style={inp} /></L>
          <L t="CEP"><input value={ent.cep || ''} onChange={setE('cep')} onBlur={async () => { const j = await viaCep(ent.cep); if (j) onChange({ entrega_endereco: { ...ent, logradouro: ent.logradouro || j.logradouro, bairro: ent.bairro || j.bairro, cidade: j.localidade, uf: j.uf, codigo_ibge: j.ibge } }); }} style={inp} /></L>
        </div>
        <div style={grade('2fr 80px 1fr')}>
          <L t="Rua"><input value={ent.logradouro || ''} onChange={setE('logradouro')} style={inp} /></L>
          <L t="Número"><input value={ent.numero || ''} onChange={setE('numero')} style={inp} /></L>
          <L t="Complemento"><input value={ent.complemento || ''} onChange={setE('complemento')} style={inp} /></L>
        </div>
        <div style={grade('1fr 1fr 60px')}>
          <L t="Bairro"><input value={ent.bairro || ''} onChange={setE('bairro')} style={inp} /></L>
          <L t="Cidade"><input value={ent.cidade || ''} onChange={setE('cidade')} style={inp} /></L>
          <L t="UF"><input value={ent.uf || ''} maxLength={2} onChange={e => onChange({ entrega_endereco: { ...ent, uf: e.target.value.toUpperCase() } })} style={inp} /></L>
        </div>
      </>}

      <div style={sec}>Pagamento</div>
      <div style={grade('1fr 1fr 80px 1fr')}>
        <L t="Forma de pagamento"><select value={nota.forma_pagamento || ''} onChange={set('forma_pagamento')} style={inp}><option value="">Escolher...</option>{[...FORMAS_PAGAMENTO, ...(nota.forma_pagamento && !FORMAS_PAGAMENTO.includes(nota.forma_pagamento) ? [nota.forma_pagamento] : [])].map(f => <option key={f} value={f}>{f}</option>)}</select></L>
        <L t="Condição"><select value={nota.condicao_pagamento || 'À vista'} onChange={e => onChange({ condicao_pagamento: e.target.value, parcelas_qtd: e.target.value === 'À vista' ? '' : (nota.parcelas_qtd || 2) })} style={inp}><option>À vista</option><option>Parcelado</option><option>A prazo</option></select></L>
        <L t="Parcelas"><input type="number" min="1" disabled={nota.condicao_pagamento === 'À vista'} value={nota.parcelas_qtd ?? ''} onChange={set('parcelas_qtd')} style={inp} /></L>
        <L t="1º vencimento"><input type="date" value={nota.primeiro_vencimento || ''} onChange={set('primeiro_vencimento')} style={inp} /></L>
      </div>

      <div style={sec}>Informações adicionais da nota</div>
      <div style={grade('1fr 1fr')}>
        <L t="Para a cliente (aparece na nota)"><textarea rows={2} value={nota.info_complementar || ''} onChange={set('info_complementar')} placeholder="Ex.: locação com devolução em 12/12; troca em até 7 dias" style={{ ...inp, resize: 'vertical' }} /></L>
        <L t="Para o fisco"><textarea rows={2} value={nota.info_fisco || ''} onChange={set('info_fisco')} style={{ ...inp, resize: 'vertical' }} /></L>
      </div>

      <div style={{ marginTop: 12, padding: '10px 12px', background: '#f9fafb', borderRadius: 8, fontSize: 13, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <span>Produtos {brl(subtotal)}</span>
        {Number(desconto) > 0 && <span>Desconto −{brl(desconto)}</span>}
        {extrasNota(nota) > 0 && <span>Frete/seguro/outras +{brl(extrasNota(nota))}</span>}
        <b style={{ marginLeft: 'auto' }}>Total da nota {brl(total)}{parcelas > 1 && nota.condicao_pagamento !== 'À vista' ? ` · ${parcelas}x de ${brl(total / parcelas)}` : ''}</b>
      </div>
    </div>
  );
}
