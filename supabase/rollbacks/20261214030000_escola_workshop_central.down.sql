-- Desfaz 20261214030000_escola_workshop_central.sql
delete from public.links_venda where titulo like 'Workshop O Universo dos Tecidos — %';
delete from public.respostas_automaticas where titulo like 'Workshop Tecidos — %';
delete from public.conhecimento_julia where titulo = 'Workshop O Universo dos Tecidos (09/01/2027)';
