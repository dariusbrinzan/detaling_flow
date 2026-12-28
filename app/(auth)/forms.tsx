"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { authenticate, exploreDemo, setupStudio } from "./actions"

export function SignInForm({ next, demo }: { next?: string; demo?: boolean }) {
  const [state, action, pending] = useActionState(authenticate, {})

  return <form action={action} className="space-y-4">
    {next && <input type="hidden" name="next" value={next} />}
    <label className="field">Email<input className="control" name="email" type="email" autoComplete="email" autoCapitalize="off" required /></label>
    <label className="field">Password<input className="control" name="password" type="password" autoComplete="current-password" minLength={8} required /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.notice && <p className="text-sm text-muted-foreground" role="status">{state.notice}</p>}
    <Button className="w-full" name="intent" value="login" disabled={pending}>Sign in</Button>
    {!demo && <Button className="w-full" name="intent" value="register" variant="outline" disabled={pending}>Create account</Button>}
  </form>
}

export function SetupForm() {
  const [state, action, pending] = useActionState(setupStudio, {})
  return <form action={action} className="space-y-4">
    <label className="field">Studio name<input className="control" name="name" maxLength={120} required /></label>
    <label className="field">Workspace URL<input className="control" name="slug" placeholder="apex-detailing" pattern="[a-z0-9][a-z0-9\-]{2,62}" autoCapitalize="off" required /></label>
    <label className="field">Your name<input className="control" name="displayName" autoComplete="name" maxLength={120} required /></label>
    {state.error && <p className="error" role="alert">{state.error}</p>}
    <Button className="w-full" disabled={pending}>Create studio</Button>
  </form>
}

export function DemoForm() {
  const [state, action, pending] = useActionState(exploreDemo, {})
  return <form action={action} className="mt-4 border-t border-border pt-4">
    {state.error && <p className="error mb-3" role="alert">{state.error}</p>}
    <Button className="w-full" variant="outline" disabled={pending}>Explore Apex demo</Button>
  </form>
}
