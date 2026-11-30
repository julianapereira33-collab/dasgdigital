-- Padronização de serviços, itens inclusos, cortesia e respostas de quiz ligadas à cliente.
-- 0) cópia de segurança do que será alterado
create table if not exists public.backup_ajuste_20261130 (id bigserial primary key, origem text, dados jsonb, criado_em timestamptz default now());
alter table public.backup_ajuste_20261130 enable row level security;
insert into public.backup_ajuste_20261130(origem, dados)
  select 'funcao', jsonb_build_object('nome', proname, 'def', pg_get_functiondef(oid)) from pg_proc where pronamespace='public'::regnamespace
   and proname in ('criacao_ia_pendentes','cakto_registrar','criacao_ia_salvar','quiz_responder','quiz_obter','_fluxo_cfg','fluxo_atendimento_pendencias','gmgh_cortesia_agenda')
  union all select 'servicos', to_jsonb(s) from servicos s union all select 'infoprodutos', to_jsonb(i) from infoprodutos i
  union all select 'kb', to_jsonb(k) from conhecimento_julia k union all select 'resp', to_jsonb(r) from respostas_automaticas r
  union all select 'modelos', to_jsonb(m) from agenda_modelos_msg m union all select 'prompt', to_jsonb(p) from prompts_ia p;

-- 1) catálogo
update servicos set preco_base = 97 where slug = 'raio_x';
update infoprodutos set preco = 97 where slug = 'raio_x';
update servicos set nome = 'Minha Paleta', checkout_url = 'https://pay.cakto.com.br/a873grp_1390245' where slug = 'my_paleta';
update infoprodutos set checkout_url = 'https://pay.cakto.com.br/a873grp_1390245', url_funil = coalesce(url_funil, 'https://sua-cor-certa.vercel.app/') where slug = 'minha_paleta';
update infoprodutos set url_funil = coalesce(url_funil, 'https://quiz-raio-x.vercel.app/') where slug = 'raio_x';
insert into infoprodutos(slug, nome, preco, descricao, entrega_descricao, ativo, ordem)
  select 'fique_magra_fotos', 'Fique Mais Magra nas Fotos', 0, 'Cadastro pendente: preço, checkout e entrega.', null, false, 3
  where not exists (select 1 from infoprodutos where slug = 'fique_magra_fotos');

-- 2) nomes padronizados e preço do Raio X nos textos da Júlia e modelos
create or replace function pg_temp.padroniza(t text) returns text language sql as $f$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t,
   'ESTILISTA COM JU PEREIRA','ESTILISTA EXPRESS'),'Estilista com Ju Pereira','Estilista Express'),
   'CURADORIA CONSULTIVA','MY CONSULTORA'),'Curadoria Consultiva','My Consultora'),
   'ORÇAMENTO COUTURE','MY ORÇAMENTO'),'Orçamento Couture','My Orçamento'),
   'MY PALETA','MINHA PALETA'),'My Paleta','Minha Paleta'),'47,90','97,00'),'PERSONAL STYLIST (R$ 397)','ESTILISTA EXPRESS (R$ 397)') $f$;
update conhecimento_julia set titulo = pg_temp.padroniza(titulo), conteudo = pg_temp.padroniza(conteudo), updated_at = now() where ativo;
update respostas_automaticas set titulo = pg_temp.padroniza(titulo), resposta = pg_temp.padroniza(resposta), updated_at = now() where ativa;
update prompts_ia set conteudo = pg_temp.padroniza(conteudo) where nome = 'julia_instrucoes_principais' and ativo;
update agenda_modelos_msg set titulo = pg_temp.padroniza(titulo), texto = pg_temp.padroniza(texto);

-- 3) funções: troca pontual, com erro se o trecho esperado não existir
create or replace function pg_temp.troca(fn text, de text, para text) returns void language plpgsql as $f$
declare d text;
begin
  select pg_get_functiondef(oid) into d from pg_proc where pronamespace='public'::regnamespace and proname = fn;
  if position(de in d) = 0 then raise exception 'trecho não encontrado em %: %', fn, de; end if;
  execute replace(d, de, para);
end $f$;

-- Raio X incluso vai no mesmo questionário do Estilista / My Personal: só cria registro próprio quando comprado à parte
select pg_temp.troca('cakto_registrar', $a$v_raiox := lower(v_prod) like '%raio%' or v_mps;$a$, $b$v_raiox := lower(v_prod) like '%raio%';$b$);
-- My Consultora: briefing e croqui, sem dossiê
select pg_temp.troca('criacao_ia_salvar', $a$if d.id is null then
    insert into dossies$a$, $b$if o.tipo_atendimento = 'consultivo' then null;
  elsif d.id is null then
    insert into dossies$b$);
select pg_temp.troca('_fluxo_cfg', $a$'Personal Stylist'::text$a$, $b$'Estilista Express'::text$b$);
select pg_temp.troca('gmgh_cortesia_agenda', $a$'Curadoria em Tecidos'$a$, $b$'My Curadoria de Tecidos'$b$);

select pg_temp.troca('_fluxo_cfg', $a$('cerimonial', true, null,$a$, $b$('cerimonial', true, 'cerimonial',$b$);

-- Estilista Express e My Personal: dossiê só depois da consultoria finalizada, com anotações, Raio X e Minha Paleta
select pg_temp.troca('criacao_ia_pendentes', $a$where q.status = 'respondido' and q.tipo_quiz in ('completo','consultivo','mps')$a$,
  $b$where q.status = 'respondido' and q.tipo_quiz in ('completo','consultivo','mps')
      and (q.tipo_quiz = 'consultivo' or d.ia_status = 'refazer' or exists (select 1 from briefings bf where bf.ordem_servico_id = o.id and bf.consultoria_anotacoes ? 'finalizada_em'))$b$);
select pg_temp.troca('criacao_ia_pendentes', $a$o.descricao,
           c.nome,$a$, $b$o.descricao, c.id cid, c.email,
           c.nome,$b$);
select pg_temp.troca('criacao_ia_pendentes', $a$'dossie_atual', x.dconteudo,$a$, $b$'consultoria', (select jsonb_build_object('anotacoes', bf.consultoria_anotacoes->'anotacoes', 'notas', bf.consultoria_anotacoes->>'notas') from briefings bf where bf.ordem_servico_id = x.oid order by bf.created_at desc limit 1),
      'raio_x', (select i.respostas from infoproduto_clientes i join infoprodutos p on p.id = i.produto_id where p.slug = 'raio_x' and i.cliente_id = x.cid and i.respostas is not null order by i.created_at desc limit 1),
      'minha_paleta', (select a.resultado from paleta_acessos a where a.resultado is not null and (lower(a.email) = lower(x.email) or (length(regexp_replace(coalesce(x.telefone,''),'\D','','g')) >= 10 and right(coalesce(a.telefone,''),8) = right(regexp_replace(x.telefone,'\D','','g'),8))) order by a.concluido_em desc nulls last limit 1),
      'dossie_atual', x.dconteudo,$b$);
-- o que a Ju anotou na consultoria prevalece sobre as notas da IA
select pg_temp.troca('criacao_ia_salvar', $a$coalesce(consultoria_anotacoes->'anotacoes','{}'::jsonb) || p_anotacoes$a$,
  $b$coalesce(p_anotacoes,'{}'::jsonb) || coalesce((select jsonb_object_agg(k.key, k.value) from jsonb_each(coalesce(consultoria_anotacoes->'anotacoes','{}'::jsonb)) k where k.value <> '""'::jsonb), '{}'::jsonb)$b$);

-- 4) resposta de quiz fica ligada à cliente (a página exige nome e WhatsApp quando o link é avulso)
create or replace function public.cliente_localizar_ou_criar(p_nome text, p_telefone text, p_email text default null, p_origem text default 'Quiz')
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare d text := regexp_replace(coalesce(p_telefone,''),'\D','','g'); e text := lower(nullif(trim(p_email),'')); cid uuid;
begin
  if length(d) >= 10 then select id into cid from clientes where right(regexp_replace(coalesce(telefone,''),'\D','','g'),8) = right(d,8) order by created_at limit 1; end if;
  if cid is null and e is not null then select id into cid from clientes where lower(email) = e limit 1; end if;
  if cid is null and (length(d) >= 10 or e is not null) then
    insert into clientes(nome, telefone, email, origem) values (coalesce(nullif(trim(p_nome),''),'Cliente do quiz'), nullif(d,''), e, p_origem) returning id into cid;
  end if;
  return cid;
end $f$;
revoke all on function public.cliente_localizar_ou_criar(text,text,text,text) from public, anon, authenticated;

select pg_temp.troca('quiz_responder', $a$update public.consultoria_quiz_envios set respostas$a$, $b$if r.cliente_id is null then
    r.cliente_id := public.cliente_localizar_ou_criar(coalesce(nullif(p_respostas->>'contato_nome',''), r.nome_cliente), coalesce(nullif(r.telefone,''), p_respostas->>'contato_whatsapp'));
    update public.consultoria_quiz_envios set cliente_id = r.cliente_id, telefone = coalesce(nullif(telefone,''), p_respostas->>'contato_whatsapp'), nome_cliente = coalesce(nullif(nome_cliente,''), p_respostas->>'contato_nome') where id = r.id;
  end if;
  update public.consultoria_quiz_envios set respostas$b$);
select pg_temp.troca('quiz_obter', $a$'tipo_quiz', r.tipo_quiz)$a$, $b$'tipo_quiz', r.tipo_quiz, 'precisa_contato', r.cliente_id is null and length(regexp_replace(coalesce(r.telefone,''),'\D','','g')) < 10)$b$);

create or replace function public.paleta_vincular_cliente() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.resultado is not null and new.resultado is distinct from old.resultado then
    begin
      perform infoproduto_registrar('minha_paleta', new.nome, new.telefone, new.email, 'entregue', null, new.resultado::text, null, null, 'Minha Paleta');
    exception when others then raise warning 'paleta_vincular_cliente: %', sqlerrm; end;
  end if;
  return new;
end $f$;
revoke all on function public.paleta_vincular_cliente() from public, anon, authenticated;
drop trigger if exists trg_paleta_vincular on paleta_acessos;
create trigger trg_paleta_vincular after update of resultado on paleta_acessos for each row execute function paleta_vincular_cliente();

-- respostas antigas sem vínculo
update consultoria_quiz_envios q set cliente_id = cliente_localizar_ou_criar(q.nome_cliente, q.telefone)
 where q.cliente_id is null and q.status = 'respondido' and length(regexp_replace(coalesce(q.telefone,''),'\D','','g')) >= 10;

-- regras de inclusão para a Júlia
insert into conhecimento_julia(categoria, titulo, conteudo)
  select 'servicos', 'O que cada serviço inclui', $kb$Estilista Express: atendimento para uma ocasião. O Raio X do Estilo já está incluso no mesmo questionário; o dossiê é gerado depois da consultoria.
My Personal Stylist: consultoria de imagem e guarda-roupa, com técnicas e harmonização. Inclui Raio X do Estilo, Minha Paleta, dossiê completo e roteiro de imagem.
My Consultora: somente atendimento e criação. Não inclui Raio X nem dossiê.
Raio X do Estilo avulso (R$ 97,00): autoconhecimento, estilo pessoal, diagnóstico de biotipo e dossiê próprio de posicionamento de imagem.
Quem contrata Estilista Express ou My Personal Stylist não precisa comprar o Raio X à parte.$kb$
  where not exists (select 1 from conhecimento_julia where titulo = 'O que cada serviço inclui');

-- 5) itens inclusos quando o pagamento é marcado no CRM (só pagamentos a partir desta mudança)
create or replace function public.inclusos_pendentes() returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r jsonb := '[]'; x record; tk text; tel text; ph text; prim text;
begin
  for x in select o.id oid, c.nome, c.telefone, lower(nullif(trim(c.email),'')) email
     from ordens_servico o join clientes c on c.id = o.cliente_id
    where o.fluxo_auto and o.pagamento_status = 'pago' and o.tipo_atendimento = 'my_personal_stylist'
      and o.pago_em >= timestamptz '2026-11-30 03:30:00+00' and o.pago_em < now() - interval '15 minutes'
  loop
    tel := regexp_replace(coalesce(x.telefone,''),'\D','','g');
    if length(tel) < 10 or x.email is null then continue; end if;
    ph := case when left(tel,2)='55' and length(tel)>=12 then tel else '55'||tel end;
    prim := coalesce(nullif(split_part(trim(x.nome),' ',1),''),'tudo bem');
    if not exists (select 1 from paleta_acessos a where a.status = 'ativo' and (lower(a.email) = x.email or right(coalesce(a.telefone,''),8) = right(tel,8))) then
      tk := null;
      insert into paleta_acessos(pedido, email, nome, telefone, produto) values ('os-'||x.oid, x.email, x.nome, ph, 'My Personal Stylist') on conflict (pedido) do nothing returning token into tk;
      if tk is not null then
        r := r || jsonb_build_object('acao','incluso_paleta','destino','cliente','phone',ph,'email',x.email,'nome',x.nome,'assunto','Sua Minha Paleta está liberada',
          'mensagem','Oi, '||prim||'! 💛 A Minha Paleta faz parte do seu My Personal Stylist. Este link é pessoal:'||E'\n\n'||'https://sua-cor-certa.vercel.app/?acesso='||tk);
      end if;
    end if;
  end loop;
  return r;
end $f$;
revoke all on function public.inclusos_pendentes() from public, anon, authenticated;
grant execute on function public.inclusos_pendentes() to service_role;

-- e-mail nos avisos de agendamento + inclusos
select pg_temp.troca('fluxo_atendimento_pendencias', $a$end loop;
  return r;$a$, $b$end loop;
  select coalesce(jsonb_agg(case when e.item->>'destino' = 'cliente' then e.item || jsonb_build_object(
      'email', (select nullif(trim(c.email),'') from agenda a join clientes c on c.id = a.cliente_id where a.id = (e.item->>'agenda_id')::uuid),
      'assunto', case e.item->>'acao' when 'confirmacao_pagamento' then 'Seu horário na DAS G está reservado' when 'enviar_quiz' then 'Seu questionário DAS G' when 'confirmar_horario' then 'Horário confirmado na DAS G' end) else e.item end order by e.n), '[]'::jsonb)
    into r from jsonb_array_elements(r) with ordinality e(item, n);
  r := r || public.inclusos_pendentes();
  return r;$b$);

-- 6) cortesia: gera o acesso sem cobrança, com o quiz e os itens inclusos
create or replace function public.cortesia_gerar(p_cliente_id uuid, p_slug text) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare c record; s record; oid uuid; num text; tk text; cfg record; links jsonb := '[]'; tel text; e text;
begin
  if coalesce(auth.role(),'') <> 'authenticated' then return jsonb_build_object('ok', false, 'erro', 'sem permissão'); end if;
  select * into c from clientes where id = p_cliente_id;
  select * into s from servicos where slug = p_slug and ativo;
  if c.id is null or s.id is null then return jsonb_build_object('ok', false, 'erro', 'cliente ou serviço não encontrado'); end if;
  tel := regexp_replace(coalesce(c.telefone,''),'\D','','g'); e := lower(nullif(trim(c.email),''));
  if s.slug = 'my_paleta' and e is null then return jsonb_build_object('ok', false, 'erro', 'cadastre o e-mail da cliente para liberar a Minha Paleta'); end if;
  if s.tipo_atendimento is not null then
    perform pg_advisory_xact_lock(hashtext('gmgh_cortesia_os'));
    select * into cfg from _fluxo_cfg(s.tipo_atendimento);
    select 'OS-'||extract(year from now())::int||'-'||lpad((coalesce(max(nullif(split_part(numero,'-',3),'')::int),0)+1)::text,3,'0') into num
      from ordens_servico where numero like 'OS-'||extract(year from now())::int||'-%';
    -- fluxo_auto desligado: nada é enviado sozinho, a Ju envia os links
    insert into ordens_servico(cliente_id, numero, tipo, tipo_atendimento, servico, canal, status, consultoria_valor, pagamento_status, pago_em, fluxo_auto, descricao)
    values (c.id, num, 'encomenda', s.tipo_atendimento, s.nome, 'whatsapp', 'atendimento', 0, 'pago', now(), false, 'CORTESIA: '||s.nome||'. Não cobrar.') returning id into oid;
    if cfg.quiz is not null then
      insert into consultoria_quiz_envios(cliente_id, ordem_servico_id, tipo_quiz, nome_cliente, telefone) values (c.id, oid, cfg.quiz, c.nome, c.telefone) returning token into tk;
      links := links || jsonb_build_object('nome', 'Quiz '||s.nome, 'url', 'https://dasgdigital-crm.vercel.app/?quiz='||tk);
    end if;
  end if;
  if s.slug = 'raio_x' then
    insert into infoproduto_clientes(produto_id, cliente_id, nome, telefone, email, origem, status, valor_pago, comprado_em)
    select id, c.id, c.nome, nullif(tel,''), e, 'Cortesia', 'comprou', 0, now() from infoprodutos where slug = 'raio_x' returning quiz_token into tk;
    links := links || jsonb_build_object('nome', 'Raio X do Estilo', 'url', 'https://dasgdigital-crm.vercel.app/?raiox='||tk);
  end if;
  if (s.slug = 'my_paleta' or s.tipo_atendimento = 'my_personal_stylist') and e is not null then
    insert into paleta_acessos(pedido, email, nome, telefone, produto) values ('cortesia-'||gen_random_uuid(), e, c.nome, paleta_fone(c.telefone), 'Cortesia '||s.nome) returning token into tk;
    links := links || jsonb_build_object('nome', 'Minha Paleta', 'url', 'https://sua-cor-certa.vercel.app/?acesso='||tk);
  end if;
  return jsonb_build_object('ok', true, 'os', num, 'links', links, 'sem_email', e is null and s.tipo_atendimento = 'my_personal_stylist');
end $f$;
revoke all on function public.cortesia_gerar(uuid,text) from public, anon;
grant execute on function public.cortesia_gerar(uuid,text) to authenticated;
