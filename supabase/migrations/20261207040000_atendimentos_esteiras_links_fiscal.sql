-- CRM 07/12/2026: atendimentos com esteira de procedimento por tipo, etapas com tempo,
-- links de venda, orçamento avulso, campos fiscais (NF/etiqueta), despesas fixas x variáveis
-- e preparação para Bling (ids externos). Só aditiva.

-- 1) Modelos de esteira (editáveis pela Ju em Ajustes > Esteiras)
create table if not exists public.esteira_modelos (
  id uuid primary key default gen_random_uuid(),
  chave text unique not null,
  nome text not null,
  departamento text not null,              -- atelie, consultoria, aluguel, textil, couture, pret_a_porter, escola, digital
  descricao text,
  ativo boolean not null default true,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.esteira_modelo_etapas (
  id uuid primary key default gen_random_uuid(),
  modelo_id uuid not null references public.esteira_modelos(id) on delete cascade,
  ordem integer not null default 0,
  nome text not null,
  acao text,                               -- agenda, notas, orcamento, mensagem, venda, os, compra, financeiro, feedback
  prazo_dias integer,                      -- dias depois da etapa anterior (sugestão de prazo)
  opcional boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists esteira_modelo_etapas_modelo on public.esteira_modelo_etapas(modelo_id, ordem);

-- 2) Atendimentos (qualquer departamento, serviço ou produto) e suas etapas
create sequence if not exists public.atendimentos_numero_seq;
create table if not exists public.atendimentos (
  id uuid primary key default gen_random_uuid(),
  numero text unique not null default ('AT-' || lpad(nextval('public.atendimentos_numero_seq')::text, 4, '0')),
  cliente_id uuid references public.clientes(id) on delete set null,
  departamento text not null,
  modelo_id uuid references public.esteira_modelos(id) on delete set null,
  item_tipo text,                          -- servico, produto, infoproduto, curso, outro
  item_ref text,                           -- id/slug/código do item
  item_nome text,
  titulo text,
  status text not null default 'aberto' check (status in ('aberto','concluido','declinado','cancelado')),
  motivo_declinio text,
  prioridade text not null default 'normal' check (prioridade in ('alta','normal','baixa')),
  data_evento date,
  ordem_servico_id uuid references public.ordens_servico(id) on delete set null,
  orcamento_id uuid references public.orcamentos(id) on delete set null,
  pedido_venda_id uuid references public.pedidos_venda(id) on delete set null,
  responsavel text,
  obs text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  concluido_em timestamptz
);
create index if not exists atendimentos_status on public.atendimentos(status, departamento);
create index if not exists atendimentos_cliente on public.atendimentos(cliente_id);

create table if not exists public.atendimento_etapas (
  id uuid primary key default gen_random_uuid(),
  atendimento_id uuid not null references public.atendimentos(id) on delete cascade,
  ordem integer not null default 0,
  nome text not null,
  acao text,
  opcional boolean not null default false,
  status text not null default 'pendente' check (status in ('pendente','andamento','feito','pulado','declinado')),
  prazo date,
  obs text,
  motivo text,
  iniciado_em timestamptz,
  concluido_em timestamptz,
  minutos integer,
  responsavel text,
  created_at timestamptz not null default now()
);
create index if not exists atendimento_etapas_at on public.atendimento_etapas(atendimento_id, ordem);

-- 3) Links para enviar nas conversas (além dos que já vêm do catálogo)
create table if not exists public.links_venda (
  id uuid primary key default gen_random_uuid(),
  grupo text not null default 'Outros',    -- Quizzes, Infoprodutos, Checkouts, Serviços, Páginas de venda, Escola, Outros
  titulo text not null,
  url text not null,
  mensagem text,                           -- texto sugerido para acompanhar o link
  ativo boolean not null default true,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);

-- 4) Orçamento avulso: materiais podem ficar no orçamento, sem OS
alter table public.os_materiais add column if not exists orcamento_id uuid references public.orcamentos(id) on delete cascade;
alter table public.os_materiais alter column ordem_servico_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'os_materiais_dono') then
    alter table public.os_materiais add constraint os_materiais_dono check (ordem_servico_id is not null or orcamento_id is not null);
  end if;
end $$;
alter table public.orcamentos add column if not exists cliente_nome text;      -- orçamento para quem ainda não é cliente
alter table public.orcamentos add column if not exists atendimento_id uuid references public.atendimentos(id) on delete set null;

-- 5) Cadastro de clientes com código e campos para nota fiscal/etiqueta (padrão Bling/NF-e)
create sequence if not exists public.clientes_codigo_seq;
alter table public.clientes add column if not exists codigo text;
update public.clientes set codigo = 'CLI-' || lpad(nextval('public.clientes_codigo_seq')::text, 4, '0') where codigo is null;
alter table public.clientes alter column codigo set default ('CLI-' || lpad(nextval('public.clientes_codigo_seq')::text, 4, '0'));
create unique index if not exists clientes_codigo_unico on public.clientes(codigo);
alter table public.clientes add column if not exists tipo_pessoa text default 'F';          -- F física, J jurídica, E estrangeira
alter table public.clientes add column if not exists razao_social text;
alter table public.clientes add column if not exists cnpj text;
alter table public.clientes add column if not exists rg text;
alter table public.clientes add column if not exists ie text;
alter table public.clientes add column if not exists contribuinte_icms text default '9';    -- 1 contribuinte, 2 isento, 9 não contribuinte
alter table public.clientes add column if not exists cep text;
alter table public.clientes add column if not exists logradouro text;
alter table public.clientes add column if not exists numero text;
alter table public.clientes add column if not exists complemento text;
alter table public.clientes add column if not exists bairro text;
alter table public.clientes add column if not exists cidade text;
alter table public.clientes add column if not exists uf text;
alter table public.clientes add column if not exists codigo_ibge text;
alter table public.clientes add column if not exists tags text;

-- 6) Financeiro: despesa fixa x variável e departamento (para análise por área)
alter table public.financeiro_pagar add column if not exists tipo_despesa text default 'variavel';  -- fixa | variavel
alter table public.financeiro_pagar add column if not exists departamento text;
alter table public.financeiro_receber add column if not exists departamento text;
alter table public.financeiro_receber add column if not exists atendimento_id uuid references public.atendimentos(id) on delete set null;

-- 7) Preparação para Bling / marketplaces (id externo para sincronizar sem duplicar)
alter table public.clientes add column if not exists bling_id text;
alter table public.fornecedores add column if not exists bling_id text;
-- produtos já tem bling_produto_id (não duplicar)
alter table public.pedidos_venda add column if not exists bling_id text;
alter table public.pedidos_venda add column if not exists nf_numero text;
alter table public.pedidos_venda add column if not exists nf_status text;
alter table public.pedidos_venda add column if not exists canal_venda text;   -- loja, site, mercadolivre, shopee, instagram...

create table if not exists public.integracoes_config (
  chave text primary key,                  -- cakto, asaas, rede, bling, nfe, mercadolivre, shopee, ...
  nome text not null,
  status text not null default 'pendente', -- pendente, configurando, ativo, pausado
  observacoes text,
  config jsonb not null default '{}'::jsonb,  -- NUNCA guardar senha/token aqui; tokens ficam no n8n/Vercel
  updated_at timestamptz not null default now()
);

-- RLS no mesmo padrão das tabelas do CRM: só usuário logado
do $$ declare t text; begin
  foreach t in array array['esteira_modelos','esteira_modelo_etapas','atendimentos','atendimento_etapas','links_venda','integracoes_config'] loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname='public' and tablename=t and policyname='authenticated_full_access') then
      execute format('create policy authenticated_full_access on public.%I for all to authenticated using (true) with check (true)', t);
    end if;
  end loop;
end $$;
