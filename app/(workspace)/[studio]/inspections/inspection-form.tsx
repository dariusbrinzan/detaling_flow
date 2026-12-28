"use client"

import { useTranslation } from "@/components/language"
import { useRef, useState, type PointerEvent } from "react"
import { InspectionDiagram } from "@/components/inspection-diagram"
import { Field, RecordForm } from "@/components/record-form"
import { Button } from "@/components/ui/button"
import { checklist, damageSchema, inspectionStage, signaturePath, type Damage, type Signature } from "@/lib/documents/inspection"
import type { FormState } from "@/lib/forms"

export function InspectionForm({ action, vehicles, selected }: {
  action: (state: FormState, form: FormData) => Promise<FormState>
  vehicles: { id: string; make: string; model: string; plate: string | null; mileage: number | null }[]
  selected?: string
}) {
  const t = useTranslation()
  const [vehicle, setVehicle] = useState(selected ?? "")
  const [mileage, setMileage] = useState(String(vehicles.find((entry) => entry.id === selected)?.mileage ?? ""))
  const [panel, setPanel] = useState("50,15")
  const [damage, setDamage] = useState<Damage[]>([])
  const [signature, setSignature] = useState<Signature>([])
  const [active, setActive] = useState<Signature[number]>([])
  const drawing = useRef<Signature[number] | null>(null)

  function setPoint(x: number, y: number) {
    if (damage.length < 30) setDamage([...damage, { x, y, type: "scratch", severity: "minor", description: "" }])
  }

  function point(event: PointerEvent<SVGSVGElement>): [number, number] {
    const rect = event.currentTarget.getBoundingClientRect()
    return [Math.round(Math.max(0, Math.min(500, (event.clientX - rect.x) * 500 / rect.width))),
      Math.round(Math.max(0, Math.min(160, (event.clientY - rect.y) * 160 / rect.height)))]
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (drawing.current || signature.length >= 25) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = [point(event)]
    setActive(drawing.current)
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drawing.current || drawing.current.length >= 599) return
    drawing.current = [...drawing.current, point(event)]
    setActive(drawing.current)
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (!drawing.current) return
    const stroke = [...drawing.current, point(event)]
    drawing.current = null
    if (stroke.some(([x, y]) => x !== stroke[0][0] || y !== stroke[0][1])) setSignature((strokes) => [...strokes, stroke])
    setActive([])
  }

  return <RecordForm action={action} label={t("Save signed inspection")}>
    <div className="grid gap-3 sm:grid-cols-3">
      <Field label={t("Vehicle")}><select className="control" required name="vehicle_id" value={vehicle} onChange={(event) => {
        setVehicle(event.target.value)
        setMileage(String(vehicles.find((entry) => entry.id === event.target.value)?.mileage ?? ""))
      }}>
        <option value="" disabled>{t("Select vehicle")}</option>
        {vehicles.map((entry) => <option key={entry.id} value={entry.id}>{entry.make} {entry.model}{entry.plate && ` · ${entry.plate}`}</option>)}
      </select></Field>
      <Field label={t("Inspection stage")}><select name="stage" className="control">
        {Object.entries(inspectionStage).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
      </select></Field>
      <Field label={t("Odometer reading")}><input name="mileage" type="number" className="control" min={0} value={mileage} onChange={(event) => setMileage(event.target.value)} required /></Field>
    </div>
    <fieldset className="space-y-2 border-t border-border pt-3">
      <legend className="text-sm font-semibold">{t("Condition checklist")}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{checklist.map((item) => <label key={item} className="flex items-center gap-2 text-sm"><input name="checklist" type="checkbox" value={item} />{t(item)}</label>)}</div>
    </fieldset>
    <div className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">{t("Vehicle damage")}</h2>
        <p className="text-xs text-muted-foreground">{t("Select a point on the diagram to mark a scratch, dent or paint defect.")}</p>
        <InspectionDiagram damage={damage} onMark={setPoint} />
        <div className="flex items-end gap-2">
          <Field label={t("Panel position")}><select className="control" value={panel} onChange={(event) => setPanel(event.target.value)}>
            <option value="50,15">{t("Front bumper")}</option><option value="50,35">{t("Hood")}</option><option value="25,55">{t("Left side")}</option>
            <option value="75,55">{t("Right side")}</option><option value="50,55">{t("Roof")}</option><option value="50,85">{t("Rear")}</option>
          </select></Field>
          <Button type="button" variant="outline" disabled={damage.length >= 30} onClick={() => {
            const [x, y] = panel.split(",").map(Number)
            setPoint(x, y)
          }}>{t("Add mark")}</Button>
        </div>
      </div>
      <div className="space-y-3">
        {damage.map((item, index) => <div key={index} className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between"><strong className="text-sm">{t("Mark")}{" "}{index + 1}</strong>
            <Button type="button" variant="ghost" onClick={() => setDamage(damage.filter((_, n) => n !== index))}>{t("Remove")}</Button></div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("Damage type")}><select className="control" value={item.type} onChange={(event) => setDamage(damage.map((value, n) => n === index ? { ...value, type: event.target.value as Damage["type"] } : value))}>
              {damageSchema.shape.type.options.map((value) => <option key={value} value={value}>{t(value)}</option>)}
            </select></Field>
            <Field label={t("Severity")}><select className="control" value={item.severity} onChange={(event) => setDamage(damage.map((value, n) => n === index ? { ...value, severity: event.target.value as Damage["severity"] } : value))}>
              {damageSchema.shape.severity.options.map((value) => <option key={value} value={value}>{t(value)}</option>)}
            </select></Field>
          </div>
          <Field label={t("Damage description")}><input className="control" maxLength={800} value={item.description} onChange={(event) => setDamage(damage.map((value, n) => n === index ? { ...value, description: event.target.value } : value))} /></Field>
        </div>)}
      </div>
    </div>
    <input type="hidden" name="damage" value={JSON.stringify(damage)} />
    <Field label={t("Condition notes")}><textarea className="control min-h-20" name="comments" maxLength={8000} /></Field>
    <div className="space-y-2 border-t border-border pt-4">
      <Field label={t("Customer name for signature")}><input className="control" name="signed_by" maxLength={160} required /></Field>
      <p className="text-xs text-muted-foreground">{t("Sign in the box to acknowledge the recorded vehicle condition.")}</p>
      <svg viewBox="0 0 500 160" preserveAspectRatio="none" role="img" aria-label={t("Customer signature pad")}
        className="h-36 w-full touch-none rounded-lg border border-border bg-card"
        onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={() => { drawing.current = null; setActive([]) }}>
        {[...signature, active].map((stroke, index) => <path key={index} d={signaturePath(stroke)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      <Button type="button" variant="outline" onClick={() => setSignature([])} disabled={!signature.length}>{t("Clear signature")}</Button>
      <input type="hidden" name="signature" value={JSON.stringify(signature)} />
    </div>
  </RecordForm>
}
