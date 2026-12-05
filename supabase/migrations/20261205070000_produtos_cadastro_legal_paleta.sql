-- Cadastro de produtos DAS G: paleta de cores + campos exigidos por lei + visão com pendências.
-- Só ACRESCENTA (não apaga nada). Colar inteiro no Supabase > SQL Editor > Run.
create table if not exists public.paleta_cores (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  hex text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  familia text not null,
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.paleta_cores enable row level security;
do $$ begin if not exists (select 1 from pg_policies where schemaname='public' and tablename='paleta_cores' and policyname='paleta_cores_auth') then
create policy paleta_cores_auth on public.paleta_cores for all to authenticated using (true) with check (true); end if; end $$;

insert into public.paleta_cores (nome, hex, familia, ordem) values
('Branco Óptico','#FFFFFF','Neutros',1),('Off White','#F5F1E8','Neutros',2),('Marfim','#EFE6D2','Neutros',3),('Pérola','#EAE4DA','Neutros',4),
('Areia','#D8C8A8','Neutros',5),('Bege','#C8B08A','Neutros',6),('Nude','#E3C2A8','Neutros',7),('Fendi','#B8A48C','Neutros',8),
('Caramelo','#A86B32','Terrosos',10),('Camel','#B98B55','Terrosos',11),('Terracota','#B5532F','Terrosos',12),('Ferrugem','#8B3A1E','Terrosos',13),
('Chocolate','#4A2C1D','Terrosos',14),('Café','#6F4E37','Terrosos',15),('Mostarda','#C9A227','Amarelos',20),('Amarelo Ouro','#E2B23C','Amarelos',21),
('Amarelo Canário','#F4E04D','Amarelos',22),('Dourado','#C5A253','Metálicos',23),('Prata','#BFC1C2','Metálicos',24),('Laranja','#E8742A','Laranjas',30),
('Coral','#F07A6A','Laranjas',31),('Salmão','#F4A48A','Laranjas',32),('Pêssego','#F6C3A8','Laranjas',33),('Vermelho','#C1121F','Vermelhos',40),
('Vermelho Cereja','#9B111E','Vermelhos',41),('Vinho','#5E1624','Vermelhos',42),('Marsala','#8A3B4A','Vermelhos',43),('Bordô','#6D0F23','Vermelhos',44),
('Rosa Bebê','#F6D1DC','Rosas',50),('Rosê','#E8B4B8','Rosas',51),('Rosa Chá','#D9A5A0','Rosas',52),('Rosa Pink','#E0218A','Rosas',53),
('Fúcsia','#C2185B','Rosas',54),('Lilás','#C8A2C8','Roxos',60),('Lavanda','#B9A7D6','Roxos',61),('Roxo','#5B2A86','Roxos',62),
('Berinjela','#3E1F47','Roxos',63),('Azul Bebê','#BFD7EA','Azuis',70),('Azul Serenity','#92A8D1','Azuis',71),('Azul Royal','#1F4FB5','Azuis',72),
('Azul Marinho','#1B2A49','Azuis',73),('Azul Petróleo','#1F4E5F','Azuis',74),('Turquesa','#30B5B0','Azuis',75),('Jeans','#4F6D8F','Azuis',76),
('Verde Menta','#A8DCC4','Verdes',80),('Verde Água','#7FC8B5','Verdes',81),('Verde Sálvia','#9CAF88','Verdes',82),('Verde Oliva','#6B7A3A','Verdes',83),
('Verde Musgo','#4A5D23','Verdes',84),('Verde Bandeira','#00843D','Verdes',85),('Verde Esmeralda','#046A4A','Verdes',86),('Cinza Claro','#D3D3D3','Cinzas',90),
('Cinza Mescla','#9E9E9E','Cinzas',91),('Grafite','#4B4F54','Cinzas',92),('Chumbo','#36393D','Cinzas',93),('Preto','#111111','Neutros',99)
on conflict (nome) do nothing;

alter table public.produtos
  add column if not exists fabricante_nome text,
  add column if not exists fabricante_cnpj text,
  add column if not exists pais_origem text,
  add column if not exists cuidados text,
  add column if not exists largura_cm numeric,
  add column if not exists gramatura_gm2 numeric,
  add column if not exists fornecedor text,
  add column if not exists estoque numeric default 0,
  add column if not exists cor_id uuid references public.paleta_cores(id) on delete set null,
  add column if not exists cor_hex text,
  add column if not exists cor_lida_hex text,
  add column if not exists atualizado_em timestamptz default now();

update public.produtos p set
  largura_cm = coalesce(p.largura_cm, (regexp_match(p.descricao_curta, 'Largura ([0-9.]+)m'))[1]::numeric * 100),
  gramatura_gm2 = coalesce(p.gramatura_gm2, (regexp_match(p.descricao_curta, '([0-9]+)g/m'))[1]::numeric),
  fornecedor = coalesce(p.fornecedor, trim((regexp_match(p.informacoes_adicionais, 'Fornecedor: ([^|]+)'))[1])),
  composicao = case when p.composicao in ('Poliéster','Algodão','Sintético') then '100% '||p.composicao else p.composicao end
where p.codigo like 'TEC-%';

create or replace view public.produtos_cadastro with (security_invoker = true) as
select p.id, p.codigo, p.nome, p.categoria_produto as categoria, p.modalidade, p.unidade, p.situacao, p.status_geral,
  p.tecido as tipo, p.composicao, p.largura_cm, p.gramatura_gm2, p.tamanhos, p.cuidados,
  p.fabricante_nome, p.fabricante_cnpj, p.pais_origem, p.fornecedor,
  p.cor_id, c.nome as cor_nome, coalesce(p.cor_hex, c.hex) as cor_hex, p.cor_lida_hex,
  p.preco_custo, p.preco_venda, p.preco_locacao, p.estoque,
  p.ncm, p.origem, p.gtin, p.cest,
  p.descricao_curta, p.descricao_completa, p.foto_original_url, p.mosaico_url, p.status_fotos,
  array_remove(array[
    case when coalesce(p.composicao,'') !~ '[0-9]+ ?%' then 'composição com % das fibras' end,
    case when p.pais_origem is null then 'país de origem' end,
    case when p.fabricante_nome is null or p.fabricante_cnpj is null then 'fabricante/importador e CNPJ' end,
    case when p.cuidados is null then 'instruções de cuidado' end,
    case when p.unidade = 'MT' and p.largura_cm is null then 'largura' end,
    case when coalesce(p.unidade,'') <> 'MT' and p.tamanhos is null and coalesce(p.categoria_produto,'') not like 'Tecidos%' then 'tamanho' end,
    case when p.ncm is null then 'NCM' end,
    case when p.origem is null then 'origem fiscal' end,
    case when coalesce(p.preco_venda,0) <= 0 then 'preço de venda' end,
    case when p.cor_id is null and p.cor_hex is null then 'cor' end,
    case when p.foto_original_url is null and p.mosaico_url is null then 'foto' end
  ], null) as pendencias,
  (coalesce(p.preco_venda,0) < coalesce(p.preco_custo,0)) as preco_abaixo_custo
from public.produtos p left join public.paleta_cores c on c.id = p.cor_id;
grant select on public.produtos_cadastro to authenticated;
revoke all on public.produtos_cadastro from anon;
