"use client"

import { useTranslation } from "@/components/language"
import type { MouseEvent } from "react"
import { vehicleOutline, type Damage } from "@/lib/documents/inspection"

export function InspectionDiagram({ damage, onMark }: { damage: Damage[]; onMark?: (x: number, y: number) => void }) {
  const t = useTranslation()
  function mark(event: MouseEvent<SVGSVGElement>) {
    if (!onMark) return
    const box = event.currentTarget.getBoundingClientRect()
    onMark(Math.round((event.clientX - box.left) * 1000 / box.width) / 10, Math.round((event.clientY - box.top) * 1000 / box.height) / 10)
  }

  return <svg viewBox="0 0 360 450" onClick={mark} role="img" aria-label={t("Top view vehicle condition diagram")}
    className={`mx-auto block h-auto w-full max-w-64 text-muted-foreground ${onMark ? "cursor-crosshair" : ""}`}>
    <path d={vehicleOutline} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    {damage.map((point, index) => <g key={index}>
      <circle cx={point.x * 3.6} cy={point.y * 4.5} r="12" fill="var(--primary)" />
      <text x={point.x * 3.6} y={point.y * 4.5 + 4} textAnchor="middle" fill="white" fontSize="12">{index + 1}</text>
    </g>)}
  </svg>
}
