-- Júlia não conseguia agendar o Meu Orçamento (sem custo):
-- julia_agendar grava pagamento_status = null quando o tipo não cobra, e a coluna é NOT NULL
-- ("null value in column pagamento_status ... violates not-null constraint", 15/12/2026).
-- Correção sem redefinir julia_agendar (a versão em produção difere do repositório):
-- novo status 'isento' + gatilho que preenche 'isento' quando vier nulo.

alter table public.ordens_servico drop constraint if exists ordens_servico_pagamento_status_check;
alter table public.ordens_servico add constraint ordens_servico_pagamento_status_check
  check (pagamento_status = any (array['pendente','link_enviado','pago','isento']));

create or replace function public._os_pagamento_status_padrao()
returns trigger language plpgsql as $$
begin
  if new.pagamento_status is null then
    new.pagamento_status := 'isento';
  end if;
  return new;
end $$;

drop trigger if exists os_pagamento_status_padrao on public.ordens_servico;
create trigger os_pagamento_status_padrao
  before insert or update of pagamento_status on public.ordens_servico
  for each row execute function public._os_pagamento_status_padrao();
