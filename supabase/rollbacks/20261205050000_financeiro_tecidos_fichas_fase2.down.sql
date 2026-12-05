-- Desfaz 20261205050000_financeiro_tecidos_fichas_fase2.sql
drop policy if exists "dasg-fotos crm tecidos insert" on storage.objects;
-- ATENÇÃO: apagar coluna apaga o que foi digitado nela. Rode só se tiver certeza.
drop policy if exists tecidos_crm_escrita on public.tecidos;
alter table public.fichas_tecnicas drop column if exists modelo, drop column if exists descricao, drop column if exists croqui_url,
  drop column if exists modelagem, drop column if exists acabamentos, drop column if exists etapas, drop column if exists tempo_estimado_h,
  drop column if exists status, drop column if exists updated_at;
alter table public.tecidos drop column if exists codigo, drop column if exists tipo, drop column if exists composicao, drop column if exists largura_cm,
  drop column if exists preco_metro, drop column if exists fornecedor_id, drop column if exists estoque_m, drop column if exists foto_url,
  drop column if exists indicacoes, drop column if exists observacoes, drop column if exists ativo, drop column if exists updated_at;
alter table public.fornecedores drop column if exists telefone, drop column if exists email, drop column if exists documento, drop column if exists cidade,
  drop column if exists site, drop column if exists observacoes, drop column if exists ativo;
alter table public.financeiro_receber drop column if exists categoria;
drop index if exists public.financeiro_receber_venc_idx;
drop index if exists public.financeiro_pagar_venc_idx;
alter table public.financeiro_pagar drop column if exists categoria, drop column if exists forma, drop column if exists pago_em, drop column if exists valor_pago,
  drop column if exists recorrente, drop column if exists ordem_servico_id, drop column if exists observacoes, drop column if exists updated_at;
