-- Desfaz 20261212210000_escola_workshop_universo_tecidos.sql: volta a oficina "Tecidos sem mistério" para 16/01/2027, 2h, R$ 97 (proposta).
drop trigger if exists escola_alocar_turma_unica on public.escola_matriculas;
drop function if exists public.escola_alocar_turma_unica_trg();
update public.escola_cursos set nome = 'Tecidos sem mistério', tipo = 'oficina', duracao_aula_min = 120, status_aprovacao = 'proposta',
  descricao = 'Fibras, caimento, escolha de tecidos e metragem. Encontro único de 2 horas.', observacoes = 'Preço proposto, a aprovar.'
 where slug = 'oficina-tecidos-sem-misterio';
update public.escola_precos set valor = 97, cakto_nome = 'Escola DAS G — Oficina Tecidos sem mistério', aprovado = false,
  descricao = 'Oficina avulsa, pagamento antecipado (Pix ou cartão)', observacoes = 'Proposta do Plano Mestre'
 where modalidade = 'avulso' and curso_id = (select id from public.escola_cursos where slug = 'oficina-tecidos-sem-misterio');
update public.escola_turmas set nome = 'Tecidos sem mistério — 16/01/2027', hora_fim = '16:00', data_inicio = '2027-01-16', data_fim = '2027-01-16',
  vagas_min = 4, status = 'planejada', observacoes = 'Dez vagas por oficina (Plano Mestre).'
 where codigo = 'OF-TECIDOS-2027-01';
update public.escola_aulas set titulo = 'Tecidos sem mistério', data_hora = '2027-01-16 14:00-03', duracao_min = 120
 where numero = 1 and modulo = 1 and turma_id = (select id from public.escola_turmas where codigo = 'OF-TECIDOS-2027-01');
