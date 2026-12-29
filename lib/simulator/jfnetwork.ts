export const jfnetworkDemoUrl = "https://3d.jfnet.de/oe-cars"

export function jfnetworkViewerUrl(value: string | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol === "https:" && !url.username && !url.password) return url.href
  } catch {
    return null
  }
  return null
}
