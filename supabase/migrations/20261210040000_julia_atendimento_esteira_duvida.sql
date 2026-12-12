-- 10/12/2026: quando a Júlia agenda, o CRM também abre o atendimento na esteira (AT-xxxx), ligado à OS e à agenda.
-- Cliente em dúvida: o atendimento fica marcado "em dúvida" (ícone vermelho no CRM) para a Ju conduzir a conversão;
-- nesse caso a Júlia agenda só o Meu Orçamento (sem custo) e não manda link de pagamento.
-- Não redefine julia_agendar, julia_horarios_livres nem _fluxo_cfg (as versões em produção diferem do repositório):
-- o atendimento nasce por gatilho no insert da agenda feito pela Júlia. Só aditiva.

-- 1) Atendimento ligado à agenda, marca de dúvida e origem
alter table public.atendimentos add column if not exists agenda_id uuid references public.agenda(id) on delete set null;
alter table public.atendimentos add column if not exists em_duvida boolean not null default false;
alter table public.atendimentos add column if not exists duvida_motivo text;
alter table public.atendimentos add column if not exists origem text;   -- crm, julia
create index if not exists atendimentos_agenda on public.atendimentos(agenda_id);
create index if not exists atendimentos_em_duvida on public.atendimentos(em_duvida) where em_duvida;

-- 2) Esteira de cada tipo de atendimento da Júlia
create or replace function public._julia_esteira(p_tipo text)
returns table(departamento text, chave text) language sql immutable as $$
  select case when coalesce(p_tipo,'orcamento') in ('orcamento','curadoria_marcacao','curadoria_solucoes') then 'atelie' else 'consultoria' end,
         case when coalesce(p_tipo,'orcamento') in ('orcamento','curadoria_marcacao','curadoria_solucoes') then 'atelie_sob_medida' else 'consultoria' end
$$;

-- 3) Abre o atendimento com as etapas do modelo. Com agenda: 1ª etapa ("agendado") já feita e a 2ª começa.
create or replace function public._julia_abrir_atendimento(p_cliente uuid, p_tipo text, p_rotulo text, p_os uuid, p_agenda uuid, p_data_evento date, p_em_duvida boolean, p_motivo text, p_obs text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare est record; mid uuid; atid uuid; num text; agora timestamptz := now(); e record; i int := 0; ag boolean := p_agenda is not null;
begin
  select * into est from _julia_esteira(p_tipo);
  select id into mid from esteira_modelos where chave = est.chave and ativo limit 1;
  insert into atendimentos(cliente_id, departamento, modelo_id, item_tipo, item_ref, item_nome, titulo, data_evento,
                           ordem_servico_id, agenda_id, em_duvida, duvida_motivo, origem, prioridade, obs)
  values (p_cliente, est.departamento, mid, 'servico', coalesce(p_tipo,'orcamento'), p_rotulo, p_rotulo, p_data_evento,
          p_os, p_agenda, coalesce(p_em_duvida,false), nullif(trim(coalesce(p_motivo,'')),''), 'julia',
          case when coalesce(p_em_duvida,false) then 'alta' else 'normal' end, nullif(left(coalesce(p_obs,''),1000),''))
  returning id, numero into atid, num;
  if mid is not null then
    for e in select * from esteira_modelo_etapas where modelo_id = mid order by ordem loop
      i := i + 1;
      insert into atendimento_etapas(atendimento_id, ordem, nome, acao, opcional, status, iniciado_em, concluido_em, minutos, obs)
      values (atid, i, e.nome, e.acao, e.opcional,
              case when not ag then (case when i = 1 then 'andamento' else 'pendente' end)
                   when i = 1 then 'feito' when i = 2 then 'andamento' else 'pendente' end,
              case when i = 1 or (i = 2 and ag) then agora end,
              case when i = 1 and ag then agora end, case when i = 1 and ag then 0 end,
              case when i = 1 and ag then 'Agendado pela Júlia (WhatsApp).'
                   when i = 1 then 'Cliente em dúvida, ainda sem horário (Júlia).' end);
    end loop;
  end if;
  return jsonb_build_object('atendimento_id', atid, 'atendimento_numero', num);
end $$;

-- 4) Gatilho: agenda criada pela Júlia (OS do canal whatsapp, observação "Agendado pela Júlia") abre o atendimento.
--    Se a cliente já tinha um atendimento da Júlia aberto "em dúvida" sem horário, ele ganha a agenda e a OS (não duplica).
create or replace function public._julia_agenda_abre_atendimento()
returns trigger language plpgsql security definer set search_path=public as $$
declare o record; ex record; agora timestamptz := now();
begin
  if new.ordem_servico_id is null or new.cliente_id is null or coalesce(new.observacoes,'') not ilike 'Agendado pela Júlia%' then return new; end if;
  if exists (select 1 from atendimentos where agenda_id = new.id or ordem_servico_id = new.ordem_servico_id) then return new; end if;
  select id, tipo_atendimento, canal, data_evento, descricao into o from ordens_servico where id = new.ordem_servico_id;
  if o.id is null or coalesce(o.canal,'') <> 'whatsapp' then return new; end if;
  select id, numero into ex from atendimentos where cliente_id = new.cliente_id and status = 'aberto' and origem = 'julia'
    and agenda_id is null and ordem_servico_id is null order by created_at desc limit 1;
  if ex.id is not null then
    update atendimentos set agenda_id = new.id, ordem_servico_id = o.id, data_evento = coalesce(o.data_evento, data_evento),
      item_ref = coalesce(o.tipo_atendimento,'orcamento'), item_nome = coalesce(new.titulo, item_nome), titulo = coalesce(new.titulo, titulo), updated_at = agora
      where id = ex.id;
    update atendimento_etapas set status = 'feito', concluido_em = agora, minutos = 0, obs = 'Agendado pela Júlia (WhatsApp).'
      where atendimento_id = ex.id and ordem = 1 and status in ('pendente','andamento');
    update atendimento_etapas set status = 'andamento', iniciado_em = agora where atendimento_id = ex.id and ordem = 2 and status = 'pendente';
  else
    perform _julia_abrir_atendimento(new.cliente_id, coalesce(o.tipo_atendimento,'orcamento'), new.titulo, o.id, new.id, o.data_evento, false, null, o.descricao);
  end if;
  return new;
exception when others then
  raise warning 'atendimento da Júlia não aberto: %', sqlerrm;   -- nunca impede o agendamento
  return new;
end $$;
drop trigger if exists julia_agenda_abre_atendimento on public.agenda;
create trigger julia_agenda_abre_atendimento after insert on public.agenda
  for each row execute function public._julia_agenda_abre_atendimento();

-- 5) Júlia marca a cliente em dúvida (ícone vermelho). Usa o atendimento da Júlia aberto mais recente dela;
--    se não houver, abre um sem horário. Sem link de pagamento.
create or replace function public.julia_registrar_duvida(p_telefone text, p_nome text, p_motivo text, p_tipo_sugerido text default null, p_observacoes text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare tel text := regexp_replace(coalesce(p_telefone,''),'\D','','g'); cid uuid; tipo text := coalesce(nullif(p_tipo_sugerido,''),'orcamento'); ex record; r jsonb;
begin
  if length(tel) < 8 then return jsonb_build_object('ok',false,'erro','telefone inválido'); end if;
  select id into cid from clientes where right(regexp_replace(coalesce(telefone,''),'\D','','g'),8) = right(tel,8) order by created_at limit 1;
  if cid is null then
    insert into clientes(nome, telefone, origem) values (coalesce(nullif(trim(p_nome),''),'Cliente WhatsApp'), tel, 'WhatsApp - Júlia') returning id into cid;
  end if;
  select id, numero into ex from atendimentos where cliente_id = cid and status = 'aberto' and origem = 'julia' order by created_at desc limit 1;
  if ex.id is not null then
    update atendimentos set em_duvida = true, prioridade = 'alta', duvida_motivo = coalesce(nullif(trim(coalesce(p_motivo,'')),''), duvida_motivo),
      obs = concat_ws(E'\n', obs, nullif(left(coalesce(p_observacoes,''),1000),'')), updated_at = now() where id = ex.id;
    return jsonb_build_object('ok',true,'atendimento_numero',ex.numero,'novo',false);
  end if;
  r := _julia_abrir_atendimento(cid, tipo, 'Cliente em dúvida', null, null, null, true, p_motivo, p_observacoes);
  return jsonb_build_object('ok',true,'atendimento_numero',r->>'atendimento_numero','novo',true);
end $$;

revoke all on function public.julia_registrar_duvida(text,text,text,text,text),
  public._julia_abrir_atendimento(uuid,text,text,uuid,uuid,date,boolean,text,text), public._julia_esteira(text),
  public._julia_agenda_abre_atendimento() from public, anon, authenticated;
grant execute on function public.julia_registrar_duvida(text,text,text,text,text),
  public._julia_abrir_atendimento(uuid,text,text,uuid,uuid,date,boolean,text,text), public._julia_esteira(text) to service_role;
