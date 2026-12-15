// Importar clientes do Bling pela planilha (CSV) que o próprio Bling exporta.
// Passo 1: escolher o arquivo → prévia (novas, completar cadastro, já iguais, repetidas, fornecedores).
// Passo 2: só grava depois do clique em "Importar". Cadastro existente só ganha o que estiver vazio.
import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { decodificar, planejar } from '../lib/importBling.js';
import { Drawer, BtnPrimary, BtnSecondary, Aviso } from './ui.jsx';

// Busca todas as clientes em blocos de 1.000 (limite do Supabase), para comparar com a base inteira.
async function todasAsClientes() {
  const todas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabase.from('clientes').select('id, nome, telefone, email, cpf, cnpj, bling_id, tipo_pessoa, razao_social, rg, ie, nascimento, cep, logradouro, numero, complemento, bairro, cidade, uf, endereco, apelido').range(de, de + 999);
    if (error) throw error;
    todas.push(...data);
    if (data.length < 1000) return todas;
  }
}

const ROTULO = { nome: 'Nome', telefone: 'Telefone', email: 'E-mail', cpf: 'CPF', cnpj: 'CNPJ', cidade: 'Cidade', uf: 'UF' };
const th = { textAlign: 'left', padding: '6px 8px', fontSize: 11, color: '#6b7280', borderBottom: '1px solid #e5e7eb' };
const td = { padding: '6px 8px', fontSize: 12, borderBottom: '1px solid #f3f4f6' };

function Numero({ n, rotulo, cor }) {
  return <div style={{ flex: '1 1 110px', border: '1px solid #e5e7eb', borderRadius: 8, padding: '10px 12px' }}>
    <div style={{ fontSize: 22, fontWeight: 700, color: cor }}>{n}</div><div style={{ fontSize: 12, color: '#6b7280' }}>{rotulo}</div>
  </div>;
}

export default function ImportarBling({ open, onClose, onConcluido }) {
  const [texto, setTexto] = useState(''); const [nomeArq, setNomeArq] = useState('');
  const [plano, setPlano] = useState(null); const [comFornec, setComFornec] = useState(false);
  const [estado, setEstado] = useState(''); const [erro, setErro] = useState(''); const [feito, setFeito] = useState(null);

  const analisar = async (t, incluirFornecedores) => {
    setErro(''); setEstado('Comparando com as clientes do CRM...');
    try { setPlano(planejar(t, await todasAsClientes(), { incluirFornecedores })); }
    catch (e) { setErro('Não consegui ler as clientes do CRM: ' + e.message); }
    setEstado('');
  };
  const escolher = async (ev) => {
    const f = ev.target.files?.[0]; if (!f) return;
    setFeito(null); setPlano(null); setNomeArq(f.name);
    if (!/\.(csv|txt)$/i.test(f.name)) { setErro('Use a exportação em CSV do Bling (se veio em Excel, abra e salve como CSV).'); return; }
    const t = decodificar(await f.arrayBuffer()); setTexto(t); analisar(t, comFornec);
  };

  const importar = async () => {
    setErro(''); let criadas = 0, completadas = 0; const falhas = [];
    const lote = 200;
    for (let i = 0; i < plano.novas.length; i += lote) {
      setEstado(`Cadastrando novas: ${i} de ${plano.novas.length}...`);
      const { error } = await supabase.from('clientes').insert(plano.novas.slice(i, i + lote));
      if (error) falhas.push(`Lote ${i / lote + 1}: ${error.message}`); else criadas += Math.min(lote, plano.novas.length - i);
    }
    for (let i = 0; i < plano.completar.length; i++) {
      if (i % 20 === 0) setEstado(`Completando cadastros: ${i} de ${plano.completar.length}...`);
      const { existente, upd } = plano.completar[i];
      const { error } = await supabase.from('clientes').update(upd).eq('id', existente.id);
      if (error) falhas.push(`${existente.nome}: ${error.message}`); else completadas++;
    }
    setEstado(''); setFeito({ criadas, completadas, falhas }); setPlano(null);
    onConcluido?.();
  };

  const fechar = () => { if (estado) return; setPlano(null); setTexto(''); setFeito(null); setErro(''); onClose(); };
  const amostra = plano ? plano.novas.slice(0, 10) : [];

  return (
    <Drawer open={open} onClose={fechar} title="Importar clientes do Bling" width={760}>
      <p style={{ fontSize: 13, color: '#4b5563', marginBottom: 12 }}>
        No Bling: <b>Cadastros › Clientes e Fornecedores</b>, botão de opções (⋯) › <b>Exportar</b> em CSV. Escolha o arquivo aqui.
        Nada é gravado antes de você conferir a prévia e clicar em Importar.
      </p>
      <input type="file" accept=".csv,.txt,text/csv" onChange={escolher} disabled={!!estado} style={{ marginBottom: 12 }} />
      <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginBottom: 12 }}>
        <input type="checkbox" checked={comFornec} disabled={!!estado} onChange={e => { setComFornec(e.target.checked); if (texto) analisar(texto, e.target.checked); }} />
        Trazer também quem no Bling é só fornecedor ou transportadora
      </label>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {estado && <Aviso tipo="info">{estado}</Aviso>}
      {feito && <Aviso tipo={feito.falhas.length ? 'atencao' : 'ok'}>
        Pronto: {feito.criadas} clientes novas cadastradas e {feito.completadas} cadastros completados.
        {feito.falhas.length > 0 && <><br />Não gravou: {feito.falhas.slice(0, 5).join('; ')}{feito.falhas.length > 5 ? ` e mais ${feito.falhas.length - 5}` : ''}</>}
      </Aviso>}

      {plano?.erro && <Aviso tipo="erro">{plano.erro}</Aviso>}
      {plano && !plano.erro && !estado && <>
        <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 8 }}>{nomeArq}: {plano.total} linhas na planilha.</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          <Numero n={plano.novas.length} rotulo="clientes novas" cor="#16a34a" />
          <Numero n={plano.completar.length} rotulo="já existem, vão ganhar dados que faltam" cor="#0ea5e9" />
          <Numero n={plano.iguais.length} rotulo="já existem completas (nada muda)" cor="#6b7280" />
          <Numero n={plano.repetidas.length} rotulo="repetidas na planilha (ignoradas)" cor="#b45309" />
          {plano.fornecedores.length > 0 && <Numero n={plano.fornecedores.length} rotulo="só fornecedor (fora)" cor="#6b7280" />}
          {plano.semNome.length > 0 && <Numero n={plano.semNome.length} rotulo="sem nome (fora)" cor="#dc2626" />}
        </div>
        <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 12 }}>
          Colunas reconhecidas: {Object.keys(plano.colunas).join(', ')}. Para não duplicar, compara id do Bling, CPF/CNPJ, e-mail e telefone (8 últimos dígitos). Cadastro que já existe só recebe o que está vazio no CRM.
        </div>

        {amostra.length > 0 && <>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Amostra das novas ({amostra.length} de {plano.novas.length})</div>
          <div style={{ overflowX: 'auto', marginBottom: 14 }}><table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>{Object.values(ROTULO).map(r => <th key={r} style={th}>{r}</th>)}</tr></thead>
            <tbody>{amostra.map((c, i) => <tr key={i}>{Object.keys(ROTULO).map(k => <td key={k} style={td}>{c[k] || '—'}</td>)}</tr>)}</tbody>
          </table></div>
        </>}
        {plano.completar.length > 0 && <>
          <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Cadastros que serão completados (até 10)</div>
          <div style={{ marginBottom: 14 }}>{plano.completar.slice(0, 10).map((p, i) => (
            <div key={i} style={{ fontSize: 12, padding: '4px 0', borderBottom: '1px solid #f3f4f6' }}>
              <b>{p.existente.nome}</b> <span style={{ color: '#6b7280' }}>(achada por {p.por})</span>: {Object.keys(p.upd).filter(k => k !== 'bling_id').join(', ') || 'só o id do Bling'}
            </div>))}</div>
        </>}
        {plano.repetidas.length > 0 && <details style={{ fontSize: 12, marginBottom: 14 }}>
          <summary style={{ cursor: 'pointer' }}>Ver as repetidas na planilha</summary>
          {plano.repetidas.slice(0, 50).map((r, i) => <div key={i} style={{ padding: '2px 0' }}>{r.cliente.nome} = {r.igualA.nome} (mesmo {r.por})</div>)}
        </details>}

        <div style={{ display: 'flex', gap: 8 }}>
          <BtnPrimary onClick={importar} disabled={!plano.novas.length && !plano.completar.length}>
            Importar {plano.novas.length} novas e completar {plano.completar.length}
          </BtnPrimary>
          <BtnSecondary onClick={fechar}>Cancelar</BtnSecondary>
        </div>
      </>}
    </Drawer>
  );
}
