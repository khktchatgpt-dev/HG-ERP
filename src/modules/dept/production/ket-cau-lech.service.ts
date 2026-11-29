import { componentsRepo } from './components.repo'
import { productionRepo } from './production.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { productProfileRepo } from '@/modules/dept/technical/technical.repo'
import {
  coLech,
  gopLech,
  lechKetCau,
  type LechSP,
  type LechTheoSP,
} from '@/lib/lech-ket-cau'

export const ketCauLechService = {
  /**
   * So bảng chi tiết của lệnh với định mức HIỆN TẠI của từng SP. Một SP lặp ở
   * nhiều đợt (dòng lệnh) gộp làm một. Dòng lệnh chưa có bảng thì bỏ qua — chưa
   * ai định hình thì chưa có gì để kể. Chỉ đọc.
   */
  async tinhLech(
    lsxId: string,
  ): Promise<{ lsx: { id: string; code: string }; ds: LechTheoSP[] } | null> {
    const lsx = await productionRepo.findById(lsxId)
    if (!lsx) return null
    const [lines, comps] = await Promise.all([
      lsxLinesRepo.listLines(lsxId),
      componentsRepo.listByLsx(lsxId),
    ])
    const theoDong = new Map<string, typeof comps>()
    for (const c of comps) {
      if (c.kind === 'assembly') continue
      const ds = theoDong.get(c.production_order_line_id) ?? []
      ds.push(c)
      theoDong.set(c.production_order_line_id, ds)
    }

    // Gom dòng lệnh theo SP (khoá = product_id, dòng chưa gắn SP khoá theo mã).
    const theoSP = new Map<
      string,
      { ma: string; ten: string; productId: string | null; bang: (typeof comps)[] }
    >()
    for (const l of lines) {
      const bang = theoDong.get(l.id)
      if (!bang?.length) continue
      const k = l.product_id ?? `ma:${l.product_code}`
      const sp = theoSP.get(k) ?? {
        ma: l.product_code,
        ten: l.name_vi ?? l.product_code,
        productId: l.product_id,
        bang: [],
      }
      sp.bang.push(bang)
      theoSP.set(k, sp)
    }

    const ds: LechTheoSP[] = []
    for (const sp of theoSP.values()) {
      const [parts, clusters] = sp.productId
        ? await Promise.all([
            productProfileRepo.parts(sp.productId),
            productProfileRepo.clusters(sp.productId),
          ])
        : [[], []]
      if (parts.length === 0) {
        ds.push({
          ma: sp.ma,
          ten: sp.ten,
          chuaDinhMuc: true,
          soDong: Math.max(...sp.bang.map((b) => b.length)),
        })
        continue
      }
      const tenCum = new Map(clusters.map((c) => [c.id, c.name]))
      const hoSo = parts.map((p) => ({
        cluster: p.cluster_id ? (tenCum.get(p.cluster_id) ?? null) : null,
        part_name: p.part_name,
        qty: p.qty == null ? null : Number(p.qty),
        group_code: p.group_code ?? null,
        dim_a_mm: p.dim_a_mm ?? null,
        dim_b_mm: p.dim_b_mm ?? null,
        cut_length_mm: p.cut_length_mm ?? null,
      }))
      const lech: LechSP = gopLech(
        sp.bang.map((b) =>
          lechKetCau(
            b.map((c) => ({ ...c, qty_per_unit: Number(c.qty_per_unit) })),
            hoSo,
            clusters.map((c) => c.name),
          ),
        ),
      )
      if (coLech(lech)) ds.push({ ma: sp.ma, ten: sp.ten, chuaDinhMuc: false, lech })
    }
    return { lsx: { id: lsx.id, code: lsx.code }, ds }
  },
}
