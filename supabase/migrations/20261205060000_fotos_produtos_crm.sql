-- O bucket dasg-fotos só aceitava upload "anon" (fluxo n8n). A usuária logada no CRM pode subir
-- a foto original do produto em produtos/originais/ para a Vitrine IA processar.
-- Desfazer: drop policy "dasg-fotos crm produtos insert" on storage.objects;
create policy "dasg-fotos crm produtos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'dasg-fotos' and name like 'produtos/originais/%');
