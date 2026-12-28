export const plans = {
  starter: { title: "Starter", price: 19, employees: "1 employee",
    features: ["Customer CRM", "Appointment calendar", "Quotes and work orders"] },
  professional: { title: "Professional", price: 39, employees: "Up to 5 employees",
    features: ["Digital warranties", "Vehicle inspections", "Customer portal", "Automated reminders"] },
  business: { title: "Business", price: 79, employees: "Unlimited employees",
    features: ["Advanced analytics", "Custom branding", "Multiple business locations"] },
} as const

export type Plan = keyof typeof plans
export type Entitlements = { plan: Plan | null; core: boolean; professional: boolean; business: boolean; employee_limit: number | null }
