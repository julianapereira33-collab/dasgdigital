-- Já aplicada no banco em 05/12/2026 (migrações raiox_descartar_imagens e raiox_descartar_vencidas_marca_todas).
-- Decisão da direção: fotos, quadros de vídeo e prints do Raio X servem só para a avaliação e não ficam guardados.
-- raiox_descartar_imagens(p_id): tira os caminhos das respostas (infoproduto_clientes e briefings) e devolve a lista;
--   o n8n apaga os arquivos do bucket quiz-anexos logo depois de salvar o dossiê.
-- raiox_descartar_vencidas(): rede de segurança para Raio X respondido há mais de 24 h.
-- Ler a versão atual com pg_get_functiondef.
select 1;
