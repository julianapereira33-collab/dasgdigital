-- Esteiras iniciais (a Ju pode editar em Ajustes > Esteiras). Só insere se a chave ainda não existe.
do $$
declare m uuid; e text[]; i int;
  modelos jsonb := '[
   {"chave":"atelie_sob_medida","nome":"Ateliê: peça sob medida (orçamento até entrega)","dep":"atelie","etapas":[
     ["Atendimento agendado","agenda"],["Anotar o que a cliente quer e anexar fotos","notas"],["Formação de preço (orçamento)","orcamento"],
     ["Enviar mensagem do orçamento","mensagem"],["Aprovado: gerar venda","venda"],["Abrir ordem de serviço","os"],["Comprar materiais","compra"],
     ["Materiais recebidos",null],["Agendar corte","agenda"],["Corte feito",null],["Produção",null],["1ª prova","agenda"],["Ajuste",null],
     ["2ª prova","agenda"],["Ajuste ou finalização",null],["3ª prova ou entrega","agenda"],["4ª prova ou entrega (exceção)","agenda","op"],
     ["Marketing da peça (fotos e vídeo autorizados)",null],["Finalizar venda: tudo recebido","financeiro"],["Pós-evento: pedir feedback e foto","feedback"]]},
   {"chave":"consultoria","nome":"Consultoria de imagem e estilo","dep":"consultoria","etapas":[
     ["Atendimento agendado","agenda"],["Pagamento confirmado","financeiro"],["Questionário enviado","mensagem"],["Questionário respondido",null],
     ["Análise e dossiê",null],["Sessão (online ou presencial)","agenda"],["Entrega do dossiê","mensagem"],["Oferta da próxima etapa","mensagem","op"],["Pedir feedback","feedback"]]},
   {"chave":"aluguel","nome":"Aluguel de peça","dep":"aluguel","etapas":[
     ["Atendimento e prova da peça","agenda"],["Reserva e contrato",null],["Sinal recebido","financeiro"],["Ajustes",null,"op"],
     ["Retirada","agenda"],["Devolução","agenda"],["Conferência e higienização",null],["Saldo/caução acertado","financeiro"],["Pedir feedback e foto","feedback"]]},
   {"chave":"textil","nome":"DAS G Têxtil: tecido a metro","dep":"textil","etapas":[
     ["Pedido do tecido (cor, metragem)","notas"],["Conferir estoque",null],["Enviar valor ou link de pagamento","mensagem"],["Pagamento recebido","financeiro"],
     ["Separar e cortar o tecido",null],["Nota fiscal",null],["Envio ou retirada",null],["Pedir feedback","feedback"]]},
   {"chave":"couture_encomenda","nome":"Couture: vitrine showroom sob encomenda","dep":"couture","etapas":[
     ["Escolha do modelo no showroom","agenda"],["Medidas",null],["Orçamento","orcamento"],["Enviar orçamento","mensagem"],["Sinal: gerar venda","venda"],
     ["Abrir ordem de serviço","os"],["Comprar materiais","compra"],["Produção",null],["1ª prova","agenda"],["Ajuste",null],["Prova final ou entrega","agenda"],
     ["Marketing da peça",null],["Finalizar venda: tudo recebido","financeiro"],["Pós-evento: pedir feedback e foto","feedback"]]},
   {"chave":"pret_a_porter","nome":"Prêt-à-porter: pronta entrega","dep":"pret_a_porter","etapas":[
     ["Venda (loja, site ou marketplace)","venda"],["Pagamento recebido","financeiro"],["Nota fiscal",null],["Separar e embalar",null],
     ["Entrega ou envio",null],["Pedir feedback","feedback"]]},
   {"chave":"escola","nome":"Escola DAS G: matrícula","dep":"escola","etapas":[
     ["Interesse registrado",null],["Quiz de nivelamento","mensagem"],["Indicar turma",null],["Matrícula e pagamento","financeiro"],
     ["Boas-vindas e material","mensagem"],["Acompanhamento do módulo",null],["Rematrícula do próximo módulo","mensagem"]]},
   {"chave":"digital","nome":"Infoproduto (quiz até entrega)","dep":"digital","etapas":[
     ["Lead captado",null],["Quiz respondido",null],["Oferta enviada","mensagem"],["Compra confirmada","financeiro"],
     ["Acesso entregue","mensagem"],["Oferta seguinte (order bump/upsell)","mensagem","op"],["Pedir feedback","feedback"]]}
  ]';
  r jsonb; et jsonb;
begin
  for r in select * from jsonb_array_elements(modelos) loop
    if exists (select 1 from public.esteira_modelos where chave = r->>'chave') then continue; end if;
    insert into public.esteira_modelos (chave, nome, departamento, ordem)
      values (r->>'chave', r->>'nome', r->>'dep', (select coalesce(max(ordem),0)+1 from public.esteira_modelos)) returning id into m;
    i := 0;
    for et in select * from jsonb_array_elements(r->'etapas') loop
      i := i + 1;
      insert into public.esteira_modelo_etapas (modelo_id, ordem, nome, acao, opcional)
        values (m, i, et->>0, nullif(et->>1,''), coalesce(et->>2,'') = 'op');
    end loop;
  end loop;

  insert into public.integracoes_config (chave, nome, status, observacoes) values
   ('cakto','Cakto (infoprodutos e Escola)','ativo','Webhook Cakto → n8n → CRM já funciona (pagamentos_cakto).'),
   ('asaas','Asaas (serviços, loja, links)','pendente','Função asaas_registrar pronta. Falta abrir a conta e ligar o webhook no n8n.'),
   ('rede','Rede (maquininha da loja)','pendente','Recebimentos de balcão: lançar no Contas a receber com forma "cartão Rede" ou importar extrato.'),
   ('bling','Bling (nota fiscal e marketplaces)','pendente','Recomendado para emitir NF-e/NFS-e e integrar marketplaces. Ligação por API v3 (OAuth) via n8n.'),
   ('nfe','Emissão de nota fiscal','pendente','Pelo Bling (NF-e produtos e NFS-e serviços). Precisa do certificado digital A1 e regime tributário.'),
   ('mercadolivre','Mercado Livre','pendente','Via Bling: anúncios, pedidos e perguntas.'),
   ('shopee','Shopee','pendente','Via Bling: anúncios e pedidos.'),
   ('meta','Instagram e Facebook (catálogo e mensagens)','configurando','Mensagens já chegam na Central; catálogo depende dos produtos com foto.')
  on conflict (chave) do nothing;
end $$;
