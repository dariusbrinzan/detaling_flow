"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { CalendarDays, CarFront, ChevronDown, ClipboardList, FileText, LayoutDashboard, ListChecks, UsersRound, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Settings2, ShieldCheck, Sun, Users, X } from "lucide-react"
import { Brand } from "./brand"
import { Button } from "./ui/button"
import { signOut } from "@/app/(auth)/actions"
import { cn } from "@/lib/utils"

const navigation = [
  { label: "Overview", path: "", icon: LayoutDashboard },
  { label: "Customers", path: "/customers", icon: UsersRound },
  { label: "Vehicles", path: "/vehicles", icon: CarFront },
  { label: "Calendar", path: "/calendar", icon: CalendarDays },
  { label: "Services", path: "/services", icon: ListChecks },
  { label: "Quotes", path: "/quotes", icon: FileText },
  { label: "Work orders", path: "/work-orders", icon: ClipboardList },
  { label: "Warranties", path: "/warranties", icon: ShieldCheck },
  { label: "Team", path: "/team", icon: Users },
  { label: "Settings", path: "/settings", icon: Settings2, managersOnly: true },
]

export function WorkspaceShell({ children, studio, workspaces, name, role }: {
  children: React.ReactNode
  studio: { name: string; slug: string }
  workspaces: { name: string; slug: string }[]
  name: string
  role: string
}) {
  const path = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const base = `/${studio.slug}`

  function toggleTheme() {
    const dark = document.documentElement.classList.toggle("dark")
    document.cookie = `theme=${dark ? "dark" : "light"}; Path=/; Max-Age=31536000; SameSite=Lax`
  }

  return <div className="flex min-h-dvh">
    {mobile && <button aria-label="Close menu" onClick={() => setMobile(false)} className="fixed inset-0 z-30 bg-black/50 lg:hidden" />}
    <aside className={cn(
      "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card lg:sticky lg:top-0 lg:h-dvh",
      mobile ? "flex" : "hidden lg:flex", collapsed && "lg:w-[68px]",
    )}>
      <div className={cn("flex h-16 shrink-0 items-center justify-between border-b border-border px-4", collapsed && "lg:px-4")}>
        <Link href={base} onClick={() => setMobile(false)} aria-label="DetailFlow overview">
          <span className={cn(collapsed && "lg:hidden")}><Brand /></span>
          {collapsed && <span className="hidden lg:block"><Brand compact /></span>}
        </Link>
        <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label="Close sidebar" onClick={() => setMobile(false)}><X /></Button>
      </div>
      <div className={cn("space-y-2 px-3 py-4", collapsed && "lg:hidden")}>
        <label className="relative block">
          <span className="sr-only">Active workspace</span>
          <select className="control appearance-none pr-8 font-medium" value={studio.slug} onChange={(event) => {
            setMobile(false)
            router.push(`/${event.target.value}`)
          }}>
            {workspaces.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden />
        </label>
        <Link href="/setup" className="flex items-center gap-2 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"><Plus className="size-3.5" />Add studio</Link>
      </div>
      <nav aria-label="Workspace" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {navigation.filter((item) => !item.managersOnly || role === "owner" || role === "manager").map(({ label, path: suffix, icon: Icon }) => {
          const href = base + suffix
          const active = path === href || (suffix !== "" && path.startsWith(href + "/"))
          return <Link key={href} href={href} onClick={() => setMobile(false)} title={label} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium", active ? "bg-primary/10 text-primary dark:text-blue-300" : "text-muted-foreground hover:bg-muted hover:text-foreground", collapsed && "lg:justify-center lg:px-0")}>
            <Icon className="size-4 shrink-0" aria-hidden /><span className={cn(collapsed && "lg:sr-only")}>{label}</span>
          </Link>
        })}
      </nav>
      <div className="border-t border-border p-3">
        <form action={signOut} className="flex items-center justify-between gap-2">
          <div className={cn("min-w-0 px-1", collapsed && "lg:hidden")}>
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="text-xs capitalize text-muted-foreground">{role}</div>
          </div>
          <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out"><LogOut /></Button>
        </form>
      </div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="flex h-16 items-center gap-2 border-b border-border bg-card px-4 sm:px-7">
        <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" aria-expanded={mobile} onClick={() => setMobile(true)}><Menu /></Button>
        <Button type="button" variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
        <span className="truncate text-sm font-medium">{studio.name}</span>
        <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label="Toggle color theme" onClick={toggleTheme}>
          <Moon className="dark:hidden" /><Sun className="hidden dark:block" />
        </Button>
      </header>
      <main className="mx-auto max-w-[1480px] px-4 py-6 sm:px-7 sm:py-8">{children}</main>
    </div>
  </div>
}
