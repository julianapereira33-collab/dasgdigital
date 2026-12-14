-- Lotes exclusivos do Clube da Costureira para o workshop O Universo dos Tecidos.
-- O link do grupo (/?clube=workshop-tecidos) pergunta a escola_lote_clube qual oferta da Cakto abrir:
--   lote 1: R$ 197 até 3 vendas pagas a R$ 197; depois lote 2: R$ 230; com as 10 vagas preenchidas, "esgotado".
-- A página pública continua na oferta principal de R$ 250.

alter table public.escola_precos drop constraint if exists escola_precos_modalidade_check;
alter table public.escola_precos add constraint escola_precos_modalidade_check
  check (modalidade in ('taxa_matricula','particular','mensal','trimestral','trimestral_desconto','cartao_3x','avulso','clube_lote1','clube_lote2'));
alter table public.escola_precos add column if not exists limite_vendas int;
comment on column public.escola_precos.limite_vendas is 'Lotes: quantas vendas pagas neste valor fecham o lote (nulo = sem limite).';
alter table public.escola_cursos add column if not exists link_clube text;
comment on column public.escola_cursos.link_clube is 'Apelido do link inteligente do Clube: /?clube=<link_clube>.';

update public.escola_precos set checkout_url = 'https://pay.cakto.com.br/3eothq4_1456486'
 where modalidade = 'avulso' and curso_id = (select id from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio');

update public.escola_cursos set link_clube = 'workshop-tecidos' where slug = 'oficina-tecidos-sem-misterio';

insert into public.escola_precos(curso_id, modalidade, descricao, valor, checkout_url, limite_vendas, aprovado, observacoes)
select id, 'clube_lote1', 'Clube da Costureira — Lote 1', 197.00, 'https://pay.cakto.com.br/nmsnbtk', 3, true, 'Oferta da Cakto "Clube da Costureira — Lote 1 (R$ 197)". Só pelo link do grupo.'
from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio'
on conflict (curso_id, modalidade) do update set valor = excluded.valor, checkout_url = excluded.checkout_url, limite_vendas = excluded.limite_vendas, aprovado = true, ativo = true;

insert into public.escola_precos(curso_id, modalidade, descricao, valor, checkout_url, limite_vendas, aprovado, observacoes)
select id, 'clube_lote2', 'Clube da Costureira — Lote 2', 230.00, 'https://pay.cakto.com.br/32f7r7j', null, true, 'Oferta da Cakto "Clube da Costureira — Lote 2 (R$ 230)". Só pelo link do grupo.'
from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio'
on conflict (curso_id, modalidade) do update set valor = excluded.valor, checkout_url = excluded.checkout_url, limite_vendas = excluded.limite_vendas, aprovado = true, ativo = true;

-- Lote vigente do Clube. Pública (anon): devolve só o link, o lote e as vagas, nada de dados de alunas.
create or replace function public.escola_lote_clube(p_link text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare c record; v_livres int; p record; v_vendidas int;
begin
  select * into c from escola_cursos where link_clube = lower(trim(p_link)) and ativo;
  if not found then return jsonb_build_object('ok', false, 'erro', 'link_invalido'); end if;
  select coalesce(sum(o.vagas_livres), 0) into v_livres
    from escola_turmas_ocupacao o join escola_turmas t on t.id = o.id
   where t.curso_id = c.id and t.status in ('inscricoes_abertas','confirmada');
  if v_livres <= 0 then return jsonb_build_object('ok', true, 'esgotado', true, 'curso', c.nome); end if;
  for p in select * from escola_precos where curso_id = c.id and modalidade like 'clube_lote%' and ativo and checkout_url is not null order by modalidade loop
    select count(*) into v_vendidas from escola_pagamentos g join escola_matriculas m on m.id = g.matricula_id
     where m.curso_id = c.id and g.valor = p.valor;
    if p.limite_vendas is null or v_vendidas < p.limite_vendas then
      return jsonb_build_object('ok', true, 'esgotado', false, 'curso', c.nome, 'lote', right(p.modalidade, 1)::int, 'valor', p.valor,
        'url', p.checkout_url, 'restam_no_lote', case when p.limite_vendas is not null then p.limite_vendas - v_vendidas end, 'vagas_livres', v_livres);
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'esgotado', true, 'curso', c.nome);
end $$;
revoke all on function public.escola_lote_clube(text) from public;
grant execute on function public.escola_lote_clube(text) to anon, authenticated;
