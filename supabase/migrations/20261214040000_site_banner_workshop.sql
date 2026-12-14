-- Banner do workshop O Universo dos Tecidos na home do dasgcouture.com.br (tela Site e Loja do CRM).
-- A página fica em dasgcouture.com.br/escola/workshop-tecidos (regra de rota da Vercel do site → CRM).
insert into public.site_banners (ordem, ativo, chave_imagem, rotulo, pergunta, texto, cta, href, foto_url)
select 0, true, 'banner-workshop-tecidos', 'Workshop O Universo dos Tecidos',
  'Você sabe escolher o tecido certo para cada peça?',
  'Workshop presencial no sábado, 09/01, das 14h às 17h, na Maison DAS G. Apenas 10 vagas.',
  'Garantir a minha vaga', '/escola/workshop-tecidos',
  'https://crm.dasgcouture.com.br/escola/workshop-tecidos/arte.webp'
where not exists (select 1 from public.site_banners where chave_imagem = 'banner-workshop-tecidos');
