-- Reverte 20261207040000 e 20261207040100 (só objetos novos; colunas novas ficam vazias se não removidas)
drop table if exists public.atendimento_etapas;
alter table public.orcamentos drop column if exists atendimento_id;
alter table public.financeiro_receber drop column if exists atendimento_id;
drop table if exists public.atendimentos;
drop sequence if exists public.atendimentos_numero_seq;
drop table if exists public.esteira_modelo_etapas;
drop table if exists public.esteira_modelos;
drop table if exists public.links_venda;
drop table if exists public.integracoes_config;
delete from public.os_materiais where ordem_servico_id is null;
alter table public.os_materiais drop constraint if exists os_materiais_dono;
alter table public.os_materiais drop column if exists orcamento_id;
alter table public.os_materiais alter column ordem_servico_id set not null;
alter table public.orcamentos drop column if exists cliente_nome;
alter table public.financeiro_pagar drop column if exists tipo_despesa, drop column if exists departamento;
alter table public.financeiro_receber drop column if exists departamento;
-- clientes: colunas fiscais/código/bling_id podem ser mantidas (não atrapalham). Para remover:
-- alter table public.clientes drop column codigo, drop column tipo_pessoa, ... ; drop sequence public.clientes_codigo_seq;
-- Reverte 20261207090000
alter table public.tarefas drop constraint if exists tarefas_tipo_check;
alter table public.tarefas drop column if exists tipo, drop column if exists autor, drop column if exists hora_fim, drop column if exists bloqueia_agenda;
