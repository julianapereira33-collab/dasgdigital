-- Escola: interesse (Júlia) e matrícula pelo CRM. cakto_registrar também foi alterada (migração cakto_registrar_escola,
-- aplicada direto no banco): pagamentos de produtos "Escola DAS G — ..." vão para escola_registrar_pagamento e não baixam OS.
create or replace function public.escola_registrar_interesse(
  p_telefone text, p_nome text, p_email text, p_curso_slug text default null, p_turma_codigo text default null,
  p_origem text default 'WhatsApp Júlia', p_obs text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_cid uuid; v_curso uuid; v_turma uuid; v_id uuid; v_nome_curso text;
begin
  if p_turma_codigo is not null then
    select t.id, t.curso_id into v_turma, v_curso from escola_turmas t where upper(t.codigo) = upper(trim(p_turma_codigo));
  end if;
  if v_curso is null and p_curso_slug is not null then select id into v_curso from escola_cursos where slug = lower(trim(p_curso_slug)); end if;
  if v_curso is null then return jsonb_build_object('ok', false, 'erro', 'curso_nao_encontrado', 'cursos', (select jsonb_agg(slug order by ordem) from escola_cursos where ativo)); end if;
  select nome into v_nome_curso from escola_cursos where id = v_curso;
  v_cid := cliente_localizar_ou_criar(p_nome, p_telefone, p_email, coalesce(p_origem, 'Escola'));
  if v_cid is null then return jsonb_build_object('ok', false, 'erro', 'faltam_telefone_ou_email'); end if;
  select id into v_id from escola_matriculas where cliente_id = v_cid and curso_id = v_curso and status <> 'cancelada'
    and (v_turma is null or turma_id is null or turma_id = v_turma) order by created_at desc limit 1;
  if v_id is not null then
    return jsonb_build_object('ok', true, 'ja_existia', true, 'matricula_id', v_id, 'curso', v_nome_curso,
      'status', (select status from escola_matriculas where id = v_id));
  end if;
  insert into escola_matriculas(cliente_id, curso_id, turma_id, status, origem, observacoes)
  values (v_cid, v_curso, v_turma, 'interessada', p_origem, p_obs) returning id into v_id;
  return jsonb_build_object('ok', true, 'ja_existia', false, 'matricula_id', v_id, 'cliente_id', v_cid, 'curso', v_nome_curso, 'status', 'interessada');
end $$;
revoke all on function public.escola_registrar_interesse(text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.escola_registrar_interesse(text,text,text,text,text,text,text) to service_role;

create or replace function public.escola_matricular_crm(p_cliente_id uuid, p_turma_id uuid, p_modalidade text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare cl record; v_cod text; r jsonb;
begin
  select nome, telefone, email into cl from clientes where id = p_cliente_id;
  if not found then return jsonb_build_object('ok', false, 'erro', 'cliente_nao_encontrada'); end if;
  if coalesce(cl.telefone,'') = '' and coalesce(cl.email,'') = '' then return jsonb_build_object('ok', false, 'erro', 'cliente_sem_telefone_ou_email'); end if;
  select codigo into v_cod from escola_turmas where id = p_turma_id;
  if v_cod is null then return jsonb_build_object('ok', false, 'erro', 'turma_nao_encontrada'); end if;
  r := escola_pre_matricular(cl.telefone, cl.nome, cl.email, v_cod, p_modalidade, 'CRM', true);
  if (r->>'ok')::boolean and not coalesce((r->>'ja_existia')::boolean, false) then
    update escola_matriculas set observacoes = null where id = (r->>'matricula_id')::uuid and observacoes = 'TESTE';
  end if;
  return r;
end $$;
revoke all on function public.escola_matricular_crm(uuid,uuid,text) from public, anon;
grant execute on function public.escola_matricular_crm(uuid,uuid,text) to authenticated, service_role;
