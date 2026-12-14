-- Desfaz 20261214200000_campanhas_ads.sql (apaga os dados de campanhas gravados pelo n8n).
drop function if exists public.campanhas_ads_registrar(jsonb);
drop table if exists public.campanhas_ads_dia;
drop table if exists public.campanhas_ads;
