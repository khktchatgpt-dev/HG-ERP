import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { CatalogPrint } from './CatalogPrint'

export const dynamic = 'force-dynamic'

/** IN CATALOG SP GỬI KHÁCH (25/11/2026) — danh sách id đến từ sessionStorage (màn Thư viện). */
export default async function CatalogPrintPage() {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const company = await settingsService.getAll()
  return <CatalogPrint company={company} />
}
