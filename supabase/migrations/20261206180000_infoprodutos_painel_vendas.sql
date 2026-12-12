-- Painel de infoprodutos: uma linha por pedido da Cakto (Raio X, Minha Paleta, Atlas, Fique Magra, My Stylist),
-- com a origem da venda tirada do próprio webhook (utm, b2b, afiliada) e o vínculo com serviço:
-- Raio X incluso na Minha Estilista (produto Cakto "My Personal Stylist") aparece como raio_x, valor 0 no infoproduto,
-- incluso_em = 'minha_estilista' e valor_pedido = valor do serviço. Só leitura; não grava nada.
-- security_invoker: respeita as políticas de pagamentos_cakto (só usuária logada do CRM).
create or replace view public.infoprodutos_vendas
with (security_invoker = true) as
with base as (
  select pc.*, coalesce(pc.bruto->'data', pc.bruto) d, lower(coalesce(pc.produto,'')) prod,
         lower(coalesce(pc.produto,'')) ~ 'my\s*personal\s*stylist|minha\s*estilista' as eh_estilista
  from public.pagamentos_cakto pc
)
select
  b.id,
  b.cakto_id,
  case
    when b.prod ~ 'raio\s*x' or b.eh_estilista then 'raio_x'
    when b.prod ~ 'paleta' then 'minha_paleta'
    when b.prod ~ 'atlas|guia\s*t[eê]xtil' then 'atlas_tecidos'
    when b.prod ~ 'fique\s*magra' then 'fique_magra_fotos'
    when b.prod ~ 'my\s*stylist' then 'my_stylist'
  end as produto_slug,
  b.produto as produto_cakto,
  case
    when lower(b.status) in ('refunded','chargeback') or b.evento ~* 'refund|chargeback' then 'reembolso'
    when lower(b.status) in ('paid','approved','authorized') or b.evento ~* 'approved|paid' then 'pago'
    when lower(b.status) in ('waiting_payment','pending') or b.evento ~* 'pix_gerado|boleto|waiting' then 'aguardando'
    when lower(b.status) in ('refused','canceled','cancelled') or b.evento ~* 'refused|abandon' then 'recusado'
    else coalesce(nullif(lower(b.status),''), b.evento)
  end as situacao,
  case when b.eh_estilista then 0::numeric else b.valor end as valor,
  b.metodo,
  b.cliente_id,
  b.nome,
  nullif(coalesce(b.d->>'utm_source', b.d->'utm'->>'source', b.d->'tracking'->>'utm_source', b.d->>'src'), '') as utm_source,
  nullif(coalesce(b.d->>'utm_medium', b.d->'utm'->>'medium', b.d->'tracking'->>'utm_medium'), '') as utm_medium,
  nullif(coalesce(b.d->>'utm_campaign', b.d->'utm'->>'campaign', b.d->'tracking'->>'utm_campaign'), '') as utm_campaign,
  nullif(coalesce(case when jsonb_typeof(b.d->'affiliate') = 'object' then b.d->'affiliate'->>'email' else b.d->>'affiliate' end, ''), '') as afiliado,
  substring(coalesce(b.d->>'utm_source', b.d->'tracking'->>'utm_source', b.d->>'src', b.d->>'sck', '') from 'b2b-([a-z0-9-]{3,40})') as parceira_b2b,
  b.created_at,
  case when b.eh_estilista then 'minha_estilista' end as incluso_em,
  b.valor as valor_pedido
from base b
where b.prod ~ 'raio\s*x|paleta|atlas|guia\s*t[eê]xtil|fique\s*magra|my\s*stylist' or b.eh_estilista;

comment on view public.infoprodutos_vendas is 'Pedidos Cakto dos infoprodutos com situação, origem (utm, b2b, afiliada) e vínculo com serviço (Raio X incluso na Minha Estilista). Lido pela aba Vendas e origem do CRM.';
grant select on public.infoprodutos_vendas to authenticated;
revoke all on public.infoprodutos_vendas from anon;
