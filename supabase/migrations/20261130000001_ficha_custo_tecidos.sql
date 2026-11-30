-- Ficha de custo: catálogo de tecidos, valores padrão de hora/taxas e mão de obra por atividade.
create table if not exists public.tecidos_catalogo (
  id uuid primary key default gen_random_uuid(),
  codigo text unique,
  nome text not null,
  grupo text,
  unidade text not null default 'm',
  preco_custo numeric not null default 0 check (preco_custo >= 0),
  preco_venda numeric check (preco_venda >= 0),
  fornecedor text,
  largura_cm numeric,
  detalhes text,
  link text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tecidos_catalogo enable row level security;
drop policy if exists authenticated_full_access on public.tecidos_catalogo;
create policy authenticated_full_access on public.tecidos_catalogo for all to authenticated using (true) with check (true);

create table if not exists public.custo_config (
  id smallint primary key default 1 check (id = 1),
  atividades jsonb not null,
  taxas jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.custo_config enable row level security;
drop policy if exists authenticated_full_access on public.custo_config;
create policy authenticated_full_access on public.custo_config for all to authenticated using (true) with check (true);
insert into public.custo_config (id, atividades, taxas) values (1,
  '[{"chave":"molde","nome":"Modelagem / molde","valor_hora":60},{"chave":"corte","nome":"Corte","valor_hora":60},{"chave":"montagem","nome":"Montagem / costura","valor_hora":60},{"chave":"provas","nome":"Provas e ajustes","valor_hora":60}]'::jsonb,
  '{"margem_lucro_pct":30,"taxa_cartao_pct":5,"nota_pct":0,"desconto_dinheiro_pct":5}'::jsonb)
on conflict (id) do nothing;

alter table public.orcamentos add column if not exists mao_de_obra jsonb;
alter table public.os_materiais add column if not exists tecido_id uuid references public.tecidos_catalogo(id) on delete set null;

insert into public.tecidos_catalogo (codigo,nome,grupo,unidade,preco_custo,preco_venda,fornecedor,largura_cm,detalhes,link) values
('TEC-001','Crepe Dunas','Crepe','m',9.50,13.99,'Linda Têxtil',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 170g/m²','https://www.pontodotecido.com.br/crepe-duna'),
('TEC-002','Crepe Air Flow','Crepe','m',13.00,18.48,'JLM Tecidos',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 150g/m²','https://www.jlmtecidos.com.br/'),
('TEC-003','Crepe Chiffon','Crepe','m',12.00,59.90,'Shopee',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 100g/m²','https://www.brastecidos.com/'),
('TEC-004','Alfaiataria Prada','Alfaiataria','m',25.00,129.90,'Mercado Livre',140,'Composição: Poliéster+Elastano | Largura do rolo: 1.4m | Gramatura: 240g/m²','https://www.dipalmatecidos.com.br/'),
('TEC-005','Bengaline','Bengaline','m',3.82,30.59,'Mercado Livre',145,'Composição: Poliéster+Elastano | Largura do rolo: 1.45m | Gramatura: 260g/m²','https://www.tecidosbaratos.com.br/bengaline/'),
('TEC-006','Malha Viscolycra','Malha','m',2.72,44.90,'Mercado Livre',160,'Composição: Viscose+Elastano | Largura do rolo: 1.6m | Gramatura: 180g/m²','https://www.brastecidos.com/viscolycra'),
('TEC-007','Crepe Bubble','Crepe','m',18.00,19.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-008','Crepe Amanda','Crepe','m',18.00,44.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-009','Crepe Dior','Crepe','m',18.00,79.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-010','Crepe Vogue','Crepe','m',18.00,35.00,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-011','Crepe Evolve','Crepe','m',18.00,35.00,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-012','Crepe Barbie','Crepe','m',18.00,29.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-013','Crepe Premium','Crepe','m',18.00,35.00,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/tecido-crepe'),
('TEC-014','Malha Canelada','Malha','m',5.45,163.02,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://www.brastecidos.com/'),
('TEC-015','Malha Ribana','Malha','m',5.45,163.02,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://lista.mercadolivre.com.br/malha-ribana'),
('TEC-016','Malha Modal','Malha','m',4.19,259.74,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://lista.mercadolivre.com.br/malha-modal'),
('TEC-017','Malha Jersey','Malha','m',4.19,259.74,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://lista.mercadolivre.com.br/malha-jersey'),
('TEC-018','Malha Helanca','Malha','m',2.73,12.90,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://www.brastecidos.com/helanca'),
('TEC-019','Malha Power','Malha','m',4.95,156.42,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://lista.mercadolivre.com.br/malha-power'),
('TEC-020','Sarja','Algodão','m',22.00,129.90,'Mercado Livre',150,'Composição: Algodão | Largura do rolo: 1.5m | Gramatura: 220g/m²','https://www.tecidosbaratos.com.br/'),
('TEC-021','Sarja Elastano','Algodão','m',22.00,129.90,'Mercado Livre',150,'Composição: Algodão | Largura do rolo: 1.5m | Gramatura: 220g/m²','https://lista.mercadolivre.com.br/sarja-elastano'),
('TEC-022','Linho','Crepe','m',18.00,79.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://www.malutecidos.com.br/'),
('TEC-023','Viscolinho','Crepe','m',18.00,44.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/viscolinho'),
('TEC-024','Tule','Crepe','m',18.00,49.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://www.tecidosbaratos.com.br/tule/'),
('TEC-025','Renda','Renda','m',20.00,599.90,'Mercado Livre',140,'Composição: Poliéster | Largura do rolo: 1.4m | Gramatura: 120g/m²','https://lista.mercadolivre.com.br/renda'),
('TEC-026','Organza','Crepe','m',18.00,299.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://www.tecidosbaratos.com.br/'),
('TEC-027','Cetim','Crepe','m',18.00,249.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://www.tecidosbaratos.com.br/cetim/'),
('TEC-028','Veludo','Especial','m',30.00,149.90,'Mercado Livre',140,'Composição: Poliéster | Largura do rolo: 1.4m | Gramatura: 280g/m²','https://www.casapinto.com.br/vestuario/veludo'),
('TEC-029','Paetê','Crepe','m',18.00,129.90,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://www.maximustecidos.com.br/tecidos/paetes'),
('TEC-030','Couro Sintético','Especial','m',35.00,109.90,'Mercado Livre',140,'Composição: Sintético | Largura do rolo: 1.4m | Gramatura: 300g/m²','https://lista.mercadolivre.com.br/couro-sintetico'),
('TEC-031','Suplex','Malha','m',4.95,156.42,'Mercado Livre',160,'Composição: Poliéster+Elastano | Largura do rolo: 1.6m | Gramatura: 200g/m²','https://lista.mercadolivre.com.br/suplex'),
('TEC-032','Microfibra','Crepe','m',18.00,25.00,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/microfibra'),
('TEC-033','Tricoline','Algodão','m',22.00,79.90,'Mercado Livre',150,'Composição: Algodão | Largura do rolo: 1.5m | Gramatura: 220g/m²','https://lista.mercadolivre.com.br/tricoline'),
('TEC-034','Oxford','Algodão','m',22.00,4.95,'Mercado Livre',150,'Composição: Algodão | Largura do rolo: 1.5m | Gramatura: 220g/m²','https://www.centerfabril.com.br/tecidos/oxford-tecidos.html'),
('TEC-035','Gabardine','Crepe','m',18.00,20.00,'Mercado Livre',150,'Composição: Poliéster | Largura do rolo: 1.5m | Gramatura: 180g/m²','https://lista.mercadolivre.com.br/gabardine')
on conflict (codigo) do nothing;
