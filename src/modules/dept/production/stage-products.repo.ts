import { db } from '@/server/db'

/**
 * Đọc / ghi cho mục "Sản phẩm đi qua" của hồ sơ công đoạn (B3 bản vẽ
 * EQefhMcfPqMFK5B7L6AdUe, 22/12/2026). Ghi lộ trình cụm đi qua `productProfileRepo`
 * (cùng hàm Lưu định hình ghi ngược lên hồ sơ), không viết lại ở đây.
 */
export type SpUngVien = {
  id: string
  code: string
  name: string
  customer_name: string | null
  locked_at: string | null
}

export type LenhDong = {
  line_id: string
  product_id: string
  lsx_id: string
  lsx_code: string
}

export type ThanhPhanLenh = {
  production_order_line_id: string
  group_code: string | null
  stages: string[] | null
  first_stage: string | null
  final_stage: string | null
}

/** Lệnh còn chạy — cùng nghĩa "lệnh đang chạy" của màn Lộ trình. */
const DANG_CHAY = ['approved', 'in_progress']

export const stageProductsRepo = {
  /** SP có ít nhất một cụm ở hồ sơ — chỉ chúng khai lộ trình theo cụm được. */
  async productsWithClusters(): Promise<SpUngVien[]> {
    const { data, error } = await db()
      .from('technical_product_clusters')
      .select('product_id')
      .range(0, 9999)
    if (error) throw new Error(error.message)
    const ids = [...new Set((data ?? []).map((r) => r.product_id as string))]
    if (!ids.length) return []
    const { data: ps, error: e2 } = await db()
      .from('technical_products')
      .select('id, code, name, customer_name, locked_at')
      .in('id', ids)
      .eq('is_active', true)
    if (e2) throw new Error(e2.message)
    return (ps ?? []) as SpUngVien[]
  },

  /** Cụm của một SP + nhóm vật tư các chi tiết trong cụm. */
  async clustersWithGroups(
    productId: string,
  ): Promise<{ id: string; stages: string[] | null; groups: string[] }[]> {
    const [{ data: cs, error }, { data: ps, error: e2 }] = await Promise.all([
      db()
        .from('technical_product_clusters')
        .select('id, stages')
        .eq('product_id', productId)
        .order('sort_order'),
      db()
        .from('technical_product_parts')
        .select('cluster_id, group_code')
        .eq('product_id', productId)
        .not('cluster_id', 'is', null),
    ])
    if (error) throw new Error(error.message)
    if (e2) throw new Error(e2.message)
    return (cs ?? []).map((c) => ({
      id: c.id as string,
      stages: (c.stages as string[] | null) ?? null,
      groups: [
        ...new Set(
          (ps ?? [])
            .filter((p) => p.cluster_id === c.id && p.group_code)
            .map((p) => p.group_code as string),
        ),
      ],
    }))
  },

  /** Dòng lệnh đang chạy của các SP + bảng chi tiết của chúng. */
  async runningLines(
    productIds: string[],
  ): Promise<{ lines: LenhDong[]; comps: ThanhPhanLenh[] }> {
    if (!productIds.length) return { lines: [], comps: [] }
    const { data, error } = await db()
      .from('production_order_lines')
      .select(
        'id, product_id, production_order_id, production_orders!inner(code, status)',
      )
      .in('product_id', productIds)
      .in('production_orders.status', DANG_CHAY)
    if (error) throw new Error(error.message)
    const lines: LenhDong[] = (data ?? []).map((r) => {
      const o = r.production_orders as unknown as { code: string }
      return {
        line_id: r.id as string,
        product_id: r.product_id as string,
        lsx_id: r.production_order_id as string,
        lsx_code: o.code,
      }
    })
    if (!lines.length) return { lines, comps: [] }
    const { data: cs, error: e2 } = await db()
      .from('production_components')
      .select('production_order_line_id, group_code, stages, first_stage, final_stage')
      .in(
        'production_order_line_id',
        lines.map((l) => l.line_id),
      )
      .range(0, 49999)
    if (e2) throw new Error(e2.message)
    return { lines, comps: (cs ?? []) as ThanhPhanLenh[] }
  },
}
