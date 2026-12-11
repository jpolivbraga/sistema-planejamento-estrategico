import { createClient } from '@/lib/supabase/client'
import { UserRole } from '@/types/database'

export interface AuthenticatedUserContext {
  id: string
  email: string
  fullName: string
  role: UserRole
  isSuperadmin: boolean
  linkedCompanyIds: string[]
}

/**
 * Obtém o usuário logado no Supabase Auth e resolve seu perfil real (Admin vs Observador)
 * consultando as tabelas `profiles` e `company_members`.
 */
export async function getCurrentUserContext(): Promise<AuthenticatedUserContext | null> {
  const supabase = createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user || !user.email) {
    return null
  }

  // Busca dados do perfil na tabela public.profiles
  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, email, is_superadmin')
    .eq('id', user.id)
    .maybeSingle()

  const isSuperadmin = Boolean(profile?.is_superadmin)
  const fullName =
    profile?.full_name ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email.split('@')[0]

  // Se não for superadmin, verifica se tem vínculo como admin em alguma empresa ou apenas observador
  let role: UserRole = isSuperadmin ? 'admin' : 'observer'
  let linkedCompanyIds: string[] = []

  const { data: memberships } = await supabase
    .from('company_members')
    .select('company_id, role')
    .eq('invited_email', user.email)

  if (memberships && memberships.length > 0) {
    linkedCompanyIds = memberships.map((m) => m.company_id)
    if (!isSuperadmin && memberships.some((m) => m.role === 'admin')) {
      role = 'admin'
    }
  }

  return {
    id: user.id,
    email: user.email,
    fullName,
    role,
    isSuperadmin,
    linkedCompanyIds,
  }
}

export async function signOutUser() {
  const supabase = createClient()
  await supabase.auth.signOut()
}
