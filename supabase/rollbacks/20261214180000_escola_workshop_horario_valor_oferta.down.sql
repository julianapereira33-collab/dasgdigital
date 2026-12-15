-- Desfaz 20261214180000 (horário volta a 14h–17h; Escola volta a registrar o valor cobrado).
do $$
declare v_def text := pg_get_functiondef('public.cakto_registrar'::regproc);
begin
  execute replace(v_def, 'coalesce(nullif(d->>''baseAmount'','''')::numeric, v_valor),', 'v_valor,');
end $$;
update public.escola_turmas set hora_inicio = '14:00', updated_at = now() where codigo = 'OF-TECIDOS-2027-01';
update public.escola_aulas a set data_hora = '2027-01-09 14:00-03'::timestamptz, duracao_min = 180
  from public.escola_turmas t where t.id = a.turma_id and t.codigo = 'OF-TECIDOS-2027-01';
update public.links_venda set mensagem = replace(mensagem, '13h30 às 17h', '14h às 17h') where titulo like 'Workshop O Universo dos Tecidos%';
update public.respostas_automaticas set resposta = replace(resposta, '13h30 às 17h', '14h às 17h') where titulo like 'Workshop Tecidos%';
update public.conhecimento_julia set conteudo = replace(conteudo, '13h30 às 17h', '14h às 17h') where titulo like 'Workshop O Universo dos Tecidos%';
update public.site_banners set texto = replace(texto, '13h30 às 17h', '14h às 17h') where chave_imagem = 'banner-workshop-tecidos';
