import "server-only"
import { Resend } from "resend"
import { z } from "zod"
import { dateTime } from "@/lib/format"
import { adminClient } from "@/lib/supabase/admin"
import type { NotificationEvent } from "@/lib/settings"

export type NotificationChannel = "email" | "sms" | "whatsapp"
type Message = { to: string; replyTo?: string; subject: string; text: string }
type Delivery = { status: "sent"; providerId: string } | { status: "retry" | "failed" | "suppressed"; reason: string }
export interface NotificationAdapter {
  deliver(message: Message, idempotencyKey: string): Promise<Delivery>
}

type Notification = { id: string; event: NotificationEvent; channel: NotificationChannel; destination: string; payload: {
  studio: string; customer: string; timezone: string; locale: string; reply_to?: string; review_url?: string
  starts_at?: string; token?: string; number?: number; product?: string; date?: string
} }

function messageFor(notification: Notification, base: string): Message {
  const { event, payload: details, destination } = notification
  const visit = details.starts_at ? dateTime(details.starts_at, details.timezone, details.locale) : ""
  const link = (path: string) => details.token ? new URL(`/${path}/${details.token}`, base).toString() : ""
  const review = z.url({ protocol: /^https$/ }).safeParse(details.review_url)
  const messages: Record<NotificationEvent, [string, string]> = {
    appointment_confirmation: ["Appointment confirmed", `Your detailing appointment is confirmed for ${visit}.`],
    appointment_reminder: ["Your detailing appointment is coming up", `Your appointment is scheduled for ${visit}.`],
    quote_approval: [`Review quotation Q-${details.number}`, `Review and respond to your quotation: ${link("approve")}`],
    vehicle_ready: ["Your vehicle is ready for pickup", "Your vehicle has passed its final inspection and is ready to collect."],
    warranty_registered: [`Warranty W-${details.number} has been registered`, `Verify your installation warranty: ${link("verify")}`],
    ceramic_maintenance: ["Ceramic coating maintenance", `Maintenance for ${details.product} is due ${details.date}. Contact the studio to book a visit.`],
    ppf_inspection: ["Paint protection film inspection", `Your inspection is recommended by ${details.date}. Contact the studio to arrange a visit.`],
    warranty_expiration: [`Warranty W-${details.number} is expiring`, `Your coverage ends ${details.date}. Verify your certificate: ${link("verify")}`],
    review_request: ["How was your detailing visit?", review.success ? `Share your experience with ${details.studio}: ${review.data}` : "Reply to this email to share feedback about your recent visit."],
  }
  const [subject, body] = messages[event]
  const replyTo = z.email().safeParse(details.reply_to)
  return { to: destination, replyTo: replyTo.success ? replyTo.data : undefined, subject, text: `Hi ${details.customer},\n\n${body}\n\n${details.studio}` }
}

function resendAdapter(key: string, from: string): NotificationAdapter {
  const resend = new Resend(key)
  return {
    async deliver(message, idempotencyKey) {
      const { data, error } = await resend.emails.send({ from, ...message }, { idempotencyKey })
      if (data) return { status: "sent", providerId: data.id }
      return { status: error?.statusCode && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 429 ? "failed" : "retry", reason: error?.name ?? "Unknown provider error" }
    },
  }
}

export async function processNotifications() {
  const demo = process.env.DETAILFLOW_DEMO_MODE === "true"
  const { RESEND_API_KEY, EMAIL_FROM, APP_URL } = process.env
  if (!demo && (!RESEND_API_KEY || !EMAIL_FROM || !APP_URL)) return { configured: false, processed: 0 }

  const db = adminClient()
  const { error: scheduleError } = await db.rpc("schedule_studio_reminders")
  if (scheduleError) throw new Error("Unable to queue notifications", { cause: scheduleError })

  const claim = crypto.randomUUID()
  const { data, error } = await db.rpc("claim_notifications", { claim, batch: 12 })
  if (error) throw new Error("Unable to claim notifications", { cause: error })
  const adapters: Partial<Record<NotificationChannel, NotificationAdapter>> = {
    email: !demo && RESEND_API_KEY && EMAIL_FROM ? resendAdapter(RESEND_API_KEY, EMAIL_FROM) : undefined,
  }

  for (const notification of data as Notification[]) {
    let result: Delivery = { status: "suppressed", reason: demo ? "Demo mode" : "Delivery channel unavailable" }
    const adapter = adapters[notification.channel]
    if (adapter && APP_URL) {
      try {
        result = await adapter.deliver(messageFor(notification, APP_URL), `detailflow/${notification.id}`)
      } catch {
        result = { status: "retry", reason: "Provider unavailable" }
      }
    }
    const { error: completionError } = await db.rpc("complete_notification", {
      target: notification.id, claim, result: result.status,
      provider: result.status === "sent" ? result.providerId : null,
      failure: result.status !== "sent" ? result.reason : null,
    })
    if (completionError) throw new Error("Unable to update notification status", { cause: completionError })
  }
  return { configured: true, processed: data.length }
}
