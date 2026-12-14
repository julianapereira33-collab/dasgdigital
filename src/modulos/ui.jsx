// Primitivos visuais compartilhados pelos módulos novos (Central, Agenda, Clientes, Consultoria).
// Mesma aparência do DasGCRMv4.jsx; cópia deliberada pra não acoplar com o monólito.
import { useEffect, useState, createContext, useContext } from 'react';
import { supabase } from '../lib/supabaseClient.js';

export const fmtDate = (d) => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('pt-BR') : '—';
export const fmtDateTime = (d) => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export function Badge({ label, color = '#6366f1' }) {
  return <span style={{ background: color + '22', color, border: `1px solid ${color}55`, borderRadius: 20, padding: '2px 8px', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{label}</span>;
}

export function Card({ children, style = {}, onClick, className }) {
  return <div className={className} onClick={onClick} style={{ background: '#fff', borderRadius: 10, border: '1px solid #e5e7eb', padding: 20, ...style }}>{children}</div>;
}

export function BtnPrimary({ children, onClick, small, disabled, type = 'button' }) {
  return <button type={type} onClick={onClick} disabled={disabled} style={{ background: disabled ? '#d1d5db' : '#c4a45a', color: '#fff', border: 'none', borderRadius: 6, padding: small ? '6px 14px' : '10px 20px', fontSize: small ? 13 : 14, fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer' }}>{children}</button>;
}

export function BtnSecondary({ children, onClick, small, disabled }) {
  return <button type="button" onClick={onClick} disabled={disabled} style={{ background: '#fff', color: '#374151', border: '1px solid #d1d5db', borderRadius: 6, padding: small ? '6px 14px' : '10px 20px', fontSize: small ? 13 : 14, fontWeight: 600, cursor: disabled ? 'not-allowed' : 'pointer' }}>{children}</button>;
}

export function BtnDanger({ children, onClick, small }) {
  return <button type="button" onClick={onClick} style={{ background: '#fff', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: small ? '6px 14px' : '10px 20px', fontSize: small ? 13 : 14, fontWeight: 600, cursor: 'pointer' }}>{children}</button>;
}

export function TabBar({ tabs, active, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 2, borderBottom: '2px solid #e5e7eb', marginBottom: 20, flexWrap: 'wrap' }}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)} style={{ padding: '10px 18px', border: 'none', background: 'none', fontWeight: 600, fontSize: 14, cursor: 'pointer', color: active === t.id ? '#c4a45a' : '#6b7280', borderBottom: active === t.id ? '3px solid #c4a45a' : '3px solid transparent', marginBottom: -2 }}>
          {t.label}{t.count > 0 && <span style={{ marginLeft: 6, background: '#c4a45a', color: '#fff', borderRadius: 10, padding: '1px 7px', fontSize: 11 }}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Drawer({ open, onClose, title, children, width = 480, zIndex = 100 }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose(); };
    if (open) document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);
  return (
    <>
      {open && <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', zIndex }} />}
      <div style={{ position: 'fixed', top: 0, right: 0, height: '100vh', width, maxWidth: '100vw', background: '#fff', zIndex: zIndex + 1, boxShadow: '-4px 0 24px rgba(0,0,0,0.15)', transform: open ? 'translateX(0)' : 'translateX(100%)', transition: 'transform 0.3s ease', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#111' }}>
          <span style={{ color: '#fff', fontWeight: 700, fontSize: 16 }}>{title}</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#c4a45a', fontSize: 22, lineHeight: 1, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>{open ? children : null}</div>
      </div>
    </>
  );
}

export function Campo({ label, value, onChange, type = 'text', options, readonly, placeholder, rows = 3, ajuda }) {
  const style = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, background: readonly ? '#f9fafb' : '#fff', boxSizing: 'border-box', fontFamily: 'inherit' };
  const v = value ?? '';
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</label>
      {readonly ? <div style={{ ...style, color: '#374151', whiteSpace: 'pre-wrap' }}>{v || '—'}</div>
        : options ? (
          <select value={v} onChange={e => onChange(e.target.value)} style={style}>
            <option value="">Selecionar...</option>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        ) : type === 'textarea' ? <textarea value={v} placeholder={placeholder} onChange={e => onChange(e.target.value)} rows={rows} style={{ ...style, resize: 'vertical' }} />
          : <input type={type} value={v} placeholder={placeholder} onChange={e => onChange(e.target.value)} style={style} />}
      {ajuda && <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 4 }}>{ajuda}</div>}
    </div>
  );
}

export function Aviso({ tipo = 'info', children }) {
  const c = { info: ['#eff6ff', '#1d4ed8'], erro: ['#fef2f2', '#b91c1c'], ok: ['#f0fdf4', '#15803d'], atencao: ['#fffbeb', '#b45309'] }[tipo];
  return <div style={{ background: c[0], color: c[1], border: `1px solid ${c[1]}33`, borderRadius: 8, padding: '10px 14px', fontSize: 13, marginBottom: 14 }}>{children}</div>;
}

// Detecta "tabela/coluna não existe" (migração ainda não aplicada) pra mostrar aviso claro em vez de tela quebrada
export function erroDeSchema(error) {
  if (!error) return false;
  return ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code) || /does not exist|schema cache/i.test(error.message || '');
}

// Busca de cliente por nome/telefone + lista filtrada. Usado em Atendimento, Pedidos de Venda etc.
// Busca sem acento e sem diferença de maiúsculas; telefone comparado sem o 55 do Brasil.
export const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const telNacional = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 12 && d.startsWith('55') ? d.slice(2) : d; };

// Seletor de cliente usado em todo o CRM (OS, atendimentos, vendas, agenda, financeiro...).
// "+ Cadastrar nova cliente" abre o cadastro rápido ali mesmo, sem ir para a aba Clientes.
// onCadastrar (opcional) troca esse comportamento; botaoMais mostra também o ícone ＋ ao lado do rótulo.
export function SeletorCliente({ clientes, value, onChange, label = 'Cliente', onCadastrar, onRemota, onRecarregar, botaoMais = false, origem = 'crm' }) {
  const [q, setQ] = useState('');
  const [aberto, setAberto] = useState(false);
  const [remotas, setRemotas] = useState([]);
  const [escolhida, setEscolhida] = useState(null);
  const [nova, setNova] = useState(null); // texto inicial do cadastro rápido, ou null se fechado
  const sel = value ? (clientes.find(c => c.id === value) || (escolhida?.id === value ? escolhida : null)) : null;
  const t = semAcento(q.trim());
  const digitos = telNacional(t);
  const achadas = clientes.filter(c => !t || semAcento(c.nome).includes(t) || semAcento(c.apelido).includes(t)
    || (digitos.length >= 3 && (telNacional(c.telefone).includes(digitos) || String(c.cpf || c.cnpj || '').replace(/\D/g, '').includes(digitos)))
    || semAcento(c.email).includes(t));
  // Não achou na lista carregada (cliente cadastrada agora há pouco em outro lugar)? Procura direto no banco.
  useEffect(() => {
    setRemotas([]);
    if (achadas.length || t.length < 3) return undefined;
    const termo = q.trim().replace(/[%,()*]/g, ' ').trim();
    const filtros = [`nome.ilike.%${termo}%`, `email.ilike.%${termo}%`];
    if (digitos.length >= 4) filtros.push(`telefone.ilike.%${digitos.slice(-8)}%`, `cpf.ilike.%${digitos}%`);
    const id = setTimeout(async () => {
      const { data } = await supabase.from('clientes').select('*').or(filtros.join(',')).limit(8);
      setRemotas((data || []).filter(c => !clientes.some(x => x.id === c.id)));
    }, 350);
    return () => clearTimeout(id);
  }, [t, achadas.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const opcoes = achadas.length ? achadas : remotas;
  const escolher = (c) => {
    if (!clientes.some(x => x.id === c.id)) { setEscolhida(c); onRemota?.(c); onRecarregar?.(); }
    onChange(c.id); setQ(''); setAberto(false);
  };
  const cadastrar = (texto = '') => { setAberto(false); if (onCadastrar) onCadastrar(texto); else setNova(texto); };
  const st = { width: '100%', padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
  return (
    <div style={{ marginBottom: 14, position: 'relative' }}>
      {botaoMais && <button type="button" title="Cadastrar nova cliente" aria-label="Cadastrar nova cliente" onClick={() => (nova != null ? setNova(null) : cadastrar(''))}
        style={{ position: 'absolute', right: 0, top: -4, width: 28, height: 28, borderRadius: '50%', border: '1px solid #c4a45a', background: nova != null ? '#c4a45a' : '#fff', color: nova != null ? '#fff' : '#c4a45a', fontSize: 18, lineHeight: '24px', cursor: 'pointer', padding: 0, zIndex: 1 }}>＋</button>}
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</label>
      {sel && !aberto ? (
        <div style={{ ...st, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fffdf7', borderColor: '#c4a45a' }}>
          <span><b>{sel.nome}</b>{sel.telefone ? ' · ' + sel.telefone : ''}</span>
          <button type="button" onClick={() => { onChange(''); setQ(''); setAberto(true); }} style={{ border: 'none', background: 'none', color: '#c4a45a', fontWeight: 600, cursor: 'pointer' }}>trocar</button>
        </div>
      ) : (
        <>
          <input autoComplete="off" value={q} onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 150)} onChange={e => { setQ(e.target.value); setAberto(true); }} placeholder="Digite o nome, telefone, CPF ou e-mail da cliente..." style={st} />
          {aberto && (
            <div style={{ border: '1px solid #e5e7eb', borderRadius: 6, background: '#fff', marginTop: 4, maxHeight: 240, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
              {opcoes.slice(0, 8).map(c => (
                <div key={c.id} role="option" onMouseDown={e => { e.preventDefault(); escolher(c); }} style={{ padding: '8px 10px', cursor: 'pointer', fontSize: 14, borderBottom: '1px solid #f3f4f6' }}>
                  <b>{c.nome}</b>{c.telefone ? <span style={{ color: '#6b7280' }}> · {c.telefone}</span> : null}
                </div>))}
              {opcoes.length === 0 && <div style={{ padding: '8px 10px', fontSize: 13, color: '#9ca3af' }}>Nenhum cadastro encontrado.</div>}
              {opcoes.length > 8 && <div style={{ padding: '6px 10px', fontSize: 12, color: '#9ca3af' }}>+{opcoes.length - 8} — continue digitando para filtrar</div>}
              <div style={{ padding: '8px 10px', fontSize: 13 }}><button type="button" onMouseDown={e => { e.preventDefault(); cadastrar(q.trim()); }} style={{ border: 'none', background: 'none', color: '#c4a45a', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', padding: 0 }}>+ Cadastrar nova cliente</button></div>
            </div>)}
        </>
      )}
      {nova != null && <NovaCliente texto={nova} clientes={clientes} origem={origem} onPronta={c => { setNova(null); escolher(c); }} onCancelar={() => setNova(null)} />}
    </div>
  );
}

// Mesmo seletor, já com o ícone ＋ ao lado do rótulo.
export function ClienteRapido(props) {
  return <SeletorCliente {...props} botaoMais />;
}

// Cadastro rápido: o básico para atender e, se quiser, os dados da nota fiscal (CPF/CNPJ e endereço pelo CEP).
const CLIENTE_VAZIA = { nome: '', telefone: '', email: '', doc: '', nascimento: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '', codigo_ibge: '' };
function NovaCliente({ texto = '', clientes, origem, onPronta, onCancelar }) {
  const [novo, setNovo] = useState(() => {
    const dig = texto.replace(/\D/g, '');
    const ehTelefone = dig.length >= 8 && dig.length === texto.replace(/[\s()+-]/g, '').length;
    return { ...CLIENTE_VAZIA, ...(ehTelefone ? { telefone: texto } : { nome: texto }) };
  });
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (e) => setNovo(n => ({ ...n, [k]: e.target.value }));
  async function buscarCep() {
    const cep = novo.cep.replace(/\D/g, '');
    if (cep.length !== 8) return;
    try {
      const j = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
      if (!j.erro) setNovo(n => ({ ...n, logradouro: n.logradouro || j.logradouro || '', bairro: n.bairro || j.bairro || '', cidade: j.localidade || n.cidade, uf: j.uf || n.uf, codigo_ibge: j.ibge || n.codigo_ibge }));
    } catch { /* sem internet para o CEP: preenche à mão */ }
  }
  async function salvar() {
    if (!novo.nome.trim()) { setErro('Informe o nome.'); return; }
    const tel = telNacional(novo.telefone);
    if (tel.length >= 8) {
      let ja = clientes.find(c => telNacional(c.telefone).slice(-8) === tel.slice(-8));
      if (!ja) { const { data } = await supabase.from('clientes').select('*').ilike('telefone', `%${tel.slice(-8)}%`).limit(1); ja = data?.[0]; }
      if (ja && window.confirm(`${ja.nome} já está cadastrada com esse telefone. Usar o cadastro dela?`)) { onPronta(ja); return; }
    }
    setOcupado(true); setErro('');
    const doc = novo.doc.replace(/\D/g, '');
    const campos = { nome: novo.nome.trim(), telefone: novo.telefone, email: novo.email, nascimento: novo.nascimento, origem, cep: novo.cep, logradouro: novo.logradouro, numero: novo.numero, complemento: novo.complemento, bairro: novo.bairro, cidade: novo.cidade, uf: novo.uf, codigo_ibge: novo.codigo_ibge,
      ...(doc.length === 14 ? { tipo_pessoa: 'J', cnpj: novo.doc } : doc ? { cpf: novo.doc } : {}) };
    const limpos = Object.fromEntries(Object.entries(campos).filter(([, v]) => v !== '' && v != null));
    const { data, error } = await supabase.from('clientes').insert(limpos).select().single();
    setOcupado(false);
    if (error) { setErro(error.message); return; }
    onPronta(data);
  }
  const inp = { padding: '8px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14, fontFamily: 'inherit', boxSizing: 'border-box', width: '100%' };
  return (
    <div style={{ border: '1px solid #c4a45a', borderRadius: 8, padding: 12, marginTop: 8, background: '#fffdf7' }}>
      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Nova cliente</div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <div style={{ display: 'grid', gap: 8 }}>
        <input autoFocus placeholder="Nome completo *" value={novo.nome} onChange={set('nome')} style={inp} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <input placeholder="WhatsApp (DDD + número)" value={novo.telefone} onChange={set('telefone')} style={inp} />
          <input placeholder="E-mail" value={novo.email} onChange={set('email')} style={inp} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <input placeholder="CPF ou CNPJ" value={novo.doc} onChange={set('doc')} style={inp} />
          <label style={{ fontSize: 11, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 6 }}>Nascimento<input type="date" value={novo.nascimento} onChange={set('nascimento')} style={{ ...inp, flex: 1 }} /></label>
        </div>
        <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 }}>Endereço para nota e entrega (pode completar depois)</div>
        <input placeholder="CEP" value={novo.cep} onChange={set('cep')} onBlur={buscarCep} style={inp} />
        {(novo.cep.replace(/\D/g, '').length === 8 || novo.logradouro) && <>
          <div style={{ display: 'grid', gridTemplateColumns: '3fr 1fr', gap: 8 }}>
            <input placeholder="Rua" value={novo.logradouro} onChange={set('logradouro')} style={inp} />
            <input placeholder="Número" value={novo.numero} onChange={set('numero')} style={inp} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr 60px', gap: 8 }}>
            <input placeholder="Complemento" value={novo.complemento} onChange={set('complemento')} style={inp} />
            <input placeholder="Bairro" value={novo.bairro} onChange={set('bairro')} style={inp} />
            <input placeholder="Cidade" value={novo.cidade} onChange={set('cidade')} style={inp} />
            <input placeholder="UF" value={novo.uf} onChange={set('uf')} maxLength={2} style={inp} />
          </div>
        </>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <BtnPrimary small onClick={salvar} disabled={ocupado}>{ocupado ? 'Salvando...' : 'Cadastrar e selecionar'}</BtnPrimary>
        <BtnSecondary small onClick={onCancelar}>Cancelar</BtnSecondary>
      </div>
    </div>
  );
}

// ── Nome da cliente clicável + WhatsApp ──────────────────────────────────
// Em qualquer tela, o nome da cliente (ou aluna) abre a ficha dela por cima da tela atual,
// e o ícone verde abre a conversa no WhatsApp (no celular abre direto o aplicativo).
const ClienteCtx = createContext(null);
export const ProvedorFichaCliente = ClienteCtx.Provider;
export const useFichaCliente = () => useContext(ClienteCtx);

// Telefone BR com ou sem 55 → link wa.me. Devolve '' quando não dá para montar um número.
export function linkWhatsApp(telefone, texto) {
  const d = String(telefone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length < 10) return '';
  const n = (d.length === 10 || d.length === 11) ? '55' + d : d;
  return 'https://wa.me/' + n + (texto ? '?text=' + encodeURIComponent(texto) : '');
}

const ICONE_ZAP = 'M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.03c-.24.68-1.42 1.32-1.96 1.37-.5.05-.97.23-3.27-.68-2.77-1.09-4.52-3.93-4.66-4.11-.13-.18-1.11-1.48-1.11-2.83 0-1.34.7-2 .95-2.28.25-.27.55-.34.73-.34l.52.01c.17.01.39-.06.61.47.23.55.78 1.89.85 2.03.07.14.11.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.29-.12.56.16.27.71 1.17 1.52 1.9 1.05.93 1.93 1.22 2.2 1.36.27.14.43.11.59-.07.16-.18.68-.79.86-1.06.18-.27.36-.23.61-.14.25.09 1.59.75 1.86.89.27.14.45.2.52.32.07.11.07.66-.17 1.34z';

// Ícone do WhatsApp. É <span> (e não <a>) para poder ficar dentro de linhas e botões clicáveis sem abrir a linha junto.
export function BotaoWhatsApp({ telefone, texto, tamanho = 18, rotulo }) {
  const url = linkWhatsApp(telefone, texto);
  if (!url) return null;
  const abrir = (e) => { e.stopPropagation(); e.preventDefault(); window.open(url, '_blank', 'noopener'); };
  return (
    <span role="link" tabIndex={0} title="Mandar mensagem no WhatsApp" aria-label="Mandar mensagem no WhatsApp"
      onClick={abrir} onKeyDown={e => e.key === 'Enter' && abrir(e)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', verticalAlign: 'middle', color: '#16a34a', fontWeight: 600, fontSize: 13, lineHeight: 1, ...(rotulo ? { background: '#25D366', color: '#fff', padding: '6px 12px', borderRadius: 6 } : { padding: 3, margin: -3 }) }}>
      <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={ICONE_ZAP} /></svg>
      {rotulo}
    </span>
  );
}

// Nome da cliente: clicar abre a ficha; ao lado, o ícone do WhatsApp quando ela tem telefone.
// Aceita o objeto da cliente ou só o id (procura na lista carregada). Sem cadastro, mostra só o texto.
export function NomeCliente({ id, cliente, nome, telefone, fallback = '', zap = true, style }) {
  const ctx = useContext(ClienteCtx);
  const c = cliente || (id && ctx?.clientes?.find(x => x.id === id)) || null;
  const texto = nome || c?.nome || fallback;
  const cid = c?.id || id;
  const tel = telefone || c?.telefone;
  const podeAbrir = !!(cid && ctx?.abrirCliente);
  const abrir = (e) => { e.stopPropagation(); e.preventDefault(); ctx.abrirCliente(cid); };
  if (!texto && !tel) return null;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', verticalAlign: 'bottom', ...style }}>
      {podeAbrir
        ? <span role="button" tabIndex={0} title="Abrir cadastro" onClick={abrir} onKeyDown={e => e.key === 'Enter' && abrir(e)}
          style={{ cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: 3, overflow: 'hidden', textOverflow: 'ellipsis' }}>{texto || 'cliente'}</span>
        : <span>{texto}</span>}
      {zap && <BotaoWhatsApp telefone={tel} tamanho={16} />}
    </span>
  );
}
