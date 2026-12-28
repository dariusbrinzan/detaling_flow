import { getTranslation } from "@/lib/translate-server"
import { type WeeklySchedule, weekdays } from "@/lib/settings"

export async function ScheduleFields({ schedule, label }: { schedule?: WeeklySchedule; label: string }) {
  const t = await getTranslation()
  return <fieldset className="space-y-2">
    <legend className="mb-1 text-sm font-medium">{label}</legend>
    {weekdays.map((day) => <div key={day} className="grid grid-cols-[90px_1fr_1fr] items-center gap-2 text-sm sm:gap-4">
      <span>{t(day)}</span>
      <input type="time" className="control" name={`${day}-open`} aria-label={t("{0} start", t(day))} defaultValue={schedule?.[day]?.open} />
      <input type="time" className="control" name={`${day}-close`} aria-label={t("{0} end", t(day))} defaultValue={schedule?.[day]?.close} />
    </div>)}
  </fieldset>
}
