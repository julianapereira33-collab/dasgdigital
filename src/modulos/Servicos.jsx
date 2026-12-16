import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Badge, Card, BtnPrimary, BtnSecondary, Aviso, Drawer, Campo } from './ui.jsx';

// Cadastro dos serviços (tabela "servicos"). Não há exclusão: um serviço que saiu fica inativo, para o histórico continuar.
const CATEGORIAS = [{ value: 'atendimento', label: 'Atendimento' }, { value: 'infoproduto', label: 'Infoproduto (digital)' }];
const TIPOS = [['orcamento', 'Orçamento'], ['orientacao_tecido', 'Orientação de tecido'], ['consultivo', 'Consultivo'], ['completo', 'Completo'], ['cerimonial', 'Cerimonial'], ['my_personal_stylist', 'My Personal Stylist'], ['curadoria_marcacao', 'Curadoria de Marcação'], ['curadoria_solucoes', 'Curadoria Criativa']].map(([value, label]) => ({ value, label }));
// estes dois também têm preço e link na tabela de infoprodutos
const INFOPRODUTO = { raio_x: 'raio_x', my_paleta: 'minha_paleta' };
const brl = (v) => Number(v) ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Gratuito';
const slugDe = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'servico';
// aceita "1.234,50", "1234,50" e "1234.50"
const numero = (t) => { const s = String(t).trim(); if (!s) return 0; return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); };

export default function Servicos() {
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function carregar() {
    const { data, error } = await supabase.from('servicos').select('*').order('preco_base');
    if (error) setErro('Não consegui carregar os serviços: ' + error.message);
    setLista(data || []);
  }
  useEffect(() => { carregar(); }, []);

  const mudar = (k) => (v) => setForm(f => ({ ...f, [k]: v }));
  const abrir = (s) => { setErro(''); setAviso(''); setForm({ id: s.id, slug: s.slug, nome: s.nome || '', descricao: s.descricao || '', preco: s.preco_base == null ? '' : String(s.preco_base).replace('.', ','), categoria: s.categoria || 'atendimento', tipo_atendimento: s.tipo_atendimento || '', checkout_url: s.checkout_url || '', exige_agenda: s.exige_agenda !== false, ativo: s.ativo !== false }); };
  const novo = () => { setErro(''); setAviso(''); setForm({ id: null, nome: '', descricao: '', preco: '', categoria: 'atendimento', tipo_atendimento: '', checkout_url: '', exige_agenda: true, ativo: true }); };

  async function salvar() {
    const preco = numero(form.preco);
    const url = form.checkout_url.trim();
    if (!form.nome.trim()) { setErro('Escreva o nome do serviço.'); return; }
    if (!Number.isFinite(preco) || preco < 0) { setErro('Preço inválido. Use, por exemplo, 147,00.'); return; }
    if (url && !url.startsWith('https://pay.cakto.com.br/')) { setErro('O link precisa começar com https://pay.cakto.com.br/'); return; }
    const linha = { nome: form.nome.trim(), descricao: form.descricao.trim() || null, preco_base: preco, categoria: form.categoria || 'atendimento', tipo_atendimento: form.tipo_atendimento || null, checkout_url: url || null, exige_agenda: form.exige_agenda, ativo: form.ativo };
    setOcupado(true); setErro('');
    let slug = form.slug;
    if (!form.id) {
      const base = slugDe(linha.nome); slug = base;
      for (let n = 2; lista.some(s => s.slug === slug); n++) slug = `${base}_${n}`;
    }
    let { error } = form.id ? await supabase.from('servicos').update(linha).eq('id', form.id) : await supabase.from('servicos').insert({ ...linha, slug });
    if (!error && INFOPRODUTO[slug]) ({ error } = await supabase.from('infoprodutos').update({ preco, checkout_url: url || null }).eq('slug', INFOPRODUTO[slug]));
    setOcupado(false);
    if (error) { setErro('Não consegui salvar: ' + error.message); return; }
    setForm(null); setAviso('Serviço salvo.'); await carregar();
  }

  const marca = (k, texto) => <label style={{ display: 'block', marginBottom: 12, fontSize: 14 }}><input type="checkbox" checked={form[k]} onChange={e => mudar(k)(e.target.checked)} /> {texto}</label>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 24, fontWeight: 700 }}>Serviços</h1>
        <BtnPrimary onClick={novo} disabled={!lista}>+ Novo serviço</BtnPrimary>
      </div>
      <p style={{ color: '#6b7280', margin: '4px 0 14px', fontSize: 13 }}>Clique num serviço para editar. Mudar o preço aqui não muda a cobrança na Cakto nem os textos da Júlia.</p>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}{erro && !form && <Aviso tipo="erro">{erro}</Aviso>}
      {!lista ? <Card>Carregando...</Card> : lista.length === 0 ? <Card style={{ textAlign: 'center', color: '#9ca3af' }}>Nenhum serviço cadastrado.</Card> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
          {lista.map(s => (
            <Card key={s.id} onClick={() => abrir(s)} style={{ padding: 16, cursor: 'pointer', borderTop: '4px solid #d7bd96', opacity: s.ativo === false ? .55 : 1 }}>
              <div style={{ fontWeight: 700 }}>{s.nome}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: '#a88a3f', margin: '4px 0' }}>{brl(s.preco_base)}</div>
              {s.descricao && <div style={{ fontSize: 13, color: '#4b5563', marginBottom: 8 }}>{s.descricao}</div>}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge label={s.categoria === 'infoproduto' ? 'Infoproduto' : 'Atendimento'} color="#6b7280" />
                {s.ativo === false && <Badge label="Inativo" color="#dc2626" />}
                {Number(s.preco_base) > 0 && !s.checkout_url && <Badge label="Falta link Cakto" color="#b45309" />}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Drawer open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Editar serviço' : 'Novo serviço'}>
        {form && <div>
          {erro && <Aviso tipo="erro">{erro}</Aviso>}
          <Campo label="Nome *" value={form.nome} onChange={mudar('nome')} />
          <Campo label="Descrição" type="textarea" rows={4} value={form.descricao} onChange={mudar('descricao')} />
          <Campo label="Preço (R$)" value={form.preco} onChange={mudar('preco')} placeholder="0 = gratuito" />
          <Campo label="Categoria" value={form.categoria} onChange={mudar('categoria')} options={CATEGORIAS} />
          <Campo label="Tipo de atendimento" value={form.tipo_atendimento} onChange={mudar('tipo_atendimento')} options={TIPOS} />
          <Campo label="Link de pagamento (Cakto)" value={form.checkout_url} onChange={mudar('checkout_url')} placeholder="https://pay.cakto.com.br/..." />
          {marca('exige_agenda', 'Precisa marcar horário na agenda')}
          {marca('ativo', 'Ativo (aparece para uso)')}
          <div style={{ display: 'flex', gap: 10 }}>
            <BtnPrimary onClick={salvar} disabled={ocupado}>{ocupado ? 'Salvando...' : 'Salvar'}</BtnPrimary>
            <BtnSecondary onClick={() => setForm(null)}>Fechar</BtnSecondary>
          </div>
        </div>}
      </Drawer>
    </div>
  );
}
