-- 10/12/2026: a Júlia, ao agendar, também abre o atendimento na esteira (AT-xxxx) ligado à OS e à agenda.
-- Cliente em dúvida: a Júlia agenda o Meu Orçamento (sem custo, sem link de pagamento) e o atendimento
-- fica marcado "em dúvida" (ícone vermelho no CRM) para a Ju conduzir a conversão.
-- Também: curadorias do ateliê e Minha Consultora de Imagem no fluxo, nomes do Plano Mestre 2027
-- e My Personal Stylist R$ 947. Só aditiva; fluxo_atendimento_pendencias/fluxo_pagamento_confirmar não mudam aqui.

-- 1) Atendimento ligado à agenda, marca de dúvida e origem
alter table public.atendimentos add column if not exists agenda_id uuid references public.agenda(id) on delete set null;
alter table public.atendimentos add column if not exists em_duvida boolean not null default false;
alter table public.atendimentos add column if not exists duvida_motivo text;
alter table public.atendimentos add column if not exists origem text;   -- crm, julia
create index if not exists atendimentos_agenda on public.atendimentos(agenda_id);
create index if not exists atendimentos_em_duvida on public.atendimentos(em_duvida) where em_duvida;

-- 2) Tipos de atendimento com preço e nome do Plano Mestre 2027
create or replace function public._fluxo_cfg(p_tipo text)
returns table(cobra boolean, quiz text, rotulo text, preco numeric) language sql immutable as $$
  select v.c, v.q, v.r, v.p from (values
    ('completo'::text, true, 'completo'::text, 'Feito para Mim'::text, 397::numeric),
    ('consultivo', true, 'consultivo', 'Meu Look Ideal', 147),
    ('orcamento', false, 'orcamento', 'Meu Orçamento', 0),
    ('orientacao_tecido', true, 'tecido', 'Curadoria de Tecidos', 47),
    ('cerimonial', true, null, 'Stylist Cerimonial', 497),
    ('my_personal_stylist', true, 'completo', 'My Personal Stylist', 947),
    ('curadoria_marcacao', true, null, 'Curadoria de Marcação (avaliação técnica do ateliê)', 80),
    ('curadoria_solucoes', true, null, 'Curadoria Criativa de Soluções', 147),
    ('consultora_imagem', true, null, 'Minha Consultora de Imagem', 3497)
  ) v(t,c,q,r,p) where v.t = p_tipo
$$;

-- Esteira de cada tipo
create or replace function public._julia_esteira(p_tipo text)
returns table(departamento text, chave text) language sql immutable as $$
  select case when p_tipo in ('orcamento','curadoria_marcacao','curadoria_solucoes') then 'atelie' else 'consultoria' end,
         case when p_tipo in ('orcamento','curadoria_marcacao','curadoria_solucoes') then 'atelie_sob_medida' else 'consultoria' end
$$;

-- 3) Abre o atendimento na esteira a partir do agendamento (primeira etapa "agendado" já feita)
create or replace function public._julia_abrir_atendimento(p_cliente uuid, p_tipo text, p_os uuid, p_agenda uuid, p_data_evento date, p_em_duvida boolean, p_motivo text, p_obs text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare cfg record; est record; mid uuid; atid uuid; num text; agora timestamptz := now(); e record; i int := 0;
begin
  select * into cfg from _fluxo_cfg(p_tipo);
  select * into est from _julia_esteira(p_tipo);
  select id into mid from esteira_modelos where chave = est.chave and ativo limit 1;
  insert into atendimentos(cliente_id, departamento, modelo_id, item_tipo, item_ref, item_nome, titulo, data_evento,
                           ordem_servico_id, agenda_id, em_duvida, duvida_motivo, origem, prioridade, obs)
  values (p_cliente, est.departamento, mid, 'servico', p_tipo, cfg.rotulo, cfg.rotulo, p_data_evento,
          p_os, p_agenda, coalesce(p_em_duvida,false), nullif(trim(coalesce(p_motivo,'')),''), 'julia',
          case when coalesce(p_em_duvida,false) then 'alta' else 'normal' end, nullif(left(coalesce(p_obs,''),1000),''))
  returning id, numero into atid, num;
  if mid is not null then
    for e in select * from esteira_modelo_etapas where modelo_id = mid order by ordem loop
      i := i + 1;
      insert into atendimento_etapas(atendimento_id, ordem, nome, acao, opcional, status, iniciado_em, concluido_em, minutos, obs)
      values (atid, i, e.nome, e.acao, e.opcional,
              case when p_agenda is null then (case when i = 1 then 'andamento' else 'pendente' end)
                   when i = 1 then 'feito' when i = 2 then 'andamento' else 'pendente' end,
              case when i = 1 or (i = 2 and p_agenda is not null) then agora end,
              case when i = 1 and p_agenda is not null then agora end, case when i = 1 and p_agenda is not null then 0 end,
              case when i = 1 and p_agenda is not null then 'Agendado pela Júlia (WhatsApp).'
                   when i = 1 then 'Cliente em dúvida, ainda sem horário (Júlia).' end);
    end loop;
  end if;
  return jsonb_build_object('atendimento_id', atid, 'atendimento_numero', num);
end $$;

-- 4) Júlia agenda: valida horário, cria cliente/OS/agenda e agora também o atendimento.
--    p_em_duvida = true: cliente indecisa -> vira Meu Orçamento, sem cobrança e sem link.
drop function if exists public.julia_agendar(text,text,text,text,text,text,text,text);
create or replace function public.julia_agendar(p_telefone text, p_nome text, p_tipo_atendimento text, p_data text, p_hora text,
  p_ocasiao text default null, p_data_evento text default null, p_observacoes text default null,
  p_em_duvida boolean default false, p_duvida_motivo text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tel text := regexp_replace(coalesce(p_telefone,''),'\D','','g'); cid uuid; ini timestamptz; h int; d date;
  tipo text := coalesce(nullif(p_tipo_atendimento,''),'orcamento'); tit text; aid uuid; dtev date; oid uuid; num text; cfg record; r_at jsonb; ex record;
  duvida boolean := coalesce(p_em_duvida,false);
begin
  if length(tel) < 8 then return jsonb_build_object('ok',false,'erro','telefone inválido'); end if;
  if duvida then tipo := 'orcamento'; end if;
  if not exists (select 1 from _fluxo_cfg(tipo)) then tipo := 'orcamento'; end if;
  begin d := p_data::date; h := split_part(p_hora,':',1)::int; exception when others then return jsonb_build_object('ok',false,'erro','data/hora inválida'); end;
  if extract(dow from d)=0 or h not in (10,14,15,16) then return jsonb_build_object('ok',false,'erro','horário fora do atendimento (seg a sáb, 10h, 14h, 15h ou 16h)'); end if;
  ini := ((d::text||' '||lpad(h::text,2,'0')||':00')::timestamp at time zone 'America/Sao_Paulo');
  if ini < now() + interval '3 hours' then return jsonb_build_object('ok',false,'erro','horário já passou ou muito próximo'); end if;
  if exists (select 1 from agenda a where coalesce(a.status,'') not in ('cancelado','cancelada','remarcado','concluido')
             and a.data_hora < ini + interval '60 minutes' and a.data_hora + make_interval(mins => coalesce(a.duracao_min,60)) > ini) then
    return jsonb_build_object('ok',false,'erro','horário ocupado, ofereça outro');
  end if;
  select id into cid from clientes where right(regexp_replace(coalesce(telefone,''),'\D','','g'),8) = right(tel,8) order by created_at limit 1;
  if cid is null then
    insert into clientes(nome, telefone, origem) values (coalesce(nullif(trim(p_nome),''),'Cliente WhatsApp'), tel, 'WhatsApp - Júlia') returning id into cid;
  end if;
  begin dtev := nullif(p_data_evento,'')::date; exception when others then dtev := null; end;
  select * into cfg from _fluxo_cfg(tipo);
  tit := cfg.rotulo || case when duvida then ' (cliente em dúvida)' else '' end;
  select 'OS-'||extract(year from now())::int||'-'||lpad((coalesce(max(nullif(split_part(numero,'-',3),'')::int),0)+1)::text,3,'0') into num
    from ordens_servico where numero like 'OS-'||extract(year from now())::int||'-%';
  insert into ordens_servico(cliente_id, numero, tipo, tipo_atendimento, canal, status, ocasiao, data_evento, consultoria_valor, pagamento_status, descricao)
   values (cid, num, 'encomenda', tipo, 'whatsapp', 'agendamento', nullif(p_ocasiao,''), dtev, nullif(cfg.preco,0), case when cfg.cobra then 'pendente' else null end, left(coalesce(p_observacoes,''),500))
   returning id into oid;
  insert into agenda(cliente_id,ordem_servico_id,tipo,data_hora,status,duracao_min,titulo,departamento,observacoes)
   values (cid,oid,tipo,ini,'aguardando_confirmacao',60,tit,'clientes',
     trim(both ' ' from concat('Agendado pela Júlia (WhatsApp). ',
       case when duvida then 'CLIENTE EM DÚVIDA: '||coalesce(nullif(p_duvida_motivo,''),'sem motivo informado')||'. ' end,
       case when p_ocasiao is not null then 'Ocasião: '||p_ocasiao||'. ' end,
       case when dtev is not null then 'Evento: '||to_char(dtev,'DD/MM/YYYY')||'. ' end, coalesce(p_observacoes,''))))
   returning id into aid;
  -- cliente que já estava "em dúvida" sem horário: o mesmo atendimento ganha a agenda e a OS (não duplica)
  select id, numero into ex from atendimentos where cliente_id = cid and status = 'aberto' and origem = 'julia' and agenda_id is null and ordem_servico_id is null
    order by created_at desc limit 1;
  if ex.id is not null then
    update atendimentos set agenda_id = aid, ordem_servico_id = oid, data_evento = coalesce(dtev, data_evento),
      em_duvida = em_duvida or duvida, duvida_motivo = coalesce(nullif(trim(coalesce(p_duvida_motivo,'')),''), duvida_motivo),
      item_ref = tipo, item_nome = cfg.rotulo, titulo = cfg.rotulo, updated_at = now() where id = ex.id;
    update atendimento_etapas set status = 'feito', concluido_em = now(), minutos = 0, obs = 'Agendado pela Júlia (WhatsApp).'
      where atendimento_id = ex.id and ordem = 1 and status in ('pendente','andamento');
    update atendimento_etapas set status = 'andamento', iniciado_em = now() where atendimento_id = ex.id and ordem = 2 and status = 'pendente';
    r_at := jsonb_build_object('atendimento_numero', ex.numero);
  else
    r_at := _julia_abrir_atendimento(cid, tipo, oid, aid, dtev, duvida, p_duvida_motivo, p_observacoes);
  end if;
  return jsonb_build_object('ok',true,'agenda_id',aid,'cliente_id',cid,'os',num,'atendimento',cfg.rotulo,
    'atendimento_numero',r_at->>'atendimento_numero','em_duvida',duvida,
    'cobra',cfg.cobra and not duvida,'valor',cfg.preco,
    'quando',to_char(d,'DD/MM/YYYY')||' às '||lpad(h::text,2,'0')||':00');
end $$;

-- 5) Cliente em dúvida que ainda não marcou horário: abre o atendimento só com a marca vermelha (sem agenda, sem OS, sem link)
create or replace function public.julia_registrar_duvida(p_telefone text, p_nome text, p_motivo text, p_tipo_sugerido text default null, p_observacoes text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tel text := regexp_replace(coalesce(p_telefone,''),'\D','','g'); cid uuid; tipo text := coalesce(nullif(p_tipo_sugerido,''),'orcamento'); ex record; r_at jsonb;
begin
  if length(tel) < 8 then return jsonb_build_object('ok',false,'erro','telefone inválido'); end if;
  if not exists (select 1 from _fluxo_cfg(tipo)) then tipo := 'orcamento'; end if;
  select id into cid from clientes where right(regexp_replace(coalesce(telefone,''),'\D','','g'),8) = right(tel,8) order by created_at limit 1;
  if cid is null then
    insert into clientes(nome, telefone, origem) values (coalesce(nullif(trim(p_nome),''),'Cliente WhatsApp'), tel, 'WhatsApp - Júlia') returning id into cid;
  end if;
  -- já existe atendimento aberto da Júlia para ela: só marca a dúvida (não duplica)
  select id, numero into ex from atendimentos where cliente_id = cid and status = 'aberto' and origem = 'julia' order by created_at desc limit 1;
  if ex.id is not null then
    update atendimentos set em_duvida = true, prioridade = 'alta', duvida_motivo = nullif(trim(coalesce(p_motivo,'')),''),
      obs = concat_ws(E'\n', obs, nullif(left(coalesce(p_observacoes,''),1000),'')), updated_at = now() where id = ex.id;
    return jsonb_build_object('ok',true,'atendimento_numero',ex.numero,'novo',false);
  end if;
  r_at := _julia_abrir_atendimento(cid, tipo, null, null, null, true, p_motivo, p_observacoes);
  return jsonb_build_object('ok',true,'atendimento_numero',r_at->>'atendimento_numero','novo',true);
end $$;

revoke all on function public.julia_agendar(text,text,text,text,text,text,text,text,boolean,text), public.julia_registrar_duvida(text,text,text,text,text),
  public._julia_abrir_atendimento(uuid,text,uuid,uuid,date,boolean,text,text), public._julia_esteira(text), public._fluxo_cfg(text) from public, anon, authenticated;
grant execute on function public.julia_agendar(text,text,text,text,text,text,text,text,boolean,text), public.julia_registrar_duvida(text,text,text,text,text),
  public._julia_abrir_atendimento(uuid,text,uuid,uuid,date,boolean,text,text), public._julia_esteira(text), public._fluxo_cfg(text) to service_role;
