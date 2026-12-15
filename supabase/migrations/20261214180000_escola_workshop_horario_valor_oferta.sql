-- Workshop O Universo dos Tecidos: novo horário (13h30 às 17h) e valor da oferta nos pagamentos da Escola.

-- 1) Pagamentos da Escola passam a registrar o valor da oferta (baseAmount), sem a taxa de serviço
--    da Cakto (R$ 0,99) e sem juros de parcelamento. Assim escola_lote_clube conta certo as vendas do lote
--    (ele compara o valor pago com o valor do lote). Os demais produtos continuam como estavam.
do $$
declare v_def text; v_old text := 'escola_registrar_pagamento(v_cid, v_id, v_prod, v_valor,';
begin
  v_def := pg_get_functiondef('public.cakto_registrar'::regproc);
  if position('coalesce(nullif(d->>''baseAmount''' in v_def) > 0 then return; end if; -- já aplicado
  if (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 then
    raise exception 'cakto_registrar: chamada de escola_registrar_pagamento não encontrada exatamente 1 vez';
  end if;
  execute replace(v_def, v_old,
    'escola_registrar_pagamento(v_cid, v_id, v_prod, coalesce(nullif(d->>''baseAmount'','''')::numeric, v_valor),');
end $$;

-- 2) Novo horário: 13h30 às 17h (3h30).
update public.escola_turmas set hora_inicio = '13:30', hora_fim = '17:00', updated_at = now()
 where codigo = 'OF-TECIDOS-2027-01';
update public.escola_aulas a set data_hora = '2027-01-09 13:30-03'::timestamptz, duracao_min = 210
  from public.escola_turmas t where t.id = a.turma_id and t.codigo = 'OF-TECIDOS-2027-01';

update public.links_venda set mensagem = replace(mensagem, '14h às 17h', '13h30 às 17h')
 where mensagem like '%14h às 17h%' and titulo like 'Workshop O Universo dos Tecidos%';
update public.respostas_automaticas set resposta = replace(resposta, '14h às 17h', '13h30 às 17h')
 where resposta like '%14h às 17h%' and titulo like 'Workshop Tecidos%';
update public.conhecimento_julia set conteudo = replace(conteudo, '14h às 17h', '13h30 às 17h')
 where conteudo like '%14h às 17h%' and titulo like 'Workshop O Universo dos Tecidos%';
update public.site_banners set texto = replace(texto, '14h às 17h', '13h30 às 17h')
 where texto like '%14h às 17h%' and chave_imagem = 'banner-workshop-tecidos';
