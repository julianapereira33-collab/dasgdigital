-- Escola DAS G: 1º workshop "O Universo dos Tecidos" (sábado 09/01/2027, 14h–17h, Maison DAS G, 10 vagas).
-- Preço público R$ 250,00 e preço Clube da Costureira R$ 197,00 (link exclusivo no grupo de WhatsApp do Clube).
-- Na Cakto, crie as duas ofertas com estes nomes exatos para o pagamento casar sozinho (escola_produto_cakto):
--   "Escola DAS G — Workshop O Universo dos Tecidos"          → R$ 250,00
--   "Escola DAS G — Workshop O Universo dos Tecidos (Clube)"  → R$ 197,00
-- Depois cole os links das ofertas em escola_precos.checkout_url (aba Cursos e preços da Escola).

-- 1) Nova modalidade de preço: valor especial do Clube da Costureira.
alter table public.escola_precos drop constraint if exists escola_precos_modalidade_check;
alter table public.escola_precos add constraint escola_precos_modalidade_check
  check (modalidade in ('taxa_matricula','particular','mensal','trimestral','trimestral_desconto','cartao_3x','avulso','clube'));

-- 2) Curso (workshop), preços, turma e aula.
insert into public.escola_cursos(slug, nome, tipo, area, descricao, modulos, aulas_por_modulo, duracao_aula_min, conteudo, materiais, ativo, ordem, status_aprovacao, observacoes)
values ('workshop-universo-dos-tecidos', 'O Universo dos Tecidos', 'workshop', 'costura',
  'O segredo de uma grande criação começa na escolha do tecido. Encontro único de 3 horas.',
  1, 1, 180,
  '["Conhecer os principais tipos de tecidos e suas características","Entender caimento, gramatura e texturas","Escolher o tecido ideal para cada modelo","Evitar erros que comprometem o resultado da peça"]'::jsonb,
  'Não é preciso levar material.', true, 20, 'aprovado', '1º workshop da DAS G Escola. Arte de divulgação aprovada por Juliana em 12/12/2026.')
on conflict (slug) do nothing;

insert into public.escola_precos(curso_id, modalidade, descricao, valor, cakto_nome, aprovado, observacoes)
select id, 'avulso', 'Inscrição no workshop (Pix ou cartão)', 250.00, 'Escola DAS G — Workshop O Universo dos Tecidos', true, 'Preço público'
from public.escola_cursos where slug = 'workshop-universo-dos-tecidos'
on conflict (curso_id, modalidade) do nothing;

insert into public.escola_precos(curso_id, modalidade, descricao, valor, cakto_nome, aprovado, observacoes)
select id, 'clube', 'Inscrição Clube da Costureira (link exclusivo do grupo)', 197.00, 'Escola DAS G — Workshop O Universo dos Tecidos (Clube)', true,
  'Conferir se o telefone da compradora está no grupo do Clube'
from public.escola_cursos where slug = 'workshop-universo-dos-tecidos'
on conflict (curso_id, modalidade) do nothing;

insert into public.escola_turmas(curso_id, codigo, nome, modulo, dia_semana, hora_inicio, hora_fim, data_inicio, data_fim, vagas_min, vagas_max, status, local, observacoes)
select id, 'WS-TECIDOS-2027-01', 'O Universo dos Tecidos — 09/01/2027', 1, 'sábado', '14:00', '17:00', '2027-01-09', '2027-01-09', 1, 10,
  'inscricoes_abertas', 'Maison DAS G', 'Turma única do workshop, 10 vagas.'
from public.escola_cursos where slug = 'workshop-universo-dos-tecidos'
on conflict (codigo) do nothing;

insert into public.escola_aulas(turma_id, numero, modulo, titulo, data_hora, duracao_min)
select t.id, 1, 1, 'O Universo dos Tecidos', '2027-01-09 14:00-03'::timestamptz, 180
from public.escola_turmas t where t.codigo = 'WS-TECIDOS-2027-01'
on conflict (turma_id, modulo, numero) do nothing;

-- 3) Quem paga direto na Cakto (sem pré-matrícula) cai "sem turma". Para workshops e oficinas com uma única turma aberta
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
