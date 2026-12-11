-- Agenda separada da Central (11/12/2026): tarefas para várias pessoas e/ou vários departamentos,
-- e colaborador ligado a um login para ver "as minhas".
-- Só adiciona colunas (nada é apagado). O app continua funcionando sem esta migração:
-- nesse caso cada tarefa guarda só um departamento e um responsável, como antes.

-- Login (e-mail de acesso ao CRM) de cada colaboradora: é assim que o sistema sabe quem é "eu".
alter table public.colaboradores add column if not exists email text;
create unique index if not exists colaboradores_email_uidx on public.colaboradores (lower(email)) where email is not null;

-- Tarefa em conjunto: várias responsáveis (nomes do cadastro) e vários departamentos.
-- As colunas antigas "responsavel" e "departamento" continuam com o primeiro de cada lista,
-- para OS, Painel e n8n que já leem essas colunas.
alter table public.tarefas add column if not exists responsaveis text[] not null default '{}';
alter table public.tarefas add column if not exists departamentos text[] not null default '{}';

update public.tarefas set responsaveis = array[responsavel]
 where responsavel is not null and responsavel <> '' and cardinality(responsaveis) = 0;
update public.tarefas set departamentos = array[departamento]
 where departamento is not null and departamento <> '' and cardinality(departamentos) = 0;

create index if not exists tarefas_responsaveis_gin on public.tarefas using gin (responsaveis);
create index if not exists tarefas_departamentos_gin on public.tarefas using gin (departamentos);
