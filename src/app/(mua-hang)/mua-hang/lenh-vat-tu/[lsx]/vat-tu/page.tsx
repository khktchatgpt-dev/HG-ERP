import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { duocSuaBangKe } from '@/modules/dept/supply/bang-ke-mua.service'
import { loadVatTuLenh, quyenHenLai } from '@/modules/dept/supply/vat-tu-lenh.service'
import {
  cheDoBanDau,
  cheDoCua,
  COOKIE_CHE_DO,
  locHenHopLe,
  xepHieuLuc,
  xepHopLe,
} from '@/lib/che-do-vat-tu'
import { ngayGioVn, todayVn } from '@/lib/date-vn'
import { muaHopLe } from '@/lib/nguoi-mua-vat-tu'
import {
  duongBangKe,
  laToKhac,
  laUuid,
  TO_HOI,
  viecHopLe,
  xemHopLe,
} from '../../vtl.shared'
import { VatTuScreen } from './VatTuScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Vật tư theo lệnh' }

/**
 * VẬT TƯ THEO LỆNH · màn ② VẬT TƯ CỦA SẢN PHẨM (bản vẽ 7, duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB). Quyền vào do layout khu Mua hàng
 * gác. Cờ `duocSua` (người soạn được đơn mua) bật ô chọn dòng, nút Đặt thêm và nút Gắn
 * mã ở hàng chưa có mã — quyền thật kiểm lại ở máy chủ lúc ghi.
 *
 * Địa chỉ `[lsx]` trần là màn Tổng quan; hàng và ô của bảng tổng quan dẫn tới đây bằng
 * `?sp=` / `?tab=lenh` / `?xem=` / `?viec=` / `?nhom=`. Bấm một hàng mở trang riêng của vật tư
 * (`[vt]/`), mang theo bộ lọc đang xem.
 *
 * Gửi xuống MỘT lượt cả lệnh (dòng bảng kê + vật tư mức lệnh + đơn ngoài bảng kê): đổi
 * sản phẩm là việc của trình duyệt. Lệnh 6 sản phẩm là 182 dòng + 119 vật tư.
 *
 * Mở đầu: `?sp=` / `?tab=` trên URL; không có thì sản phẩm đầu tiên có số cần (bảng kê
 * mua, hoặc định mức vật tư mua ở hồ sơ sản phẩm); lệnh chưa có số cần nào thì mở danh
 * sách đơn đã đặt cho lệnh. `?tab=ra` là đường dẫn cũ của tờ Cần rà — chuyển sang danh
 * sách Cần hỏi của Bảng kê mua.
 *
 * CHẾ ĐỘ XEM (bản rà 8 bước 3): Cần đặt · Gắn mã · Hàng về · Tất cả. Địa chỉ nói rõ
 * (`?xem=`, `?che=ve`, hay mang bộ lọc khác) thì theo địa chỉ; địa chỉ trần thì mở chế độ
 * người dùng đang dùng lần trước (cookie — máy chủ dựng sẵn, không nhấp nháy).
 *
 * `?mua=` (bản rà 8 bước 4) là phần của một người mua, đi theo mọi chế độ; `?bu=1` (bước 6)
 * bật ô "Tồn kho đủ bù" của chế độ Cần đặt. `toi` nói trước người xem ghi hẹn lại được đơn
 * nào (bước 5) — quyền thật vẫn do route dời hẹn của đơn mua kiểm.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<{
    sp?: string
    tab?: string
    xem?: string
    viec?: string
    nhom?: string
    q?: string
    tre?: string
    che?: string
    hen?: string
    xep?: string
    mua?: string
    bu?: string
  }>
}) {
  const [{ lsx }, q, user, kho] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
    cookies(),
  ])
  if (!laUuid(lsx)) notFound()
  if (q.tab === 'ra') redirect(`${duongBangKe(lsx)}?tab=${TO_HOI}`)
  const [data, duocSua, toi] = await Promise.all([
    loadVatTuLenh(lsx, { tuHoSo: true }),
    duocSuaBangKe(user),
    quyenHenLai(user),
  ])
  if (!data) notFound()
  const { sp, dong, vatTu } = data.kq
  // Sản phẩm đầu tiên có tờ để mở: có bảng kê mua, hoặc hồ sơ có định mức dùng được.
  const dauCoTo = sp.find((s) => s.soDong > 0)
  const toDau = !dauCoTo
    ? 'ngoai'
    : q.sp && sp.some((s) => s.id === q.sp)
      ? q.sp
      : laToKhac(q.tab)
        ? q.tab
        : dauCoTo.id
  // Nhóm trên URL chỉ nhận khi tờ đang mở CÓ nhóm đó — sai thì mở tờ không lọc.
  const coNhom =
    !!q.nhom &&
    (toDau === 'lenh'
      ? vatTu.some((v) => v.nhom === q.nhom)
      : dong.some((d) => d.sp_id === toDau && d.nhom === q.nhom))
  const dau = cheDoBanDau(
    {
      xem: xemHopLe(q.xem),
      ve: q.che === 've',
      coLoc: !!(q.viec || q.nhom || q.q || q.tre || q.hen || q.bu),
    },
    kho.get(COOKIE_CHE_DO)?.value,
  )
  const ngoai = toDau === 'ngoai'
  const cheDo = cheDoCua(dau.xem, dau.ve)
  const xepUrl = xepHopLe(q.xep)
  // Cột xếp trên địa chỉ chỉ nhận khi chế độ đang mở CÓ cột đó.
  const xepDau = xepUrl && xepHieuLuc(xepUrl, cheDo) === xepUrl ? xepUrl : null
  return (
    <VatTuScreen
      key={lsx}
      lenh={{
        id: data.lenh.id,
        code: data.lenh.code,
        coBangKe: sp.some((s) => s.soBk > 0),
      }}
      sp={sp}
      dong={dong}
      vatTu={vatTu}
      ngoai={data.kq.ngoai}
      capNhat={ngayGioVn(new Date())}
      homNay={todayVn()}
      toDau={toDau}
      xemDau={dau.xem}
      viecDau={ngoai || dau.ve ? null : viecHopLe(dau.xem, q.viec)}
      nhomDau={coNhom ? (q.nhom ?? null) : null}
      qDau={ngoai ? '' : (q.q ?? '').slice(0, 80)}
      // Ô "Trễ hẹn" chỉ có ở chế độ Tất cả — chế độ khác không nhận, vì không có ô để tắt.
      treDau={!ngoai && cheDo === 'tat' && q.tre === '1'}
      veDau={!ngoai && dau.ve}
      henDau={!ngoai && dau.ve ? locHenHopLe(q.hen) : 'tat_ca'}
      xepDau={ngoai ? null : xepDau}
      duocSua={duocSua}
      datTheoMa={data.kq.datTheoMa}
      muaDau={ngoai ? null : muaHopLe(q.mua)}
      duBuDau={!ngoai && cheDo === 'dat' && q.bu === '1'}
      toi={toi}
    />
  )
}
