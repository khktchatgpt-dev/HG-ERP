import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { fileImageSrc } from '@/server/file-image'

type Anh = { image_file_id: string | null }
type Raw = {
  production_order_id: string
  product_code: string
  qty: number
  image_file_id: string | null
  product: Anh | Anh[] | null
}

/**
 * Ảnh từng mã của các lệnh: ảnh hồ sơ, không có thì ảnh trên dòng lệnh. Trong mỗi lệnh,
 * mã đặt nhiều đứng trước. Mã không có ảnh thì vắng mặt.
 */
export async function anhCuaMa(
  lsxIds: string[],
): Promise<Map<string, Map<string, string>>> {
  const out = new Map<string, Map<string, string>>()
  if (!lsxIds.length) return out
  const rows = await docHet<Raw>((from, to) =>
    db()
      .from('production_order_lines')
      .select(
        'production_order_id, product_code, qty, image_file_id, product:technical_products(image_file_id)',
      )
      .in('production_order_id', lsxIds)
      .order('id')
      .range(from, to),
  )
  const m = new Map<string, { lsx: string; ma: string; sl: number; anh: string | null }>()
  for (const r of rows) {
    const p = Array.isArray(r.product) ? r.product[0] : r.product
    const k = `${r.production_order_id}|${r.product_code}`
    const cu = m.get(k)
    m.set(k, {
      lsx: r.production_order_id,
      ma: r.product_code,
      sl: (cu?.sl ?? 0) + Number(r.qty),
      anh: p?.image_file_id ?? cu?.anh ?? r.image_file_id,
    })
  }
  for (const x of [...m.values()].sort((a, b) => b.sl - a.sl)) {
    if (!x.anh) continue
    const o = out.get(x.lsx) ?? new Map<string, string>()
    o.set(x.ma, fileImageSrc(x.anh))
    out.set(x.lsx, o)
  }
  return out
}
