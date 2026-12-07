import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Card, BtnPrimary, Aviso, erroDeSchema } from './ui.jsx';

// Pagamentos, nota fiscal e marketplaces. Decisão de arquitetura (07/12/2026):
// Cakto = infoprodutos e Escola; Asaas = serviços, loja e links; Rede = maquininha do balcão;
// Bling = emissão de NF-e/NFS-e e ponte com marketplaces (Mercado Livre, Shopee etc.) por API v3 via n8n.
// O CRM continua a fonte única (clientes, produtos, pedidos) e guarda o id do Bling para não duplicar.
// Nenhuma chave ou senha é salva aqui: tokens ficam no n8n/Vercel.
const STATUS = { pendente: ['Pendente', '#6b7280', '#f3f4f6'], configurando: ['Configurando', '#b45309', '#fef3c7'], ativo: ['Ativo', '#166534', '#dcfce7'], pausado: ['Pausado', '#991b1b', '#fee2e2'] };
const PASSOS = {
  asaas: ['Abrir a conta Asaas (CNPJ) e validar', 'Gerar links fixos de cada serviço e colar em Cadastros > Serviços', 'Ligar o webhook do Asaas no n8n (função asaas_registrar já pronta no banco)'],
  rede: ['Na maquininha, escolher a forma "Cartão na maquininha (Rede)" ao dar baixa no Contas a receber', 'Opcional: importar o extrato da Rede uma vez por semana para conferir'],
  bling: ['Contratar o plano do Bling com NF-e/NFS-e e integrações de marketplace', 'Criar o aplicativo na Central de Extensões do Bling (API v3) e autorizar (OAuth)', 'Fluxo n8n: CRM → Bling (clientes, produtos, pedidos) e Bling → CRM (pedidos dos marketplaces, número da nota)', 'Conferir cadastros: clientes com CPF/CEP completos e produtos com NCM, origem, unidade e peso'],
  nfe: ['Certificado digital A1 do CNPJ', 'Regime tributário e CNAE confirmados com a contabilidade', 'Série da NF-e e cadastro na prefeitura para NFS-e (serviços)', 'Natureza de operação: venda de mercadoria, prestação de serviço, locação'],
  mercadolivre: ['Ligar a conta do Mercado Livre dentro do Bling', 'Publicar anúncios a partir dos produtos com foto e NCM', 'Perguntas dos clientes aparecem na Central (aba Mercado Livre) quando o fluxo estiver ativo'],
  shopee: ['Ligar a conta da Shopee dentro do Bling', 'Publicar anúncios a partir dos produtos com foto'],
};

export default function IntegracoesVenda() {
  const [itens, setItens] = useState([]);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(null);
  const [prontos, setProntos] = useState(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('integracoes_config').select('*').order('chave');
    if (error) { setErro(erroDeSchema(error) ? 'Falta aplicar a atualização do banco das integrações.' : error.message); return; }
    setItens(data || []);
    const [cli, cliOk, prod, prodOk] = await Promise.all([
      supabase.from('clientes').select('id', { count: 'exact', head: true }),
      supabase.from('clientes').select('id', { count: 'exact', head: true }).not('cep', 'is', null).not('cidade', 'is', null).not('cpf', 'is', null),
      supabase.from('produtos').select('id', { count: 'exact', head: true }),
      supabase.from('produtos').select('id', { count: 'exact', head: true }).not('ncm', 'is', null),
    ]);
    setProntos({ cli: cli.count || 0, cliOk: cliOk.count || 0, prod: prod.count || 0, prodOk: prodOk.count || 0 });
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const mudar = async (i, campos) => {
    const { error } = await supabase.from('integracoes_config').update({ ...campos, updated_at: new Date().toISOString() }).eq('chave', i.chave);
    if (error) setErro(error.message); else carregar();
  };

  return (
    <div style={{ maxWidth: 900 }}>
      <h2 style={{ fontSize: 20, fontWeight: 700, margin: '24px 0 4px' }}>Pagamentos, nota fiscal e marketplaces</h2>
      <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 12 }}>Cakto vende os digitais e a Escola, Asaas os serviços e a loja, a Rede o balcão. A nota fiscal e os marketplaces passam pelo Bling, ligado ao CRM sem cadastro em dobro.</p>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {prontos && <Aviso tipo={prontos.cliOk < prontos.cli || prontos.prodOk < prontos.prod ? 'atencao' : 'ok'}>
        Prontos para nota: {prontos.cliOk} de {prontos.cli} clientes (CPF, CEP e cidade) e {prontos.prodOk} de {prontos.prod} produtos (com NCM). Veja em Clientes &gt; Dados para nota.
      </Aviso>}
      <Card style={{ padding: 0 }}>
        {itens.map(i => {
          const [rot, cor, fundo] = STATUS[i.status] || STATUS.pendente;
          return (
            <div key={i.chave} style={{ borderTop: '1px solid #f3f4f6', padding: '12px 16px' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 260px' }}><b style={{ fontSize: 14 }}>{i.nome}</b><div style={{ fontSize: 12, color: '#6b7280' }}>{i.observacoes}</div></div>
                <select value={i.status} onChange={e => mudar(i, { status: e.target.value })} style={{ fontSize: 12, fontWeight: 700, padding: '3px 8px', borderRadius: 12, border: 'none', background: fundo, color: cor }}>
                  {Object.entries(STATUS).map(([k, [r]]) => <option key={k} value={k}>{r}</option>)}
                </select>
                {PASSOS[i.chave] && <button type="button" onClick={() => setAberto(aberto === i.chave ? null : i.chave)} style={{ border: 'none', background: 'none', color: '#9a7a2c', textDecoration: 'underline', cursor: 'pointer', fontSize: 13 }}>{aberto === i.chave ? 'Fechar' : 'Passo a passo'}</button>}
              </div>
              {aberto === i.chave && <ol style={{ margin: '10px 0 0 18px', fontSize: 13, color: '#374151' }}>{PASSOS[i.chave].map(p => <li key={p} style={{ marginBottom: 4 }}>{p}</li>)}</ol>}
              {aberto === i.chave && <Observacao i={i} onSalvar={(observacoes) => mudar(i, { observacoes })} />}
            </div>);
        })}
      </Card>
    </div>
  );
}

function Observacao({ i, onSalvar }) {
  const [t, setT] = useState(i.observacoes || '');
  return (
    <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
      <input value={t} onChange={e => setT(e.target.value)} placeholder="Anotação (sem senhas)" style={{ flex: 1, padding: '6px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }} />
      <BtnPrimary small onClick={() => onSalvar(t)}>Salvar</BtnPrimary>
    </div>
  );
}
