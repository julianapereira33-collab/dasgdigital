-- Já aplicada no banco em 05/12/2026 (migração minha_paleta_compra_e_lead_no_crm).
-- paleta_lead: registra o lead da amostra em infoproduto_clientes (status lead, origem "Amostra grátis").
-- paleta_compra: na compra aprovada da Minha Paleta, chama infoproduto_registrar('minha_paleta', ..., 'comprou', valor, pedido, 'Cakto').
-- A versão completa e atual das funções está no banco (outros fios também editam paleta_compra: "minha estilista").
-- Ler com: select pg_get_functiondef('public.paleta_compra(jsonb)'::regprocedure);
select 1;
