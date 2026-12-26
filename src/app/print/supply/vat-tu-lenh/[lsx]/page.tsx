import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { loadVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { ngayGioVn, todayVn } from '@/lib/date-vn'
import { VTL_LOC_LABEL } from '@/lib/vat-tu-theo-lenh'
import {
  chuLocVeXuat,
  chuLocXuat,
  kqXuatTheoMua,
  toVeXuatVtl,
  toXuatVtl,
  yeuCauXuat,
  type ThamSoXuat,
} from '@/lib/vat-tu-xuat'
import { PrintPage } from '../../../PrintSheet'
import { BangDonHang } from './bang-don-hang'
import { BangHop } from './bang-hop'

// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const RONG =
  'Không có vật tư nào để in — lệnh chưa có số cần, hoặc bộ lọc đang chọn không khớp hàng nào. Quay lại màn Vật tư, bỏ lọc rồi in lại.'
const RONG_VE =
  'Không có đơn nào đang chờ hàng về khớp bộ lọc đang chọn. Quay lại màn Vật tư, bỏ lọc rồi in lại.'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'In · Vật tư theo lệnh' }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * IN VẬT TƯ CỦA LỆNH (bản vẽ 7, tính năng 14 — 25/12/2026). Mỗi sản phẩm một trang;
 * `?sp=<id>` in riêng một sản phẩm, `?tab=lenh` in tờ Cả lệnh. Bộ lọc của màn Vật tư đi
 * theo (đọc bằng `yeuCauXuat` — cùng hàm với route Excel): giấy in ra đúng những hàng đang
 * bày trên màn. Hàng lấy từ `toXuatVtl` / `toVeXuatVtl` — cùng hàm với lưới màn và file Excel.
 *
 * Hai mẫu giấy (bản rà 8 bước 8, 26/12/2026):
 *   · BẢNG HỌP (mọi chế độ vật tư) — có cột Ghi chú in sẵn ghi chú mới nhất của lệnh, phần
 *     còn lại của ô để viết tay;
 *   · DANH SÁCH ĐÔN HÀNG (`?che=ve`) — mỗi vật tư trên mỗi đơn một hàng, gom theo nhà cung
 *     cấp, có cột "Hẹn mới" để ghi lúc gọi.
 * `?mua=` in phần của một người mua.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string }>
  searchParams: Promise<ThamSoXuat>
}) {
  const [{ lsx }, q, user] = await Promise.all([
    params,
    searchParams,
    authService.currentUser(),
  ])
  if (!user) redirect('/login')
  if (!UUID.test(lsx)) notFound()
  const data = await loadVatTuLenh(lsx, { tuHoSo: true })
  if (!data) notFound()
  const homNay = todayVn()
  const yc = yeuCauXuat(q, data.kq.vatTu)
  const chon =
    q.sp && data.kq.sp.some((s) => s.id === q.sp)
      ? q.sp
      : q.tab === 'lenh'
        ? 'lenh'
        : 'sp'
  const ma = data.lenh.code.replace(/[^\w-]+/g, '-')
  const capNhat = ngayGioVn(new Date())
  const cuaAi = yc.tenMua ? `người mua: ${yc.tenMua}` : ''
  const duoi = Object.entries(q)
    .filter((x): x is [string, string] => typeof x[1] === 'string' && x[1] !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&')
  const excel = `/api/dept/supply/vat-tu-lenh/${lsx}/excel${duoi ? `?${duoi}` : ''}`

  if (yc.ve) {
    // Hàng về luôn là MỘT tờ: của sản phẩm đang xem, không thì của cả lệnh.
    const t = toVeXuatVtl(
      data.kq,
      homNay,
      chon === 'sp' ? 'lenh' : chon,
      yc.locVe,
      yc.mua,
    )
    return (
      <PrintPage
        orientation="landscape"
        maxWidth="max-w-[1180px]"
        exportHref={excel}
        pdfName={`don-hang-lenh-${ma}`}
      >
        {!t || t.n === 0 ? (
          <p className="py-10 text-center">{RONG_VE}</p>
        ) : (
          <BangDonHang
            t={t}
            lenh={data.lenh.code}
            capNhat={capNhat}
            loc={[chuLocVeXuat(yc.locVe), cuaAi].filter(Boolean).join(' · ')}
          />
        )}
      </PrintPage>
    )
  }

  const to = toXuatVtl(kqXuatTheoMua(data.kq, yc.mua), homNay, chon, yc.loc).filter(
    (t) => t.n > 0,
  )
  return (
    <PrintPage
      orientation="landscape"
      maxWidth="max-w-[1180px]"
      exportHref={excel}
      pdfName={`vat-tu-lenh-${ma}`}
    >
      {to.length === 0 && <p className="py-10 text-center">{RONG}</p>}
      {to.map((t, i) => (
        <BangHop
          key={t.khoa}
          t={t}
          lenh={data.lenh.code}
          capNhat={capNhat}
          loc={[chuLocXuat(yc.loc, VTL_LOC_LABEL), cuaAi].filter(Boolean).join(' · ')}
          sangTrang={i > 0}
        />
      ))}
    </PrintPage>
  )
}
