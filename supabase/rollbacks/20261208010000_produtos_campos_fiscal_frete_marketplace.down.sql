alter table public.produtos drop column if exists emb_altura_cm, drop column if exists emb_largura_cm, drop column if exists emb_comprimento_cm,
  drop column if exists volumes, drop column if exists gtin_tributavel, drop column if exists tipo_item_sped, drop column if exists cst_csosn,
  drop column if exists genero, drop column if exists condicao, drop column if exists garantia, drop column if exists atributos,
  drop column if exists slug, drop column if exists titulo_seo, drop column if exists estoque_minimo, drop column if exists estoque_maximo,
  drop column if exists localizacao_estoque, drop column if exists codigo_fornecedor, drop column if exists caucao, drop column if exists prazo_devolucao_dias;
alter table public.produto_variantes drop column if exists gtin, drop column if exists preco_custo, drop column if exists peso_bruto,
  drop column if exists emb_altura_cm, drop column if exists emb_largura_cm, drop column if exists emb_comprimento_cm;
