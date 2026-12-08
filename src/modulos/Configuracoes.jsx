import IntegracoesVenda from './IntegracoesVenda.jsx';
import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { whatsappConfigurado } from '../lib/whatsapp.js';
import { metaConfigurado } from '../lib/meta.js';
import { meetConfigurado, alertaConfigurado, assistenteConfigurado } from '../lib/meet.js';
import { Card, BtnPrimary, BtnSecondary, Aviso, Campo } from './ui.jsx';

// Telas da engrenagem (configurações). Chaves e senhas NUNCA são digitadas nem guardadas aqui:
// tudo que fica no navegador pode ser lido por quem acessa o site.
const titulo = (t, sub) => <div style={{ marginBottom: 20 }}><h1 style={{ fontSize: 24, fontWeight: 700 }}>{t}</h1><p style={{ color: '#6b7280', marginTop: 4 }}>{sub}</p></div>;

export function Logins({ email, onNavegar }) {
  const [senha, setSenha] = useState('');
  const [repetir, setRepetir] = useState('');
  const [retorno, setRetorno] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function trocar() {
    if (senha.length < 8) { setRetorno(['erro', 'Use pelo menos 8 caracteres.']); return; }
    if (senha !== repetir) { setRetorno(['erro', 'As duas senhas não são iguais.']); return; }
    setOcupado(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setOcupado(false);
    if (error) { setRetorno(['erro', 'Não consegui trocar a senha: ' + error.message]); return; }
    setSenha(''); setRepetir(''); setRetorno(['ok', 'Senha trocada.']);
  }

  return (
    <div style={{ maxWidth: 560 }}>
      {titulo('Logins e senha', 'Quem entra no CRM')}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 4 }}>Seu login</div>
        <div style={{ color: '#6b7280', marginBottom: 14 }}>{email}</div>
        {retorno && <Aviso tipo={retorno[0]}>{retorno[1]}</Aviso>}
        <Campo label="Nova senha" type="password" value={senha} onChange={setSenha} />
        <Campo label="Repita a nova senha" type="password" value={repetir} onChange={setRepetir} />
        <BtnPrimary onClick={trocar} disabled={ocupado}>{ocupado ? 'Trocando...' : 'Trocar senha'}</BtnPrimary>
      </Card>
      <Card>
        <div style={{ fontWeight: 700, marginBottom: 6 }}>Logins para a equipe</div>
        <p style={{ fontSize: 14, color: '#374151', marginBottom: 10 }}>Ainda não é possível criar por aqui. Hoje qualquer login vê o CRM inteiro, então antes é preciso definir o que cada pessoa pode acessar.</p>
        <BtnSecondary onClick={() => onNavegar('cadastros')}>Cadastrar colaboradores</BtnSecondary>
      </Card>
    </div>
  );
}

export function Integracoes({ onAbrirCentral }) {
  const itens = [
    ['Envio de WhatsApp', whatsappConfigurado(), 'Vercel (endereço do n8n)'],
    ['Resposta no Instagram e Facebook', metaConfigurado(), 'Vercel e credenciais do n8n'],
    ['Google Meet', meetConfigurado(), 'Vercel e credenciais do n8n'],
    ['Alerta no WhatsApp da Juliana', alertaConfigurado(), 'Vercel (endereço do n8n)'],
    ['Assistente de dúvidas (IA)', assistenteConfigurado(), 'Vercel e credenciais do n8n'],
    ['Cadastro de produto pelo n8n', !!import.meta.env.VITE_N8N_WEBHOOK_CADASTRO_URL, 'Vercel (endereço do n8n)'],
  ];
  return (
    <div style={{ maxWidth: 760 }}>
      {titulo('Integrações', 'O que está ligado ao CRM e onde cada chave é configurada')}
      <Aviso tipo="info">Por segurança, chaves e senhas não são digitadas aqui. “Configurado” indica que o endereço foi preenchido, não que o serviço foi testado agora.</Aviso>
      <Card style={{ padding: 0, marginBottom: 16 }}>
        {itens.map(([nome, ok, onde]) => (
          <div key={nome} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '12px 16px', borderTop: '1px solid #f3f4f6', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 260px' }}><b style={{ fontSize: 14 }}>{nome}</b><div style={{ fontSize: 12, color: '#9ca3af' }}>{onde}</div></div>
            <span style={{ fontSize: 12, fontWeight: 700, padding: '3px 10px', borderRadius: 12, background: ok ? '#dcfce7' : '#f3f4f6', color: ok ? '#166534' : '#6b7280' }}>{ok ? 'Configurado' : 'Não configurado'}</span>
          </div>
        ))}
      </Card>
      <Card>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Canais e Júlia</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {[['canais', 'Canais'], ['respostas', 'Respostas automáticas'], ['base', 'Base da Júlia']].map(([id, nome]) => <BtnSecondary key={id} onClick={() => onAbrirCentral(id)}>{nome}</BtnSecondary>)}
        </div>
      </Card>
      <IntegracoesVenda />
    </div>
  );
}
