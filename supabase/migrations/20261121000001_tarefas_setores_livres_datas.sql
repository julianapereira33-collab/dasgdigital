-- Central de Tarefas: setores livres (ex.: Manutenção, Compras) e datas da tarefa.
-- Idempotente; não apaga nem altera dados existentes.

-- 1) Os setores agora são cadastráveis (tabela departamentos). A trava antiga só aceitava
--    adm/atelie/marketing/financeira/tissu e bloquearia qualquer setor novo.
alter table public.tarefas drop constraint if exists tarefas_departamento_check;
alter table public.agenda  drop constraint if exists agenda_departamento_check;

-- 2) Duas datas por tarefa: "fazer em" (data_fazer) e "pronta até" (prazo, que já existia).
alter table public.tarefas add column if not exists data_fazer date;

-- 3) Status em 3 cores: pendente = vermelho (a fazer), em_andamento = amarelo (fazendo),
--    concluida = verde (feito). Os valores já existiam; só garantimos o padrão.
alter table public.tarefas alter column status set default 'pendente';

create index if not exists tarefas_responsavel_idx on public.tarefas (responsavel);
