-- Escola DAS G: estrutura de cursos, preços, turmas, aulas, matrículas, pagamentos e presenças.
-- Reversível: ver 99_rollback_escola.sql. Não altera nenhuma tabela existente.

create table public.escola_cursos (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  nome text not null,
  tipo text not null check (tipo in ('curso','oficina')),
  nivel text,
  descricao text,
  modulos int,
  aulas_por_modulo int,
  duracao_aula_min int not null default 120,
  conteudo jsonb not null default '[]'::jsonb,
  materiais text,
  ativo boolean not null default true,
  ordem int not null default 0,
  status_aprovacao text not null default 'proposta' check (status_aprovacao in ('proposta','aprovado')),
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.escola_cursos is 'Escola DAS G: cursos (Iniciante, Avançada, Alta Costura) e oficinas temáticas. Fonte: Plano Mestre 2027, cap. 07.';

create table public.escola_precos (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid references public.escola_cursos(id) on delete cascade,
  modalidade text not null check (modalidade in ('taxa_matricula','particular','mensal','trimestral','trimestral_desconto','cartao_3x','avulso')),
  descricao text,
  valor numeric(10,2) not null,
  parcelas int not null default 1,
  checkout_url text,
  cakto_nome text,
  aprovado boolean not null default false,
  ativo boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now(),
  unique (curso_id, modalidade)
);
comment on table public.escola_precos is 'Preços por curso e modalidade. aprovado=false = proposta do Plano, ainda não validada pela direção. curso_id nulo = taxa geral (matrícula). cakto_nome = nome do produto/oferta na Cakto para casar o pagamento.';

create table public.escola_turmas (
  id uuid primary key default gen_random_uuid(),
  curso_id uuid not null references public.escola_cursos(id),
  codigo text unique not null,
  nome text not null,
  modulo int not null default 1,
  dia_semana text,
  hora_inicio time,
  hora_fim time,
  data_inicio date,
  data_fim date,
  vagas_min int not null default 4,
  vagas_max int not null default 8,
  status text not null default 'planejada' check (status in ('planejada','inscricoes_abertas','confirmada','em_andamento','encerrada','cancelada')),
  local text default 'Maison DAS G',
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.escola_turmas is 'Turmas por curso e módulo. status planejada até a direção liberar as inscrições.';

create table public.escola_aulas (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.escola_turmas(id) on delete cascade,
  numero int not null,
  modulo int not null default 1,
  titulo text,
  data_hora timestamptz not null,
  duracao_min int not null default 120,
  status text not null default 'prevista' check (status in ('prevista','a_confirmar','realizada','cancelada','reposicao')),
  lembrete_enviado_em timestamptz,
  observacoes text,
  created_at timestamptz not null default now(),
  unique (turma_id, modulo, numero)
);

create table public.escola_matriculas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id),
  curso_id uuid not null references public.escola_cursos(id),
  turma_id uuid references public.escola_turmas(id),
  preco_id uuid references public.escola_precos(id),
  modalidade text,
  status text not null default 'pre_matricula' check (status in ('interessada','pre_matricula','aguardando_pagamento','lista_espera','matriculada','cursando','concluida','cancelada')),
  isenta_taxa boolean not null default false,
  valor_taxa numeric(10,2) not null default 0,
  valor_curso numeric(10,2),
  valor_primeiro_pagamento numeric(10,2),
  link_pagamento text,
  origem text,
  contrato_versao text,
  contrato_aceito_em timestamptz,
  autoriza_imagem boolean,
  cakto_id text,
  pago_em timestamptz,
  boas_vindas_enviada_em timestamptz,
  lembrete_pagamento_em timestamptz,
  motivo_cancelamento text,
  observacoes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index escola_matriculas_cliente_turma_uk on public.escola_matriculas(cliente_id, turma_id) where turma_id is not null and status <> 'cancelada';
create index escola_matriculas_status_idx on public.escola_matriculas(status);
comment on table public.escola_matriculas is 'Funil da Escola: interessada → pre_matricula → aguardando_pagamento → matriculada → cursando → concluida (ou lista_espera / cancelada com motivo).';

create table public.escola_pagamentos (
  id uuid primary key default gen_random_uuid(),
  matricula_id uuid references public.escola_matriculas(id) on delete set null,
  cliente_id uuid references public.clientes(id),
  cakto_id text unique,
  produto text,
  valor numeric(10,2),
  metodo text,
  referencia text,
  pago_em timestamptz not null default now(),
  created_at timestamptz not null default now()
);
comment on table public.escola_pagamentos is 'Cada pagamento da Escola (matrícula, mensalidade, trimestre, oficina) vindo da Cakto.';

create table public.escola_presencas (
  aula_id uuid not null references public.escola_aulas(id) on delete cascade,
  matricula_id uuid not null references public.escola_matriculas(id) on delete cascade,
  presente boolean not null default true,
  observacoes text,
  created_at timestamptz not null default now(),
  primary key (aula_id, matricula_id)
);

create trigger escola_cursos_upd before update on public.escola_cursos for each row execute function public.set_updated_at();
create trigger escola_turmas_upd before update on public.escola_turmas for each row execute function public.set_updated_at();
create trigger escola_matriculas_upd before update on public.escola_matriculas for each row execute function public.set_updated_at();

do $$ declare t text; begin
  foreach t in array array['escola_cursos','escola_precos','escola_turmas','escola_aulas','escola_matriculas','escola_pagamentos','escola_presencas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy authenticated_full_access on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

create view public.escola_turmas_ocupacao with (security_invoker = true) as
select t.id, t.codigo, t.nome, c.nome as curso, c.tipo, t.modulo, t.dia_semana, t.hora_inicio, t.hora_fim, t.data_inicio, t.status,
  t.vagas_min, t.vagas_max,
  count(m.id) filter (where m.status in ('matriculada','cursando')) as matriculadas,
  count(m.id) filter (where m.status in ('pre_matricula','aguardando_pagamento')) as reservas,
  count(m.id) filter (where m.status = 'lista_espera') as lista_espera,
  greatest(t.vagas_max - count(m.id) filter (where m.status in ('matriculada','cursando','pre_matricula','aguardando_pagamento')), 0) as vagas_livres,
  (count(m.id) filter (where m.status in ('matriculada','cursando')) >= t.vagas_min) as atingiu_minimo
from public.escola_turmas t join public.escola_cursos c on c.id = t.curso_id
left join public.escola_matriculas m on m.turma_id = t.id
group by t.id, c.nome, c.tipo;
