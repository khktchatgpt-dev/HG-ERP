import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { duocSuaBangKe } from '@/modules/dept/supply/bang-ke-mua.service'
import {
  loadVatTuLenh,
  nccCuaDonMua,
  quyenHenLai,
} from '@/modules/dept/supply/vat-tu-lenh.service'
import type { LichSuDong } from '@/lib/bang-ke-mua-sua'
import {
  cheDoCua,
  chuXep,
  dongVeCua,
  hangBay,
  hangVeBay,
  locHenHopLe,
  xepHieuLuc,
  xepHopLe,
} from '@/lib/che-do-vat-tu'
import { nccGanNhatDon } from '@/lib/che-do-vat-tu'
import { ngayGioVn, todayVn } from '@/lib/date-vn'
import { locNguoiMua, locNguoiMuaVe, muaHopLe } from '@/lib/nguoi-mua-vat-tu'
import { hangCaLenh, hangCuaSp, khoaTheoThuTu, type LocHang } from '@/lib/vat-tu-san-pham'
import { tenTabVtl, tienToChung } from '@/lib/vat-tu-theo-lenh'
import { duongVatTu, laUuid, viecHopLe, xemHopLe, type LocUrl } from '../../../vtl.shared'
import { MotVatTuScreen } from './MotVatTuScreen'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Một vật tư trong lệnh' }

/**
 * VẬT TƯ THEO LỆNH · màn ③ MỘT VẬT TƯ TRONG LỆNH (bản vẽ 7, duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB). Trang riêng có địa chỉ: `vt` là
 * khoá của vật tư mức lệnh (id dòng bảng kê đầu của nó).
 *
 * Tham số lọc trên URL là bộ lọc của màn Vật tư lúc bấm sang (`sp` | `tab`, `xem`,
 * `viec`, `nhom`, `q`, `tre`; chế độ Hàng về `che=ve` + `hen`; cột đang xếp `xep`). Trang
 * lọc và XẾP lại bằng ĐÚNG hàm của màn đó (`hangBay` / `hangVeBay`) để biết vật tư này
 * đứng thứ mấy và cái trước / sau là gì; lối quay về mang nguyên bộ lọc. Ở chế độ Hàng về
 * một vật tư có thể nằm trên nhiều đơn (nhiều dòng) — trước / sau đi theo VẬT TƯ, mỗi cái
 * một lần, theo dòng đầu của nó. Vật tư không
 * còn nằm trong tập lọc (mở thẳng bằng địa chỉ, hoặc vừa đổi tình trạng) thì đi theo cả
 * sản phẩm, rồi cả lệnh — không bao giờ mất nút trước / sau.
 *
 * Số liệu chỉ XEM: sửa định mức là việc của trang Bảng kê mua (hay hồ sơ sản phẩm). Ghi
 * được tại đây: ghi chú và dấu "không phải đặt" của riêng lệnh này (0332), gắn mã cho
 * vật tư chưa có mã (bản rà 8 bước 2 — ghi qua đường lưu của Bảng kê mua), và ghi hẹn lại
 * cho một đơn (bước 5 — ghi qua route dời hẹn của đơn mua).
 *
 * `mua` / `bu` (bước 4, 6) là hai ô lọc của màn Vật tư lúc bấm sang: trước / sau đi trong
 * đúng tập đó. Nhà cung cấp ở ô thông tin (bước 7) là của đơn đã gửi gần nhất.
 *
 * Khoá là id DÒNG ĐẦU của vật tư, nên vừa gắn mã mà vật tư gom vào một vật tư đứng trước
 * (cùng mã) thì khoá cũ hết đúng: trang chuyển sang vật tư đang chứa dòng đó, không 404.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lsx: string; vt: string }>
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
    muc?: string
  }>
}) {
  const [{ lsx, vt }, q, user] = await Promise.all([
    params,
    searchParams,
    authService.requirePageUser(),
  ])
  if (!laUuid(lsx)) notFound()
  const [data, duocSua, toiHen] = await Promise.all([
    loadVatTuLenh(lsx, { tuHoSo: true }),
    duocSuaBangKe(user),
    quyenHenLai(user),
  ])
  if (!data) notFound()
  const mua = muaHopLe(q.mua)
  let khoa = vt
  try {
    khoa = decodeURIComponent(vt)
  } catch {
    // Chuỗi không giải mã được thì dùng nguyên — không khớp vật tư nào thì 404 ở dưới.
  }
  const { sp, dong, vatTu } = data.kq
  const v = vatTu.find((x) => x.key === khoa)
  if (!v) {
    const moi = dong.find((d) => d.id === khoa)?.vt
    if (!moi || !vatTu.some((x) => x.key === moi)) notFound()
    const xemCu = xemHopLe(q.xem)
    const duong = duongVatTu(lsx, moi, {
      sp: q.sp ?? null,
      tab: q.tab ?? null,
      xem: q.che === 've' ? null : xemCu,
      viec: viecHopLe(xemCu, q.viec),
      nhom: q.nhom ?? null,
      q: q.q?.slice(0, 80) || null,
      tre: q.tre === '1' || null,
      che: q.che === 've' ? 've' : null,
      hen: q.hen ?? null,
      xep: chuXep(xepHopLe(q.xep)),
      mua,
      bu: q.bu === '1' || null,
    })
    const muc = q.muc === 'ghi-chu' || q.muc === 'lich-su' ? q.muc : null
    redirect(muc ? `${duong}${duong.includes('?') ? '&' : '?'}muc=${muc}` : duong)
  }

  const homNay = todayVn()
  const spLoc = q.sp ? (sp.find((s) => s.id === q.sp) ?? null) : null
  const tenGon = tenTabVtl(
    sp.map((s) => s.ten),
    40,
  )
  // Ba tập, hẹp tới rộng: đúng bộ lọc đang xem → cả sản phẩm (hay cả lệnh) → cả lệnh.
  const hangTo = spLoc ? hangCuaSp({ dong, vatTu }, spLoc.id) : hangCaLenh({ vatTu })
  const xem = xemHopLe(q.xem) ?? 'tat_ca'
  const ve = q.che === 've'
  const boLoc: LocHang = {
    xem,
    viec: viecHopLe(xem, q.viec),
    nhom: q.nhom ?? '',
    q: (q.q ?? '').slice(0, 80),
    tre: q.tre === '1',
    // Cùng điều kiện với màn Vật tư: "Tồn kho đủ bù" chỉ có nghĩa ở chế độ Cần đặt.
    duBu: !ve && xem === 'con' && q.bu === '1',
  }
  const noi = spLoc
    ? { sp: spLoc.id, tab: null, ten: tenGon[sp.indexOf(spLoc)] }
    : { sp: null, tab: 'lenh', ten: 'Cả lệnh' }
  // Chế độ và cột xếp lúc bấm sang: cột không có ở chế độ đó thì bỏ, dùng thứ tự mặc định.
  const xepUrl = xepHopLe(q.xep)
  const xep = xepUrl && xepHieuLuc(xepUrl, cheDoCua(xem, ve)) === xepUrl ? xepUrl : null
  const hen = locHenHopLe(q.hen)
  const dangLoc: { ds: string[]; loc: LocUrl } = ve
    ? {
        ds: [
          ...new Set(
            hangVeBay(
              locNguoiMuaVe(dongVeCua(hangTo, homNay), mua),
              { nhom: boLoc.nhom, q: boLoc.q, hen },
              xep,
            ).dong.map((r) => r.v.key),
          ),
        ],
        loc: {
          sp: noi.sp,
          tab: noi.tab,
          che: 've',
          hen: hen === 'tat_ca' ? null : hen,
          nhom: boLoc.nhom || null,
          q: boLoc.q.trim() || null,
          xep: chuXep(xep),
          mua,
        },
      }
    : {
        ds: khoaTheoThuTu(hangBay(locNguoiMua(hangTo, mua), boLoc, xep, homNay).hang),
        loc: {
          sp: noi.sp,
          tab: noi.tab,
          xem: xemHopLe(q.xem),
          viec: boLoc.viec ?? null,
          nhom: boLoc.nhom || null,
          q: boLoc.q.trim() || null,
          tre: boLoc.tre || null,
          xep: chuXep(xep),
          mua,
          bu: boLoc.duBu || null,
        },
      }
  const thu: { ds: string[]; loc: LocUrl; ten: string }[] = [
    { ...dangLoc, ten: noi.ten },
    // Hai tập rộng là MỌI hàng của tờ: lối quay về nói rõ chế độ Tất cả, không để màn mở
    // chế độ đã nhớ (ở đó vật tư này có thể không có mặt).
    {
      ds: khoaTheoThuTu(hangTo),
      loc: { sp: noi.sp, tab: noi.tab, xem: 'tat_ca' },
      ten: noi.ten,
    },
    {
      ds: khoaTheoThuTu(hangCaLenh({ vatTu })),
      loc: { tab: 'lenh', xem: 'tat_ca' },
      ten: 'Cả lệnh',
    },
  ]
  const tap = thu.find((t) => t.ds.includes(v.key)) ?? thu[2]
  const i = tap.ds.indexOf(v.key)

  const dongVt = dong.filter((d) => d.vt === v.key)
  const lichSu: Record<string, LichSuDong[]> | null = data.lichSu
    ? Object.fromEntries(dongVt.map((d) => [d.id, data.lichSu?.[d.id] ?? []]))
    : null
  // Nhà cung cấp của đơn đã gửi gần nhất (không có thì đơn nháp gần nhất) — ô thông tin.
  const donNcc = nccGanNhatDon(v)
  const ncc = donNcc ? await nccCuaDonMua(donNcc.po_id) : null

  return (
    <MotVatTuScreen
      key={v.key}
      lenh={{
        id: data.lenh.id,
        code: data.lenh.code,
        coBangKe: sp.some((s) => s.soBk > 0),
      }}
      v={v}
      dong={dongVt}
      spTheoId={Object.fromEntries(
        sp.map((s, k) => [s.id, { ten: s.ten, gon: tenGon[k], sl: s.sl, dvt: s.dvt }]),
      )}
      tienTo={tienToChung(sp.map((s) => s.ten))}
      lichSu={lichSu}
      viTri={{
        i,
        n: tap.ds.length,
        truoc: tap.ds[i - 1] ?? null,
        sau: tap.ds[i + 1] ?? null,
      }}
      locUrl={tap.loc}
      tenVe={tap.ten}
      spDang={spLoc?.id ?? null}
      mucDau={q.muc === 'ghi-chu' || q.muc === 'lich-su' ? q.muc : 'tong-quan'}
      homNay={homNay}
      capNhat={ngayGioVn(new Date())}
      duocSua={duocSua}
      datTheoMa={data.kq.datTheoMa}
      toi={{ id: user.id, admin: user.role === 'admin' }}
      toiHen={toiHen}
      ncc={ncc}
    />
  )
}
