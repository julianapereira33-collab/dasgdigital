-- Campanhas Meta Ads e Google Ads no CRM (aba Vendas e origem + Resultados).
-- O n8n grava aqui pela função campanhas_ads_registrar (service_role):
--   Meta: fluxo agendado lê a Marketing API com o token da conta de anúncios.
--   Google: script dentro da conta Google Ads manda o relatório para um webhook do n8n.
-- O CRM só lê (usuária logada).

create table if not exists public.campanhas_ads (
  plataforma text not null check (plataforma in ('meta', 'google')),
  campanha_id text not null,
  conta_id text,
  nome text,
  status text,             -- ativa | pausada | encerrada | outro (normalizado)
  status_original text,    -- como veio da plataforma (ACTIVE, PAUSED, ENABLED...)
  objetivo text,           -- Meta: OUTCOME_*; Google: tipo de canal (SEARCH, PERFORMANCE_MAX...)
  inicio date,
  fim date,
  orcamento_diario numeric,
  atualizado_em timestamptz not null default now(),
  primary key (plataforma, campanha_id)
);

-- Uma linha por campanha por dia. resultados guarda as métricas de resultado:
-- conversas, leads, compras, valor_compras, cliques_link, conversoes, valor_conversoes.
create table if not exists public.campanhas_ads_dia (
  plataforma text not null,
  campanha_id text not null,
  data date not null,
  gasto numeric not null default 0,
  impressoes bigint not null default 0,
  alcance bigint not null default 0,
  cliques bigint not null default 0,
  resultados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (plataforma, campanha_id, data),
  foreign key (plataforma, campanha_id) references public.campanhas_ads (plataforma, campanha_id) on delete cascade
);
create index if not exists campanhas_ads_dia_data_idx on public.campanhas_ads_dia (data);

alter table public.campanhas_ads enable row level security;
alter table public.campanhas_ads_dia enable row level security;
drop policy if exists authenticated_read on public.campanhas_ads;
create policy authenticated_read on public.campanhas_ads for select to authenticated using (true);
drop policy if exists authenticated_read on public.campanhas_ads_dia;
create policy authenticated_read on public.campanhas_ads_dia for select to authenticated using (true);
revoke all on public.campanhas_ads, public.campanhas_ads_dia from anon;
grant select on public.campanhas_ads, public.campanhas_ads_dia to authenticated;

-- p = { plataforma, conta_id, campanhas: [{ campanha_id, nome, status_original, objetivo, inicio, fim, orcamento_diario }],
--       dias: [{ campanha_id, data, gasto, impressoes, alcance, cliques, resultados }] }
-- Grava por cima (upsert). Devolve quantas campanhas e dias gravou.
create or replace function public.campanhas_ads_registrar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_plat text := lower(coalesce(p->>'plataforma', ''));
  v_conta text := p->>'conta_id';
  c jsonb; d jsonb;
  n_c int := 0; n_d int := 0;
  st text;
begin
  if v_plat not in ('meta', 'google') then raise exception 'plataforma inválida: %', v_plat; end if;

  for c in select * from jsonb_array_elements(coalesce(p->'campanhas', '[]'::jsonb)) loop
    st := upper(coalesce(c->>'status_original', ''));
    insert into campanhas_ads (plataforma, campanha_id, conta_id, nome, status, status_original, objetivo, inicio, fim, orcamento_diario, atualizado_em)
    values (
      v_plat, c->>'campanha_id', v_conta, c->>'nome',
      case
        when nullif(c->>'fim', '') is not null and (c->>'fim')::date < current_date then 'encerrada'
        when st in ('ACTIVE', 'ENABLED') then 'ativa'
        when st in ('PAUSED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED') then 'pausada'
        when st in ('DELETED', 'ARCHIVED', 'REMOVED', 'COMPLETED') then 'encerrada'
        else lower(nullif(st, ''))
      end,
      nullif(st, ''), c->>'objetivo',
      nullif(c->>'inicio', '')::date, nullif(c->>'fim', '')::date,
      nullif(c->>'orcamento_diario', '')::numeric, now())
    on conflict (plataforma, campanha_id) do update set
      conta_id = excluded.conta_id, nome = excluded.nome, status = excluded.status,
      status_original = excluded.status_original, objetivo = coalesce(excluded.objetivo, campanhas_ads.objetivo),
      inicio = coalesce(excluded.inicio, campanhas_ads.inicio), fim = excluded.fim,
      orcamento_diario = excluded.orcamento_diario, atualizado_em = now();
    n_c := n_c + 1;
  end loop;

  for d in select * from jsonb_array_elements(coalesce(p->'dias', '[]'::jsonb)) loop
    -- campanha que só aparece no relatório (sem cadastro) ganha um registro mínimo
    insert into campanhas_ads (plataforma, campanha_id, conta_id, nome)
    values (v_plat, d->>'campanha_id', v_conta, d->>'nome')
    on conflict (plataforma, campanha_id) do nothing;
    insert into campanhas_ads_dia (plataforma, campanha_id, data, gasto, impressoes, alcance, cliques, resultados, atualizado_em)
    values (v_plat, d->>'campanha_id', (d->>'data')::date,
      coalesce(nullif(d->>'gasto', '')::numeric, 0), coalesce(nullif(d->>'impressoes', '')::numeric, 0)::bigint,
      coalesce(nullif(d->>'alcance', '')::numeric, 0)::bigint, coalesce(nullif(d->>'cliques', '')::numeric, 0)::bigint,
      coalesce(d->'resultados', '{}'::jsonb), now())
    on conflict (plataforma, campanha_id, data) do update set
      gasto = excluded.gasto, impressoes = excluded.impressoes, alcance = excluded.alcance,
      cliques = excluded.cliques, resultados = excluded.resultados, atualizado_em = now();
    n_d := n_d + 1;
  end loop;

  return jsonb_build_object('ok', true, 'campanhas', n_c, 'dias', n_d);
end $$;

revoke all on function public.campanhas_ads_registrar(jsonb) from public, anon, authenticated;
grant execute on function public.campanhas_ads_registrar(jsonb) to service_role;

comment on table public.campanhas_ads is 'Campanhas Meta Ads e Google Ads (nome, status, vigência). Gravado pelo n8n; lido pelo CRM.';
comment on table public.campanhas_ads_dia is 'Gasto e resultados por campanha por dia (Meta e Google). Gravado pelo n8n; lido pelo CRM.';
