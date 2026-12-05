-- Hora opcional das notas/tarefas (mural). Não altera dados existentes.
alter table public.tarefas add column if not exists hora time;
