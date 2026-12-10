-- Escola DAS G, fase 2 (depende das migrações escola_* do PR #4).
-- 1) Pré-matrícula sem custo na lista de espera (dados extras da interessada).
-- 2) "Fechar turma": chama as pré-matriculadas por ordem de chegada para pagar; o resto vai para a lista de espera.
-- 3) Mensalidades: cada cobrança da Escola vira uma linha em financeiro_receber (aparece no Financeiro).
-- 4) Certificados com código de validação.
-- 5) Mensagens para o grupo de WhatsApp da turma (comunicados agendados + lembrete de aula no grupo).
-- Só acrescenta colunas, tabelas e funções. Não altera dados existentes nem redefine funções do PR #4.

-- ---------------------------------------------------------------- 1) pré-matrícula
alter table public.escola_matriculas add column if not exists preferencia_horario text;
alter table public.escola_matriculas add column if not exists experiencia text;
alter table public.escola_matriculas add column if not exists tem_maquina boolean;
alter table public.escola_matriculas add column if not exists convite_enviado_em timestamptz;
alter table public.escola_matriculas add column if not exists convite_expira_em timestamptz;
alter table public.escola_matriculas add column if not exists convite_perdido_em timestamptz;
comment on column public.escola_matriculas.convite_enviado_em is 'Quando a aluna foi avisada de que a turma fechou e recebeu o link para pagar a matrícula.';

-- Júlia (e o CRM) gravam a pré-matrícula com as preferências. Sem custo, sem turma: entra na fila do curso.
create or replace function public.escola_pre_matricula_lista(
  p_telefone text, p_nome text, p_curso_slug text,
  p_email text default null, p_preferencia_horario text default null, p_experiencia text default null,
  p_tem_maquina boolean default null, p_origem text default 'WhatsApp Júlia', p_obs text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_cid uuid; v_curso record; v_id uuid; v_pos int; v_status text;
begin
  select * into v_curso from escola_cursos where slug = lower(trim(p_curso_slug));
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'curso_nao_encontrado', 'cursos', (select jsonb_agg(slug order by ordem) from escola_cursos where ativo));
  end if;
  v_cid := cliente_localizar_ou_criar(p_nome, p_telefone, p_email, coalesce(p_origem, 'Escola'));
  if v_cid is null then return jsonb_build_object('ok', false, 'erro', 'faltam_telefone_ou_email'); end if;

  select id, status into v_id, v_status from escola_matriculas
   where cliente_id = v_cid and curso_id = v_curso.id and status not in ('cancelada','concluida')
   order by created_at limit 1;
  if v_id is null then
    insert into escola_matriculas(cliente_id, curso_id, status, origem, preferencia_horario, experiencia, tem_maquina, observacoes)
    values (v_cid, v_curso.id, 'pre_matricula', p_origem, p_preferencia_horario, p_experiencia, p_tem_maquina, p_obs)
    returning id, status into v_id, v_status;
  else
    update escola_matriculas set
      status = case when status = 'interessada' then 'pre_matricula' else status end,
      preferencia_horario = coalesce(p_preferencia_horario, preferencia_horario),
      experiencia = coalesce(p_experiencia, experiencia),
      tem_maquina = coalesce(p_tem_maquina, tem_maquina),
      observacoes = coalesce(nullif(concat_ws(' | ', observacoes, p_obs), ''), observacoes)
    where id = v_id returning status into v_status;
  end if;

  select count(*) into v_pos from escola_matriculas m
   where m.curso_id = v_curso.id and m.turma_id is null and m.status in ('interessada','pre_matricula')
     and m.created_at <= (select created_at from escola_matriculas where id = v_id);

  return jsonb_build_object('ok', true, 'matricula_id', v_id, 'cliente_id', v_cid, 'curso', v_curso.nome,
    'status', v_status, 'posicao_na_fila', v_pos, 'custo', 0);
end $$;
revoke all on function public.escola_pre_matricula_lista(text,text,text,text,text,text,boolean,text,text) from public, anon;
grant execute on function public.escola_pre_matricula_lista(text,text,text,text,text,text,boolean,text,text) to authenticated, service_role;

-- ---------------------------------------------------------------- 5a) turma: grupo de WhatsApp
alter table public.escola_turmas add column if not exists whatsapp_grupo_id text;
alter table public.escola_turmas add column if not exists whatsapp_grupo_link text;
alter table public.escola_turmas add column if not exists carga_horaria_h numeric(6,1);
comment on column public.escola_turmas.whatsapp_grupo_id is 'Id do grupo na Evolution API (termina em @g.us). O n8n usa para postar no grupo.';
alter table public.escola_aulas add column if not exists lembrete_grupo_em timestamptz;

-- ---------------------------------------------------------------- 2) fechar turma
-- Valores da 1ª cobrança para uma aluna num curso/modalidade (mesma regra do PR #4: taxa isenta para quem já fez curso).
create or replace function public.escola_valores(p_cliente_id uuid, p_curso_id uuid, p_modalidade text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare c record; pr record; v_isenta boolean := false; v_taxa numeric := 0; v_mod text;
begin
  select * into c from escola_cursos where id = p_curso_id;
  v_mod := coalesce(nullif(trim(p_modalidade),''), case when c.tipo = 'curso' then 'mensal' else 'avulso' end);
  select * into pr from escola_precos where curso_id = p_curso_id and modalidade = v_mod and ativo;
  if not found then return jsonb_build_object('ok', false, 'erro', 'modalidade_sem_preco', 'modalidade', v_mod); end if;
  if c.tipo = 'curso' then
    select exists(select 1 from escola_matriculas m join escola_cursos cc on cc.id = m.curso_id
                  where m.cliente_id = p_cliente_id and cc.tipo = 'curso' and m.status in ('matriculada','cursando','concluida')) into v_isenta;
    if not v_isenta then select coalesce(valor,0) into v_taxa from escola_precos where curso_id is null and modalidade = 'taxa_matricula' and ativo; end if;
  else v_isenta := true; end if;
  return jsonb_build_object('ok', true, 'modalidade', v_mod, 'preco_id', pr.id, 'valor_curso', pr.valor, 'parcelas', pr.parcelas,
    'isenta_taxa', v_isenta, 'taxa', coalesce(v_taxa,0), 'primeiro', pr.valor + coalesce(v_taxa,0), 'link', pr.checkout_url);
end $$;

create or replace function public.escola_fechar_turma(p_turma_id uuid, p_modalidade text default null, p_prazo_dias int default 3)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t record; v_livres int; m record; v jsonb; n_conv int := 0; n_esp int := 0;
begin
  select * into t from escola_turmas where id = p_turma_id;
  if not found then return jsonb_build_object('ok', false, 'erro', 'turma_nao_encontrada'); end if;
  if t.status in ('encerrada','cancelada') then return jsonb_build_object('ok', false, 'erro', 'turma_encerrada'); end if;
  update escola_turmas set status = 'confirmada' where id = t.id and status in ('planejada','inscricoes_abertas');
  select vagas_livres into v_livres from escola_turmas_ocupacao where id = t.id;

  for m in
    select x.* from (
      select distinct on (mm.cliente_id) mm.* from escola_matriculas mm
       where mm.curso_id = t.curso_id and mm.status in ('interessada','pre_matricula','lista_espera')
         and (mm.turma_id is null or mm.turma_id = t.id)
         and not exists (select 1 from escola_matriculas o where o.cliente_id = mm.cliente_id and o.turma_id = t.id and o.id <> mm.id and o.status <> 'cancelada')
       order by mm.cliente_id, mm.created_at) x
    order by (x.convite_perdido_em is not null), (x.status = 'lista_espera' and x.turma_id = t.id) desc, x.created_at
  loop
    if n_conv < greatest(coalesce(v_livres,0),0) then
      v := escola_valores(m.cliente_id, t.curso_id, coalesce(m.modalidade, p_modalidade));
      if not (v->>'ok')::boolean then return jsonb_build_object('ok', false, 'erro', v->>'erro', 'modalidade', v->>'modalidade'); end if;
      update escola_matriculas set turma_id = t.id, status = 'aguardando_pagamento', modalidade = v->>'modalidade',
        preco_id = (v->>'preco_id')::uuid, isenta_taxa = (v->>'isenta_taxa')::boolean, valor_taxa = (v->>'taxa')::numeric,
        valor_curso = (v->>'valor_curso')::numeric, valor_primeiro_pagamento = (v->>'primeiro')::numeric,
        link_pagamento = v->>'link', convite_enviado_em = null, convite_expira_em = now() + make_interval(days => p_prazo_dias)
      where id = m.id;
      n_conv := n_conv + 1;
    else
      update escola_matriculas set turma_id = t.id, status = 'lista_espera' where id = m.id;
      n_esp := n_esp + 1;
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'turma', t.nome, 'chamadas_para_pagar', n_conv, 'lista_espera', n_esp, 'vagas_livres_antes', v_livres);
end $$;
revoke all on function public.escola_fechar_turma(uuid,text,int) from public, anon;
grant execute on function public.escola_fechar_turma(uuid,text,int) to authenticated, service_role;
revoke all on function public.escola_valores(uuid,uuid,text) from public, anon;
grant execute on function public.escola_valores(uuid,uuid,text) to authenticated, service_role;

-- Convite vencido sem pagamento: libera a vaga para a próxima da lista de espera (rodar pelo n8n 1x por dia ou pelo botão).
create or replace function public.escola_liberar_convites_vencidos()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare r record; n int := 0; v jsonb;
begin
  for r in select * from escola_matriculas where status = 'aguardando_pagamento' and convite_expira_em < now() loop
    update escola_matriculas set status = 'lista_espera', convite_expira_em = null, convite_perdido_em = now() where id = r.id;
    n := n + 1;
    if r.turma_id is not null then v := escola_fechar_turma(r.turma_id, null, 3); end if;
  end loop;
  return jsonb_build_object('ok', true, 'liberadas', n);
end $$;
revoke all on function public.escola_liberar_convites_vencidos() from public, anon;
grant execute on function public.escola_liberar_convites_vencidos() to authenticated, service_role;

-- ---------------------------------------------------------------- 3) mensalidades no financeiro
alter table public.financeiro_receber add column if not exists escola_matricula_id uuid references public.escola_matriculas(id) on delete set null;
alter table public.financeiro_receber add column if not exists link_pagamento text;
alter table public.financeiro_receber add column if not exists lembrete_enviado_em timestamptz;
create index if not exists financeiro_receber_escola_idx on public.financeiro_receber(escola_matricula_id) where escola_matricula_id is not null;

-- Gera as cobranças da matrícula: 1ª = taxa + 1ª parcela (vence hoje); mensal = mais 2 meses do módulo (compromisso trimestral).
create or replace function public.escola_gerar_parcelas(p_matricula_id uuid)
returns int language plpgsql security definer set search_path to 'public' as $$
declare m record; t record; c record; v_base date; v_n int; v_desc text; i int;
begin
  select * into m from escola_matriculas where id = p_matricula_id;
  if not found or m.valor_curso is null then return 0; end if;
  if exists(select 1 from financeiro_receber where escola_matricula_id = m.id) then return 0; end if;
  select * into c from escola_cursos where id = m.curso_id;
  select * into t from escola_turmas where id = m.turma_id;
  v_base := greatest(coalesce(t.data_inicio, current_date), current_date);
  v_n := case when m.modalidade = 'mensal' then 3 else 1 end;
  v_desc := 'Escola — ' || c.nome || coalesce(' — ' || t.nome, '');
  for i in 1..v_n loop
    insert into financeiro_receber(cliente_id, escola_matricula_id, descricao, valor, data_vencimento, status, categoria, departamento, parcela, forma, link_pagamento)
    values (m.cliente_id, m.id,
      v_desc || case when i = 1 and coalesce(m.valor_taxa,0) > 0 then ' (matrícula + 1ª parcela)' when i = 1 then ' (1ª parcela)' else ' (' || i || 'ª mensalidade)' end,
      case when i = 1 then coalesce(m.valor_primeiro_pagamento, m.valor_curso) else m.valor_curso end,
      case when i = 1 then current_date else (v_base + make_interval(months => i - 1))::date end,
      'pendente', 'Escola', 'escola', i || '/' || v_n,
      case when m.modalidade = 'cartao_3x' then 'cartão 3x' end,
      case when i = 1 then m.link_pagamento end);
  end loop;
  return v_n;
end $$;
revoke all on function public.escola_gerar_parcelas(uuid) from public, anon;
grant execute on function public.escola_gerar_parcelas(uuid) to authenticated, service_role;

-- Gera ao chamar para pagar / matricular; apaga cobranças não pagas ao cancelar ou voltar para a fila.
create or replace function public.escola_matricula_financeiro_trg()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status in ('aguardando_pagamento','matriculada','cursando') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform escola_gerar_parcelas(new.id);
  elsif tg_op = 'UPDATE' and old.status is distinct from new.status
        and new.status in ('cancelada','lista_espera','pre_matricula','interessada') then
    delete from financeiro_receber where escola_matricula_id = new.id and status <> 'pago';
  end if;
  return new;
end $$;
drop trigger if exists escola_matricula_financeiro on public.escola_matriculas;
create trigger escola_matricula_financeiro after insert or update of status on public.escola_matriculas
  for each row execute function public.escola_matricula_financeiro_trg();

-- Pagamento da Escola (vindo do gateway via escola_registrar_pagamento) baixa a cobrança pendente mais antiga.
create or replace function public.escola_pagamento_baixa_trg()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if new.matricula_id is null then return new; end if;
  perform escola_gerar_parcelas(new.matricula_id);
  select id into v_id from financeiro_receber where escola_matricula_id = new.matricula_id and status <> 'pago'
   order by data_vencimento, parcela limit 1;
  if v_id is not null then
    update financeiro_receber set status = 'pago', pago_em = new.pago_em, valor_pago = new.valor, forma = coalesce(new.metodo, forma) where id = v_id;
  end if;
  return new;
end $$;
drop trigger if exists escola_pagamento_baixa on public.escola_pagamentos;
create trigger escola_pagamento_baixa after insert on public.escola_pagamentos
  for each row execute function public.escola_pagamento_baixa_trg();

-- ---------------------------------------------------------------- 4) certificados
create sequence if not exists public.escola_certificado_seq;
create table if not exists public.escola_certificados (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  matricula_id uuid not null references public.escola_matriculas(id) on delete cascade,
  cliente_id uuid references public.clientes(id),
  curso_id uuid references public.escola_cursos(id),
  turma_id uuid references public.escola_turmas(id),
  modulo int,
  nome_aluna text not null,
  curso_nome text not null,
  carga_horaria_h numeric(6,1),
  frequencia_pct numeric(5,1),
  data_conclusao date not null default current_date,
  emitido_em timestamptz not null default now(),
  enviado_em timestamptz,
  cancelado boolean not null default false,
  observacoes text,
  unique (matricula_id, modulo)
);
alter table public.escola_certificados enable row level security;
create policy authenticated_full_access on public.escola_certificados for all to authenticated using (true) with check (true);
comment on table public.escola_certificados is 'Certificados emitidos. codigo serve para validar (escola_certificado_validar).';

create or replace function public.escola_emitir_certificado(p_matricula_id uuid, p_modulo int default null, p_forcar boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare m record; c record; t record; cl record; v_mod int; v_real int; v_pres int; v_freq numeric; v_carga numeric; v_cod text; v_id uuid;
begin
  select * into m from escola_matriculas where id = p_matricula_id;
  if not found then return jsonb_build_object('ok', false, 'erro', 'matricula_nao_encontrada'); end if;
  if m.status not in ('matriculada','cursando','concluida') then return jsonb_build_object('ok', false, 'erro', 'matricula_nao_ativa', 'status', m.status); end if;
  select * into c from escola_cursos where id = m.curso_id;
  select * into t from escola_turmas where id = m.turma_id;
  select * into cl from clientes where id = m.cliente_id;
  v_mod := coalesce(p_modulo, t.modulo, 1);
  select id into v_id from escola_certificados where matricula_id = m.id and modulo = v_mod and not cancelado;
  if v_id is not null then return jsonb_build_object('ok', true, 'ja_existia', true, 'id', v_id); end if;

  select count(*), coalesce(sum(duracao_min),0) / 60.0 into v_real, v_carga from escola_aulas
   where turma_id = m.turma_id and modulo = v_mod and status in ('realizada','reposicao');
  select count(*) into v_pres from escola_presencas p join escola_aulas a on a.id = p.aula_id
   where p.matricula_id = m.id and p.presente and a.modulo = v_mod and a.status in ('realizada','reposicao');
  v_freq := case when v_real > 0 then round(100.0 * v_pres / v_real, 1) end;
  if not p_forcar and (v_freq is null or v_freq < 75) then
    return jsonb_build_object('ok', false, 'erro', 'frequencia_insuficiente', 'frequencia_pct', v_freq, 'aulas_realizadas', v_real, 'presencas', v_pres);
  end if;

  v_cod := 'DASG-' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY') || '-' || lpad(nextval('escola_certificado_seq')::text, 4, '0');
  insert into escola_certificados(codigo, matricula_id, cliente_id, curso_id, turma_id, modulo, nome_aluna, curso_nome, carga_horaria_h, frequencia_pct, data_conclusao)
  values (v_cod, m.id, m.cliente_id, m.curso_id, m.turma_id, v_mod, cl.nome,
    c.nome || case when coalesce(c.modulos,1) > 1 then ' — Módulo ' || v_mod else '' end,
    coalesce(t.carga_horaria_h, nullif(v_carga,0), (coalesce(c.aulas_por_modulo,1) * c.duracao_aula_min) / 60.0), v_freq,
    coalesce(t.data_fim, current_date))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'codigo', v_cod, 'frequencia_pct', v_freq);
end $$;
revoke all on function public.escola_emitir_certificado(uuid,int,boolean) from public, anon;
grant execute on function public.escola_emitir_certificado(uuid,int,boolean) to authenticated, service_role;

-- Validação pública (página do site / QR code): só devolve o necessário.
create or replace function public.escola_certificado_validar(p_codigo text)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce((select jsonb_build_object('valido', not cancelado, 'codigo', codigo, 'aluna', nome_aluna, 'curso', curso_nome,
    'carga_horaria_h', carga_horaria_h, 'data_conclusao', data_conclusao)
    from escola_certificados where upper(codigo) = upper(trim(p_codigo))), jsonb_build_object('valido', false));
$$;
grant execute on function public.escola_certificado_validar(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- 5b) comunicados (grupo / alunas / lista de espera)
create table if not exists public.escola_comunicados (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid references public.escola_turmas(id) on delete cascade,
  curso_id uuid references public.escola_cursos(id) on delete cascade,
  destino text not null default 'grupo_turma' check (destino in ('grupo_turma','alunas_turma','lista_espera_curso')),
  mensagem text not null,
  agendado_para timestamptz not null default now(),
  status text not null default 'agendado' check (status in ('rascunho','agendado','enviado','erro','cancelado')),
  enviado_em timestamptz,
  erro text,
  created_at timestamptz not null default now()
);
alter table public.escola_comunicados enable row level security;
create policy authenticated_full_access on public.escola_comunicados for all to authenticated using (true) with check (true);
comment on table public.escola_comunicados is 'Mensagens da Escola. grupo_turma = posta no grupo de WhatsApp da turma; alunas_turma = uma por aluna; lista_espera_curso = interessadas do curso.';

-- O que o n8n precisa enviar agora (complementa escola_pendencias do PR #4).
create or replace function public.escola_pendencias_fase2()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'convite_matricula', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'nome', cl.nome, 'telefone', cl.telefone, 'curso', c.nome, 'turma', t.nome, 'dia', t.dia_semana,
        'horario', to_char(t.hora_inicio,'HH24:MI') || '–' || to_char(t.hora_fim,'HH24:MI'), 'inicio', t.data_inicio,
        'modalidade', m.modalidade, 'valor', m.valor_primeiro_pagamento, 'taxa', m.valor_taxa, 'isenta_taxa', m.isenta_taxa,
        'link_pagamento', m.link_pagamento, 'expira_em', m.convite_expira_em))
      from escola_matriculas m join clientes cl on cl.id = m.cliente_id join escola_cursos c on c.id = m.curso_id
      join escola_turmas t on t.id = m.turma_id
      where m.status = 'aguardando_pagamento' and m.convite_enviado_em is null and m.link_pagamento is not null), '[]'::jsonb),
    'lembrete_mensalidade', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'nome', cl.nome, 'telefone', cl.telefone, 'descricao', f.descricao, 'valor', f.valor,
        'vencimento', f.data_vencimento, 'vencida', f.data_vencimento < current_date, 'link_pagamento', f.link_pagamento))
      from financeiro_receber f join escola_matriculas m on m.id = f.escola_matricula_id join clientes cl on cl.id = m.cliente_id
      where f.status <> 'pago' and m.status in ('matriculada','cursando')
        and f.data_vencimento <= current_date + 2
        and (f.lembrete_enviado_em is null or f.lembrete_enviado_em < now() - interval '3 days')), '[]'::jsonb),
    'comunicados', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'destino', k.destino, 'mensagem', k.mensagem, 'grupo_id', t.whatsapp_grupo_id,
        'telefones', case
          when k.destino = 'alunas_turma' then (select jsonb_agg(cl.telefone) from escola_matriculas m join clientes cl on cl.id = m.cliente_id
              where m.turma_id = k.turma_id and m.status in ('matriculada','cursando') and cl.telefone is not null)
          when k.destino = 'lista_espera_curso' then (select jsonb_agg(distinct cl.telefone) from escola_matriculas m join clientes cl on cl.id = m.cliente_id
              where m.curso_id = coalesce(k.curso_id, t.curso_id) and m.status in ('interessada','pre_matricula','lista_espera') and cl.telefone is not null)
          end))
      from escola_comunicados k left join escola_turmas t on t.id = k.turma_id
      where k.status = 'agendado' and k.agendado_para <= now()), '[]'::jsonb),
    'lembrete_aula_grupo', coalesce((select jsonb_agg(jsonb_build_object(
        'aula_id', a.id, 'grupo_id', t.whatsapp_grupo_id, 'turma', t.nome, 'curso', c.nome, 'aula', a.numero, 'titulo', a.titulo,
        'data_hora', a.data_hora, 'local', t.local))
      from escola_aulas a join escola_turmas t on t.id = a.turma_id join escola_cursos c on c.id = t.curso_id
      where t.whatsapp_grupo_id is not null and a.status = 'prevista' and a.lembrete_grupo_em is null
        and (a.data_hora at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date + 1
        and extract(hour from now() at time zone 'America/Sao_Paulo') >= 10), '[]'::jsonb),
    'certificado_envio', coalesce((select jsonb_agg(jsonb_build_object(
        'id', e.id, 'codigo', e.codigo, 'nome', cl.nome, 'telefone', cl.telefone, 'curso', e.curso_nome))
      from escola_certificados e join clientes cl on cl.id = e.cliente_id
      where e.enviado_em is null and not e.cancelado), '[]'::jsonb));
$$;

create or replace function public.escola_marcar_fase2(p_tipo text, p_id uuid, p_erro text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if p_tipo = 'convite_matricula' then update escola_matriculas set convite_enviado_em = now() where id = p_id;
  elsif p_tipo = 'lembrete_mensalidade' then update financeiro_receber set lembrete_enviado_em = now() where id = p_id;
  elsif p_tipo = 'comunicados' then update escola_comunicados set status = case when p_erro is null then 'enviado' else 'erro' end, enviado_em = now(), erro = p_erro where id = p_id;
  elsif p_tipo = 'lembrete_aula_grupo' then update escola_aulas set lembrete_grupo_em = now() where id = p_id;
  elsif p_tipo = 'certificado_envio' then update escola_certificados set enviado_em = now() where id = p_id;
  else return jsonb_build_object('ok', false, 'erro', 'tipo_invalido'); end if;
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['escola_pendencias_fase2()','escola_marcar_fase2(text,uuid,text)','escola_gerar_parcelas(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
  end loop;
  execute 'grant execute on function public.escola_pendencias_fase2() to service_role';
  execute 'grant execute on function public.escola_marcar_fase2(text,uuid,text) to service_role';
end $$;
