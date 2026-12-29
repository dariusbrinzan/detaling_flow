"use client"

import { useEffect, useRef, useState } from "react"
import { Upload } from "lucide-react"
import { useTranslation } from "@/components/language"
import { Button } from "@/components/ui/button"
import type { MeshVehicle } from "@/lib/simulator/catalog"
import { inspectLocalGlb } from "@/lib/simulator/local-glb"
import { Configurator } from "./configurator"

export function LocalMeshConfigurator({ vehicleName }: { vehicleName?: string }) {
  const t = useTranslation()
  const input = useRef<HTMLInputElement>(null)
  const requestId = useRef(0)
  const [model, setModel] = useState<MeshVehicle>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => () => { requestId.current++ }, [])
  useEffect(() => () => { if (model) URL.revokeObjectURL(model.file) }, [model])

  async function load(file?: File) {
    if (!file) return
    const request = ++requestId.current
    setLoading(true)
    setError("")
    try {
      const { credit } = await inspectLocalGlb(file)
      if (request !== requestId.current) return
      setModel({
        id: "local-3d-vehicle", make: "", name: vehicleName ?? file.name.replace(/\.glb$/i, ""),
        generation: "", year: "", type: "mesh", file: URL.createObjectURL(file),
        surfaces: {}, supportsChrome: false, coverage: ["full"], credit,
      })
    } catch (issue) {
      if (request === requestId.current) setError(issue instanceof Error ? issue.message : "The 3D model could not be loaded on this device.")
    } finally {
      if (request === requestId.current) setLoading(false)
    }
  }

  return <div className="space-y-4">
    <section className="panel flex flex-wrap items-start justify-between gap-4 p-4">
      <div>
        <h2 className="font-semibold">{t("Import a 3D vehicle")}</h2>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          {t("Choose a GLB with separate meshes for the body, glass, wheels and trim. The file stays in your browser.")}
        </p>
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{t(error)}</p>}
      </div>
      <input ref={input} hidden type="file" accept=".glb,model/gltf-binary" aria-label={t("Choose GLB file")} onChange={(event) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ""
        void load(file)
      }} />
      <Button type="button" disabled={loading} onClick={() => input.current?.click()}>
        <Upload aria-hidden />{t(loading ? "Checking GLB…" : model ? "Change GLB file" : "Choose GLB file")}
      </Button>
    </section>
    {model && <Configurator key={model.file} catalog={[model]} imported />}
  </div>
}
