import { db } from '@/server/db'
import { ghepCum, hauToPhan, type DongNoi } from '@/lib/cum-phan-khach'

/**
 * NỐI DÒNG MẢNH KHÁCH ↔ CỤM ĐỊNH MỨC (C2, 0320) — MỘT hàm cho ba chỗ gọi: tạo lệnh
 * từ file (sau khi lưu dòng lệnh), Kỹ thuật tạo / đổi mã phần / bỏ cụm, và nạp bù
 * lệnh cũ. Tính lại từ mã phần (`ghepCum`) rồi chỉ ghi dòng phải đổi, nên gọi bao
 * nhiêu lần cũng ra một kết quả. Dòng đơn bán đi theo dòng lệnh của nó.
 *
 * Phạm vi: `lsxId` (một lệnh) hoặc `productCodes` (mã HG gốc — các lệnh có mảnh của SP).
 */
export async function noiCum(scope: {
  lsxId?: string
  productCodes?: string[]
}): Promise<{ doi: number; co_cum: number; cho: number }> {
  let q = db()
    .from('production_order_lines')
    .select('id, product_code, customer_item_code, cluster_id, sales_order_line_id')
    .is('product_id', null)
    .like('customer_item_code', '%.%')
  if (scope.lsxId) q = q.eq('production_order_id', scope.lsxId)
  else if (scope.productCodes?.length) q = q.in('product_code', scope.productCodes)
  else return { doi: 0, co_cum: 0, cho: 0 }
  const { data, error } = await q
  if (error) throw new Error(error.message)
  const lines = (
    (data ?? []) as (DongNoi & { sales_order_line_id: string | null })[]
  ).filter((l) => !!hauToPhan(l.customer_item_code))
  if (!lines.length) return { doi: 0, co_cum: 0, cho: 0 }

  const codes = [
    ...new Set(lines.map((l) => l.product_code).filter((c): c is string => !!c)),
  ]
  const prods = await db().from('technical_products').select('id, code').in('code', codes)
  if (prods.error) throw new Error(prods.error.message)
  const pidTheoMa = new Map(
    (prods.data ?? []).map((p) => [p.code as string, p.id as string]),
  )
  const pids = [...pidTheoMa.values()]
  const cl = pids.length
    ? await db()
        .from('technical_product_clusters')
        .select('id, product_id, customer_part_code')
        .in('product_id', pids)
        .not('customer_part_code', 'is', null)
    : { data: [], error: null }
  if (cl.error) throw new Error(cl.error.message)

  const doi = ghepCum(lines, pidTheoMa, cl.data ?? [])
  const solOf = new Map(lines.map((l) => [l.id, l.sales_order_line_id]))
  for (const d of doi) {
    const r = await db()
      .from('production_order_lines')
      .update({ cluster_id: d.cluster_id })
      .eq('id', d.id)
    if (r.error) throw new Error(r.error.message)
    const sol = solOf.get(d.id)
    if (sol) {
      const s = await db()
        .from('sales_order_lines')
        .update({ cluster_id: d.cluster_id })
        .eq('id', sol)
      if (s.error) throw new Error(s.error.message)
    }
  }
  const sau = new Map(lines.map((l) => [l.id, l.cluster_id]))
  for (const d of doi) sau.set(d.id, d.cluster_id)
  const coCum = [...sau.values()].filter(Boolean).length
  return { doi: doi.length, co_cum: coCum, cho: lines.length - coCum }
}
