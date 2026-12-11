import { taiLuanChuyen } from '../luan-chuyen.load'
import { TongQuanScreen } from './TongQuanScreen'

export const metadata = { title: 'Luân chuyển BTP · Tổng quan' }
export const dynamic = 'force-dynamic'

/** TỔNG QUAN GIAO NHẬN (GĐ1·2, bản vẽ M8h3HuCy… v3 màn 3, đặc tả IV.1). */
export default async function TongQuanPage({
  searchParams,
}: {
  searchParams: Promise<{ lsx?: string }>
}) {
  const sp = await searchParams
  return <TongQuanScreen p={await taiLuanChuyen(sp.lsx)} />
}
