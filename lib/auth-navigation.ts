import { identifier } from "./forms"

export function invitationPath(value: unknown) {
  if (typeof value !== "string" || !value.startsWith("/join/")) return null
  return identifier.safeParse(value.slice(6)).success ? value : null
}
