"use client"

import { useTranslation } from "@/components/language"
import Link from "next/link"
import { useState, useTransition, type DragEvent } from "react"
import { Plus } from "lucide-react"
import { statusLabel } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { AppointmentStatus, CalendarView } from "@/lib/calendar"
import { moveAppointment } from "./actions"

export type CalendarEntry = {
  id: string
  startsAt: string
  time: string
  name: string
  vehicle: string
  status: AppointmentStatus
}

const dragType = "application/detailflow-appointment"
const statusStyle: Record<AppointmentStatus, string> = {
  pending: "border-amber-500/60",
  confirmed: "border-blue-500/60",
  in_progress: "border-violet-500/60",
  quality_inspection: "border-cyan-500/60",
  ready_for_pickup: "border-teal-500/60",
  completed: "border-emerald-500/60",
  cancelled: "border-slate-400/60",
}

export function CalendarGrid({ slug, days, today, view, selected, canEdit }: {
  slug: string
  days: { date: string; label: string; entries: CalendarEntry[] }[]
  today: string
  view: CalendarView
  selected: string
  canEdit: boolean
}) {
  const t = useTranslation()
  const [message, setMessage] = useState<{ error?: string; notice?: string }>({})
  const [pending, transition] = useTransition()
  const [hovered, setHovered] = useState("")
  const base = `/${slug}/calendar`

  function drop(event: DragEvent, date: string, slot?: string) {
    event.preventDefault()
    event.stopPropagation()
    setHovered("")
    const [id, startsAt] = event.dataTransfer.getData(dragType).split("|")
    if (!id || !startsAt || !canEdit) return
    transition(async () => setMessage(await moveAppointment(slug, id, startsAt, date, slot)))
  }

  function allowDrop(event: DragEvent, key: string) {
    if (!canEdit || pending || !event.dataTransfer.types.includes(dragType)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = "move"
    setHovered(key)
  }

  function appointment(entry: CalendarEntry) {
    const movable = canEdit && !["completed", "cancelled"].includes(entry.status)
    return <Link key={entry.id} href={`${base}/${entry.id}`} draggable={movable}
      onDragStart={(event) => {
        if (!movable) return
        event.dataTransfer.setData(dragType, `${entry.id}|${entry.startsAt}`)
        event.dataTransfer.effectAllowed = "move"
      }}
      onDragEnd={() => setHovered("")}
      className={cn("block rounded-md border border-l-2 bg-card p-2 text-xs hover:bg-muted", statusStyle[entry.status])}>
      <span className="block font-semibold">{entry.time} · {entry.name}</span>
      <span className="block text-muted-foreground">{entry.vehicle}</span>
      <span className="block text-muted-foreground">{t(statusLabel(entry.status))}</span>
    </Link>
  }

  return <>
    {message.error && <p className="error mb-3" role="alert">{t(message.error)}</p>}
    {(pending || message.notice) && <p className="mb-3 text-sm text-muted-foreground" role="status">{pending ? t("Moving appointment…") : t(message.notice ?? "")}</p>}
    <div className={cn("panel grid overflow-hidden", view === "day" ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-7")}>
      {days.map((day) => <section key={day.date} aria-label={day.label}
        onDragOver={view === "day" ? undefined : (event) => allowDrop(event, day.date)}
        onDrop={view === "day" ? undefined : (event) => drop(event, day.date)}
        className={cn("min-w-0 border-b border-r border-border p-2 sm:p-3",
          view === "month" && "min-h-28", view === "week" && "min-h-36",
          view === "month" && selected.slice(0, 7) !== day.date.slice(0, 7) && "bg-muted/40",
          hovered === day.date && "bg-primary/10",
        )}>
        <div className="mb-2 flex items-center justify-between gap-1">
          <h2 className={cn("text-xs font-semibold", day.date === today && "text-primary dark:text-blue-300")}>{day.label}</h2>
          {canEdit && <Link className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-primary" href={`${base}/new?date=${day.date}`} aria-label={t("New appointment on {0}", day.label)}><Plus className="size-4" /></Link>}
        </div>
        {view === "day" ? Array.from({ length: 24 }, (_, hour) => {
          const slot = `${String(hour).padStart(2, "0")}:00`
          const key = day.date + slot
          return <div key={slot} className={cn("grid min-h-9 grid-cols-[52px_1fr] items-start gap-2 border-t border-border py-1 text-xs", hovered === key && "bg-primary/10")}
            onDragOver={(event) => allowDrop(event, key)} onDrop={(event) => drop(event, day.date, slot)}>
            <span className="py-1 text-muted-foreground">{slot}</span>
            <div className="space-y-1">{day.entries.filter((entry) => entry.time.slice(0, 2) === slot.slice(0, 2)).map(appointment)}</div>
          </div>
        }) : <div className="space-y-1.5">{day.entries.map(appointment)}</div>}
      </section>)}
    </div>
  </>
}
