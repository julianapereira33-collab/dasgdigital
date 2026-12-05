-- Fase 2 do CRM: Financeiro completo, Fornecedores, Catálogo de Tecidos e Ficha técnica de produção.
-- Só ADICIONA colunas, índices e uma policy. Não apaga nem altera dado existente.
-- Para desfazer: supabase/rollbacks/20261205050000_financeiro_tecidos_fichas_fase2.down.sql

-- ───────────── Contas a pagar ─────────────
alter table public.financeiro_pagar add column if not exists categoria text;            -- tecido, aviamento, costureira, aluguel, marketing, impostos, sistemas, outros
alter table public.financeiro_pagar add column if not exists forma text;                -- pix, boleto, cartao, dinheiro, transferencia
alter table public.financeiro_pagar add column if not exists pago_em timestamptz;
alter table public.financeiro_pagar add column if not exists valor_pago numeric;
alter table public.financeiro_pagar add column if not exists recorrente boolean not null default false;
alter table public.financeiro_pagar add column if not exists ordem_servico_id uuid references public.ordens_servico(id) on delete set null;
alter table public.financeiro_pagar add column if not exists observacoes text;
alter table public.financeiro_pagar add column if not exists updated_at timestamptz default now();
create index if not exists financeiro_pagar_venc_idx on public.financeiro_pagar (data_vencimento);
create index if not exists financeiro_receber_venc_idx on public.financeiro_receber (data_vencimento);

-- Lançamento avulso a receber (sem OS), ex.: aula, oficina, venda balcão
alter table public.financeiro_receber add column if not exists categoria text;

-- ───────────── Fornecedores ─────────────
alter table public.fornecedores add column if not exists telefone text;
alter table public.fornecedores add column if not exists email text;
alter table public.fornecedores add column if not exists documento text;               -- CNPJ/CPF
alter table public.fornecedores add column if not exists cidade text;
alter table public.fornecedores add column if not exists site text;
alter table public.fornecedores add column if not exists observacoes text;
alter table public.fornecedores add column if not exists ativo boolean not null default true;

-- ───────────── Catálogo de tecidos ─────────────
-- A tabela já é lida em público pela loja (policy tecidos_leitura_publica). Só adicionamos campos.
alter table public.tecidos add column if not exists codigo text;
alter table public.tecidos add column if not exists tipo text;                         -- crepe, seda, renda, tule, malha...
alter table public.tecidos add column if not exists composicao text;
alter table public.tecidos add column if not exists largura_cm numeric;
alter table public.tecidos add column if not exists preco_metro numeric;
alter table public.tecidos add column if not exists fornecedor_id uuid references public.fornecedores(id) on delete set null;
alter table public.tecidos add column if not exists estoque_m numeric not null default 0;
alter table public.tecidos add column if not exists foto_url text;
alter table public.tecidos add column if not exists indicacoes text;                   -- para que serve / caimento / ocasião
alter table public.tecidos add column if not exists observacoes text;
alter table public.tecidos add column if not exists ativo boolean not null default true;
alter table public.tecidos add column if not exists updated_at timestamptz default now();
-- Hoje só "admins" (tabela vazia) escrevem em tecidos, então o CRM não conseguia cadastrar.
-- Mesma regra das outras tabelas do CRM: usuária logada pode cadastrar e editar.
drop policy if exists tecidos_crm_escrita on public.tecidos;
create policy tecidos_crm_escrita on public.tecidos for all to authenticated using (true) with check (true);

-- ───────────── Ficha técnica de produção ─────────────
-- Hoje a ficha guarda só medidas + observações (tela Criação). Agora também a parte de produção.
alter table public.fichas_tecnicas add column if not exists modelo text;
alter table public.fichas_tecnicas add column if not exists descricao text;
alter table public.fichas_tecnicas add column if not exists croqui_url text;
alter table public.fichas_tecnicas add column if not exists modelagem text;            -- base/molde usado, ajustes
alter table public.fichas_tecnicas add column if not exists acabamentos text;
alter table public.fichas_tecnicas add column if not exists etapas jsonb not null default '[]'::jsonb;   -- [{etapa, responsavel, horas, feito}]
alter table public.fichas_tecnicas add column if not exists tempo_estimado_h numeric;
alter table public.fichas_tecnicas add column if not exists status text not null default 'rascunho'; -- rascunho, aprovada, em_producao, finalizada
alter table public.fichas_tecnicas add column if not exists updated_at timestamptz default now();

-- ───────────── Fotos de tecido (bucket dasg-fotos) ─────────────
-- O bucket só aceitava upload "anon" (fluxo n8n). A usuária logada no CRM pode subir em tecidos/.
drop policy if exists "dasg-fotos crm tecidos insert" on storage.objects;
create policy "dasg-fotos crm tecidos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'dasg-fotos' and name like 'tecidos/%');
