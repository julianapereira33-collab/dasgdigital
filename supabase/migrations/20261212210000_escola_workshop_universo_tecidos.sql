-- Escola DAS G: a oficina "Tecidos sem mistério" vira o 1º workshop "O Universo dos Tecidos".
-- Sábado 09/01/2027, 14h–17h, Maison DAS G, 10 vagas. R$ 250,00 na Cakto; membros do Clube da Costureira
-- pagam R$ 197,00 com um cupom de 3 usos divulgado só no grupo do Clube (mesma oferta, sem preço separado).
-- Nome da oferta na Cakto (o pagamento casa sozinho por escola_produto_cakto):
--   "Escola DAS G — Workshop O Universo dos Tecidos"
-- Mantém o mesmo registro (slug oficina-tecidos-sem-misterio, turma OF-TECIDOS-2027-01): só muda data, valor e nome.

-- 1) Curso: de oficina de 2h para workshop de 3h.
insert into public.escola_cursos(slug, nome, tipo, area, ordem)
values ('oficina-tecidos-sem-misterio', 'O Universo dos Tecidos', 'workshop', 'costura', 11)
on conflict (slug) do nothing;

update public.escola_cursos set
  nome = 'O Universo dos Tecidos',
  tipo = 'workshop',
  descricao = 'O segredo de uma grande criação começa na escolha do tecido. Encontro único de 3 horas.',
  modulos = 1, aulas_por_modulo = 1, duracao_aula_min = 180,
  conteudo = '["Conhecer os principais tipos de tecidos e suas características","Entender caimento, gramatura e texturas","Escolher o tecido ideal para cada modelo","Evitar erros que comprometem o resultado da peça"]'::jsonb,
  materiais = 'Não é preciso levar material.',
  ativo = true, status_aprovacao = 'aprovado',
  observacoes = 'Antiga oficina "Tecidos sem mistério". 1º workshop da DAS G Escola, aprovado por Juliana em 12/12/2026. Clube da Costureira: cupom de R$ 53 (3 usos) na Cakto.',
  updated_at = now()
where slug = 'oficina-tecidos-sem-misterio';

-- 2) Preço público R$ 250, aprovado, casado com a oferta da Cakto.
insert into public.escola_precos(curso_id, modalidade, descricao, valor, cakto_nome, aprovado, observacoes)
select id, 'avulso', 'Inscrição no workshop (Pix ou cartão)', 250.00, 'Escola DAS G — Workshop O Universo dos Tecidos', true,
  'Clube da Costureira paga R$ 197 com cupom (3 usos)'
from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio'
on conflict (curso_id, modalidade) do update set
  descricao = excluded.descricao, valor = excluded.valor, cakto_nome = excluded.cakto_nome,
  aprovado = true, ativo = true, observacoes = excluded.observacoes;

-- 3) Turma: 09/01/2027, 14h–17h, 10 vagas, inscrições abertas.
insert into public.escola_turmas(curso_id, codigo, nome)
select id, 'OF-TECIDOS-2027-01', 'O Universo dos Tecidos — 09/01/2027' from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio'
on conflict (codigo) do nothing;

update public.escola_turmas set
  nome = 'O Universo dos Tecidos — 09/01/2027', dia_semana = 'sábado',
  hora_inicio = '14:00', hora_fim = '17:00', data_inicio = '2027-01-09', data_fim = '2027-01-09',
  vagas_min = 1, vagas_max = 10, status = 'inscricoes_abertas', local = 'Maison DAS G',
  observacoes = 'Turma única do workshop, 10 vagas.', updated_at = now()
where codigo = 'OF-TECIDOS-2027-01';

-- 4) Aula única de 3h.
insert into public.escola_aulas(turma_id, numero, modulo, titulo, data_hora, duracao_min)
select id, 1, 1, 'O Universo dos Tecidos', '2027-01-09 14:00-03'::timestamptz, 180
from public.escola_turmas where codigo = 'OF-TECIDOS-2027-01'
on conflict (turma_id, modulo, numero) do update set
  titulo = excluded.titulo, data_hora = excluded.data_hora, duracao_min = excluded.duracao_min, status = 'prevista', lembrete_enviado_em = null;

-- 5) Quem paga direto na Cakto (sem pré-matrícula) cai "sem turma". Para workshops e oficinas com uma única turma aberta
--    e vaga livre, aloca na turma sozinho, para a boas-vindas e o lembrete da véspera saírem sem intervenção.
create or replace function public.escola_alocar_turma_unica_trg()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_tipo text; v_turma uuid; v_n int;
begin
  if new.turma_id is not null or new.status not in ('matriculada','aguardando_pagamento','pre_matricula') then return new; end if;
  select tipo into v_tipo from escola_cursos where id = new.curso_id;
  if v_tipo not in ('workshop','oficina') then return new; end if;
  select count(*), min(o.id::text)::uuid into v_n, v_turma
    from escola_turmas_ocupacao o join escola_turmas t on t.id = o.id
   where t.curso_id = new.curso_id and t.status in ('inscricoes_abertas','confirmada') and coalesce(o.vagas_livres, 0) > 0;
  if v_n = 1 then
    new.turma_id := v_turma;
    if new.observacoes = 'Pagou sem pré-matrícula: alocar turma' then new.observacoes := 'Pagou direto na Cakto: alocada na turma única'; end if;
  end if;
  return new;
end $$;
revoke all on function public.escola_alocar_turma_unica_trg() from public, anon, authenticated;

drop trigger if exists escola_alocar_turma_unica on public.escola_matriculas;
create trigger escola_alocar_turma_unica before insert on public.escola_matriculas
  for each row execute function public.escola_alocar_turma_unica_trg();
