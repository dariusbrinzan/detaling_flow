import Link from "next/link"
import { Brand } from "@/components/brand"
import { SimulatorPage, type SimulatorSearch } from "@/components/simulator/simulator-page"

export default async function PublicSimulator({ searchParams }: { searchParams: Promise<SimulatorSearch> }) {
  const search = await searchParams
  return <main className="mx-auto max-w-[1480px] px-4 pb-8 sm:px-7">
    <div className="mb-5"><Link href="/"><Brand /></Link></div>
    <SimulatorPage path="/simulator" search={search} />
  </main>
}
