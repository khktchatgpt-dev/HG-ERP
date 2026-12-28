import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import type { User } from '@/modules/core/users/users.repo'
import { giaCongRepo } from '@/modules/dept/production/gia-cong.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import { isFinishRow } from '@/lib/finish-stages'
import { COT_LUON_BAY } from '@/lib/gd-san-xuat'
import {
  docTuan,
  dungBang,
  ngayTrongTuan,
  tuanMoDau,
  type SlLanGhi,
  type SlNoi,
} from '@/lib/gd-san-luong'
import { soCua, soTheoPhuongAn } from '@/lib/gia-cong-so'
import { shiftIso, vnTodayIso } from '@/lib/local-date'
import { countingOf } from '@/lib/stage-config'

/**
 * SẢN LƯỢNG HẰNG NGÀY của Giám đốc (`/exec/san-luong`) — tầng nạp. Sổ của tổ
 * cộng theo ngày làm; gia công cộng theo ngày nhận hàng về (cùng cách tính `soTheoPhuongAn`
 * với mọi màn gia công). Chỉ đọc.
 */
export type SanLuongNgay = {
  today: string
  /** Bảy ngày của tuần đang xem, từ thứ hai. */
  ngay: string[]
  tuan_truoc: string
  /** null = đang ở tuần này. */
  tuan_sau: string | null
  ghi_cuoi: string | null
  cot: { code: string; label: string; noi: SlNoi[] }[]
  /** Lần ghi gần nhất của từng tổ xưởng (null = chưa ghi lần nào). */
  to_cuoi: { ten: string; cd: string | null; cuoi: string | null }[]
  /** Đã có phiếu gia công nào trong ERP chưa. */
  co_gia_cong: boolean
}

type M<T> = T | T[] | null
const one = <T>(v: M<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type Raw = {
  entry_date: string
  stage: string
  qty: number
  defect_qty: number | null
  production_order_id: string
  team: M<{ name: string }>
  lsx: M<{ code: string }>
  component: M<{
    name: string
    kind: string
    cluster: string | null
    first_stage: string | null
    line: M<{ product_code: string }>
  }>
}

const docSo = (tu: string, den: string) =>
  docHet<Raw>((from, to) =>
    db()
      .from('production_entries')
      .select(
        'entry_date, stage, qty, defect_qty, production_order_id, team:departments(name), lsx:production_orders(code), component:production_components(name, kind, cluster, first_stage, line:production_order_lines(product_code))',
      )
      .gte('entry_date', tu)
      .lte('entry_date', den)
      .order('id')
      .range(from, to),
  )

async function ghiCuoiCuaTo(id: string): Promise<string | null> {
  const { data, error } = await db()
    .from('production_entries')
    .select('entry_date')
    .eq('team_department_id', id)
    .order('entry_date', { ascending: false })
    .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.entry_date ?? null
}

/** Sổ của tổ trong khoảng ngày, mỗi dòng một lần ghi kèm đơn vị đếm. */
export async function soTrong(
  tu: string,
  den: string,
  stages: Awaited<ReturnType<typeof productionRepo.listStages>>,
): Promise<SlLanGhi[]> {
  const finish = countingOf(stages).finish
  return (await docSo(tu, den)).map((e): SlLanGhi => {
    const c = one(e.component)
    const ten = c?.name === DEFAULT_ASSEMBLY_NAME ? 'Cả khung' : (c?.name ?? '')
    const bo =
      c &&
      isFinishRow(
        { kind: c.kind === 'part' ? 'part' : 'assembly', first_stage: c.first_stage },
        finish,
      )
    return {
      ngay: e.entry_date,
      cd: e.stage,
      nguon: 'to',
      noi: one(e.team)?.name ?? 'Chưa ghi tổ',
      don_vi: bo ? 'bộ' : c?.kind === 'assembly' ? 'cụm' : 'chi tiết',
      lsx: { id: e.production_order_id, code: one(e.lsx)?.code ?? '' },
      ma: one(c?.line ?? null)?.product_code ?? '',
      cum: c?.kind === 'part' && c.cluster ? `${ten} (${c.cluster})` : ten,
      qty: Number(e.qty),
      loi: Number(e.defect_qty ?? 0),
    }
  })
}

/** Hàng gia công nhận về trong khoảng ngày; mỗi công đoạn của phương án một dòng. */
export async function giaCongTrong(thuTu: string[]) {
  const dong = await giaCongRepo.linesForPlans('all')
  const plans = new Map(
    (await giaCongRepo.plansByIds([...new Set(dong.map((d) => d.plan_id))])).map(
      (p) => [p.id, p] as const,
    ),
  )
  const ghi = dong.flatMap((d): SlLanGhi[] => {
    const p = plans.get(d.plan_id)
    const so = soCua(soTheoPhuongAn([d]), d.plan_id)
    if (!p || (so.dat <= 0 && so.loi_ve <= 0)) return []
    const khoang = thuTu.slice(thuTu.indexOf(p.stage_from), thuTu.indexOf(p.stage_to) + 1)
    return khoang.map((cd) => ({
      ngay: d.entry_date,
      cd,
      nguon: 'gc',
      noi: p.supplier_name,
      don_vi: p.cluster_name ? 'cụm' : 'bộ',
      lsx: { id: p.production_order_id, code: p.lsx_code },
      ma: p.product_code,
      cum: p.cluster_name ?? 'Cả bộ',
      qty: so.dat,
      loi: so.loi_ve,
    }))
  })
  return { co: dong.length > 0, ghi }
}

export const sanLuongService = {
  async load(user: User, tuan?: string): Promise<SanLuongNgay> {
    await assertAction(user, 'exec.tower.view')
    const today = vnTodayIso()
    const [stages, phong] = await Promise.all([
      productionRepo.listStages(),
      departmentsRepo.list(),
    ])
    const thuTu = stages.map((s) => s.code)
    const nhan = new Map(stages.map((s) => [s.code, s.label]))
    const to = phong.filter((d) => d.stage_code)
    const [cuoi, gc] = await Promise.all([
      Promise.all(to.map((d) => ghiCuoiCuaTo(d.id))),
      giaCongTrong(thuTu),
    ])
    const ghiCuoi = [...cuoi, ...gc.ghi.map((x) => x.ngay)].reduce<string | null>(
      (a, x) => (x && (!a || x > a) ? x : a),
      null,
    )
    const t2 = docTuan(tuan, today) ?? tuanMoDau(ghiCuoi, today)
    const chuNhat = shiftIso(t2, 6)
    const ds = await soTrong(shiftIso(t2, -7), chuNhat, stages)
    ds.push(...gc.ghi)

    const cot = stages
      .map((s) => ({ code: s.code, label: s.label, noi: dungBang(ds, t2, s.code) }))
      .filter(
        (c) => c.noi.length > 0 || (COT_LUON_BAY as readonly string[]).includes(c.code),
      )
    const sau = shiftIso(t2, 7)
    return {
      today,
      ngay: ngayTrongTuan(t2),
      tuan_truoc: shiftIso(t2, -7),
      tuan_sau: sau > today ? null : sau,
      ghi_cuoi: ghiCuoi,
      cot,
      to_cuoi: to.map((d, i) => ({
        ten: d.name,
        cd: nhan.has(d.stage_code!) ? d.stage_code : null,
        cuoi: cuoi[i],
      })),
      co_gia_cong: gc.co,
    }
  },
}
