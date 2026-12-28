const english = {
  overview: "Overview", customers: "Customers", vehicles: "Vehicles", calendar: "Calendar",
  services: "Services", quotes: "Quotes", workOrders: "Work orders", warranties: "Warranties",
  simulator: "Wrap simulator",
  inspections: "Inspections", team: "Team", analytics: "Analytics", billing: "Billing", settings: "Settings",
  addStudio: "Add studio", signOut: "Sign out", workspace: "Workspace", activeWorkspace: "Active workspace",
  openMenu: "Open menu", closeMenu: "Close menu", expandSidebar: "Expand sidebar", collapseSidebar: "Collapse sidebar",
  toggleTheme: "Toggle color theme", overviewDescription: "Revenue, workshop activity and today’s schedule.",
  revenue: "Revenue collected", completed: "Completed jobs", upcoming: "Upcoming appointments", activeCustomers: "Active customers",
  average: "Average order value", outstanding: "Outstanding payments", expiring: "Warranties expiring in 30 days",
  revenueTrend: "Revenue over time", today: "Today's appointments", popular: "Most popular services",
  activity: "Recent activity", expiringWarranties: "Expiring warranties", newAppointment: "New appointment",
  from: "From", to: "To", currency: "Currency", apply: "Apply range", month: "This month",
  trialExpired: "This studio needs an active subscription to create new records.",
}

const romanian: typeof english = {
  overview: "Prezentare generală", customers: "Clienți", vehicles: "Vehicule", calendar: "Calendar",
  services: "Servicii", quotes: "Oferte", workOrders: "Comenzi de lucru", warranties: "Garanții",
  simulator: "Simulator de colantare",
  inspections: "Inspecții", team: "Echipă", analytics: "Analiză", billing: "Abonament", settings: "Setări",
  addStudio: "Adaugă studio", signOut: "Deconectare", workspace: "Spațiu de lucru", activeWorkspace: "Spațiu de lucru activ",
  openMenu: "Deschide meniul", closeMenu: "Închide meniul", expandSidebar: "Extinde meniul lateral", collapseSidebar: "Restrânge meniul lateral",
  toggleTheme: "Schimbă tema", overviewDescription: "Încasări, activitatea studioului și programările de astăzi.",
  revenue: "Încasări", completed: "Lucrări finalizate", upcoming: "Programări viitoare", activeCustomers: "Clienți activi",
  average: "Valoare medie a comenzii", outstanding: "Plăți restante", expiring: "Garanții care expiră în 30 de zile",
  revenueTrend: "Evoluția încasărilor", today: "Programările de astăzi", popular: "Cele mai solicitate servicii",
  activity: "Activitate recentă", expiringWarranties: "Garanții aproape de expirare", newAppointment: "Programare nouă",
  from: "De la", to: "Până la", currency: "Monedă", apply: "Aplică intervalul", month: "Luna aceasta",
  trialExpired: "Studioul are nevoie de un abonament activ pentru a crea înregistrări noi.",
}

const german: typeof english = {
  overview: "Übersicht", customers: "Kunden", vehicles: "Fahrzeuge", calendar: "Kalender",
  services: "Leistungen", quotes: "Angebote", workOrders: "Arbeitsaufträge", warranties: "Garantien",
  simulator: "Folierungssimulator",
  inspections: "Inspektionen", team: "Team", analytics: "Auswertungen", billing: "Abonnement", settings: "Einstellungen",
  addStudio: "Studio hinzufügen", signOut: "Abmelden", workspace: "Arbeitsbereich", activeWorkspace: "Aktiver Arbeitsbereich",
  openMenu: "Menü öffnen", closeMenu: "Menü schließen", expandSidebar: "Seitenleiste erweitern", collapseSidebar: "Seitenleiste einklappen",
  toggleTheme: "Farbschema wechseln", overviewDescription: "Einnahmen, Werkstattaktivität und heutige Termine.",
  revenue: "Einnahmen", completed: "Abgeschlossene Aufträge", upcoming: "Anstehende Termine", activeCustomers: "Aktive Kunden",
  average: "Durchschnittlicher Auftragswert", outstanding: "Offene Zahlungen", expiring: "Garantien, die in 30 Tagen ablaufen",
  revenueTrend: "Einnahmen im Zeitverlauf", today: "Heutige Termine", popular: "Beliebteste Leistungen",
  activity: "Letzte Aktivitäten", expiringWarranties: "Auslaufende Garantien", newAppointment: "Neuer Termin",
  from: "Von", to: "Bis", currency: "Währung", apply: "Zeitraum anwenden", month: "Dieser Monat",
  trialExpired: "Zum Anlegen neuer Einträge benötigt das Studio ein aktives Abonnement.",
}

export function dictionary(locale: string) {
  if (locale === "ro") return romanian
  if (locale === "de") return german
  return english
}
