import { taiLuanChuyen } from '../luan-chuyen.load'
import { TongQuanScreen } from './TongQuanScreen'

export const metadata = { title: 'Việc giao nhận' }
export const dynamic = 'force-dynamic'

/** VIỆC GIAO NHẬN (B1, bản vẽ CDbbzH7k… khung 2 — thay Tổng quan GĐ1·2, giữ URL). */
export default async function TongQuanPage({
  searchParams,
}: {
  searchParams: Promise<{ lsx?: string }>
}) {
  const sp = await searchParams
  return <TongQuanScreen p={await taiLuanChuyen(sp.lsx)} />
}
