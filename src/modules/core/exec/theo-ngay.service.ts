import { db } from '@/server/db'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { napSoLenh } from '@/modules/dept/production/so-cong-doan-tong.service'
import type { HangDem } from '@/lib/dem-gop-dot'
import { COT_LUON_BAY } from '@/lib/gd-san-xuat'
import { docKhoang, dungTheoNgay, spThem, type TnLenh } from '@/lib/gd-theo-ngay'
import { shiftIso, vnTodayIso } from '@/lib/local-date'
import { giaCongTrong, soTrong } from './san-luong.service'
import { gonTen } from './tien-do-lenh.service'

/**
 * SẢN LƯỢNG THEO NGÀY của Giám đốc (`/exec/san-luong/theo-ngay`) — tầng nạp. Số đã ghi lấy
 * cùng nguồn với bảng tuần; sản phẩm đủ thêm đếm qua `napSoLenh` như Tiến độ lệnh. Chỉ đọc.
 */
export type TheoNgay = {
  today: string
  tu: string
  den: string
  /** Lọc đang áp dụng; '' = không lọc. */
  lenh: string
  ma: string
  chon_lenh: { id: string; code: string }[]
  /** Mã của lệnh đang chọn. */
  chon_ma: { code: string; ten: string }[]
  cot: { code: string; label: string }[]
  dong: TnLenh[]
  /** Ngày gần nhất trước kỳ có sổ (theo lệnh đang chọn). */
  truoc: string | null
  /** Ngày gần nhất sau kỳ có sổ. */
  sau: string | null
  /** Đã có phiếu gia công nào trong ERP chưa. */
  co_gia_cong: boolean
}

/** Ngày có sổ gần nhất về một phía của mốc, trong các lệnh đang chọn. */
async function ngayCoSo(lenh: string, moc: string, phia: 'truoc' | 'sau') {
  let q = db().from('production_entries').select('entry_date')
  if (lenh) q = q.eq('production_order_id', lenh)
  q = phia === 'truoc' ? q.lt('entry_date', moc) : q.gt('entry_date', moc)
  const { data, error } = await q
    .order('entry_date', { ascending: phia === 'sau' })
    .limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.entry_date ?? null
}

export const theoNgayService = {
  async load(
    user: User,
    loc: { tu?: string; den?: string; lenh?: string; ma?: string },
  ): Promise<TheoNgay> {
    await assertAction(user, 'exec.tower.view')
    const today = vnTodayIso()
    const [stages, active] = await Promise.all([
      productionRepo.listStages(),
      productionRepo.listActive(),
    ])
    // Lệnh trên địa chỉ có thể đã xong nên không nằm trong danh sách đang mở.
    const chon = loc.lenh
      ? (active.find((o) => o.id === loc.lenh) ??
        (/^[0-9a-f-]{36}$/i.test(loc.lenh)
          ? await productionRepo.findById(loc.lenh)
          : null))
      : null
    const lenh = chon?.id ?? ''
    const chonNgay = docKhoang(loc.tu, loc.den, today)
    const mac = chonNgay ? null : await ngayCoSo(lenh, shiftIso(today, 1), 'truoc')
    const ky = chonNgay ?? { tu: mac ?? today, den: mac ?? today }

    const [soTo, gc, truoc, sau] = await Promise.all([
      soTrong(ky.tu, ky.den, stages),
      giaCongTrong(stages.map((s) => s.code)),
      ngayCoSo(lenh, ky.tu, 'truoc'),
      ngayCoSo(lenh, ky.den, 'sau'),
    ])
    const trongKy = [
      ...soTo,
      ...gc.ghi.filter((x) => x.ngay >= ky.tu && x.ngay <= ky.den),
    ].filter((x) => !lenh || x.lsx.id === lenh)
    const ids = [...new Set([...(lenh ? [lenh] : []), ...trongKy.map((x) => x.lsx.id)])]
    const so = await napSoLenh(ids, true)

    const dongCua = new Map(ids.map((id) => [id, so.dongCua(id)] as const))
    const maCua = (dongCua.get(lenh) ?? []).map(
      (l) => [l.product_code, gonTen(l.product_name)] as const,
    )
    const chon_ma = [...new Map(maCua)].map(([code, ten]) => ({ code, ten }))
    const ma = chon_ma.some((m) => m.code === loc.ma) ? loc.ma! : ''
    const ds = ma ? trongKy.filter((x) => x.ma === ma) : trongKy

    const theoMa = new Map<
      string,
      {
        truoc: HangDem[]
        sau: HangDem[]
        slBang: number
        sl: number
        ten: string
        dv: string
      }
    >()
    for (const x of ds) {
      const k = `${x.lsx.id}|${x.ma}`
      if (theoMa.has(k)) continue
      const ls = (dongCua.get(x.lsx.id) ?? []).filter((l) => l.product_code === x.ma)
      const tong = (xs: typeof ls) => xs.reduce((a, l) => a + Number(l.qty), 0)
      theoMa.set(k, {
        truoc: so.hangDen(ls, shiftIso(ky.tu, -1)),
        sau: so.hangDen(ls, ky.den),
        slBang: tong(ls.filter((l) => l.comps.length > 0)),
        sl: tong(ls),
        ten: ls[0] ? gonTen(ls[0].product_name) : '',
        dv: ls[0]?.unit?.trim() || 'cái',
      })
    }
    const dong = dungTheoNgay(
      ds,
      (id, m) => {
        const t = theoMa.get(`${id}|${m}`)!
        return { ten: t.ten, sl: t.sl, don_vi: t.dv }
      },
      (id, m, cd) => {
        const t = theoMa.get(`${id}|${m}`)!
        return spThem(t.truoc, t.sau, cd, t.slBang)
      },
    )
    const lam = new Set(ds.map((x) => x.cd))
    const chon_lenh = [...active, ...(chon ? [chon] : [])].map((o) => ({
      id: o.id,
      code: o.code,
    }))
    return {
      today,
      ...ky,
      lenh,
      ma,
      chon_lenh: [...new Map(chon_lenh.map((o) => [o.id, o])).values()].sort((a, b) =>
        a.code.localeCompare(b.code, 'vi'),
      ),
      chon_ma,
      cot: stages
        .filter(
          (s) => lam.has(s.code) || (COT_LUON_BAY as readonly string[]).includes(s.code),
        )
        .map((s) => ({ code: s.code, label: s.label })),
      dong,
      truoc,
      sau,
      co_gia_cong: gc.co,
    }
  },
}
