-- 10/12/2026: cadastro de cliente unificado + "Dados para nota" no pedido de venda (padrão NF-e / Bling).
-- Só acrescenta colunas; não altera nem apaga dados.

-- 1) Cliente: campos que faltavam para a nota fiscal
alter table public.clientes
  add column if not exists nome_fantasia text,
  add column if not exists inscricao_municipal text,
  add column if not exists email_nf text,          -- e-mail que recebe o XML/DANFE (se vazio, usa o e-mail normal)
  add column if not exists telefone_fixo text,
  add column if not exists pais text default 'Brasil';

-- 2) Pedido de venda: tudo que a nota precisa (frete, transporte, pagamento, informações adicionais)
alter table public.pedidos_venda
  add column if not exists natureza_operacao text,          -- Venda de mercadoria, Locação, Prestação de serviço...
  add column if not exists consumidor_final boolean default true,
  add column if not exists presenca_comprador text,         -- 1 presencial, 2 internet, 3 teleatendimento, 4 entrega em domicílio, 9 outros
  add column if not exists intermediador text,              -- marketplace / plataforma (nome e CNPJ), se houver
  add column if not exists vendedor text,
  add column if not exists data_saida date,
  add column if not exists frete_modalidade text,           -- 0 emitente (CIF), 1 destinatário (FOB), 2 terceiros, 3 próprio remetente, 4 próprio destinatário, 9 sem frete
  add column if not exists valor_frete numeric not null default 0,
  add column if not exists valor_seguro numeric not null default 0,
  add column if not exists outras_despesas numeric not null default 0,
  add column if not exists transportadora_nome text,
  add column if not exists transportadora_doc text,
  add column if not exists transportadora_ie text,
  add column if not exists transportadora_endereco text,
  add column if not exists servico_envio text,              -- PAC, SEDEX, motoboy, retirada...
  add column if not exists codigo_rastreio text,
  add column if not exists placa_veiculo text,
  add column if not exists volumes_qtd integer,
  add column if not exists volumes_especie text,
  add column if not exists volumes_marca text,
  add column if not exists volumes_numeracao text,
  add column if not exists peso_bruto numeric,
  add column if not exists peso_liquido numeric,
  add column if not exists entrega_outro_endereco boolean not null default false,
  add column if not exists entrega_endereco jsonb,          -- { nome, cep, logradouro, numero, complemento, bairro, cidade, uf, codigo_ibge }
  add column if not exists condicao_pagamento text,         -- à vista, 30 dias, 2x...
  add column if not exists parcelas_qtd integer,
  add column if not exists primeiro_vencimento date,
  add column if not exists info_complementar text,          -- informações adicionais para a cliente (aparecem na nota)
  add column if not exists info_fisco text;                 -- informações de interesse do fisco

comment on column public.pedidos_venda.frete_modalidade is 'NF-e modFrete: 0 CIF emitente, 1 FOB destinatário, 2 terceiros, 3 próprio remetente, 4 próprio destinatário, 9 sem frete';
comment on column public.pedidos_venda.presenca_comprador is 'NF-e indPres: 1 presencial, 2 internet, 3 teleatendimento, 4 entrega em domicílio, 9 outros';
