import { type WeeklySchedule, weekdays } from "@/lib/settings"

export function ScheduleFields({ schedule, label }: { schedule?: WeeklySchedule; label: string }) {
  return <fieldset className="space-y-2">
    <legend className="mb-1 text-sm font-medium">{label}</legend>
    {weekdays.map((day) => <div key={day} className="grid grid-cols-[90px_1fr_1fr] items-center gap-2 text-sm sm:gap-4">
      <span>{day}</span>
      <input type="time" className="control" name={`${day}-open`} aria-label={`${day} start`} defaultValue={schedule?.[day]?.open} />
      <input type="time" className="control" name={`${day}-close`} aria-label={`${day} end`} defaultValue={schedule?.[day]?.close} />
    </div>)}
  </fieldset>
}
