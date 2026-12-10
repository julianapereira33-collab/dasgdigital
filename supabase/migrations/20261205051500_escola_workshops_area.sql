alter table public.escola_cursos add column if not exists area text not null default 'costura';
alter table public.escola_cursos drop constraint if exists escola_cursos_area_check;
alter table public.escola_cursos add constraint escola_cursos_area_check check (area in ('costura','imagem_pessoal'));
alter table public.escola_cursos drop constraint if exists escola_cursos_tipo_check;
alter table public.escola_cursos add constraint escola_cursos_tipo_check check (tipo in ('curso','oficina','workshop'));
alter table public.escola_cursos drop constraint if exists escola_cursos_status_aprovacao_check;
alter table public.escola_cursos add constraint escola_cursos_status_aprovacao_check check (status_aprovacao in ('rascunho','proposta','aprovado'));
insert into public.escola_cursos(slug,nome,tipo,area,descricao,modulos,aulas_por_modulo,ativo,ordem,status_aprovacao,observacoes) values
 ('workshop-moda-costura','Workshop de moda — Costura (tema a definir)','workshop','costura','Espaço reservado. Tema, duração e valor a definir pela direção.',1,1,false,21,'rascunho','Rascunho sem preço: aguardando tema e valor.'),
 ('workshop-imagem-pessoal','Workshop de imagem pessoal (tema a definir)','workshop','imagem_pessoal','Espaço reservado. Tema, duração e valor a definir pela direção.',1,1,false,22,'rascunho','Rascunho sem preço: aguardando tema e valor.')
on conflict (slug) do nothing;
