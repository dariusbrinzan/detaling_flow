"use client"

import { useActionState } from "react"
import type { ReactNode } from "react"
import type { FormState } from "@/lib/forms"
import { Button } from "./ui/button"

export function RecordForm({ action, children, label = "Save changes", compact = false, danger = false }: {
  action: (state: FormState, form: FormData) => Promise<FormState>
  children?: ReactNode
  label?: string
  compact?: boolean
  danger?: boolean
}) {
  const [state, submit, pending] = useActionState(action, {})
  return <form action={submit} className={compact ? "space-y-2" : "space-y-4"}>
    {children}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.notice && <p className="text-sm text-muted-foreground" role="status">{state.notice}</p>}
    <Button disabled={pending} variant={danger ? "danger" : compact ? "outline" : "default"}>{pending ? "Saving…" : label}</Button>
  </form>
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field">{label}{children}</label>
}
