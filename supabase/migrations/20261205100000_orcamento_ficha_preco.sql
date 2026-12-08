-- Ficha de formação de preço: campos extras do orçamento (etapas, terceiros, custos do ateliê, taxas).
-- Só adiciona uma coluna; não altera dado existente. Desfazer: alter table public.orcamentos drop column ficha;
alter table public.orcamentos add column if not exists ficha jsonb not null default '{}'::jsonb;
