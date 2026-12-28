import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Heading, Empty, Section } from "@/components/records"
import { Field, RecordForm } from "@/components/record-form"
import { ScheduleFields } from "@/components/schedule-fields"
import { dateTime, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { invite, updateEmployee } from "./actions"

export default async function Team({ params }: { params: Promise<{ studio: string }> }) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { db, studio, role } = await requireStudio(slug)
  const canManage = role === "owner" || role === "manager"
  const [team, invitations, jobs, orders] = await Promise.all([
    db.from("memberships").select("user_id, role, display_name, schedule").eq("studio_id", studio.id).order("display_name"),
    canManage ? db.from("team_invitations").select("id, email, role, token, expires_at").eq("studio_id", studio.id)
      .is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }) : null,
    db.from("appointments").select("id, starts_at, employee_id, status").eq("studio_id", studio.id)
      .not("employee_id", "is", null).not("status", "in", "(cancelled,completed)").gte("ends_at", new Date().toISOString()).order("starts_at").limit(100),
    db.from("work_orders").select("id, number, status, employee_id").eq("studio_id", studio.id)
      .not("employee_id", "is", null).order("created_at", { ascending: false }).limit(200),
  ])
  const error = team.error || invitations?.error || jobs.error || orders.error
  if (error) throw new Error("Unable to load studio team", { cause: error })

  return <>
    <Heading title={t("Team")} description={t("Employees, shifts and assigned jobs.")} />
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
      <div className="space-y-4">{team.data?.map((employee) => {
        const canEdit = role === "owner" || (role === "manager" && !["owner", "manager"].includes(employee.role))
        const assignments = jobs.data?.filter((job) => job.employee_id === employee.user_id) ?? []
        const work = orders.data?.filter((order) => order.employee_id === employee.user_id) ?? []
        return <Section key={employee.user_id} title={employee.display_name}>
          <div className="mb-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><p className="mb-1 font-medium">{t("Upcoming appointments")}</p>
              {assignments.length ? <ul className="space-y-1">{assignments.map((job) => <li key={job.id}>
                <Link className="text-primary hover:underline" href={`/${slug}/calendar/${job.id}`}>{dateTime(job.starts_at, studio.timezone, studio.locale)}</Link>
                <span className="ml-1 text-muted-foreground">{t(statusLabel(job.status))}</span>
              </li>)}</ul> : <Empty>{t("No upcoming appointments.")}</Empty>}
            </div>
            <div><p className="mb-1 font-medium">{t("Recent work orders")}</p>
              {work.length ? <ul className="space-y-1">{work.map((order) => <li key={order.id}>
                <Link className="text-primary hover:underline" href={`/${slug}/work-orders/${order.id}`}>WO-{order.number}</Link>
                <span className="ml-1 text-muted-foreground">{t(statusLabel(order.status))}</span>
              </li>)}</ul> : <Empty>{t("No work orders assigned.")}</Empty>}
            </div>
          </div>
          {canEdit ? <details className="border-t border-border pt-3">
            <summary className="mb-3 cursor-pointer text-sm font-medium">{t(statusLabel(employee.role))}{" "}{t("· Edit employee")}</summary>
            <RecordForm compact action={updateEmployee.bind(null, slug, employee.user_id, false)} label={t("Save employee")}>
              <Field label={t("Role")}><select className="control" name="role" defaultValue={employee.role}>
                {(employee.role === "owner" ? ["owner"] : role === "owner" ? ["manager", "detailer", "receptionist"] : ["detailer", "receptionist"])
                  .map((option) => <option key={option} value={option}>{t(statusLabel(option))}</option>)}
              </select></Field>
              <ScheduleFields schedule={employee.schedule} label={t("Weekly shift")} />
            </RecordForm>
            {employee.role !== "owner" && <div className="mt-4"><RecordForm danger action={updateEmployee.bind(null, slug, employee.user_id, true)} label={t("Remove employee")}>
              <input type="hidden" name="role" value={employee.role} />
              <label className="flex items-start gap-2 text-sm"><input name="confirm" type="checkbox" className="mt-0.5" required />{t("Remove this employee’s access and active assignments.")}</label>
            </RecordForm></div>}
          </details> : <div className="border-t border-border pt-3 text-sm">
            <p className="font-medium">{t(statusLabel(employee.role))}</p>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {Object.entries(employee.schedule as Record<string, { open: string; close: string }>).map(([day, hours]) => <li key={day}>{t(day)} · {hours.open}–{hours.close}</li>)}
            </ul>
          </div>}
        </Section>
      })}</div>
      {canManage && <div className="space-y-4">
        <Section title={t("Invite employee")}>
          <RecordForm action={invite.bind(null, slug)} label={t("Create invitation")}>
            <Field label={t("Employee name")}><input className="control" name="name" maxLength={120} required /></Field>
            <Field label={t("Employee email")}><input className="control" name="email" type="email" maxLength={254} required /></Field>
            <Field label={t("Role")}><select className="control" name="role" defaultValue="detailer">
              {["detailer", "receptionist", ...(role === "owner" ? ["manager"] : [])].map((option) => <option key={option} value={option}>{t(statusLabel(option))}</option>)}
            </select></Field>
          </RecordForm>
        </Section>
        <Section title={t("Pending invitations")}>
          {invitations?.data?.length ? <ul className="space-y-3">{invitations.data.map((entry) => {
            const path = `/join/${entry.token}`
            const link = process.env.APP_URL ? new URL(path, process.env.APP_URL).toString() : path
            return <li key={entry.id}><Field label={entry.email}><input className="control" value={link} readOnly /></Field></li>
          })}</ul> : <Empty>{t("No pending invitations.")}</Empty>}
        </Section>
      </div>}
    </div>
  </>
}
