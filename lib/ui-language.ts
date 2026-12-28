export type UiLanguage = "en" | "ro"
export const languageCookie = "detailflow-language"

export function uiLanguage(value: string | undefined): UiLanguage {
  return value === "ro" ? "ro" : "en"
}
