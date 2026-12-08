-- 08/12/2026: campos que faltavam para site, marketplaces e nota fiscal (auditoria em /mnt/project-files/crm/auditoria-campos-produtos-2026-12-08.md).
-- Só acrescenta colunas; não altera dados.
alter table public.produtos
  add column if not exists emb_altura_cm numeric,
  add column if not exists emb_largura_cm numeric,
  add column if not exists emb_comprimento_cm numeric,
  add column if not exists volumes integer,
  add column if not exists gtin_tributavel text,
  add column if not exists tipo_item_sped text,
  add column if not exists cst_csosn text,
  add column if not exists genero text,
  add column if not exists condicao text,
  add column if not exists garantia text,
  add column if not exists atributos jsonb not null default '{}'::jsonb,
  add column if not exists slug text,
  add column if not exists titulo_seo text,
  add column if not exists estoque_minimo numeric,
  add column if not exists estoque_maximo numeric,
  add column if not exists localizacao_estoque text,
  add column if not exists codigo_fornecedor text,
  add column if not exists caucao numeric,
  add column if not exists prazo_devolucao_dias integer;
alter table public.produto_variantes
  add column if not exists gtin text,
  add column if not exists preco_custo numeric,
  add column if not exists peso_bruto numeric,
  add column if not exists emb_altura_cm numeric,
  add column if not exists emb_largura_cm numeric,
  add column if not exists emb_comprimento_cm numeric;
comment on column public.produtos.tipo_item_sped is 'SPED: 00 mercadoria para revenda, 04 produto acabado, 01 matéria-prima...';
comment on column public.produtos.atributos is 'Atributos de marketplace (modelo, comprimento, estilo, ocasião, estampa...)';
