-- Histórico de análises. Guarda só o resumo (indicadores e contagens);
-- os arquivos e a lista de máquinas ficam apenas no navegador do usuário.

create table if not exists public.analises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cliente text not null,
  data_referencia date not null,
  criado_em timestamptz not null default now(),
  fontes jsonb not null,      -- arquivo, linhas e linhas ignoradas de cada fonte
  parametros jsonb not null,  -- limites usados (dias de scan antigo, Tanium ativo)
  resumo jsonb not null,      -- cobertura, totais e contagem por categoria
  observacoes text
);

create index if not exists analises_user_criado_idx on public.analises (user_id, criado_em desc);

alter table public.analises enable row level security;

-- Só os e-mails desta função têm acesso. Para liberar outra pessoa, inclua o e-mail na lista.
create or replace function public.usuario_permitido()
returns boolean
language sql
stable
as $$
  select coalesce(lower(auth.jwt() ->> 'email'), '') in ('dibsmg@gmail.com');
$$;

drop policy if exists "ler as proprias analises" on public.analises;
drop policy if exists "criar analises" on public.analises;
drop policy if exists "excluir as proprias analises" on public.analises;

create policy "ler as proprias analises" on public.analises
  for select to authenticated using (user_id = auth.uid() and public.usuario_permitido());

create policy "criar analises" on public.analises
  for insert to authenticated with check (user_id = auth.uid() and public.usuario_permitido());

create policy "excluir as proprias analises" on public.analises
  for delete to authenticated using (user_id = auth.uid() and public.usuario_permitido());
