import { getTranslation } from "@/lib/translate-server"
import { notFound } from "next/navigation"
import { Empty, Heading, Paging, pageSize, readPage } from "@/components/records"
import { dateTime, statusLabel } from "@/lib/format"
import { notificationEvents, type NotificationEvent } from "@/lib/settings"
import { requireStudio } from "@/lib/workspace"

export default async function Delivery({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, role, db } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") notFound()
  const page = readPage((await searchParams).page)
  const start = (page - 1) * pageSize
  const { data, error } = await db.from("notification_outbox").select("id, event, channel, status, attempts, created_at, delivered_at")
    .eq("studio_id", studio.id).order("created_at", { ascending: false }).range(start, start + pageSize)
  if (error) throw new Error("Unable to load delivery history", { cause: error })

  return <>
    <Heading title={t("Notification delivery")} back={{ href: `/${slug}/settings`, label: "Settings" }} />
    <div className="panel overflow-x-auto"><table className="data-table">
      <thead><tr><th>{t("Notification")}</th><th>{t("Channel")}</th><th>{t("Status")}</th><th>{t("Attempts")}</th><th>{t("Queued")}</th><th>{t("Delivered")}</th></tr></thead>
      <tbody>{data.slice(0, pageSize).map((entry) => <tr key={entry.id}>
        <td>{t(notificationEvents[entry.event as NotificationEvent] ?? entry.event)}</td><td>{t(statusLabel(entry.channel))}</td>
        <td>{t(statusLabel(entry.status))}</td><td>{entry.attempts}</td><td>{dateTime(entry.created_at, studio.timezone, studio.locale)}</td>
        <td>{entry.delivered_at ? dateTime(entry.delivered_at, studio.timezone, studio.locale) : "—"}</td>
      </tr>)}
      {!data.length && <tr><td colSpan={6}><Empty>{t("No notifications queued yet.")}</Empty></td></tr>}
      </tbody>
    </table></div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams()} />
  </>
}
