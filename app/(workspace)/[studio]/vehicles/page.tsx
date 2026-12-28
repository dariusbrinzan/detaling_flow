import { getTranslation } from "@/lib/translate-server"
import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage, searchPattern } from "@/components/records"
import { requireStudio } from "@/lib/workspace"

export default async function Vehicles({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ q?: string; by?: string; page?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { q, by, page: pageParam } = await searchParams
  const filter = typeof q === "string" ? q.trim().slice(0, 120) : ""
  const field = by === "vin" || by === "make" || by === "model" ? by : "plate"
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("vehicles").select("id, make, model, plate, model_year, customer_id, customers(full_name)")
    .eq("studio_id", studio.id).order("make").order("model").order("id").range(start, start + pageSize)
  if (filter) query = query.ilike(field, searchPattern(filter))
  const { data, error } = await query
  if (error) throw new Error("Unable to load vehicles", { cause: error })

  return <>
    <Heading title={t("Vehicles")} description={t("Registered vehicles and their digital service histories.")}
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/vehicles/new`}><Plus />{t("Register vehicle")}</Link></Button>} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field min-w-48 flex-1 sm:flex-none">{t("Search vehicles")}<input className="control" name="q" defaultValue={filter} maxLength={120} /></label>
      <label className="field">{t("Search by")}<select className="control" name="by" defaultValue={field}>
        <option value="plate">{t("Registration")}</option><option value="make">{t("Manufacturer")}</option><option value="model">Model</option><option value="vin">VIN</option>
      </select></label>
      <Button variant="outline" className="h-10">{t("Apply")}</Button>
    </form>
    <div className="panel overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>{t("Vehicle")}</th><th>{t("Year")}</th><th>{t("Registration")}</th><th>{t("Customer")}</th></tr></thead>
        <tbody>
          {data.slice(0, pageSize).map((vehicle) => {
            const owner = vehicle.customers as unknown as { full_name: string } | null
            return <tr key={vehicle.id}>
              <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/vehicles/${vehicle.id}`}>{vehicle.make} {vehicle.model}</Link></td>
              <td>{vehicle.model_year ?? "—"}</td><td>{vehicle.plate ?? "—"}</td>
              <td><Link className="hover:underline" href={`/${slug}/customers/${vehicle.customer_id}`}>{owner?.full_name ?? t("Customer profile")}</Link></td>
            </tr>
          })}
          {!data.length && <tr><td colSpan={4}><Empty>{t("No vehicles match this view.")}</Empty></td></tr>}
        </tbody>
      </table>
    </div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ q: filter, by: field })} />
  </>
}
