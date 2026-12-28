import Link from "next/link"
import { Brand } from "@/components/brand"
import { Heading } from "@/components/records"
import { WrapStudio } from "@/components/simulator/wrap-studio"
import { getTranslation } from "@/lib/translate-server"

export default async function PublicSimulator() {
  const t = await getTranslation()
  return <main className="mx-auto max-w-[1480px] px-4 pb-8 sm:px-7">
    <div className="mb-5"><Link href="/"><Brand /></Link></div>
    <Heading title={t("Wrap simulator")} description={t("See vinyl colors and blacked-out chrome on a vehicle photo before booking.")} />
    <WrapStudio />
  </main>
}
