-- Raio X com leitura de fotos por IA: a Ju revisa cada dossiê antes de ir para a cliente.
-- Já aplicada no banco em 05/12/2026. Para voltar ao envio automático: troque true por false.
CREATE OR REPLACE FUNCTION public._raiox_revisao() RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $function$ select true $function$;
