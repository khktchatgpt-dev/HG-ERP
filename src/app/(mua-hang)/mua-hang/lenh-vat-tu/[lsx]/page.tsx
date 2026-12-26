import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { duocSuaBangKe } from '@/modules/dept/supply/bang-ke-mua.service'
import { loadVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { tongQuanVe } from '@/lib/che-do-vat-tu'
import { ngayGioVn, todayVn } from '@/lib/date-vn'
import {
  CHUA_AI,
  CHUA_AI_LABEL,
  demNguoiMua,
  kqTheoNguoiMua,
  locNguoiMuaVe,
  muaHopLe,
  nguoiTrenDon,
} from '@/lib/nguoi-mua-vat-tu'
import { conNgayToi, tongPhaiLam, tongQuanVtl } from '@/lib/tong-quan-vat-tu'
import { hangCaLenh } from '@/lib/vat-tu-san-pham'
import { tienToChung } from '@/lib/vat-tu-theo-lenh'
import { duongBangKe, duongTo, laUuid, TO_HOI } from '../vtl.shared'
import { TongQuanScreen } from './TongQuanScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Vật tư theo lệnh' }

/**
 * VẬT TƯ THEO LỆNH · màn ① TỔNG QUAN của một lệnh (bản vẽ 7, duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB). Câu màn trả lời: sản phẩm nào còn
 * vướng vật tư, vướng ở nhóm nào. KHÔNG bày từng vật tư — bấm hàng hoặc ô là sang tờ vật
 * tư của sản phẩm (`vat-tu/`). Quyền vào do layout khu Mua hàng gác; màn chỉ xem.
 *
 * Chủ dự án 25/12/2026 chê bản trước "cứ gom hết vào 1 màn": mở lệnh là rơi thẳng vào
 * lưới 16 cột của sản phẩm đầu, không có chỗ nào nói cả lệnh đang vướng ở đâu.
 *
 * Chỉ gửi xuống trình duyệt bảng TÓM TẮT (`tongQuanVtl`), không gửi 182 dòng + 116 vật
 * tư như trang tờ. Số về HÀNG CHƯA VỀ (hai ô đơn Trễ hẹn · Chưa ghi hẹn, hai cột Chưa về ·
 * Trễ hẹn) đếm bằng `tongQuanVe` — đúng hàm của chế độ xem Hàng về ở màn Vật tư (bản rà 8
 * bước 3), trên cùng dữ liệu đã tải; chỉ gồm đơn của vật tư CÓ SỐ CẦN. Trước đó hai ô này
 * đếm mọi đơn của lệnh bằng hàm của trang "Đơn mua & lịch về" và dẫn sang trang ấy.
 *
 * `?mua=` (bản rà 8 bước 4): phần của một người mua — mọi số trên màn đếm lại trên vật tư
 * của người đó (vật tư: người phụ trách đơn gần nhất; đơn chưa về: người phụ trách đơn đó),
 * bằng đúng các hàm trên; số của từng người cộng "Chưa ai" bằng số khi không lọc.
 *
 * `?sp=` / `?tab=` là địa chỉ của các tờ trước khi tách màn — chuyển sang `vat-tu/`.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<{ sp?: string; tab?: string; xem?: string; mua?: string }>
}) {
  const [{ lsx }, q, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  if (!laUuid(lsx)) notFound()
  if (q.tab === 'ra') redirect(`${duongBangKe(lsx)}?tab=${TO_HOI}`)
  const mua = muaHopLe(q.mua)
  if (q.sp || q.tab) redirect(duongTo(lsx, { sp: q.sp, tab: q.tab, xem: q.xem, mua }))
  const today = todayVn()
  const [data, duocSua] = await Promise.all([
    loadVatTuLenh(lsx, { tuHoSo: true }),
    duocSuaBangKe(user),
  ])
  if (!data) notFound()
  const { sp } = data.kq
  // Ô chọn Người mua: số vật tư của cả lệnh theo từng người (mỗi vật tư một lần). Người
  // đang chọn mà lệnh không có vật tư nào vẫn có mặt với số 0.
  const dsMua = demNguoiMua(hangCaLenh({ vatTu: data.kq.vatTu }))
  if (mua && !dsMua.some((x) => x.khoa === mua))
    dsMua.push({
      khoa: mua,
      ten:
        mua === CHUA_AI
          ? CHUA_AI_LABEL
          : (nguoiTrenDon(data.kq.vatTu).find((n) => n.id === mua)?.ten ??
            'Người đang chọn'),
      n: 0,
    })
  return (
    <TongQuanScreen
      key={lsx}
      lenh={{
        id: data.lenh.id,
        code: data.lenh.code,
        coBangKe: sp.some((s) => s.soBk > 0),
        coHoSo: sp.some((s) => s.soDong > 0),
        ngayXuat: data.lenh.ship_date,
        conNgay: conNgayToi(data.lenh.ship_date, today),
      }}
      dsLenh={data.dsLenh.map((l) => ({
        id: l.id,
        code: l.code,
        coBangKe: l.coBangKe,
        coHoSo: l.coHoSo,
        ngayXuat: l.ship_date,
      }))}
      tq={tongQuanVtl(mua ? kqTheoNguoiMua(data.kq, mua) : data.kq)}
      tienTo={tienToChung(sp.map((s) => s.ten))}
      phaiLam={tongPhaiLam(sp)}
      ve={tongQuanVe(data.kq, today, (ds) => locNguoiMuaVe(ds, mua))}
      mua={mua}
      dsMua={dsMua}
      soNgoai={data.kq.ngoai.length}
      capNhat={ngayGioVn(new Date())}
      duocSua={duocSua}
    />
  )
}
