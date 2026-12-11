import { createClient } from '@/lib/supabase/client'
import { CycleStatus, GeneralDataState, StepStatus } from '@/types/database'
import { CompanyCardData } from '@/components/dashboard/HomeOverview'
import { LearningItem } from '@/components/steps/Step1Learnings'
import { BCGItem } from '@/components/steps/Step2BCG'
import { IdentityData } from '@/components/steps/Step3Identity'
import { SwotItem } from '@/components/steps/Step4SWOT'
import { BSCObjective } from '@/components/steps/Step5BSC'
import { PLRItem } from '@/components/steps/Step8PLR'
import { ProcessItem } from '@/components/steps/Step10ProcessCore'
import { ActionItem } from '@/components/steps/Step11ActionPlan'

export interface PortfolioSnapshot {
  companies: CompanyCardData[]
  cycleIdByCompany: Record<string, string>
  stepsStatusByCompany: Record<string, Record<number, StepStatus>>
  generalDataByCompany: Record<string, GeneralDataState>
}

export interface CycleFullData {
  step1Note: string
  learnings: LearningItem[]
  bcg: BCGItem[]
  identity: IdentityData
  swot: SwotItem[]
  bsc: BSCObjective[]
  salesGoals: number[]
  plr: PLRItem[]
  processes: ProcessItem[]
  actions: ActionItem[]
}

function emptyStepsStatus(): Record<number, StepStatus> {
  return {
    1: 'not_started',
    2: 'not_started',
    3: 'not_started',
    4: 'not_started',
    5: 'not_started',
    6: 'not_started',
    7: 'not_started',
    8: 'not_started',
    9: 'not_started',
    10: 'not_started',
    11: 'not_started',
  }
}

export async function fetchPortfolioCompanies(): Promise<PortfolioSnapshot> {
  const supabase = createClient()

  const { data: companiesRows, error: compError } = await supabase
    .from('companies')
    .select('id, name, cnpj, segment, archived_at, updated_at, created_at')
    .order('created_at', { ascending: false })

  if (compError) {
    throw new Error(compError.message)
  }

  const { data: cyclesRows } = await supabase
    .from('cycles')
    .select('id, company_id, title, year, status, start_date, end_date, participants, updated_at')
    .order('year', { ascending: false })

  const cycleIds = (cyclesRows || []).map((c) => c.id)

  const [{ data: stepsRows }, { data: actionsRows }] = cycleIds.length
    ? await Promise.all([
        supabase
          .from('cycle_steps_status')
          .select('cycle_id, step_number, status')
          .in('cycle_id', cycleIds),
        supabase
          .from('step_actions')
          .select('id, cycle_id')
          .in('cycle_id', cycleIds),
      ])
    : [{ data: [] }, { data: [] }]

  const companies: CompanyCardData[] = []
  const cycleIdByCompany: Record<string, string> = {}
  const stepsStatusByCompany: Record<string, Record<number, StepStatus>> = {}
  const generalDataByCompany: Record<string, GeneralDataState> = {}

  for (const comp of companiesRows || []) {
    const cycle = (cyclesRows || []).find((cy) => cy.company_id === comp.id)
    const stepsMap = emptyStepsStatus()

    if (cycle) {
      cycleIdByCompany[comp.id] = cycle.id
      for (const st of stepsRows || []) {
        if (st.cycle_id === cycle.id) {
          stepsMap[st.step_number] = st.status as StepStatus
        }
      }
    }

    const completedStepsCount = Object.values(stepsMap).filter(
      (s) => s === 'completed' || s === 'not_applicable'
    ).length

    const totalActionsCount = cycle
      ? (actionsRows || []).filter((a) => a.cycle_id === cycle.id).length
      : 0

    const year = cycle?.year || new Date().getFullYear()

    companies.push({
      id: comp.id,
      name: comp.name,
      segment: comp.segment || 'Geral',
      cycleTitle: cycle?.title || `Planejamento Estratégico ${year}`,
      year,
      status: (cycle?.status as CycleStatus) || 'draft',
      completedStepsCount,
      totalActionsCount,
      kpiHealth: 'good',
      lastUpdated: new Date(cycle?.updated_at || comp.updated_at || comp.created_at).toLocaleDateString('pt-BR'),
      isArchived: Boolean(comp.archived_at),
    })

    stepsStatusByCompany[comp.id] = stepsMap
    generalDataByCompany[comp.id] = {
      startDate: cycle?.start_date || '',
      endDate: cycle?.end_date || '',
      companyName: comp.name,
      segment: comp.segment || '',
      year,
      cnpj: comp.cnpj || '',
      participants: Array.isArray(cycle?.participants) ? cycle.participants : [],
    }
  }

  return {
    companies,
    cycleIdByCompany,
    stepsStatusByCompany,
    generalDataByCompany,
  }
}

export async function createCompanyAndCycle(input: {
  name: string
  cnpj: string
  segment: string
  year: number
  userId?: string
}): Promise<{ companyId: string; cycleId: string }> {
  const supabase = createClient()

  const { data: comp, error: compErr } = await supabase
    .from('companies')
    .insert({
      name: input.name,
      cnpj: input.cnpj || null,
      segment: input.segment || null,
      created_by: input.userId || null,
    })
    .select('id')
    .single()

  if (compErr || !comp) {
    throw new Error(compErr?.message || 'Erro ao criar empresa.')
  }

  const { data: cycle, error: cyErr } = await supabase
    .from('cycles')
    .insert({
      company_id: comp.id,
      title: `Planejamento Estratégico ${input.year}`,
      year: input.year,
      status: 'draft',
      participants: [],
    })
    .select('id')
    .single()

  if (cyErr || !cycle) {
    throw new Error(cyErr?.message || 'Erro ao criar ciclo.')
  }

  const stepRows = Array.from({ length: 11 }, (_, idx) => ({
    cycle_id: cycle.id,
    step_number: idx + 1,
    status: 'not_started' as StepStatus,
  }))

  await supabase.from('cycle_steps_status').insert(stepRows)

  return { companyId: comp.id, cycleId: cycle.id }
}

export async function toggleCompanyArchive(companyId: string, shouldArchive: boolean) {
  const supabase = createClient()
  const { error } = await supabase
    .from('companies')
    .update({ archived_at: shouldArchive ? new Date().toISOString() : null })
    .eq('id', companyId)

  if (error) throw new Error(error.message)
}

export async function updateCycleStatus(cycleId: string, status: CycleStatus) {
  const supabase = createClient()
  const { error } = await supabase
    .from('cycles')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', cycleId)

  if (error) throw new Error(error.message)
}

export async function updateCycleStepStatus(
  cycleId: string,
  stepNumber: number,
  status: StepStatus
) {
  const supabase = createClient()
  const { error } = await supabase.from('cycle_steps_status').upsert(
    {
      cycle_id: cycleId,
      step_number: stepNumber,
      status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'cycle_id,step_number' }
  )

  if (error) throw new Error(error.message)
}

export async function updateGeneralData(
  companyId: string,
  cycleId: string,
  data: GeneralDataState
) {
  const supabase = createClient()

  const [{ error: compErr }, { error: cyErr }] = await Promise.all([
    supabase
      .from('companies')
      .update({
        name: data.companyName,
        segment: data.segment || null,
        cnpj: data.cnpj || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', companyId),
    supabase
      .from('cycles')
      .update({
        year: data.year,
        title: `Planejamento Estratégico ${data.year}`,
        start_date: data.startDate || null,
        end_date: data.endDate || null,
        participants: data.participants || [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', cycleId),
  ])

  if (compErr) throw new Error(compErr.message)
  if (cyErr) throw new Error(cyErr.message)
}

export async function fetchCycleFullData(cycleId: string): Promise<CycleFullData> {
  const supabase = createClient()

  const [
    { data: cycleRow },
    { data: learningsRows },
    { data: bcgRows },
    { data: identityRow },
    { data: swotRows },
    { data: bscRows },
    { data: salesRow },
    { data: plrRow },
    { data: processRows },
    { data: actionsRows },
  ] = await Promise.all([
    supabase.from('cycles').select('step1_note').eq('id', cycleId).maybeSingle(),
    supabase.from('step_learnings').select('id, order_index, description, notes').eq('cycle_id', cycleId).order('order_index'),
    supabase.from('step_bcg_items').select('id, name, quadrant').eq('cycle_id', cycleId).order('created_at'),
    supabase.from('step_organizational_identity').select('mission, vision, values').eq('cycle_id', cycleId).maybeSingle(),
    supabase.from('step_swot_items').select('id, category, code, description').eq('cycle_id', cycleId).order('created_at'),
    supabase.from('step_bsc_objectives').select('id, perspective, sub_area, code, title, order_index').eq('cycle_id', cycleId).order('order_index'),
    supabase.from('step_sales_goals').select('monthly_target').eq('cycle_id', cycleId).limit(1).maybeSingle(),
    supabase.from('step_plr_rules').select('items').eq('cycle_id', cycleId).maybeSingle(),
    supabase.from('step_process_mappings').select('id, department, process_name, objective, owner_name, status').eq('cycle_id', cycleId).order('created_at'),
    supabase.from('step_actions').select('id, name, objective, kpi_name, kpi_target, owner_name, start_date, end_date, bsc_perspective, bsc_guideline, swot_resolved').eq('cycle_id', cycleId).order('created_at'),
  ])

  return {
    step1Note: cycleRow?.step1_note || '',
    learnings: (learningsRows || []).map((r) => ({
      id: r.id,
      order: r.order_index,
      description: r.description,
      notes: r.notes || '',
    })),
    bcg: (bcgRows || []).map((r) => ({
      id: r.id,
      name: r.name,
      quadrant: r.quadrant as BCGItem['quadrant'],
    })),
    identity: {
      mission: identityRow?.mission || '',
      vision: identityRow?.vision || '',
      values: Array.isArray(identityRow?.values) ? identityRow.values : [],
    },
    swot: (swotRows || []).map((r) => ({
      id: r.id,
      category: r.category as SwotItem['category'],
      code: r.code,
      description: r.description,
    })),
    bsc: (bscRows || []).map((r) => ({
      id: r.id,
      perspective: (r.perspective === 'market_client'
        ? 'market'
        : r.perspective === 'internal_processes'
        ? 'processes'
        : r.perspective === 'learning_growth'
        ? 'learning'
        : 'financial') as BSCObjective['perspective'],
      subArea: r.sub_area || undefined,
      code: r.code,
      title: r.title,
    })),
    salesGoals:
      Array.isArray(salesRow?.monthly_target) && salesRow.monthly_target.length === 12
        ? salesRow.monthly_target.map(Number)
        : Array(12).fill(0),
    plr: Array.isArray(plrRow?.items) ? (plrRow.items as PLRItem[]) : [],
    processes: (processRows || []).map((r) => ({
      id: r.id,
      area: r.department,
      name: r.process_name,
      action: r.objective || '',
      owner: r.owner_name || '',
      status: (r.status as ProcessItem['status']) || 'Pendente',
    })),
    actions: (actionsRows || []).map((r) => ({
      id: r.id,
      name: r.name,
      objective: r.objective || '',
      kpi: r.kpi_name || '',
      target: r.kpi_target || '',
      owner: r.owner_name,
      startDate: r.start_date || '',
      endDate: r.end_date || '',
      bscPerspective: r.bsc_perspective || 'Fin',
      bscGuideline: r.bsc_guideline || '',
      swotResolved: r.swot_resolved || '',
    })),
  }
}

export async function saveStep1Note(cycleId: string, note: string) {
  const supabase = createClient()
  const { error } = await supabase
    .from('cycles')
    .update({ step1_note: note, updated_at: new Date().toISOString() })
    .eq('id', cycleId)
  if (error) throw new Error(error.message)
}

export async function saveLearnings(cycleId: string, items: LearningItem[]) {
  const supabase = createClient()
  await supabase.from('step_learnings').delete().eq('cycle_id', cycleId)
  if (items.length === 0) return

  const rows = items.map((item, idx) => ({
    cycle_id: cycleId,
    order_index: idx + 1,
    description: item.description,
    notes: item.notes || null,
  }))
  const { error } = await supabase.from('step_learnings').insert(rows)
  if (error) throw new Error(error.message)
}

export async function saveBCGItems(cycleId: string, items: BCGItem[]) {
  const supabase = createClient()
  await supabase.from('step_bcg_items').delete().eq('cycle_id', cycleId)
  if (items.length === 0) return

  const rows = items.map((item) => ({
    cycle_id: cycleId,
    name: item.name,
    quadrant: item.quadrant,
  }))
  const { error } = await supabase.from('step_bcg_items').insert(rows)
  if (error) throw new Error(error.message)
}

export async function saveIdentity(cycleId: string, data: IdentityData) {
  const supabase = createClient()
  const { error } = await supabase.from('step_organizational_identity').upsert(
    {
      cycle_id: cycleId,
      mission: data.mission,
      vision: data.vision,
      values: data.values,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'cycle_id' }
  )
  if (error) throw new Error(error.message)
}

export async function saveSWOTItems(cycleId: string, items: SwotItem[]) {
  const supabase = createClient()
  await supabase.from('step_swot_items').delete().eq('cycle_id', cycleId)
  if (items.length === 0) return

  const rows = items.map((item) => ({
    cycle_id: cycleId,
    category: item.category,
    code: item.code,
    description: item.description,
  }))
  const { error } = await supabase.from('step_swot_items').insert(rows)
  if (error) throw new Error(error.message)
}

export async function saveBSCObjectives(cycleId: string, objectives: BSCObjective[]) {
  const supabase = createClient()
  await supabase.from('step_bsc_objectives').delete().eq('cycle_id', cycleId)
  if (objectives.length === 0) return

  const perspectiveDbMap: Record<BSCObjective['perspective'], string> = {
    financial: 'financial',
    market: 'market_client',
    processes: 'internal_processes',
    learning: 'learning_growth',
  }

  const rows = objectives.map((obj, idx) => ({
    cycle_id: cycleId,
    perspective: perspectiveDbMap[obj.perspective],
    sub_area: obj.subArea || null,
    code: obj.code,
    title: obj.title,
    order_index: idx,
  }))
  const { error } = await supabase.from('step_bsc_objectives').insert(rows)
  if (error) throw new Error(error.message)
}

export async function saveSalesGoals(cycleId: string, monthlyValues: number[]) {
  const supabase = createClient()
  await supabase.from('step_sales_goals').delete().eq('cycle_id', cycleId)

  const { error } = await supabase.from('step_sales_goals').insert({
    cycle_id: cycleId,
    service_or_product: 'Meta Consolidada',
    monthly_target: monthlyValues,
  })
  if (error) throw new Error(error.message)
}

export async function savePLRItems(cycleId: string, items: PLRItem[]) {
  const supabase = createClient()
  const { error } = await supabase.from('step_plr_rules').upsert(
    {
      cycle_id: cycleId,
      items,
    },
    { onConflict: 'cycle_id' }
  )
  if (error) throw new Error(error.message)
}

export async function saveProcessMappings(cycleId: string, processes: ProcessItem[]) {
  const supabase = createClient()
  await supabase.from('step_process_mappings').delete().eq('cycle_id', cycleId)
  if (processes.length === 0) return

  const rows = processes.map((p) => ({
    cycle_id: cycleId,
    department: p.area,
    process_name: p.name,
    objective: p.action,
    owner_name: p.owner,
    status: p.status,
  }))
  const { error } = await supabase.from('step_process_mappings').insert(rows)
  if (error) throw new Error(error.message)
}

export async function saveActions(cycleId: string, actions: ActionItem[]) {
  const supabase = createClient()
  await supabase.from('step_actions').delete().eq('cycle_id', cycleId)
  if (actions.length === 0) return

  const rows = actions.map((a) => ({
    cycle_id: cycleId,
    name: a.name,
    objective: a.objective || null,
    kpi_name: a.kpi || null,
    kpi_target: a.target || null,
    owner_name: a.owner || 'A Definir',
    start_date: a.startDate || null,
    end_date: a.endDate || null,
    bsc_perspective: a.bscPerspective || null,
    bsc_guideline: a.bscGuideline || null,
    swot_resolved: a.swotResolved || null,
  }))
  const { error } = await supabase.from('step_actions').insert(rows)
  if (error) throw new Error(error.message)
}

// ==============================================================================
// GESTÃO DE OBSERVADORES (company_members)
// ==============================================================================

export interface CompanyMember {
  id: string
  company_id: string
  invited_email: string
  role: 'admin' | 'observer'
  invite_accepted_at?: string | null
  created_at: string
}

export async function fetchCompanyMembers(companyId: string): Promise<CompanyMember[]> {
  const supabase = createClient()
  const { data, error } = await supabase
    .from('company_members')
    .select('id, company_id, invited_email, role, invite_accepted_at, created_at')
    .eq('company_id', companyId)
    .order('created_at', { ascending: false })

  if (error) throw new Error(error.message)
  return (data || []) as CompanyMember[]
}

export async function inviteCompanyObserver(
  companyId: string,
  email: string
): Promise<CompanyMember> {
  const supabase = createClient()
  const normalizedEmail = email.trim().toLowerCase()

  const { data, error } = await supabase
    .from('company_members')
    .insert({
      company_id: companyId,
      invited_email: normalizedEmail,
      role: 'observer',
    })
    .select('id, company_id, invited_email, role, invite_accepted_at, created_at')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('Este e-mail já está vinculado a esta empresa.')
    }
    throw new Error(error.message)
  }

  return data as CompanyMember
}

export async function removeCompanyMember(memberId: string): Promise<void> {
  const supabase = createClient()
  const { error } = await supabase.from('company_members').delete().eq('id', memberId)
  if (error) throw new Error(error.message)
}
