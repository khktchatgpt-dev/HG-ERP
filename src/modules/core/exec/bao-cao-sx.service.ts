import { db } from '@/server/db'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { napSoLenh } from '@/modules/dept/production/so-cong-doan-tong.service'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import {
  congBo,
  docKy,
  gomCongDoan,
  soatHang,
  type BcCongDoan,
  type BcDu,
  type BcKy,
  type BcLech,
  type BcO,
} from '@/lib/gd-bao-cao'
import { boDu } from '@/lib/gd-chi-tiet-ma'
import type { SlLanGhi } from '@/lib/gd-san-luong'
import { COT_LUON_BAY, soNgay } from '@/lib/gd-san-xuat'
import { spThem } from '@/lib/gd-theo-ngay'
import { shiftIso, vnTodayIso } from '@/lib/local-date'
import { giaCongTrong, soTrong } from './san-luong.service'
import { gonTen } from './tien-do-lenh.service'

/**
 * BÁO CÁO TỔNG HỢP SẢN XUẤT của Giám đốc (`/exec/bao-cao-san-xuat`) — tầng nạp. Gồm mọi
 * lệnh đang mở và lệnh đã xong có số ghi trong kỳ. Đếm qua `napSoLenh` nên cùng số với
 * Tiến độ lệnh và Chi tiết mã; mọi số lũy kế tính TỚI HẾT KỲ. Chỉ đọc.
 */
export type BcMa = {
  ma: string
  ten: string
  sl: number
  /** Còn bao nhiêu sản phẩm chưa có bảng chi tiết nên chưa tính vào các ô. */
  chua_bang: number
  o: Record<string, BcO>
}
export type BcLenh = {
  id: string
  code: string
  khach: string | null
  han: string | null
  /** Số ngày tới hạn xuất; null = chưa có hạn hoặc lệnh đã xong. */
  con: number | null
  xong: boolean
  sl: number
  co_lam: boolean
  chua_bang: number
  o: Record<string, BcO>
  ma: BcMa[]
}

export type BaoCaoSx = {
  today: string
  ky: BcKy
  ghi_cuoi: string | null
  cot: { code: string; label: string }[]
  lenh: BcLenh[]
  cong_doan: BcCongDoan[]
  du: BcDu[]
  lech: BcLech[]
  loi: SlLanGhi[]
  /** Số lần ghi sổ trong kỳ. */
  so_lan_ghi: number
  co_gia_cong: boolean
}

async function ghiCuoi(): Promise<string | null> {
  const { data, error } = await db()
    .from('production_entries')
    .select('entry_date')
    .order('entry_date', { ascending: false })
    .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.entry_date ?? null
}

export const baoCaoSxService = {
  async load(user: User, loc: { kieu?: string; ngay?: string }): Promise<BaoCaoSx> {
    await assertAction(user, 'exec.tower.view')
    const today = vnTodayIso()
    const [stages, active, cuoi] = await Promise.all([
      productionRepo.listStages(),
      productionRepo.listActive(),
      ghiCuoi(),
    ])
    const ky = docKy(loc.kieu, loc.ngay, cuoi && cuoi < today ? cuoi : today, today)
    const [soTo, gc] = await Promise.all([
      soTrong(ky.truoc.tu, ky.den, stages),
      giaCongTrong(stages.map((s) => s.code)),
    ])
    const ghi = [
      ...soTo,
      ...gc.ghi.filter((x) => x.ngay >= ky.truoc.tu && x.ngay <= ky.den),
    ]
    const trongKy = ghi.filter((x) => x.ngay >= ky.tu)
    const coLam = new Set(trongKy.map((x) => x.lsx.id))
    const dangMo = new Set(active.map((o) => o.id))
    const daXong = await Promise.all(
      [...coLam].filter((id) => !dangMo.has(id)).map((id) => productionRepo.findById(id)),
    )
    const orders = [...active, ...daXong.flatMap((o) => (o ? [o] : []))]
    const so = await napSoLenh(
      orders.map((o) => o.id),
      true,
    )

    const lam = new Set(ghi.map((x) => x.cd))
    const cot = stages
      .filter(
        (s) => lam.has(s.code) || (COT_LUON_BAY as readonly string[]).includes(s.code),
      )
      .map((s) => ({ code: s.code, label: s.label }))
    const du: BcDu[] = []
    const lech: BcLech[] = []
    const lenh = orders.map((o): BcLenh => {
      const dong = so.dongCua(o.id)
      const ma = [...new Set(dong.map((l) => l.product_code))].map((m): BcMa => {
        const ls = dong.filter((l) => l.product_code === m)
        const tong = (xs: typeof ls) => xs.reduce((a, l) => a + Number(l.qty), 0)
        const sl = tong(ls)
        const slBang = tong(ls.filter((l) => l.comps.length > 0))
        const nay = so
          .hangDen(ls, ky.den)
          .map((h) => (h.ten === DEFAULT_ASSEMBLY_NAME ? { ...h, ten: 'Cả khung' } : h))
        const truoc = so.hangDen(ls, shiftIso(ky.tu, -1))
        const s = soatHang({ lsx: { id: o.id, code: o.code }, ma: m }, nay, cot)
        du.push(...s.du)
        lech.push(...s.lech)
        return {
          ma: m,
          ten: gonTen(ls[0].product_name),
          sl,
          chua_bang: sl - slBang,
          o: Object.fromEntries(
            cot.map((c) => {
              const b = slBang > 0 ? boDu(nay, c.code, slBang) : null
              return [
                c.code,
                {
                  ky: b ? spThem(truoc, nay, c.code, slBang) : null,
                  con: b ? slBang - b.bo : null,
                },
              ]
            }),
          ),
        }
      })
      const xong = !dangMo.has(o.id)
      return {
        id: o.id,
        code: o.code,
        khach: o.customer_name || null,
        han: o.ship_date,
        con: o.ship_date && !xong ? soNgay(today, o.ship_date) : null,
        xong,
        sl: ma.reduce((a, m) => a + m.sl, 0),
        co_lam: coLam.has(o.id),
        chua_bang: ma.reduce((a, m) => a + m.chua_bang, 0),
        o: congBo(ma.map((m) => m.o)),
        ma,
      }
    })
    lenh.sort(
      (a, b) =>
        (a.han ?? '9999').localeCompare(b.han ?? '9999') ||
        a.code.localeCompare(b.code, 'vi'),
    )
    return {
      today,
      ky,
      ghi_cuoi: cuoi,
      cot,
      lenh,
      cong_doan: gomCongDoan(ghi, ky, cot),
      du: du.sort((a, b) => b.du - a.du),
      lech: lech.sort((a, b) => b.lech - a.lech),
      loi: trongKy.filter((x) => x.loi > 0).sort((a, b) => b.ngay.localeCompare(a.ngay)),
      so_lan_ghi: trongKy.length,
      co_gia_cong: gc.co,
    }
  },
}
