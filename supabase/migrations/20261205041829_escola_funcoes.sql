-- Escola DAS G: funções para Júlia, n8n e CRM. Todas SECURITY DEFINER, executáveis só por service_role.

create or replace function public.escola_oferta()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'taxa_matricula', (select jsonb_build_object('valor', valor, 'aprovado', aprovado, 'regra', descricao) from escola_precos where curso_id is null and modalidade='taxa_matricula'),
    'cursos', coalesce((select jsonb_agg(jsonb_build_object(
      'slug', c.slug, 'nome', c.nome, 'tipo', c.tipo, 'nivel', c.nivel, 'descricao', c.descricao,
      'modulos', c.modulos, 'aulas_por_modulo', c.aulas_por_modulo, 'materiais', c.materiais,
      'precos', (select jsonb_agg(jsonb_build_object('modalidade', p.modalidade, 'descricao', p.descricao, 'valor', p.valor, 'parcelas', p.parcelas, 'aprovado', p.aprovado, 'tem_link', p.checkout_url is not null) order by p.valor)
                 from escola_precos p where p.curso_id = c.id and p.ativo),
      'turmas', (select jsonb_agg(jsonb_build_object('codigo', o.codigo, 'nome', o.nome, 'dia', o.dia_semana, 'horario', to_char(o.hora_inicio,'HH24:MI') || '–' || to_char(o.hora_fim,'HH24:MI'),
                    'inicio', o.data_inicio, 'status', o.status, 'vagas_livres', o.vagas_livres) order by o.data_inicio)
                 from escola_turmas_ocupacao o where o.curso = c.nome and o.status not in ('encerrada','cancelada'))
    ) order by c.ordem) from escola_cursos c where c.ativo), '[]'::jsonb));
$$;

create or replace function public.escola_pre_matricular(
  p_telefone text, p_nome text, p_email text, p_turma_codigo text,
  p_modalidade text default null, p_origem text default 'WhatsApp Júlia', p_teste boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_cid uuid; t record; c record; pr record; v_taxa numeric := 0; v_isenta boolean := false;
  v_mod text; v_existente record; v_vagas int; v_status text; v_id uuid; v_total numeric;
begin
  select * into t from escola_turmas where upper(codigo) = upper(trim(p_turma_codigo));
  if not found then return jsonb_build_object('ok', false, 'erro', 'turma_nao_encontrada'); end if;
  select * into c from escola_cursos where id = t.curso_id;
  if t.status not in ('inscricoes_abertas','confirmada','em_andamento') and not p_teste then
    return jsonb_build_object('ok', false, 'erro', 'inscricoes_fechadas', 'turma', t.nome, 'status', t.status);
  end if;

  v_cid := cliente_localizar_ou_criar(p_nome, p_telefone, p_email, coalesce(p_origem, 'Escola'));
  if v_cid is null then return jsonb_build_object('ok', false, 'erro', 'faltam_telefone_ou_email'); end if;

  select * into v_existente from escola_matriculas where cliente_id = v_cid and turma_id = t.id and status <> 'cancelada' limit 1;
  if found then
    return jsonb_build_object('ok', true, 'ja_existia', true, 'matricula_id', v_existente.id, 'status', v_existente.status,
      'valor', v_existente.valor_primeiro_pagamento, 'link_pagamento', v_existente.link_pagamento, 'turma', t.nome, 'curso', c.nome);
  end if;

  v_mod := coalesce(nullif(trim(p_modalidade),''), case when c.tipo = 'oficina' then 'avulso' else 'mensal' end);
  select * into pr from escola_precos where curso_id = c.id and modalidade = v_mod and ativo;
  if not found then return jsonb_build_object('ok', false, 'erro', 'modalidade_sem_preco', 'modalidade', v_mod); end if;

  if c.tipo = 'curso' then
    select exists(select 1 from escola_matriculas m join escola_cursos cc on cc.id = m.curso_id
                  where m.cliente_id = v_cid and cc.tipo = 'curso' and m.status in ('matriculada','cursando','concluida')) into v_isenta;
    if not v_isenta then select coalesce(valor,0) into v_taxa from escola_precos where curso_id is null and modalidade = 'taxa_matricula' and ativo; end if;
  else
    v_isenta := true; -- proposta: oficinas avulsas sem taxa de matrícula (a aprovar)
  end if;
  v_taxa := coalesce(v_taxa, 0);

  select vagas_livres into v_vagas from escola_turmas_ocupacao where id = t.id;
  v_status := case when v_vagas <= 0 then 'lista_espera' when pr.checkout_url is not null then 'aguardando_pagamento' else 'pre_matricula' end;
  v_total := pr.valor + v_taxa;

  insert into escola_matriculas(cliente_id, curso_id, turma_id, preco_id, modalidade, status, isenta_taxa, valor_taxa, valor_curso,
    valor_primeiro_pagamento, link_pagamento, origem, observacoes)
  values (v_cid, c.id, t.id, pr.id, v_mod, v_status, v_isenta, v_taxa, pr.valor, v_total,
    case when v_status = 'aguardando_pagamento' then pr.checkout_url end, p_origem, case when p_teste then 'TESTE' end)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'ja_existia', false, 'matricula_id', v_id, 'cliente_id', v_cid, 'status', v_status,
    'curso', c.nome, 'turma', t.nome, 'dia', t.dia_semana, 'horario', to_char(t.hora_inicio,'HH24:MI') || '–' || to_char(t.hora_fim,'HH24:MI'),
    'inicio', t.data_inicio, 'modalidade', v_mod, 'valor_curso', pr.valor, 'taxa_matricula', v_taxa, 'isenta_taxa', v_isenta,
    'valor_primeiro_pagamento', v_total, 'preco_aprovado', pr.aprovado,
    'link_pagamento', case when v_status = 'aguardando_pagamento' then pr.checkout_url end);
end $$;

-- Reconhece se um produto da Cakto é da Escola.
create or replace function public.escola_produto_cakto(p_produto text)
returns uuid language sql stable security definer set search_path to 'public' as $$
  select id from escola_precos
  where cakto_nome is not null and lower(coalesce(p_produto,'')) like '%' || lower(cakto_nome) || '%'
  order by length(cakto_nome) desc limit 1;
$$;

create or replace function public.escola_eh_produto(p_produto text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select escola_produto_cakto(p_produto) is not null or lower(coalesce(p_produto,'')) like '%escola das g%';
$$;

create or replace function public.escola_registrar_pagamento(p_cliente_id uuid, p_cakto_id text, p_produto text, p_valor numeric, p_metodo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_preco uuid; v_curso uuid; m record; v_ref text; v_mid uuid; v_novo boolean := false;
begin
  if p_cliente_id is null then return jsonb_build_object('ok', false, 'erro', 'sem_cliente'); end if;
  if p_cakto_id is not null and exists(select 1 from escola_pagamentos where cakto_id = p_cakto_id) then
    return jsonb_build_object('ok', true, 'repetido', true);
  end if;
  v_preco := escola_produto_cakto(p_produto);
  select curso_id into v_curso from escola_precos where id = v_preco;

  -- 1) pré-matrícula esperando pagamento
  select * into m from escola_matriculas
   where cliente_id = p_cliente_id and status in ('pre_matricula','aguardando_pagamento','lista_espera','interessada')
     and (v_curso is null or curso_id = v_curso)
   order by (status = 'aguardando_pagamento') desc, created_at desc limit 1;
  if found then
    update escola_matriculas set status = 'matriculada', pago_em = now(), cakto_id = p_cakto_id where id = m.id;
    v_mid := m.id; v_ref := 'primeiro_pagamento';
  else
    -- 2) já matriculada: mensalidade/renovação
    select * into m from escola_matriculas
     where cliente_id = p_cliente_id and status in ('matriculada','cursando') and (v_curso is null or curso_id = v_curso)
     order by created_at desc limit 1;
    if found then
      v_mid := m.id; v_ref := 'mensalidade';
    elsif v_curso is not null then
      -- 3) pagou sem pré-matrícula: cria matrícula sem turma para a equipe alocar
      insert into escola_matriculas(cliente_id, curso_id, preco_id, modalidade, status, valor_curso, valor_primeiro_pagamento, origem, cakto_id, pago_em, observacoes)
      select p_cliente_id, v_curso, v_preco, modalidade, 'matriculada', valor, p_valor, 'Cakto direto', p_cakto_id, now(), 'Pagou sem pré-matrícula: alocar turma'
      from escola_precos where id = v_preco returning id into v_mid;
      v_ref := 'primeiro_pagamento'; v_novo := true;
    end if;
  end if;

  insert into escola_pagamentos(matricula_id, cliente_id, cakto_id, produto, valor, metodo, referencia)
  values (v_mid, p_cliente_id, p_cakto_id, p_produto, p_valor, p_metodo, coalesce(v_ref, 'sem_matricula'));

  return jsonb_build_object('ok', true, 'matricula_id', v_mid, 'referencia', coalesce(v_ref,'sem_matricula'), 'matricula_criada', v_novo,
    'precisa_alocar_turma', v_mid is not null and (select turma_id is null from escola_matriculas where id = v_mid));
end $$;

-- Tudo que a automação de comunicação precisa enviar agora.
create or replace function public.escola_pendencias()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'boas_vindas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'nome', cl.nome, 'telefone', cl.telefone, 'email', cl.email, 'curso', c.nome, 'tipo', c.tipo,
        'turma', t.nome, 'dia', t.dia_semana, 'horario', to_char(t.hora_inicio,'HH24:MI') || '–' || to_char(t.hora_fim,'HH24:MI'),
        'local', t.local, 'materiais', c.materiais,
        'primeira_aula', (select min(a.data_hora) from escola_aulas a where a.turma_id = t.id and a.status in ('prevista','a_confirmar') and a.data_hora > now())))
      from escola_matriculas m join clientes cl on cl.id = m.cliente_id join escola_cursos c on c.id = m.curso_id
      left join escola_turmas t on t.id = m.turma_id
      where m.status = 'matriculada' and m.boas_vindas_enviada_em is null and coalesce(m.observacoes,'') <> 'TESTE-SEM-ENVIO'), '[]'::jsonb),
    'lembrete_pagamento', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'nome', cl.nome, 'telefone', cl.telefone, 'curso', c.nome, 'turma', t.nome,
        'valor', m.valor_primeiro_pagamento, 'link_pagamento', m.link_pagamento))
      from escola_matriculas m join clientes cl on cl.id = m.cliente_id join escola_cursos c on c.id = m.curso_id
      left join escola_turmas t on t.id = m.turma_id
      where m.status = 'aguardando_pagamento' and m.link_pagamento is not null and m.lembrete_pagamento_em is null
        and m.created_at < now() - interval '24 hours'), '[]'::jsonb),
    'lembrete_aula', coalesce((select jsonb_agg(jsonb_build_object(
        'aula_id', a.id, 'matricula_id', m.id, 'nome', cl.nome, 'telefone', cl.telefone, 'curso', c.nome, 'turma', t.nome,
        'aula', a.numero, 'modulo', a.modulo, 'titulo', a.titulo, 'data_hora', a.data_hora, 'local', t.local))
      from escola_aulas a join escola_turmas t on t.id = a.turma_id join escola_cursos c on c.id = t.curso_id
      join escola_matriculas m on m.turma_id = t.id and m.status in ('matriculada','cursando')
      join clientes cl on cl.id = m.cliente_id
      where a.status = 'prevista' and a.lembrete_enviado_em is null
        and (a.data_hora at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date + 1
        and extract(hour from now() at time zone 'America/Sao_Paulo') >= 10), '[]'::jsonb));
$$;

create or replace function public.escola_marcar(p_tipo text, p_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if p_tipo = 'boas_vindas' then update escola_matriculas set boas_vindas_enviada_em = now() where id = p_id;
  elsif p_tipo = 'lembrete_pagamento' then update escola_matriculas set lembrete_pagamento_em = now() where id = p_id;
  elsif p_tipo = 'lembrete_aula' then update escola_aulas set lembrete_enviado_em = now() where id = p_id;
  else return jsonb_build_object('ok', false, 'erro', 'tipo_invalido'); end if;
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['escola_oferta()','escola_pre_matricular(text,text,text,text,text,text,boolean)','escola_produto_cakto(text)','escola_eh_produto(text)',
    'escola_registrar_pagamento(uuid,text,text,numeric,text)','escola_pendencias()','escola_marcar(text,uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
