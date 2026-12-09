import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { laTruongKho } from '@/modules/dept/warehouse/stocktakes.service'
import { hangLenhService } from '@/modules/dept/warehouse/hang-lenh.service'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import {
  gan,
  giaTriTonService,
  locRo,
} from '@/modules/dept/warehouse/gia-tri-ton.service'
import { tatCaCoTon } from '@/modules/dept/warehouse/ton-co-ton'
import { materialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'
import { todayVn } from '@/lib/date-vn'
import {
  RO_LENH,
  cuaLenhTheoMa,
  giuChoLenhKhac,
  lenhXong,
  roCuaLenh,
  tomTatLenh,
  type RoLenh,
} from '@/lib/kho-ton-lenh'
import { TonKhoScreen } from './TonKhoScreen'
import { TonLenhScreen } from './TonLenhScreen'
import { docBoLocTon } from './bo-loc'
import type { CuaLenh, LenhDong, MaChiTiet } from './ton-lenh.shared'

export const metadata = { title: 'Kho · Tồn kho' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50
const EPS = 1e-6

/**
 * TỒN KHO — `/warehouse/ton` (Bước 3 Kho, `docs/kho-buoc-3-ton-kho.md`), thêm
 * chế độ THEO LỆNH ở Kho đợt 2 · B5 (`?xem=lenh`, bản vẽ
 * https://claude.ai/artifact/L2FFuzCdLzMPzQJ7ULUprF).
 *
 * Theo mã: `stockService.listStockPage` lọc và phân trang Ở SERVER, tìm không
 * dấu, đếm các rổ cùng bộ lọc, `available` = dùng được − giữ cho lệnh đã duyệt.
 * B5 thêm cột "Của lệnh" + rổ "Tồn chung" — cùng nguồn chia tồn với Theo lệnh.
 *
 * Theo lệnh: `hangLenhService.tatCa` (một lượt mọi lệnh, ~2 s đo 12/10) — cùng
 * hàm với hộp "Lấy hàng của lệnh" ở phiếu xuất, nên hai màn ra cùng một số.
 *
 * MỌI BỘ LỌC NẰM TRÊN URL (chế độ · rổ · tìm · nhóm · trang · lệnh đang mở).
 */
export default async function TonKhoPage({
  searchParams,
}: {
  searchParams: Promise<{
    ro?: string
    q?: string
    nhom?: string
    trang?: string
    xem?: string
    lenh?: string
  }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams

  if (sp.xem === 'lenh') {
    const t = await hangLenhService.tatCa(user)
    const today = todayVn()
    const byId = new Map(t.lenh.map((l) => [l.id, l]))
    const giu = giuChoLenhKhac(t.rows, byId)
    const tt = tomTatLenh(t.rows, t.lenh)
    const coDong = new Set(tt.map((x) => x.lenh.id))
    const lenh: LenhDong[] = tt.map((x) => ({
      id: x.lenh.id,
      code: x.lenh.code,
      khach: x.lenh.khach,
      xong: lenhXong(x.lenh),
      status: x.lenh.status,
      ship_date: x.lenh.ship_date,
      // Mốc UTC → ngày VN (bẫy: cắt chuỗi ISO là lùi một ngày sau 17 giờ).
      xuat_cuoi: x.lenh.xuat_cuoi ? todayVn(new Date(x.lenh.xuat_cuoi)) : null,
      ma_ve: x.ma_ve,
      xuat_du: x.xuat_du,
      con_kho: x.con_kho,
      thieu: x.thieu,
      het: x.het,
      ro: roCuaLenh(x, today),
    }))
    const chiTiet: MaChiTiet[] = t.rows
      .filter((r) => r.ve > EPS && coDong.has(r.lsx_id))
      .map((r) => {
        const vt = t.vatTu.get(r.material_id)
        return {
          ...r,
          code: vt?.code ?? '?',
          name: vt?.name ?? '(vật tư không còn trong danh mục)',
          unit: vt?.unit ?? '',
          ton: Math.max(0, t.ton.get(r.material_id) ?? 0),
          chung: giu.get(r.lsx_id)?.get(r.material_id) ?? [],
        }
      })
    const ro: RoLenh = (RO_LENH as readonly string[]).includes(sp.ro ?? '')
      ? (sp.ro as RoLenh)
      : 'con'
    const mo = sp.lenh && coDong.has(sp.lenh) ? sp.lenh : null
    return <TonLenhScreen lenh={lenh} chiTiet={chiTiet} ro={ro} mo={mo} today={today} />
  }

  const { q, ro, roMacDinh, pv, nhomMacDinh, nhomHieuLuc, nhom } = await docBoLocTon(
    user,
    sp,
  )
  const trang = Math.max(1, Number(sp.trang) || 1)

  // Chia tồn cho lệnh chạy SONG SONG với trang tồn; rổ "Tồn chung" chờ nó.
  const tatCa = hangLenhService.tatCa(user)
  /*
    GIÁ TRỊ TỒN (B1, bản vẽ SWXCvdRe… duyệt 02/12/2026): đủ tập mã có tồn khớp
    tìm/nhóm + bảng giá bình quân của Báo cáo tháng, song song với phần còn lại.
    Rổ "Chưa có giá" lọc trong bộ nhớ trên tập đó; listStockPage chỉ nạp đúng
    các mã của trang (`ids`) để giữ chỗ / còn dùng vẫn tính như mọi rổ.
  */
  const coTon = tatCaCoTon({ q, group_name: nhom })
  const giaP = Promise.all([giaTriTonService.bangGia(user), coTon]).then(([bg, rows]) => {
    const coTonGia = rows.map((r) => gan(r, bg.gia.get(r.material_id)))
    return { bg, coTonGia, chuaGia: locRo(coTonGia, 'chua_gia') }
  })
  const [res, taxonomy, t, laTruong, canEdit, gia, coTheSuaGia] = await Promise.all([
    stockService.listStockPage(user, {
      q,
      group_name: nhom,
      bucket: ro === 'chua_gia' ? 'all' : ro,
      page: ro === 'chua_gia' ? 1 : trang,
      page_size: PAGE_SIZE,
      cuaLenh: tatCa.then(
        (x) => new Set(x.rows.filter((r) => r.chia > EPS).map((r) => r.material_id)),
      ),
      coTon,
      ids:
        ro === 'chua_gia'
          ? giaP.then((g) =>
              g.chuaGia
                .slice((trang - 1) * PAGE_SIZE, trang * PAGE_SIZE)
                .map((r) => r.material_id),
            )
          : undefined,
    }),
    materialTaxonomy(),
    tatCa,
    // Cập nhật số thực tế ngay trong khung mã (28/10/2026): trưởng kho đổi tồn ngay.
    laTruongKho(user),
    user.role === 'admin'
      ? Promise.resolve(true)
      : canAction(user, 'warehouse.stock.write'),
    giaP,
    giaTriTonService.coTheSuaGia(user),
  ])
  // Tổng theo ĐÚNG rổ + tìm + nhóm đang xem (cả rổ, không chỉ trang này).
  const tong = giaTriTonService.tong(locRo(gia.coTonGia, ro, res.tapIds))
  const total = ro === 'chua_gia' ? gia.chuaGia.length : res.total
  const counts = { ...res.counts, chua_gia: gia.chuaGia.length }

  const theoMa = cuaLenhTheoMa(t.rows, new Map(t.lenh.map((l) => [l.id, l])))
  const cuaLenh: Record<string, CuaLenh> = {}
  for (const r of res.rows) {
    const c = theoMa.get(r.material_id)
    if (c) cuaLenh[r.material_id] = c
  }

  return (
    <TonKhoScreen
      rows={res.rows.map((r) => {
        const g = gan(r, gia.bg.gia.get(r.material_id))
        return {
          material_id: r.material_id,
          code: r.code,
          name: r.name,
          unit: r.unit,
          qty_ok: r.qty_ok,
          on_hand: r.on_hand,
          qty_qc: r.qty_qc,
          qty_blocked: r.qty_blocked,
          reserved: r.reserved,
          available: r.available,
          shelf_location: r.shelf_location,
          is_low: r.is_low,
          min_stock: r.min_stock,
          don_gia: g.don_gia,
          gia_tri: g.gia_tri,
          nguon: g.nguon,
        }
      })}
      tong={{ ...tong, homNay: gia.bg.homNay }}
      cuaLenh={cuaLenh}
      counts={counts}
      total={total}
      trang={trang}
      soTrang={Math.max(1, Math.ceil(total / PAGE_SIZE))}
      ro={ro}
      q={sp.q ?? ''}
      nhom={nhomHieuLuc === 'tat-ca' ? '' : nhomHieuLuc}
      nhomMacDinh={nhomMacDinh}
      roMacDinh={roMacDinh}
      soNhomToi={pv.nhom ? (pv.nhom.in?.length ?? null) : undefined}
      nhomOptions={taxonomy.groups.map((g) => g.name)}
      laTruong={laTruong}
      canEdit={canEdit}
      coTheSuaGia={coTheSuaGia}
    />
  )
}
