-- 07/12/2026: painel "Site" no CRM. Fotos, banners e ajustes do dasgcouture.com.br editáveis pela MPH.
-- Só aditivo. Arquivos sobem para o bucket público site-midia (pasta site/), que já tem policies de admin.

create table if not exists public.site_imagens (
  chave text primary key,
  rotulo text not null,
  foto_url text not null default '',
  alt text not null default '',
  ordem int not null default 0,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.site_banners (
  id uuid primary key default gen_random_uuid(),
  ordem int not null default 0,
  ativo boolean not null default true,
  chave_imagem text not null,
  rotulo text not null default '',
  pergunta text not null default '',
  texto text not null default '',
  cta text not null default '',
  href text not null default '/',
  foto_url text not null default '',
  atualizado_em timestamptz not null default now()
);

create table if not exists public.site_ajustes (
  chave text primary key,
  rotulo text not null,
  valor text not null default '',
  ajuda text,
  atualizado_em timestamptz not null default now()
);

alter table public.site_imagens enable row level security;
alter table public.site_banners enable row level security;
alter table public.site_ajustes enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename='site_imagens' and policyname='authenticated_full_access') then
    create policy authenticated_full_access on public.site_imagens for all to authenticated using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename='site_banners' and policyname='authenticated_full_access') then
    create policy authenticated_full_access on public.site_banners for all to authenticated using (true) with check (true); end if;
  if not exists (select 1 from pg_policies where tablename='site_ajustes' and policyname='authenticated_full_access') then
    create policy authenticated_full_access on public.site_ajustes for all to authenticated using (true) with check (true); end if;
end $$;

insert into public.site_imagens (chave, rotulo, alt, ordem) values
 ('manifesto-ju','Manifesto: foto da Ju','Ju Pereira, estilista da DAS G',1),
 ('meu-look-ideal','Serviço: Meu Look Ideal','Meu Look Ideal',10),
 ('feito-para-mim','Serviço: Feito para Mim','Feito para Mim, criação exclusiva',11),
 ('minha-estilista','Serviço: Minha Estilista','Minha Estilista',12),
 ('minha-consultora-de-imagem','Serviço: Minha Consultora de Imagem','Minha Consultora de Imagem',13),
 ('minha-assessora-de-imagem','Serviço: Minha Assessora de Imagem','Minha Assessora de Imagem',14),
 ('meu-orcamento','Serviço: Meu Orçamento','Meu Orçamento',15),
 ('curadoria-de-tecidos','Serviço: Curadoria de Tecidos','Curadoria de Tecidos',16),
 ('curadoria-de-marcacao','Serviço: Curadoria de Marcação','Curadoria de Marcação',17),
 ('curadoria-de-solucoes','Serviço: Curadoria de Soluções','Curadoria de Soluções',18),
 ('textil','Página DAS G Têxtil','DAS G Têxtil, tecidos a metro',20)
on conflict (chave) do nothing;

insert into public.site_banners (ordem, chave_imagem, rotulo, pergunta, texto, cta, href)
select * from (values
 (1,'banner-sob-medida','Alta costura sob medida','E se o vestido fosse desenhado só para você?','Criações exclusivas para noivas, mães, madrinhas e grandes festas, modeladas para o seu corpo e o seu momento.','Criar o meu vestido','/servicos/feito-para-mim'),
 (2,'banner-assessoria','Minha Assessora de Imagem','Quem cuida da sua imagem no dia mais importante?','Do dress code à última prova: uma estilista ao seu lado para você só viver o momento.','Conhecer a assessoria','/servicos/minha-assessora-de-imagem'),
 (3,'banner-paleta','Minha Paleta de Cores','Você sabe quais cores acendem o seu rosto?','Descubra a sua cartela pessoal com uma foto e um quiz, e acerte em cada compra.','Descobrir minhas cores','/infoprodutos/minha-paleta'),
 (4,'banner-textil','DAS G Têxtil','O tecido certo muda tudo. Você sabe escolher?','Tecidos selecionados pela estilista, vendidos a metro, com orientação de uso e caimento.','Ver os tecidos','/textil'),
 (5,'banner-escola','Escola DAS G de Moda & Costura','Pronta para costurar as suas próprias criações?','Turmas de 6 a 8 alunas, iniciante, avançado e alta costura. Início das aulas em 11 de fevereiro.','Ver turmas e agenda','/escola'),
 (6,'banner-atelie','Ateliê DAS G','Aquela peça perfeita só precisa de um ajuste?','Ajustes, reformas e acabamentos feitos com o cuidado de quem faz alta costura.','Conhecer o ateliê','/atelie')
) v where not exists (select 1 from public.site_banners);

insert into public.site_ajustes (chave, rotulo, valor, ajuda) values
 ('prazo_sob_demanda','Prazo das peças sob demanda','Sob demanda · entrega em até 25 dias úteis','Aparece em cada peça da vitrine.')
on conflict (chave) do nothing;

create or replace function public.site_config_publica()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'imagens', coalesce((select jsonb_object_agg(chave, jsonb_build_object('foto', foto_url, 'alt', alt)) from site_imagens where foto_url <> ''), '{}'::jsonb),
    'banners', coalesce((select jsonb_agg(jsonb_build_object('chave', chave_imagem, 'rotulo', rotulo, 'pergunta', pergunta, 'texto', texto,
                  'cta', cta, 'href', href, 'foto', foto_url) order by ordem) from site_banners where ativo), '[]'::jsonb),
    'ajustes', coalesce((select jsonb_object_agg(chave, valor) from site_ajustes), '{}'::jsonb)
  );
$$;
revoke all on function public.site_config_publica() from public;
grant execute on function public.site_config_publica() to anon, authenticated;
-- Rollback: drop function site_config_publica(); drop table site_banners, site_imagens, site_ajustes;
