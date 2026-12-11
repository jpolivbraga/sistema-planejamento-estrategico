-- ==============================================================================
-- MIGRATION 002: POLÍTICAS RLS COMPLETAS + CAMPOS ADICIONAIS DO FRONTEND
-- Execute este script no SQL Editor do Supabase antes de usar a persistência.
-- ==============================================================================

-- 1. Campos adicionais para sincronização integral com o Frontend
alter table public.cycles
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists participants text[] default '{}'::text[],
  add column if not exists step1_note text default '';

alter table public.step_learnings
  add column if not exists notes text;

alter table public.step_plr_rules
  add column if not exists items jsonb default '[]'::jsonb;

alter table public.step_actions
  add column if not exists objective text,
  add column if not exists bsc_perspective text,
  add column if not exists bsc_guideline text,
  add column if not exists swot_resolved text;

-- 2. Política de leitura/edição para profiles
drop policy if exists "Usuário lê o próprio perfil" on public.profiles;
create policy "Usuário lê o próprio perfil"
  on public.profiles for select
  using (auth.uid() = id or public.is_consultant_admin());

drop policy if exists "Usuário atualiza o próprio perfil" on public.profiles;
create policy "Usuário atualiza o próprio perfil"
  on public.profiles for update
  using (auth.uid() = id);

-- 3. Políticas RLS para todas as tabelas de etapas (Admin edita tudo; Observador lê ciclos liberados)
do $$
declare
  tbl text;
  tables text[] := array[
    'cycle_steps_status',
    'step_learnings',
    'step_bcg_items',
    'step_organizational_identity',
    'step_sales_goals',
    'step_budget_items',
    'step_plr_rules',
    'step_customer_satisfaction',
    'step_process_mappings',
    'meetings'
  ];
begin
  foreach tbl in array tables loop
    execute format('drop policy if exists "Consultor edita %I" on public.%I;', tbl, tbl);
    execute format('create policy "Consultor edita %I" on public.%I for all using (public.is_consultant_admin());', tbl, tbl);

    execute format('drop policy if exists "Observador le %I" on public.%I;', tbl, tbl);
    execute format('create policy "Observador le %I" on public.%I for select using (public.can_read_cycle(cycle_id));', tbl, tbl);
  end loop;
end $$;
