import { Brand } from "@/components/brand"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-md flex-col justify-center gap-7 px-6 py-12">
    <Brand />
    {children}
  </main>
}
