-- Central de atendimento pronta para o workshop O Universo dos Tecidos (09/01/2027):
-- links de venda (grupo Escola), respostas prontas e o que a Júlia precisa saber.
-- Idempotente: não duplica se rodar de novo.

-- 1) Links de venda (Central → Links)
insert into public.links_venda(grupo, titulo, url, mensagem, ordem)
select v.grupo, v.titulo, v.url, v.mensagem, v.ordem from (values
  ('Escola', 'Workshop O Universo dos Tecidos — inscrição (R$ 250)', 'https://pay.cakto.com.br/3eothq4_1456486',
   'Garanta a sua vaga no Workshop O Universo dos Tecidos: sábado, 09/01, das 14h às 17h, na Maison DAS G. Apenas 10 vagas.', 1),
  ('Escola', 'Workshop O Universo dos Tecidos — link do Clube da Costureira (só no grupo)', 'https://dasgdigital-crm.vercel.app/?clube=workshop-tecidos',
   'Link exclusivo do Clube: abre o pagamento com o valor do lote do Clube que estiver valendo. Não divulgar fora do grupo.', 2)
) as v(grupo, titulo, url, mensagem, ordem)
where not exists (select 1 from public.links_venda l where l.titulo = v.titulo);

-- 2) Respostas prontas (Central → Respostas automáticas)
insert into public.respostas_automaticas(titulo, palavras_chave, resposta, canais, ordem)
select v.titulo, v.palavras, v.resposta, '{whatsapp,instagram}', v.ordem from (values
  ('Workshop Tecidos — o que é', '{workshop,tecidos,"universo dos tecidos",workshop de tecidos}'::text[],
   E'O Workshop O Universo dos Tecidos é um encontro presencial da DAS G Escola, no sábado, 09/01/2027, das 14h às 17h, na Maison DAS G, em Botucatu.\n\nVocê vai aprender a:\n• conhecer os principais tipos de tecidos e suas características;\n• entender caimento, gramatura e texturas;\n• escolher o tecido ideal para cada modelo;\n• evitar erros que comprometem o resultado da sua peça.\n\nSão apenas 10 vagas. O investimento é de R$ 250,00, no Pix ou no cartão.', 101),
  ('Workshop Tecidos — link de inscrição', '{inscrição,inscricao,vaga,pagar,link,quero participar}'::text[],
   E'Que bom que você quer participar! Garanta a sua vaga por aqui: https://pay.cakto.com.br/3eothq4_1456486\n\nO pagamento é por Pix ou cartão. Assim que ele for aprovado, você recebe a confirmação com todos os detalhes.', 102),
  ('Workshop Tecidos — Clube da Costureira', '{clube,clube da costureira,membro,desconto}'::text[],
   E'Membros do Clube da Costureira têm valor especial no workshop. O link exclusivo está fixado no grupo do Clube no WhatsApp. Se você é do Clube e não encontrou, me avise que eu te ajudo.', 103),
  ('Workshop Tecidos — inscrição confirmada', '{confirmado,paguei,comprovante}'::text[],
   E'Sua inscrição no Workshop O Universo dos Tecidos está confirmada! 🎉\n\nSábado, 09/01/2027, das 14h às 17h, na Maison DAS G, em Botucatu. Não é preciso levar material.\n\nVamos te mandar um lembrete na véspera. Qualquer dúvida, é só chamar por aqui.', 104),
  ('Workshop Tecidos — vagas esgotadas', '{esgotado,lista de espera,próxima turma}'::text[],
   E'As 10 vagas do Workshop O Universo dos Tecidos já foram preenchidas. Posso colocar o seu nome na lista de espera? Se abrir uma vaga ou uma nova turma, você é avisada primeiro.', 105)
) as v(titulo, palavras, resposta, ordem)
where not exists (select 1 from public.respostas_automaticas r where r.titulo = v.titulo);

-- 3) Base da Júlia
insert into public.conhecimento_julia(categoria, titulo, conteudo, ordem)
select 'escola', 'Workshop O Universo dos Tecidos (09/01/2027)',
  E'Workshop presencial da DAS G Escola. Sábado, 09/01/2027, das 14h às 17h, na Maison DAS G, em Botucatu. Apenas 10 vagas. Não precisa levar material.\n'
  'Conteúdo: principais tipos de tecidos e suas características; caimento, gramatura e texturas; tecido ideal para cada modelo; erros que comprometem a peça.\n'
  'Preço público: R$ 250,00 (Pix ou cartão). Link de inscrição: https://pay.cakto.com.br/3eothq4_1456486\n'
  'Clube da Costureira: valor especial só pelo link fixado no grupo do Clube. Nunca diga o valor do Clube nem envie esse link para quem não é do grupo; se a pessoa disser que é do Clube e não achar o link, passe para a equipe.\n'
  'Depois do pagamento aprovado, a matrícula entra sozinha na turma e a pessoa recebe a confirmação. Se as vagas acabarem, ofereça a lista de espera.', 50
where not exists (select 1 from public.conhecimento_julia where titulo = 'Workshop O Universo dos Tecidos (09/01/2027)');
