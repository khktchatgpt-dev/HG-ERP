import { assertAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, NotFound } from '@/server/http'
import { apChoCua, parseStageMeta, type CountLevel } from '@/lib/stage-config'
import { componentRoute, routeForGroup } from '@/lib/stage-route'
import { ghiDiQua, spDiQuaTheoCongDoan, type SpDiQua } from '@/lib/sp-di-qua'
import { productProfileRepo } from '@/modules/dept/technical/technical.repo'
import { stageConfigRepo } from './stage-config.repo'
import { stageProductsRepo } from './stage-products.repo'
import type { User } from '@/modules/core/users/users.repo'

/** Một lệnh đang chạy có mã này: `co` = bảng chi tiết của lệnh đã có công đoạn; null = lệnh chưa có bảng. */
export type LenhCuaSp = { lsx_id: string; lsx_code: string; co: boolean | null }

export type SpQuaCongDoan = SpDiQua & { lenh: LenhCuaSp[] }

export type StageProductsPayload = {
  cap: CountLevel
  di_qua: SpQuaCongDoan[]
  /** SP có cụm ở hồ sơ, chưa khai qua công đoạn — ô "Thêm mã đi qua". */
  ung_vien: { product_id: string; code: string; name: string; khoa: boolean }[]
}

async function nap(code: string): Promise<StageProductsPayload> {
  const [stages, routes, sps] = await Promise.all([
    stageConfigRepo.listStagesAll(),
    stageConfigRepo.clusterRoutes(),
    stageProductsRepo.productsWithClusters(),
  ])
  const st = stages.find((s) => s.code === code)
  if (!st) throw NotFound('Công đoạn không có trong danh mục')
  const cap = parseStageMeta(st.code, st.meta).count_level
  const ds =
    spDiQuaTheoCongDoan(routes.cums, new Map(routes.sp.map((p) => [p.id, p])))[code] ?? []

  const { lines, comps } = await stageProductsRepo.runningLines(
    ds.map((p) => p.product_id),
  )
  const lenhCua = (productId: string): LenhCuaSp[] => {
    const gap = new Map<string, LenhCuaSp>()
    for (const l of lines.filter((x) => x.product_id === productId)) {
      const cs = comps.filter((c) => c.production_order_line_id === l.line_id)
      const co = cs.length ? cs.some((c) => componentRoute(null, c).includes(code)) : null
      const cu = gap.get(l.lsx_id)
      // Nhiều dòng cùng mã trong một lệnh: thiếu ở một dòng là lệnh còn thiếu.
      gap.set(l.lsx_id, {
        lsx_id: l.lsx_id,
        lsx_code: l.lsx_code,
        co: cu ? (cu.co === false || co === false ? false : (cu.co ?? co)) : co,
      })
    }
    return [...gap.values()].sort((a, b) => a.lsx_code.localeCompare(b.lsx_code))
  }

  const qua = new Set(ds.map((p) => p.product_id))
  return {
    cap,
    di_qua: ds.map((p) => ({ ...p, lenh: lenhCua(p.product_id) })),
    ung_vien: sps
      .filter((p) => !qua.has(p.id))
      .map((p) => ({ product_id: p.id, code: p.code, name: p.name, khoa: !!p.locked_at }))
      .sort((a, b) => a.code.localeCompare(b.code)),
  }
}

/**
 * SẢN PHẨM ĐI QUA một công đoạn — hồ sơ công đoạn (B3 bản vẽ EQefhMcfPqMFK5B7L6AdUe,
 * duyệt Q3 22/12/2026). Thêm / bỏ một mã = sửa lộ trình CỤM ở hồ sơ SP (chỗ Lưu định
 * hình ghi ngược lên), lệnh MỚI theo; lệnh đang chạy giữ bản chụp riêng nên màn bày
 * lệnh nào còn thiếu để người dùng áp ở Lộ trình. Quyền = quyền cấu hình công đoạn.
 */
export const stageProductsService = {
  async get(user: User, code: string): Promise<StageProductsPayload> {
    await assertAction(user, 'production.stage.configure')
    return nap(code)
  },

  async set(
    user: User,
    code: string,
    productId: string,
    them: boolean,
  ): Promise<StageProductsPayload> {
    await assertAction(user, 'production.stage.configure')
    const stages = await stageConfigRepo.listStagesAll()
    const st = stages.find((s) => s.code === code)
    if (!st) throw NotFound('Công đoạn không có trong danh mục')
    if (them && !st.is_active)
      throw BadRequest(`${st.label} đang ngừng dùng — dùng lại trước.`)
    const sp = (await stageProductsRepo.productsWithClusters()).find(
      (p) => p.id === productId,
    )
    if (!sp) throw BadRequest('Sản phẩm chưa chia cụm ở hồ sơ — khai cụm trước.')
    if (sp.locked_at)
      throw BadRequest(`Hồ sơ ${sp.code} đang khoá — mở khoá ở hồ sơ SP rồi làm lại.`)

    const active = stages.filter((s) => s.is_active || s.code === code)
    const metas = new Map(active.map((s) => [s.code, parseStageMeta(s.code, s.meta)]))
    const r = ghiDiQua({
      cums: await stageProductsRepo.clustersWithGroups(productId),
      s: code,
      ten: st.label,
      them,
      capDem: new Map([...metas].map(([k, m]) => [k, m.count_level])),
      apCho: apChoCua({ code, meta: metas.get(code)! }),
      order: active.map((s) => s.code),
      routeForGroup,
    })
    if ('chan' in r) throw BadRequest(r.chan)
    if (r.writes.length) {
      await productProfileRepo.setClusterStages(productId, r.writes)
      await productProfileRepo.markClusterStagesSource(
        r.writes.map((w) => w.id),
        `cong-doan:${code}`,
      )
    }
    return nap(code)
  },
}
