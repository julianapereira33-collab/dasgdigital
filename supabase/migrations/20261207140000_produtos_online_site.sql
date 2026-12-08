-- 07/12/2026: botão "Online no site" no cadastro de peças (pedido da MPH).
-- A vitrine do site passa a mostrar só peças com online_site = true (+ Ativo, preço e foto selecionada/aprovada).
alter table public.produtos add column if not exists online_site boolean not null default false;
comment on column public.produtos.online_site is 'Mostrar esta peça na vitrine do site dasgcouture.com.br (botão Online no cadastro)';
update public.produtos set online_site = true where codigo in ('VES-84512','PROD-15673');

CREATE OR REPLACE FUNCTION public.loja_vitrine()
 RETURNS TABLE(codigo text, nome text, tipo text, categoria text, tecido text, composicao text, cor text, cor_hex text, tamanhos text, descricao_curta text, descricao text, cuidados text, preco numeric, unidade text, estoque numeric, sob_encomenda boolean, fotos text[], variantes jsonb)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  select p.codigo, p.nome,
         case when p.categoria_produto ilike 'Tecidos%' or p.modalidade = 'venda_metro' then 'tecido' else 'peca' end,
         p.categoria_produto, p.tecido, p.composicao, p.cor, coalesce(p.cor_hex, p.cor_lida_hex),
         p.tamanhos, p.descricao_curta, p.descricao_completa, p.cuidados, p.preco_venda, p.unidade,
         greatest(coalesce(p.estoque,0),0),
         not (coalesce(p.categoria_produto ilike 'Tecidos%', false) or p.modalidade = 'venda_metro'),
         array(select f.storage_path from produto_fotos f where f.produto_id = p.id
                 and (f.selecionada or f.aprovada) order by f.selecionada desc, f.ordem nulls last),
         (select jsonb_agg(jsonb_build_object('sku',v.sku,'tamanho',v.tamanho,'cor',v.cor,
                   'preco',coalesce(v.preco_venda,p.preco_venda),'estoque',greatest(coalesce(v.quantidade_estoque,0),0),
                   'sob_demanda',coalesce(v.sob_demanda,false)) order by v.tamanho)
            from produto_variantes v where v.produto_id = p.id)
    from produtos p
   where p.situacao = 'Ativo' and p.online_site
     and coalesce(p.preco_venda,0) > 0 and coalesce(p.modalidade,'venda') in ('venda','venda_metro')
     and exists (select 1 from produto_fotos f where f.produto_id = p.id and (f.selecionada or f.aprovada))
   order by p.nome;
$function$;
-- Rollback: recriar loja_vitrine com "p.status_geral = 'aprovado'" no lugar de "p.online_site" (coluna pode ficar).
