import { soVtl } from '@/lib/vat-tu-theo-lenh'
import type { HangVeXuat, ToVeXuat } from '@/lib/vat-tu-xuat'

/**
 * DANH SÁCH ĐÔN HÀNG của một lệnh (bản rà 8 bước 8, 26/12/2026) — bản in của chế độ xem
 * Hàng về: mỗi vật tư trên mỗi đơn đã gửi còn chưa về đủ một hàng, gom theo NHÀ CUNG CẤP
 * (gọi một cuộc hỏi hết các đơn của họ). Cột "Ghi chú" in sẵn ghi chú mới nhất của lệnh;
 * cột "Hẹn mới" để trống cho người gọi viết ngày nhà cung cấp vừa hứa.
 */

// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const CHAN =
  'Chỉ đơn đã gửi của vật tư có số cần · Chưa về = số đặt của đơn − số đã về · trễ tính tới hôm in · mỗi vật tư một đơn vị, không cộng dọc.'

const O = 'border border-neutral-400 px-1 py-[2px] align-middle'
const SO = `${O} text-right font-mono tabular-nums whitespace-nowrap`
const TH = `${O} bg-neutral-100 text-center font-semibold`

// STT · Đơn · Mã kho · Vật tư (phần còn lại) · ĐVT · Chưa về · Ngày đặt · Hẹn về · Trễ ·
// Người mua · Ghi chú · Hẹn mới.
// Người mua 116: vừa một họ tên bốn chữ trên một dòng (96 thì xuống hai dòng, hàng cao gấp đôi).
const COT = [26, 96, 86, 0, 40, 66, 70, 70, 44, 116, 180, 84]

function Hang({ h, stt }: { h: HangVeXuat; stt: number }) {
  return (
    <tr className="break-inside-avoid">
      <td className={`${O} text-center`}>{stt}</td>
      <td className={`${O} font-mono whitespace-nowrap`}>{h.don}</td>
      <td className={`${O} font-mono`}>{h.ma}</td>
      <td className={O}>
        {h.ten}
        {h.quyCach && <span className="text-neutral-600">{` · ${h.quyCach}`}</span>}
      </td>
      <td className={`${O} text-center`}>{h.dvt}</td>
      <td className={`${SO} font-semibold`}>{soVtl(h.chuaVe)}</td>
      <td className={`${SO} font-normal`}>{h.ngayDat.slice(0, 5)}</td>
      <td className={`${SO} ${h.tre != null ? 'font-bold' : ''}`}>
        {h.hen ? h.hen.slice(0, 5) : <span className="font-sans italic">chưa hẹn</span>}
      </td>
      <td className={`${SO} ${h.tre != null ? 'font-bold' : ''}`}>{h.tre ?? ''}</td>
      <td className={`${O} whitespace-nowrap`}>{h.nguoiMua}</td>
      <td className={`${O} text-[10px] leading-[1.2] text-neutral-700`}>{h.ghiMoi}</td>
      <td className={O} />
    </tr>
  )
}

export function BangDonHang({
  t,
  lenh,
  capNhat,
  loc,
}: {
  t: ToVeXuat
  lenh: string
  capNhat: string
  /** Câu mô tả bộ lọc đang áp; rỗng = in đủ. */
  loc: string
}) {
  // Số thứ tự chạy suốt tờ.
  const dau = t.nhom.map((_, i) =>
    t.nhom.slice(0, i).reduce((s, g) => s + g.hang.length, 0),
  )
  return (
    <section className="text-[11px] leading-[1.25]">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-[15px] font-bold">
          {`ĐƠN ĐANG CHỜ HÀNG VỀ — LỆNH ${lenh} — ${t.tenDay.toUpperCase()}`}
        </h1>
        <div className="whitespace-nowrap text-neutral-700">{`Số tới ${capNhat}`}</div>
      </div>
      <div className="mb-1 text-neutral-700">
        {[
          t.n === t.tong ? `${t.n} dòng` : `${t.n} / ${t.tong} dòng`,
          `${t.dem.vatTu} vật tư`,
          `${t.dem.don} đơn`,
          t.dem.donTre > 0 ? `${t.dem.donTre} đơn trễ hẹn` : '',
          t.dem.donChuaHen > 0 ? `${t.dem.donChuaHen} đơn chưa ghi hẹn` : '',
          loc ? `đang lọc: ${loc}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          {COT.map((w, i) => (
            <col key={i} style={w ? { width: w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {[
              'STT',
              'Đơn',
              'Mã kho',
              'Vật tư',
              'ĐVT',
              'Chưa về',
              'Ngày đặt',
              'Hẹn về',
              'Trễ (ngày)',
              'Người mua',
              'Ghi chú mới nhất',
              'Hẹn mới',
            ].map((c) => (
              <th key={c} className={TH}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.nhom.map((g, gi) => (
            <NhomNcc key={gi} ten={g.ncc} soDon={g.soDon} n={g.hang.length}>
              {g.hang.map((h, i) => (
                <Hang key={i} h={h} stt={dau[gi] + i + 1} />
              ))}
            </NhomNcc>
          ))}
        </tbody>
      </table>
      <div className="mt-1 text-[10px] text-neutral-600">{CHAN}</div>
    </section>
  )
}

function NhomNcc({
  ten,
  soDon,
  n,
  children,
}: {
  ten: string
  soDon: number
  n: number
  children: React.ReactNode
}) {
  return (
    <>
      <tr className="break-after-avoid">
        <td colSpan={COT.length} className={`${O} bg-neutral-50 font-semibold`}>
          {ten}
          <span className="font-normal text-neutral-600">{` · ${soDon} đơn · ${n} dòng`}</span>
        </td>
      </tr>
      {children}
    </>
  )
}
