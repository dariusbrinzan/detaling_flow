import { PanelsTopLeft } from "lucide-react"

export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className="flex items-center gap-2.5 font-semibold tracking-tight">
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-white">
      <PanelsTopLeft className="size-4" aria-hidden />
    </span>
    {!compact && <span>DetailFlow</span>}
  </span>
}
