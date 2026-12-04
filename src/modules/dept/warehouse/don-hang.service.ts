import type { User } from '@/modules/core/users/users.repo'
import type { KdDonLenh } from '@/lib/kho-don-theo-lenh'
import {
  maCuaDon,
  phieuCuoi,
  type DhKho,
  type DhLenh,
  type DhMa,
} from '@/lib/kho-don-hang'
import { materialsRepo } from './warehouse.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { loadDonTheoLenh } from './don-theo-lenh.service'
import { hangLenhService, type TonLenhAll } from './hang-lenh.service'

const EPS = 1e-6
const CHAY = new Set(['approved', 'in_progress'])

export type DonHangData = {
  /** Lệnh + đơn mua bản gọn (danh sách đếm & lọc ở client bằng `demLenh`). */
  lenh: DhLenh[]
  /** Mọi (đơn hàng, đơn mua) — tab Đơn mua / Phiếu nhập của trang một đơn. */
  rows: KdDonLenh[]
  /** Mã của từng đơn hàng (lsx_id → các mã đã xếp). */
  ma: Record<string, DhMa[]>
}

/** Phía Kho của các đơn hàng: lsx_id → mã (đã về / đã cấp / còn / phần chia). */
function khoTheoDon(t: TonLenhAll): Map<string, DhKho[]> {
  const out = new Map<string, DhKho[]>()
  for (const r of t.rows) {
    const vt = t.vatTu.get(r.material_id)
    if (!vt) continue
    const a = out.get(r.lsx_id) ?? []
    a.push({
      material_id: r.material_id,
      code: vt.code,
      name: vt.name,
      unit: vt.unit,
      ve: r.ve,
      xuat: r.xuat,
      con: r.con,
      chia: r.chia,
    })
    out.set(r.lsx_id, a)
  }
  return out
}

/**
 * KHO · ĐƠN HÀNG — ghép hai nguồn đã có rồi giao cho lõi thuần `lib/kho-don-hang`:
 *  · `loadDonTheoLenh` — đơn mua của từng đơn hàng (đặt, nháp, chờ, trễ, phiếu nhập);
 *  · `hangLenhService.tatCa` — đã về, đã cấp, phần tồn chia cho từng đơn hàng.
 * Danh sách = mọi đơn hàng ĐANG CHẠY + đơn hàng đã xong mà vẫn còn hàng của nó
 * (còn phần chưa cấp) — để "ra kho chưa phiếu" của đơn đã xong không biến mất.
 * `chiDon` = trang một đơn hàng: cùng hàm, lọc một đơn, nên hai trang ra một số.
 * Chỉ đọc: Kho không sửa đơn mua.
 */
export async function loadDonHang(
  user: User,
  today: string,
  chiDon?: string,
): Promise<DonHangData> {
  // Ba nguồn chạy SONG SONG (đo 01/12: mỗi nguồn ~1,3–2,5 s; nối tiếp là ~6 s).
  // Đơn mua của lệnh ĐÃ XONG nạp cùng lúc, rồi chỉ giữ lệnh Kho còn phần chưa cấp.
  const [t, kdChay, kdXong] = await Promise.all([
    hangLenhService.tatCa(user),
    chiDon ? loadDonTheoLenh(today, [chiDon]) : loadDonTheoLenh(today),
    chiDon
      ? null
      : productionRepo.listByStatus(['completed']).then((ls) =>
          ls.length
            ? loadDonTheoLenh(
                today,
                ls.map((l) => l.id),
              )
            : null,
        ),
  ])
  const kho = khoTheoDon(t)
  const lenhTon = new Map(t.lenh.map((l) => [l.id, l]))

  let kd = kdChay
  if (kdXong) {
    const coRoi = new Set(kdChay.lenh.map((l) => l.id))
    const conHang = new Set(
      [...kho]
        .filter(([id, ds]) => !coRoi.has(id) && ds.some((m) => m.con > EPS))
        .map(([id]) => id),
    )
    kd = {
      lenh: [...kdChay.lenh, ...kdXong.lenh.filter((l) => conHang.has(l.id))],
      rows: [...kdChay.rows, ...kdXong.rows.filter((r) => conHang.has(r.lsx_id))],
    }
  }

  /*
    KHO KHÔNG THẤY ĐƠN NHÁP / CHỜ DUYỆT (03/12/2026, chủ dự án: "không hiển thị
    các đơn nháp"): đơn chưa duyệt là việc của Cung ứng, chưa có hàng nào để Kho
    nhận — bỏ ngay ở nguồn để mọi số trên màn Kho (danh sách, tab, vật tư) cùng
    không đếm nó.
  */
  kd = { ...kd, rows: kd.rows.filter((r) => r.tinh !== 'chua_dat') }

  const rowsTheoDon = new Map<string, KdDonLenh[]>()
  for (const r of kd.rows)
    rowsTheoDon.set(r.lsx_id, [...(rowsTheoDon.get(r.lsx_id) ?? []), r])

  // Nhóm vật tư theo mã — cho lọc "Nhóm của tôi" / một nhóm (0305 phụ trách nhóm).
  const nhomTheoMa = await materialsRepo.nhomTheoMa([
    ...new Set([
      ...kd.rows.flatMap((r) => r.dong.map((d) => d.ma)),
      ...[...kho.values()].flat().map((k) => k.code),
    ]),
  ])

  const ma: Record<string, DhMa[]> = {}
  const lenh: DhLenh[] = kd.lenh.map((l) => {
    const rows = rowsTheoDon.get(l.id) ?? []
    const ds = maCuaDon(rows, kho.get(l.id) ?? [], nhomTheoMa)
    ma[l.id] = ds
    const lt = lenhTon.get(l.id)
    const status = lt?.status ?? null
    return {
      id: l.id,
      code: l.code,
      ship_date: l.ship_date,
      khach: l.khach ?? lt?.khach ?? null,
      chay: status ? CHAY.has(status) : true,
      status,
      phieu_cuoi: phieuCuoi(rows),
      dons: rows.map((r) => ({
        po_id: r.po_id,
        po_code: r.po_code,
        supplier: r.supplier,
        tinh: r.tinh,
        tre: r.tre,
        nhoms: [
          ...new Set(
            r.dong.map((d) => nhomTheoMa.get(d.ma)).filter((n): n is string => !!n),
          ),
        ],
      })),
      ra: ds.filter((m) => m.tinh === 'ra_kho').map((m) => m.nhom),
    }
  })
  return { lenh, rows: kd.rows, ma }
}
