import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, Heading, Paging, pageSize, readPage, searchPattern } from "@/components/records"
import { requireStudio } from "@/lib/workspace"

export default async function Customers({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ q?: string; status?: string; by?: string; page?: string }>
}) {
  const { studio: slug } = await params
  const { studio, db, role } = await requireStudio(slug)
  const { q = "", by, status = "active", page: pageParam } = await searchParams
  const filter = typeof q === "string" ? q.trim().slice(0, 120) : ""
  const column = by === "email" || by === "phone" ? by : "full_name"
  const page = readPage(pageParam)
  const start = (page - 1) * pageSize

  let query = db.from("customers").select("id, full_name, email, phone, archived_at, vehicles(count)")
    .eq("studio_id", studio.id).order("full_name").order("id").range(start, start + pageSize)
  if (status === "archived") query = query.not("archived_at", "is", null)
  else if (status !== "all") query = query.is("archived_at", null)
  if (filter) query = query.ilike(column, searchPattern(filter))
  const { data, error } = await query
  if (error) throw new Error("Unable to load customers", { cause: error })

  return <>
    <Heading title="Customers" description="Customer records, vehicles and service history."
      action={role !== "detailer" && <Button asChild><Link href={`/${slug}/customers/new`}><Plus />New customer</Link></Button>} />
    <form className="mb-4 flex flex-wrap items-end gap-2">
      <label className="field min-w-48 flex-1 sm:flex-none">Search customers<input className="control" name="q" defaultValue={filter} maxLength={120} /></label>
      <label className="field">Search by<select className="control" name="by" defaultValue={column}>
        <option value="full_name">Name</option><option value="email">Email</option><option value="phone">Phone</option>
      </select></label>
      <label className="field">Status<select className="control" name="status" defaultValue={status}>
        <option value="active">Active</option><option value="archived">Archived</option><option value="all">All customers</option>
      </select></label>
      <Button variant="outline" className="h-10">Apply</Button>
    </form>
    <div className="panel overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Vehicles</th><th>Status</th></tr></thead>
        <tbody>
          {data.slice(0, pageSize).map((customer) => <tr key={customer.id}>
            <td><Link className="font-medium hover:text-primary hover:underline" href={`/${slug}/customers/${customer.id}`}>{customer.full_name}</Link></td>
            <td>{customer.email ?? "—"}</td><td>{customer.phone ?? "—"}</td>
            <td>{customer.vehicles[0]?.count ?? 0}</td><td>{customer.archived_at ? "Archived" : "Active"}</td>
          </tr>)}
          {!data.length && <tr><td colSpan={5}><Empty>No customers match this view.</Empty></td></tr>}
        </tbody>
      </table>
    </div>
    <Paging page={page} hasNext={data.length > pageSize} query={new URLSearchParams({ q: filter, status, by: column })} />
  </>
}
