-- Desfaz 20261213200000_escola_lotes_clube.sql
drop function if exists public.escola_lote_clube(text);
delete from public.escola_precos where modalidade in ('clube_lote1','clube_lote2');
alter table public.escola_cursos drop column if exists link_clube;
alter table public.escola_precos drop column if exists limite_vendas;
alter table public.escola_precos drop constraint if exists escola_precos_modalidade_check;
alter table public.escola_precos add constraint escola_precos_modalidade_check
  check (modalidade in ('taxa_matricula','particular','mensal','trimestral','trimestral_desconto','cartao_3x','avulso'));
