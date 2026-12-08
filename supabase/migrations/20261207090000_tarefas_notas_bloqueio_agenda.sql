-- Regra da Ju (07/12/2026) para a agenda:
-- Nota = bilhete do dia, não bloqueia horário, cada login vê as suas (autor = e-mail do login).
-- Tarefa = coisa a fazer, com responsável/delegação; com bloqueia_agenda + hora/hora_fim ocupa o período na agenda
--          (ex.: compromisso pessoal como formatura).
-- Evento = compromisso com cliente/serviço (tabela agenda, ligado à cliente/OS, cor do departamento).
alter table public.tarefas add column if not exists tipo text not null default 'tarefa';
alter table public.tarefas add column if not exists autor text;
alter table public.tarefas add column if not exists hora_fim time;
alter table public.tarefas add column if not exists bloqueia_agenda boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tarefas_tipo_check') then
    alter table public.tarefas add constraint tarefas_tipo_check check (tipo in ('tarefa','nota'));
  end if;
end $$;
