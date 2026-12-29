import Link from "next/link"
import { Brand } from "@/components/brand"
import { Heading } from "@/components/records"
import { Configurator, type SharedConfiguration } from "@/components/simulator/configurator"
import { getTranslation } from "@/lib/translate-server"

export default async function PublicSimulator({ searchParams }: { searchParams: Promise<SharedConfiguration> }) {
  const [shared, t] = await Promise.all([searchParams, getTranslation()])
  return <main className="mx-auto max-w-[1480px] px-4 pb-8 sm:px-7">
    <div className="mb-5"><Link href="/"><Brand /></Link></div>
    <Heading title={t("Wrap simulator")} description={t("Choose a vehicle and compare branded wraps, PPF and trim finishes.")} />
    <Configurator shared={shared} />
  </main>
}
