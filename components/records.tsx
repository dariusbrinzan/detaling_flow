import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import type { ReactNode } from "react"
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react"
import { Button } from "./ui/button"

export function Heading({ title, description, action, back }: {
  title: string; description?: string; action?: ReactNode; back?: { href: string; label: string }
}) {
  return <div className="mb-6">
    {back && <Link className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground" href={back.href}><ArrowLeft className="size-4" />{back.label}</Link>}
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  </div>
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="panel min-w-0 p-4 sm:p-5">
    <h2 className="mb-4 text-base font-semibold">{title}</h2>
    {children}
  </section>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-sm text-muted-foreground">{children}</p>
}

export async function Paging({ page, hasNext, query }: { page: number; hasNext: boolean; query: URLSearchParams }) {
  const t = await getTranslation()
  function href(next: number) {
    const params = new URLSearchParams(query)
    params.set("page", String(next))
    return `?${params}`
  }
  if (page === 1 && !hasNext) return null
  return <nav className="mt-3 flex items-center justify-end gap-3 text-sm" aria-label={t("Pagination")}>
    {page > 1 && <Button asChild variant="outline" size="icon"><Link aria-label={t("Previous page")} href={href(page - 1)}><ChevronLeft /></Link></Button>}
    <span>{t("Page")}{" "}{page}</span>
    {hasNext && <Button asChild variant="outline" size="icon"><Link aria-label={t("Next page")} href={href(page + 1)}><ChevronRight /></Link></Button>}
  </nav>
}

export const pageSize = 25
export function readPage(value?: string) {
  return Math.min(10000, Math.max(1, /^[0-9]+$/.test(value ?? "") ? Number(value) : 1))
}

export function searchPattern(value: string) {
  return `%${value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`
}
