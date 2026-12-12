-- Desfaz 20261212210000_escola_workshop_universo_tecidos.sql
-- ATENÇÃO: apaga o workshop, a turma e os preços. Só rode antes de haver inscrições.
drop trigger if exists escola_alocar_turma_unica on public.escola_matriculas;
drop function if exists public.escola_alocar_turma_unica_trg();
delete from public.escola_aulas where turma_id in (select id from public.escola_turmas where codigo = 'WS-TECIDOS-2027-01');
delete from public.escola_turmas where codigo = 'WS-TECIDOS-2027-01';
delete from public.escola_precos where curso_id in (select id from public.escola_cursos where slug = 'workshop-universo-dos-tecidos');
delete from public.escola_cursos where slug = 'workshop-universo-dos-tecidos';
alter table public.escola_precos drop constraint if exists escola_precos_modalidade_check;
alter table public.escola_precos add constraint escola_precos_modalidade_check
  check (modalidade in ('taxa_matricula','particular','mensal','trimestral','trimestral_desconto','cartao_3x','avulso'));
