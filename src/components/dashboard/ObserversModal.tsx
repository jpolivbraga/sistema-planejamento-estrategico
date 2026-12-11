'use client'

import React, { useState, useEffect } from 'react'
import { X, Users, Plus, Trash2, Mail, Eye, AlertCircle, Loader2, Info } from 'lucide-react'
import {
  CompanyMember,
  fetchCompanyMembers,
  inviteCompanyObserver,
  removeCompanyMember,
} from '@/lib/supabase/pe-service'

interface ObserversModalProps {
  isOpen: boolean
  companyId: string
  companyName: string
  onClose: () => void
}

export function ObserversModal({
  isOpen,
  companyId,
  companyName,
  onClose,
}: ObserversModalProps) {
  const [members, setMembers] = useState<CompanyMember[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !companyId) return
    let active = true

    async function load() {
      setLoading(true)
      setErrorMsg(null)
      try {
        const list = await fetchCompanyMembers(companyId)
        if (active) setMembers(list)
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Não foi possível carregar os observadores.'
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [isOpen, companyId])

  if (!isOpen) return null

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return

    setSubmitting(true)
    setErrorMsg(null)
    try {
      const created = await inviteCompanyObserver(companyId, email)
      setMembers([created, ...members])
      setEmail('')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao vincular observador.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemove = async (memberId: string) => {
    setErrorMsg(null)
    try {
      await removeCompanyMember(memberId)
      setMembers(members.filter((m) => m.id !== memberId))
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao remover acesso.')
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        {/* Cabeçalho */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                Observadores — {companyName}
              </h3>
              <p className="text-[11px] text-slate-500">
                Gerencie quem pode visualizar este planejamento (somente leitura)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Conteúdo */}
        <div className="p-6 space-y-5 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Formulário de Convite */}
          <form onSubmit={handleInvite} className="space-y-2">
            <label className="font-semibold text-slate-700 block">
              Adicionar Observador por E-mail
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="diretor@empresa.com.br"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-60 transition flex items-center gap-1.5 shrink-0"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                Vincular
              </button>
            </div>
          </form>

          {/* Lista de Observadores */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">
                Pessoas com Acesso ({members.length})
              </span>
            </div>

            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Carregando observadores...</span>
              </div>
            ) : members.length === 0 ? (
              <div className="py-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-slate-400 italic">
                Nenhum observador vinculado a esta empresa ainda.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Eye className="w-3.5 h-3.5" />
                      </span>
                      <div className="truncate">
                        <p className="font-semibold text-slate-800 truncate">{m.invited_email}</p>
                        <p className="text-[10px] text-slate-400">
                          {m.role === 'admin' ? 'Admin' : 'Observador (Somente Leitura)'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemove(m.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                      title="Remover acesso"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Nota explicativa */}
          <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl text-indigo-950 text-[11px] flex items-start gap-2">
            <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              O cliente deve criar a conta em <strong>/login (aba Primeiro Acesso)</strong> com o mesmo e-mail acima. Ele só visualizará o planejamento quando o status estiver <strong>Em Validação</strong> ou <strong>Aprovado</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
