"use client"

import { useTranslation } from "@/components/language"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { money } from "@/lib/format"

export function RevenueChart({ values, currency, locale, monthly }: {
  values: { date: string; value: number }[]
  currency: string
  locale: string
  monthly: boolean
}) {
  const t = useTranslation()
  const format = new Intl.DateTimeFormat(locale, { month: "short", day: monthly ? undefined : "numeric", timeZone: "UTC" })
  const axis = new Intl.NumberFormat(locale, { notation: "compact" })
  const dateLabel = (value: string) => format.format(new Date(value))
  return <div className="h-64 min-w-0 text-xs sm:h-72" role="img" aria-label={t("Revenue collected over time")}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={values} margin={{ top: 12, right: 12, left: 0, bottom: 10 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="date" tickFormatter={dateLabel} tick={{ fill: "var(--muted-foreground)" }} minTickGap={22} tickLine={false} axisLine={false} />
        <YAxis tickFormatter={(value: number) => axis.format(value / 100)} tick={{ fill: "var(--muted-foreground)" }}
          tickLine={false} axisLine={false} width={44} allowDecimals={false} />
        <Tooltip labelFormatter={(value) => dateLabel(String(value))}
          formatter={(value) => [money(Number(value), currency, locale), t("Collected")]}
          contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", color: "var(--foreground)", borderRadius: 8 }} />
        <Area type="monotone" dataKey="value" fill="var(--primary)" fillOpacity={0.10} stroke="var(--primary)" strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
}
