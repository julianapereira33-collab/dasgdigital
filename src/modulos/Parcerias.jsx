import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnPrimary, BtnSecondary, Campo, Aviso, Drawer } from './ui.jsx';

// Parcerias (roleta, B2B, afiliadas e Clube da Costureira). Três telas em texto:
// Vouchers (baixa ativo -> resgatado), Parceiras e costureiras (cadastro e ativação) e Vendas por afiliada.
// As comissões são pagas pela Cakto (programa nativo); aqui só registramos e mostramos.

const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = (d) => d ? new Date(d).toLocaleDateString('pt-BR') : '—';
const th = { textAlign: 'left', padding: '8px 10px', fontSize: 12, color: '#6b7280', fontWeight: 600, borderBottom: '1px solid #e5e7eb', whiteSpace: 'nowrap' };
const td = { padding: '9px 10px', fontSize: 14, borderBottom: '1px solid #f3f4f6', verticalAlign: 'top' };
const filtroBtn = (on) => ({ padding: '5px 12px', borderRadius: 20, fontSize: 13, border: 'none', cursor: 'pointer', background: on ? '#111' : '#f3f4f6', color: on ? '#fff' : '#374151' });
const linkBtn = { background: 'none', border: 'none', padding: 0, color: '#9a7a2c', textDecoration: 'underline', cursor: 'pointer', fontSize: 13 };

const STATUS_VOUCHER = { pendente: 'Aguardando liberar', ativo: 'Ativo', resgatado: 'Resgatado', expirado: 'Expirado', cancelado: 'Cancelado' };
const TIPO_VOUCHER = { roleta: 'Roleta', b2b: 'B2B', credito_couture: 'Crédito Couture', curadoria_criativa: 'Curadoria criativa', cortesia: 'Cortesia' };
const TIPO_PARCEIRA = { afiliada: 'Afiliada', costureira: 'Costureira', empresa: 'Empresa', loja: 'Loja' };
const STATUS_PARCEIRA = { pendente: 'Pendente', ativo: 'Ativa', pausado: 'Pausada', encerrado: 'Encerrada' };
const MODALIDADE = { cadastrada: 'Cadastrada', credenciada: 'Credenciada', residente: 'Residente' };
const opcoes = (m) => Object.entries(m).map(([value, label]) => ({ value, label }));

function Titulo({ titulo, sub }) {
  return <div style={{ marginBottom: 14 }}><h2 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{titulo}</h2>{sub && <p style={{ color: '#6b7280', margin: '4px 0 0', fontSize: 14 }}>{sub}</p>}</div>;
}

export function Vouchers() {
  const [lista, setLista] = useState([]);
  const [filtro, setFiltro] = useState('ativo');
  const [busca, setBusca] = useState('');
  const [baixa, setBaixa] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = async () => {
    const { data: d, error } = await supabase.from('vouchers').select('*').order('emitido_em', { ascending: false });
    if (error) setErro('Não consegui carregar os vouchers: ' + error.message); else setLista(d || []);
  };
  useEffect(() => { carregar(); }, []);

  const vistos = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return lista.filter(v => (filtro === 'todos' || v.status === filtro) &&
      (!q || [v.codigo, v.cliente_nome, v.cliente_telefone, v.parceiro].some(x => String(x || '').toLowerCase().includes(q))));
  }, [lista, filtro, busca]);

  const darBaixa = async () => {
    setErro('');
    const { error } = await supabase.from('vouchers').update({ status: 'resgatado', resgatado_em: new Date().toISOString(), resgatado_por: baixa.por || null, observacao: baixa.obs || baixa.v.observacao || null, updated_at: new Date().toISOString() })
      .eq('id', baixa.v.id).eq('status', 'ativo');
    if (error) { setErro('Não consegui dar baixa: ' + error.message); return; }
    setAviso(`Voucher ${baixa.v.codigo} marcado como resgatado.`); setBaixa(null); carregar();
  };

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <Titulo titulo="Vouchers" sub="Prêmios da roleta, B2B, Crédito Couture e cortesias. Dê baixa quando a cliente usar." />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        {[['ativo', 'Ativos'], ['pendente', 'Aguardando liberar'], ['resgatado', 'Resgatados'], ['todos', 'Todos']].map(([f, l]) => (
          <button key={f} type="button" style={filtroBtn(filtro === f)} onClick={() => setFiltro(f)}>{l} ({f === 'todos' ? lista.length : lista.filter(v => v.status === f).length})</button>
        ))}
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar código, nome ou telefone" style={{ flex: '1 1 220px', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }} />
      </div>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Código', 'Cliente', 'Tipo', 'Prêmio', 'Válido até', 'Situação', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {vistos.map(v => (
              <tr key={v.id}>
                <td style={{ ...td, fontWeight: 700, whiteSpace: 'nowrap' }}>{v.codigo}</td>
                <td style={td}>{v.cliente_nome || '—'}<div style={{ fontSize: 12, color: '#6b7280' }}>{v.cliente_telefone || ''}</div></td>
                <td style={td}>{TIPO_VOUCHER[v.tipo] || v.tipo}{v.parceiro ? <div style={{ fontSize: 12, color: '#6b7280' }}>{v.parceiro}</div> : null}</td>
                <td style={td}>{v.descricao || '—'}{Number(v.valor) > 0 && <div style={{ fontSize: 12, color: '#6b7280' }}>{brl(v.valor)}{Number(v.compra_minima) > 0 ? ` em compras acima de ${brl(v.compra_minima)}` : ''}</div>}</td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>{data(v.valido_ate)}</td>
                <td style={td}>{STATUS_VOUCHER[v.status] || v.status}{v.resgatado_em && <div style={{ fontSize: 12, color: '#6b7280' }}>em {data(v.resgatado_em)}</div>}</td>
                <td style={td}>{v.status === 'ativo' && <button type="button" style={linkBtn} onClick={() => setBaixa({ v, por: '', obs: '' })}>Dar baixa</button>}</td>
              </tr>
            ))}
            {!vistos.length && <tr><td colSpan={7} style={{ ...td, color: '#9ca3af' }}>Nenhum voucher neste filtro.</td></tr>}
          </tbody>
        </table>
      </Card>
      <Drawer open={!!baixa} onClose={() => setBaixa(null)} title={baixa ? `Dar baixa no voucher ${baixa.v.codigo}` : ''}>
        {baixa && <>
          <p style={{ fontSize: 14 }}>{baixa.v.cliente_nome || 'Cliente'} · {baixa.v.descricao || TIPO_VOUCHER[baixa.v.tipo]}</p>
          {baixa.v.valido_ate && new Date(baixa.v.valido_ate) < new Date() && <Aviso tipo="atencao">A validade deste voucher já passou ({data(baixa.v.valido_ate)}).</Aviso>}
          <Campo label="Quem atendeu" value={baixa.por} onChange={v => setBaixa(b => ({ ...b, por: v }))} placeholder="Ex.: Juliana" />
          <Campo label="Observação" type="textarea" value={baixa.obs} onChange={v => setBaixa(b => ({ ...b, obs: v }))} placeholder="Onde foi usado, pedido, etc." />
          <BtnPrimary onClick={darBaixa}>Confirmar resgate</BtnPrimary> <BtnSecondary onClick={() => setBaixa(null)}>Cancelar</BtnSecondary>
        </>}
      </Drawer>
    </div>
  );
}

const VAZIA = { id: null, nome: '', tipo: 'afiliada', slug: '', whatsapp: '', email: '', cakto_email: '', documento: '', cidade: '', modalidade: '', especialidades: '', portfolio_url: '', status: 'pendente', obs: '' };
const slugDe = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export function Parceiras() {
  const [lista, setLista] = useState([]);
  const [filtro, setFiltro] = useState('todos');
  const [form, setForm] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = async () => {
    const { data: d, error } = await supabase.from('parceiros').select('*').order('created_at', { ascending: false });
    if (error) setErro('Não consegui carregar as parceiras: ' + error.message); else setLista(d || []);
  };
  useEffect(() => { carregar(); }, []);
  const vistas = lista.filter(p => filtro === 'todos' || p.tipo === filtro || (filtro === 'pendente' && p.status === 'pendente'));
  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v, ...(k === 'nome' && !f.id && (!f.slug || f.slug === slugDe(f.nome)) ? { slug: slugDe(v) } : {}) }));

  const salvar = async () => {
    setErro('');
    if (!form.nome.trim()) { setErro('Preencha o nome.'); return; }
    if (!/^[a-z0-9-]{3,40}$/.test(form.slug)) { setErro('O link precisa ter de 3 a 40 letras minúsculas, números ou hífen.'); return; }
    const { id, ...resto } = form;
    const linha = { ...resto, especialidades: form.especialidades ? String(form.especialidades).split(',').map(s => s.trim()).filter(Boolean) : null, modalidade: form.modalidade || null };
    for (const k of ['whatsapp', 'email', 'cakto_email', 'documento', 'cidade', 'portfolio_url', 'obs']) if (!linha[k]) linha[k] = null;
    const { error } = id ? await supabase.from('parceiros').update(linha).eq('id', id) : await supabase.from('parceiros').insert(linha);
    if (error) { setErro(error.code === '23505' ? 'Esse link já está em uso por outra parceira.' : 'Não consegui salvar: ' + error.message); return; }
    setAviso(`${form.nome} salva.`); setForm(null); carregar();
  };
  const mudarStatus = async (p, status) => {
    const { error } = await supabase.from('parceiros').update({ status }).eq('id', p.id);
    if (error) setErro('Não consegui mudar a situação: ' + error.message); else { setAviso(`${p.nome}: ${STATUS_PARCEIRA[status]}.`); carregar(); }
  };

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <Titulo titulo="Parceiras e costureiras" sub="Afiliadas (link /b2b/nome, comissão paga pela Cakto), costureiras do Clube, empresas e lojas." />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        {[['todos', 'Todas'], ['pendente', 'Aguardando ativar'], ['afiliada', 'Afiliadas'], ['costureira', 'Costureiras'], ['empresa', 'Empresas'], ['loja', 'Lojas']].map(([f, l]) => (
          <button key={f} type="button" style={filtroBtn(filtro === f)} onClick={() => setFiltro(f)}>{l}</button>
        ))}
        <div style={{ marginLeft: 'auto' }}><BtnPrimary small onClick={() => { setErro(''); setForm({ ...VAZIA }); }}>Nova parceira</BtnPrimary></div>
      </div>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Nome', 'Tipo', 'Contato', 'Link', 'Situação', ''].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {vistas.map(p => (
              <tr key={p.id}>
                <td style={{ ...td, fontWeight: 600 }}>{p.nome}{p.cidade && <div style={{ fontSize: 12, color: '#6b7280', fontWeight: 400 }}>{p.cidade}</div>}</td>
                <td style={td}>{TIPO_PARCEIRA[p.tipo] || p.tipo}{p.modalidade && <div style={{ fontSize: 12, color: '#6b7280' }}>{MODALIDADE[p.modalidade]}</div>}</td>
                <td style={td}>{p.whatsapp || '—'}<div style={{ fontSize: 12, color: '#6b7280' }}>{p.email || ''}</div></td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>/b2b/{p.slug}</td>
                <td style={td}>{STATUS_PARCEIRA[p.status] || p.status}{p.tipo === 'afiliada' && !p.cakto_email && <div style={{ fontSize: 12, color: '#b45309' }}>Falta e-mail da Cakto</div>}</td>
                <td style={{ ...td, whiteSpace: 'nowrap' }}>
                  {p.status !== 'ativo' && <button type="button" style={linkBtn} onClick={() => mudarStatus(p, 'ativo')}>Ativar</button>}
                  {p.status === 'ativo' && <button type="button" style={linkBtn} onClick={() => mudarStatus(p, 'pausado')}>Pausar</button>}
                  {' · '}<button type="button" style={linkBtn} onClick={() => { setErro(''); setForm({ ...VAZIA, ...p, especialidades: (p.especialidades || []).join(', ') }); }}>Editar</button>
                </td>
              </tr>
            ))}
            {!vistas.length && <tr><td colSpan={6} style={{ ...td, color: '#9ca3af' }}>Nenhuma parceira neste filtro.</td></tr>}
          </tbody>
        </table>
      </Card>
      <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? `Editar ${form.nome}` : 'Nova parceira'}>
        {form && <>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Campo label="Nome *" value={form.nome} onChange={set('nome')} />
          <Campo label="Tipo *" value={form.tipo} onChange={set('tipo')} options={opcoes(TIPO_PARCEIRA)} />
          <Campo label="Link (dasgcouture.com.br/b2b/...) *" value={form.slug} onChange={v => set('slug')(slugDe(v))} />
          <Campo label="WhatsApp" value={form.whatsapp} onChange={set('whatsapp')} />
          <Campo label="E-mail" value={form.email} onChange={set('email')} type="email" />
          {form.tipo === 'afiliada' && <Campo label="E-mail na Cakto (afiliação)" value={form.cakto_email} onChange={set('cakto_email')} ajuda="Usado para casar as vendas da Cakto com esta afiliada." />}
          <Campo label="Cidade" value={form.cidade} onChange={set('cidade')} />
          {form.tipo === 'costureira' && <>
            <Campo label="Modalidade" value={form.modalidade} onChange={set('modalidade')} options={opcoes(MODALIDADE)} />
            <Campo label="Especialidades (separe por vírgula)" value={form.especialidades} onChange={set('especialidades')} />
            <Campo label="Portfólio (link)" value={form.portfolio_url} onChange={set('portfolio_url')} />
          </>}
          <Campo label="CPF ou CNPJ" value={form.documento} onChange={set('documento')} />
          <Campo label="Situação" value={form.status} onChange={set('status')} options={opcoes(STATUS_PARCEIRA)} />
          <Campo label="Observações" type="textarea" value={form.obs} onChange={set('obs')} />
          <BtnPrimary onClick={salvar}>Salvar</BtnPrimary> <BtnSecondary onClick={() => setForm(null)}>Cancelar</BtnSecondary>
        </>}
      </Drawer>
    </div>
  );
}

export function VendasAfiliadas() {
  const [resumo, setResumo] = useState([]);
  const [vendas, setVendas] = useState([]);
  const [faixas, setFaixas] = useState([]);
  const [erro, setErro] = useState('');
  useEffect(() => {
    (async () => {
      const [r, v, f] = await Promise.all([
        supabase.from('vendas_afiliados_resumo').select('*'),
        supabase.from('vendas_afiliados').select('id,produto_slug,cliente_nome,valor_venda,comissao_cakto,status,created_at,parceiros(nome)').order('created_at', { ascending: false }).limit(100),
        supabase.from('clube_faixas_desconto').select('*').order('ordem'),
      ]);
      if (r.error || v.error) setErro('Não consegui carregar as vendas: ' + (r.error || v.error).message);
      setResumo(r.data || []); setVendas(v.data || []); setFaixas(f.data || []);
    })();
  }, []);
  const total = resumo.reduce((t, r) => t + Number(r.total_vendido || 0), 0);

  return (
    <div style={{ maxWidth: 1180, margin: '0 auto' }}>
      <Titulo titulo="Vendas por afiliada" sub="Registradas a partir da Cakto. A comissão é paga pela própria Cakto." />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Card style={{ padding: 0, overflowX: 'auto', marginBottom: 16 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Afiliada', 'Vendas', 'Total vendido', 'Comissão (Cakto)', 'Reembolsos'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {resumo.map(r => (
              <tr key={r.slug || r.parceira}>
                <td style={{ ...td, fontWeight: 600 }}>{r.parceira}<div style={{ fontSize: 12, color: '#6b7280', fontWeight: 400 }}>/b2b/{r.slug}</div></td>
                <td style={td}>{r.vendas}</td><td style={td}>{brl(r.total_vendido)}</td><td style={td}>{brl(r.comissao_paga_pela_cakto)}</td><td style={td}>{r.reembolsos}</td>
              </tr>
            ))}
            {!resumo.length && <tr><td colSpan={5} style={{ ...td, color: '#9ca3af' }}>Nenhuma venda de afiliada ainda.</td></tr>}
            {resumo.length > 0 && <tr><td style={{ ...td, fontWeight: 700 }}>Total</td><td style={td}></td><td style={{ ...td, fontWeight: 700 }}>{brl(total)}</td><td colSpan={2} style={td}></td></tr>}
          </tbody>
        </table>
      </Card>
      {vendas.length > 0 && <Card style={{ padding: 0, overflowX: 'auto', marginBottom: 16 }}>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, padding: '12px 10px 4px' }}>Últimas vendas</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{['Data', 'Afiliada', 'Produto', 'Cliente', 'Valor', 'Situação'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>{vendas.map(v => (
            <tr key={v.id}><td style={{ ...td, whiteSpace: 'nowrap' }}>{data(v.created_at)}</td><td style={td}>{v.parceiros?.nome || '—'}</td><td style={td}>{v.produto_slug || '—'}</td><td style={td}>{v.cliente_nome || '—'}</td><td style={td}>{brl(v.valor_venda)}</td><td style={td}>{v.status || '—'}</td></tr>
          ))}</tbody>
        </table>
      </Card>}
      {faixas.length > 0 && <Card>
        <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 8px' }}>Clube da Costureira: faixas de desconto</h3>
        {faixas.map(f => <div key={f.ordem} style={{ fontSize: 14, padding: '4px 0' }}>Compras a partir de {brl(f.compra_minima)}: {Number(f.desconto_pct)}% de desconto</div>)}
      </Card>}
    </div>
  );
}
