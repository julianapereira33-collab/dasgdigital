// Envio de WhatsApp pelo CRM -> webhook do n8n ("Das G — CRM Envia WhatsApp").
// O n8n manda pela Evolution API, grava a mensagem como out_humano em conversas_whatsapp e
// pausa a Julia nesse numero. Variaveis na Vercel: VITE_N8N_ENVIAR_URL e VITE_N8N_ENVIAR_SECRET.

export function normalizarTelefone(tel) {
  const d = String(tel || '').replace(/\D/g, '');
  if (!d) return '';
  let n = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  // celular brasileiro sem o 9: DDD + 8 dígitos começando em 6-9 -> insere o 9
  if (n.length === 10 && /^[6-9]/.test(n.slice(2))) n = n.slice(0, 2) + '9' + n.slice(2);
  return '55' + n;
}

// Grupos de WhatsApp que aparecem na Central de Atendimento (aba Grupos).
// O n8n ("Roteador Evolution" e "CRM Envia WhatsApp") tem a mesma lista: para incluir outro grupo, mude nos três lugares.
export const GRUPOS_CENTRAL = {
  '120363400347680396@g.us': 'CLUBE - DAS G',
  '120363420294171396@g.us': 'Clube da Costura',
};
export const ehGrupo = (id) => /@g\.us$/.test(String(id || ''));
export const nomeGrupo = (id) => GRUPOS_CENTRAL[id] || 'Grupo';

export function whatsappConfigurado() {
  return !!import.meta.env.VITE_N8N_ENVIAR_URL;
}

// Retorna { ok:true } ou { ok:false, erro:'texto pra mostrar' }
export async function enviarWhatsApp({ telefone, nome, mensagem, autor }) {
  const url = import.meta.env.VITE_N8N_ENVIAR_URL;
  if (!url) return { ok: false, erro: 'Envio de WhatsApp ainda não configurado (falta VITE_N8N_ENVIAR_URL na Vercel).' };
  // Grupo: o JID vai como está (só os grupos de GRUPOS_CENTRAL são aceitos pelo n8n).
  const phone = ehGrupo(telefone) ? telefone : normalizarTelefone(telefone);
  if (!phone) return { ok: false, erro: 'Cliente sem telefone cadastrado.' };
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dasg-secret': import.meta.env.VITE_N8N_ENVIAR_SECRET || '' },
      body: JSON.stringify({ phone, nome: nome || '', mensagem, ...(autor ? { autor } : {}) }),
    });
    if (!r.ok) return { ok: false, erro: r.status === 500 ? 'Não foi possível enviar: confira se o telefone tem WhatsApp (DDD + 9 dígitos). Se estiver certo, o WhatsApp da Das G pode estar desconectado.' : 'O n8n recusou o envio (HTTP ' + r.status + ').' };
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: 'Não consegui falar com o n8n: ' + e.message };
  }
}

// Envia imagem, vídeo ou PDF (link temporário do armazenamento do CRM) pelo mesmo webhook.
export async function enviarMidiaWhatsApp({ telefone, nome, url: arquivo, nomeArquivo, legenda }) {
  const url = import.meta.env.VITE_N8N_ENVIAR_URL;
  if (!url) return { ok: false, erro: 'Envio de WhatsApp ainda não configurado (falta VITE_N8N_ENVIAR_URL na Vercel).' };
  const phone = normalizarTelefone(telefone);
  if (!phone) return { ok: false, erro: 'Cliente sem telefone cadastrado.' };
  const ext = (String(nomeArquivo).split('.').pop() || '').toLowerCase();
  const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', mov: 'video/quicktime', pdf: 'application/pdf' }[ext] || 'application/octet-stream';
  const mediatype = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : 'document';
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-dasg-secret': import.meta.env.VITE_N8N_ENVIAR_SECRET || '' },
      // "mensagem" é o texto que fica registrado na conversa e a legenda do arquivo
      body: JSON.stringify({ phone, nome: nome || '', mensagem: legenda || `📎 ${nomeArquivo}`, media_url: arquivo, mediatype, mimetype: mime, file_name: nomeArquivo }),
    });
    if (!r.ok) return { ok: false, erro: 'O envio do arquivo falhou (HTTP ' + r.status + '). Confira o telefone e se o WhatsApp da Das G está conectado.' };
    return { ok: true };
  } catch (e) {
    return { ok: false, erro: 'Não consegui falar com o n8n: ' + e.message };
  }
}

// Abre a conversa no WhatsApp Web numa janela ao lado do CRM; a chamada de vídeo é iniciada lá.
export function abrirChamadaWhatsApp(telefone) {
  const phone = normalizarTelefone(telefone);
  if (!phone) return false;
  const w = Math.round((window.screen?.availWidth || 1400) / 2);
  const h = window.screen?.availHeight || 900;
  window.open(`https://web.whatsapp.com/send?phone=${phone}`, 'whatsappDasG', `popup=yes,left=0,top=0,width=${w},height=${h}`);
  return true;
}

// Mensagens-padrão (editáveis na tela antes de enviar)
export function msgConfirmacaoEvento({ nomeCliente, tipoLabel, data, local }) {
  const primeiro = (nomeCliente || '').split(' ')[0] || 'tudo bem';
  const quando = new Date(data).toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  let m = `Olá, ${primeiro}! Aqui é da DAS G. Seu horário de *${tipoLabel}* está reservado para *${quando}*.`;
  if (local) m += `\nLocal: ${local}.`;
  m += '\n\nPode me confirmar respondendo *SIM*? Se precisar remarcar, é só avisar.';
  return m;
}

export function msgAvisoTarefa({ nomeCliente, titulo, prazo }) {
  const primeiro = (nomeCliente || '').split(' ')[0] || 'tudo bem';
  let m = `Olá, ${primeiro}! Aqui é da DAS G. ${titulo}.`;
  if (prazo) m += `\nPrazo: ${new Date(prazo + 'T12:00:00').toLocaleDateString('pt-BR')}.`;
  m += '\n\nQualquer dúvida é só me chamar por aqui.';
  return m;
}
