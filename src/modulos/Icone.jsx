// Ícones coloridos usados na barra por setores e na roleta (o mesmo desenho nos dois lugares).
const D = {
  nova_nota: 'M5 4h14v10l-6 6H5z M13 20v-6h6 M12 7v6 M9 10h6',
  novo_lembrete: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0',
  novo_agendamento: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5 M12 13v5 M9.5 15.5h5',
  atendimentos: 'M4 5h6v4H4z M14 5h6v4h-6z M4 15h6v4H4z M7 9v6 M10 7h4 M17 9v4h-7',
  links: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  esteiras: 'M3 6h18 M3 12h18 M3 18h18 M7 4v4 M13 10v4 M17 16v4',
  dashboard: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  central: 'M4 20l1.3-4A8 8 0 1 1 8 18.7z M8.5 11h.01 M12 11h.01 M15.5 11h.01',
  agenda: 'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',
  notas: 'M5 4h14v10l-6 6H5z M13 20v-6h6 M8 9h8',
  clientes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 3.5-6 8-6s8 2 8 6',
  os: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.5 7.5L20 18 M8.5 16.5L20 6',
  orcamentos: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
  ia: 'M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8z M18 16v5 M15.500 18.5h5',
  fluxo: 'M3 5h6v5H3z M15 14h6v5h-6z M9 7.500h6v6.500',
  tarefas: 'M4 6l1.500 1.500L8 5 M4 12l1.500 1.500L8 11 M4 18l1.500 1.500L8 17 M11 6h9 M11 12h9 M11 18h9',
  atendimento: 'M4 14v-2a8 8 0 0 1 16 0v2 M4 13h3v6H4z M17 13h3v6h-3z',
  infoprodutos: 'M4 5h16v11H4z M9 20h6 M12 16v4 M10.500 8.500l4 2-4 2z',
  cadastros: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z M2.500 20c0-3.500 3-5.500 6.500-5.500s6.500 2 6.500 5.500 M16 4.500a3.500 3.500 0 0 1 0 6.500 M18 14.800c2.200.700 3.500 2.500 3.500 5.200',
  consultoria: 'M4 5h16v11H10l-5 4v-4H4z M8 9h8 M8 12h5',
  criacao: 'M4 20l1-4L16 5l3 3L8 19z M14 7l3 3',
  pedidosvenda: 'M5 8h14l-1 13H6z M9 10V6a3 3 0 0 1 6 0v4',
  processos: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
  provas: 'M12 9V8a2 2 0 1 0-2-2 M12 9l9 7v2H3v-2z',
  financeiro: 'M3 7h18v13H3z M3 7l13-4v4 M16 13.500h2',
  compras: 'M3 4h2l2.500 11h11L21 7H6 M9 20h.01 M17 20h.01',
  marketing: 'M4 10v4h3l9 5V5l-9 5z M19 9.500a4 4 0 0 1 0 5 M8 14l1 6',
  feedback: 'M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.800z',
  relatorios: 'M4 3v18h17 M8 17v-5 M12.500 17V7 M17 17v-8',
  produtos: 'M3 3h8l10 10-8 8L3 11z M7.500 7.500h.01',
  engrenagem: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 5l3 3 M16 16l3 3 M19 5l-3 3 M8 16l-3 3',
  logins: 'M8 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 12h9 M18 12v4 M21 12v3',
  fichas: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7 M9 15h7',
  tecidos: 'M4 6h13a3 3 0 0 1 0 6H4z M4 6v12h13 M4 12v0',
  integracoes: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0z M12 17v4',
  servicos: 'M12 3l2.500 5.500L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.500-.500z M5 22h14',
};
// ícone de cada setor da barra (pela primeira função dele)
export const ICONE_DO_SETOR = { dashboard: 'dashboard', central: 'atendimento', atendimento: 'atendimento', clientes: 'clientes', consultoria: 'consultoria', orcamentos: 'orcamentos', os: 'os', processos: 'relatorios' };

// Cor própria de cada função: [traço, preenchimento suave]. WhatsApp usa o verde padrão.
const VERDE_WHATS = '#25D366';
const COR = {
  dashboard: ['#4f46e5', '#c7d2fe'], central: ['#128c4b', VERDE_WHATS], agenda: ['#1a73e8', '#cfe2fc'], notas: ['#a16207', '#fde68a'],
  clientes: ['#7c3aed', '#ddd6fe'], os: ['#be185d', '#fbcfe8'], orcamentos: ['#0f766e', '#b5ece4'], ia: ['#9333ea', '#e9d5ff'],
  fluxo: ['#0369a1', '#bae6fd'], tarefas: ['#c2410c', '#fed7aa'], atendimento: ['#0e7490', '#a5f3fc'], infoprodutos: ['#dc2626', '#fecaca'],
  cadastros: ['#6d28d9', '#ddd6fe'], consultoria: ['#c026d3', '#f5d0fe'], criacao: ['#ea580c', '#fed7aa'], pedidosvenda: ['#db2777', '#fbcfe8'],
  processos: ['#475569', '#cbd5e1'], provas: ['#9f1239', '#fecdd3'], financeiro: ['#15803d', '#bbf7d0'], compras: ['#b45309', '#fde68a'],
  marketing: ['#e11d48', '#fecdd3'], feedback: ['#ca8a04', '#fef08a'], relatorios: ['#1d4ed8', '#bfdbfe'], produtos: ['#92400e', '#fde0c2'], servicos: ['#a16207', '#f5e1bd'], engrenagem: ['#374151', '#d1d5db'], logins: ['#b45309', '#fde68a'], integracoes: ['#0369a1', '#bae6fd'], fichas: ['#4338ca', '#c7d2fe'], tecidos: ['#be123c', '#fecdd3'],
};
// formas fechadas pintadas atrás do traço
const FUNDO = {
  dashboard: 'M4 4h7v7H4z M13 13h7v7h-7z',
  central: 'M4 20l1.3-4A8 8 0 1 1 8 18.7z',
  agenda: 'M4 6h16v4H4z',
  notas: 'M5 4h14v10l-6 6H5z',
  clientes: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 3.5-6 8-6s8 2 8 6z',
  os: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  orcamentos: 'M6 3h12v18l-3-2-3 2-3-2-3 2z',
  ia: 'M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8z',
  fluxo: 'M3 5h6v5H3z M15 14h6v5h-6z',
  atendimento: 'M4 13h3v6H4z M17 13h3v6h-3z',
  infoprodutos: 'M4 5h16v11H4z',
  cadastros: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z M2.500 20c0-3.500 3-5.500 6.500-5.500s6.500 2 6.500 5.500z',
  consultoria: 'M4 5h16v11H10l-5 4v-4H4z',
  criacao: 'M4 20l1-4L16 5l3 3L8 19z',
  pedidosvenda: 'M5 8h14l-1 13H6z',
  processos: 'M12 3l9 5-9 5-9-5z',
  provas: 'M12 9l9 7v2H3v-2z',
  financeiro: 'M3 7h18v13H3z',
  compras: 'M7.500 15L5.800 7H21l-3 8z',
  marketing: 'M4 10v4h3l9 5V5l-9 5z',
  feedback: 'M12 3l2.700 5.700 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.800z',
  produtos: 'M3 3h8l10 10-8 8L3 11z',
  servicos: 'M12 3l2.500 5.500L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.500-.500z',
};

export default function Icone({ nome, tam = 18, traco = 1.6 }) {
  if (!D[nome]) return null;
  const [linha, fundo] = COR[nome] || ['currentColor', 'none'];
  const whats = nome === 'central'; // balão verde cheio com pontos brancos
  return (
    <svg aria-hidden="true" width={tam} height={tam} viewBox="0 0 24 24" fill="none" strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      {FUNDO[nome] && <path d={FUNDO[nome]} fill={fundo} />}
      <path d={D[nome]} stroke={whats ? VERDE_WHATS : linha} />
      {whats && <path d="M8.5 11h.01 M12 11h.01 M15.5 11h.01" stroke="#fff" strokeWidth={traco + 0.8} />}
    </svg>
  );
}
