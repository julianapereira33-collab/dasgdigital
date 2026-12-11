-- Financeiro simples e interligado (2026-12-11)
-- 1) Departamentos do financeiro (centros de custo) editáveis, cada um com suas categorias.
-- 2) Categorias criadas na hora, ao lançar uma conta.
-- 3) Crediário: a conta nasce "a prazo" e a forma real (Pix, cartão, dinheiro...) é escolhida na baixa.
-- 4) Pedido de venda guarda a entrada recebida; o restante fica em contas a receber.
-- Só aditiva: não apaga nem renomeia nada. Lançamentos antigos continuam com categoria/departamento em texto (chave).

create table if not exists public.fin_departamentos (
  chave text primary key,
  nome text not null,
  ativo boolean not null default true,
  ordem integer not null default 100,
  created_at timestamptz default now()
);

create table if not exists public.fin_categorias (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('pagar', 'receber')),
  chave text not null,
  nome text not null,
  departamento text references public.fin_departamentos(chave) on update cascade on delete set null, -- vazio = vale para todos
  ativo boolean not null default true,
  ordem integer not null default 100,
  created_at timestamptz default now(),
  unique (tipo, chave)
);

alter table public.fin_departamentos enable row level security;
alter table public.fin_categorias enable row level security;
drop policy if exists authenticated_full_access on public.fin_departamentos;
create policy authenticated_full_access on public.fin_departamentos for all to authenticated using (true) with check (true);
drop policy if exists authenticated_full_access on public.fin_categorias;
create policy authenticated_full_access on public.fin_categorias for all to authenticated using (true) with check (true);

insert into public.fin_departamentos (chave, nome, ordem) values
  ('atelie', 'Ateliê', 1), ('consultoria', 'Consultoria', 2), ('aluguel', 'Aluguel', 3), ('textil', 'Têxtil', 4),
  ('couture', 'Couture', 5), ('pret_a_porter', 'Prêt-à-porter', 6), ('escola', 'Escola', 7), ('digital', 'Digital', 8), ('adm', 'Administração', 9)
on conflict (chave) do nothing;

insert into public.fin_categorias (tipo, chave, nome, ordem) values
  ('pagar', 'tecido', 'Tecidos', 1), ('pagar', 'aviamento', 'Aviamentos', 2), ('pagar', 'costureira', 'Costureira / mão de obra', 3),
  ('pagar', 'aluguel', 'Aluguel e contas', 4), ('pagar', 'marketing', 'Marketing e anúncios', 5), ('pagar', 'sistemas', 'Sistemas e assinaturas', 6),
  ('pagar', 'impostos', 'Impostos e taxas', 7), ('pagar', 'retirada', 'Retirada / pró-labore', 8), ('pagar', 'outros', 'Outros', 99),
  ('receber', 'atelie', 'Ateliê (OS)', 1), ('receber', 'venda', 'Venda de peça', 2), ('receber', 'consultoria', 'Consultoria', 3),
  ('receber', 'escola', 'Escola / cursos', 4), ('receber', 'digital', 'Produto digital', 5), ('receber', 'outros', 'Outros', 99)
on conflict (tipo, chave) do nothing;

-- Pedido de venda: entrada recebida na hora (o restante vira crediário em financeiro_receber)
alter table public.pedidos_venda add column if not exists entrada numeric;

create index if not exists financeiro_receber_pedido_idx on public.financeiro_receber (pedido_venda_id) where pedido_venda_id is not null;
