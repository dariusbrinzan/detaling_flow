import assert from "node:assert/strict"
import test from "node:test"
import { calendarRange, dayBoundary, localDateTime, wallTime } from "../lib/calendar"

test("studio scheduling uses the studio clock and rejects skipped DST times", () => {
  const instant = wallTime("2026-10-12", "09:00", "Europe/Bucharest")
  assert.equal(instant?.toISOString(), "2026-10-12T06:00:00.000Z")
  assert.equal(localDateTime(instant!, "Europe/Bucharest"), "2026-10-12T09:00")
  assert.equal(wallTime("2026-03-29", "03:30", "Europe/Bucharest"), null)
  assert.equal(dayBoundary("2026-10-12", "Europe/Bucharest").toISOString(), "2026-10-11T21:00:00.000Z")
})

test("calendar periods use Monday starts and month navigation clamps the selected day", () => {
  const week = calendarRange("2026-10-14", "week")
  assert.deepEqual(week.days, ["2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17", "2026-10-18"])
  const month = calendarRange("2026-01-31", "month")
  assert.equal(month.days[0], "2025-12-29")
  assert.equal(month.days.at(-1), "2026-02-01")
  assert.equal(month.next, "2026-02-28")
})
