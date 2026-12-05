import { useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { BtnSecondary } from './ui.jsx';

// Sugestão de venda combinada. Só abre o WhatsApp com a mensagem pronta: nada é enviado sozinho.
const OFERTAS = {
  paleta: { slug: 'my_paleta', botao: 'Oferecer Minha Paleta', texto: (n) => `Oi, ${n}! 💛 Para completar o seu Raio X do Estilo, a Minha Paleta mostra as cores que mais valorizam você.` },
  estilista: { slug: 'personal_stylist', botao: 'Oferecer Feito para Mim', texto: (n) => `Oi, ${n}! 💛 Se você quiser ir além do Meu Look Ideal, o Feito para Mim traz o Raio X do Estilo, a criação do seu vestido, croqui e dossiê.` },
  personal: { slug: 'my_personal_stylist', botao: 'Oferecer Minha Estilista', texto: (n) => `Oi, ${n}! 💛 A Minha Estilista leva a consultoria para a sua imagem e o seu guarda-roupa, com Raio X do Estilo, Minha Paleta, dossiê completo e roteiro de imagem.` },
  cerimonial: { slug: 'stylist_cerimonial', botao: 'Oferecer Minha Assessora de Imagem', texto: (n) => `Oi, ${n}! 💛 No dia do evento, a Minha Assessora de Imagem acompanha você enquanto se arruma e se veste, até a entrada.` },
};
export function ofertasDaOS(os) {
  const o = [];
  if (os?.tipo_atendimento === 'consultivo') o.push('estilista');
  if (os?.tipo_atendimento === 'completo') o.push('personal');
  if (String(os?.status || '').startsWith('prova') || String(os?.status || '').startsWith('ajuste')) o.push('cerimonial');
  return o;
}

export default function Upsell({ cliente, ofertas }) {
  const [erro, setErro] = useState('');
  const tel = String(cliente?.telefone || '').replace(/\D/g, '');
  if (!ofertas?.length || tel.length < 10) return null;
  async function abrir(k) {
    const o = OFERTAS[k]; setErro('');
    // abre a aba antes da consulta para o navegador não bloquear
    const aba = window.open('about:blank', '_blank');
    const { data, error } = await supabase.from('servicos').select('preco_base, checkout_url').eq('slug', o.slug).single();
    if (error) { aba?.close(); setErro(error.message); return; }
    const valor = Number(data.preco_base).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const msg = `${o.texto(String(cliente.nome || '').split(' ')[0])}\n\nInvestimento: ${valor}${data.checkout_url ? '\n' + data.checkout_url : ''}`;
    const url = `https://wa.me/${tel.startsWith('55') && tel.length >= 12 ? tel : '55' + tel}?text=${encodeURIComponent(msg)}`;
    if (aba) { aba.opener = null; aba.location.href = url; } else window.open(url, '_blank', 'noopener');
  }
  return (
    <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
      {ofertas.map(k => <BtnSecondary key={k} small onClick={() => abrir(k)}>💡 {OFERTAS[k].botao}</BtnSecondary>)}
      {erro && <span style={{ color: '#b91c1c', fontSize: 12 }}>{erro}</span>}
    </span>
  );
}
