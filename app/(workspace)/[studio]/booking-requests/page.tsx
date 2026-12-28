import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Field, RecordForm } from "@/components/record-form"
import { Empty, Heading, Paging, Section, pageSize, readPage } from "@/components/records"
import { Button } from "@/components/ui/button"
import { localDateTime } from "@/lib/calendar"
import { dateTime, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { reviewBooking } from "./actions"

export default async function BookingRequests({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ status?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, role, db } = await requireStudio(slug)
  if (role === "detailer") notFound()
  const { status, page: pageParam } = await searchParams
  const filter = ["all", "confirmed", "declined"].includes(status ?? "") ? status! : "pending"
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize
  let query = db.from("booking_requests").select("*, services(name, duration_minutes)").eq("studio_id", studio.id)
    .order("created_at", { ascending: false }).range(start, start + pageSize)
  if (filter !== "all") query = query.eq("status", filter)
  const [bookings, team] = await Promise.all([
    query,
    db.from("memberships").select("user_id, display_name").eq("studio_id", studio.id).order("display_name"),
  ])
  if (bookings.error || team.error) throw new Error("Unable to load online booking requests", { cause: bookings.error || team.error })

  return <>
    <Heading title={t("Booking requests")} description={t("Review requests submitted on your public booking page.")}
      back={{ href: `/${slug}/calendar`, label: "Calendar" }} />
    <form className="mb-4 flex items-end gap-2">
      <label className="field">{t("Status")}<select name="status" className="control" defaultValue={filter}>
        {["pending", "confirmed", "declined", "all"].map((item) => <option key={item} value={item}>{t(statusLabel(item))}</option>)}
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {bookings.data?.slice(0, pageSize).map((booking) => {
        const requested = localDateTime(new Date(booking.requested_at), studio.timezone)
        return <Section key={booking.id} title={booking.full_name}>
          <div className="space-y-1 text-sm">
            <p>{booking.email} · {booking.phone}</p>
            <p>{booking.make} {booking.model}{booking.plate && ` · ${booking.plate}`}</p>
            <p>{booking.services?.name} · {booking.services?.duration_minutes} min</p>
            <p>{t("Requested")}{" "}{dateTime(booking.requested_at, studio.timezone, studio.locale)}</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{booking.notes}</p>
          </div>
          {booking.status === "pending" ? <div className="mt-4 space-y-3">
            <RecordForm compact action={reviewBooking.bind(null, slug, booking.id, true)} label={t("Confirm and schedule")}>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label={t("Start date")}><input className="control" name="date" type="date" defaultValue={requested.slice(0, 10)} required /></Field>
                <Field label={t("Start time")}><input className="control" name="time" type="time" defaultValue={requested.slice(11)} required /></Field>
              </div>
              <Field label={t("Employee")}><select className="control" name="employee" defaultValue="">
                <option value="">{t("Unassigned")}</option>
                {team.data?.map((employee) => <option key={employee.user_id} value={employee.user_id}>{employee.display_name}</option>)}
              </select></Field>
            </RecordForm>
            <RecordForm compact action={reviewBooking.bind(null, slug, booking.id, false)} label={t("Decline request")} />
          </div> : <p className="mt-3 text-sm font-medium">{t(statusLabel(booking.status))} {booking.appointment_id && <Link className="text-primary hover:underline" href={`/${slug}/calendar/${booking.appointment_id}`}>{t("Open appointment")}</Link>}</p>}
        </Section>
      })}
    </div>
    {!bookings.data?.length && <Empty>{t("No requests match this view.")}</Empty>}
    <Paging page={page} hasNext={(bookings.data?.length ?? 0) > pageSize} query={new URLSearchParams({ status: filter })} />
  </>
}
