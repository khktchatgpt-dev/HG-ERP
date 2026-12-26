import { dmVtl, soVtl } from '@/lib/vat-tu-theo-lenh'
import type { HangXuat, ToXuat } from '@/lib/vat-tu-xuat'

/**
 * Một tờ của bảng họp vật tư: đầu tờ (lệnh · sản phẩm · số hàng · lúc lấy số) + bảng gom
 * theo nhóm vật tư. Tiêu đề cột lặp lại ở mỗi trang giấy (thead). Cột "Ghi chú" in sẵn ghi
 * chú MỚI NHẤT của Cung ứng cho vật tư trong lệnh (bản rà 8 bước 8) bằng chữ nhỏ; phần còn
 * lại của ô để người họp viết tay.
 */

// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const CHAN =
  'Chưa đặt = Cần − Đã đặt · Chưa về = Đã đặt − Đã về · đơn nháp không tính vào Đã đặt · không cộng dọc vì mỗi vật tư một đơn vị.'

const O = 'border border-neutral-400 px-1 py-[2px] align-middle'
const SO = `${O} text-right font-mono tabular-nums whitespace-nowrap`
const TH = `${O} bg-neutral-100 text-center font-semibold`

const so = (x: number | null, an0 = false) =>
  x == null ? '—' : an0 && x === 0 ? '' : soVtl(x)

function Hang({ h, stt, laSp }: { h: HangXuat; stt: number; laSp: boolean }) {
  return (
    <tr className="break-inside-avoid">
      <td className={`${O} text-center`}>{stt}</td>
      <td className={`${O} font-mono ${h.ma ? '' : 'italic'}`}>{h.ma || 'chưa gắn'}</td>
      <td className={O}>
        {h.ten}
        {h.quyCach && <span className="text-neutral-600">{` · ${h.quyCach}`}</span>}
        {!laSp && h.soSp > 1 && (
          <span className="text-neutral-600">{` (${h.soSp} SP)`}</span>
        )}
      </td>
      <td className={`${O} text-center`}>{laSp ? h.dvt : h.dvtDat}</td>
      {laSp && <td className={SO}>{h.dm == null ? '—' : dmVtl(h.dm)}</td>}
      {laSp && <td className={SO}>{so(h.canSp)}</td>}
      <td className={`${SO} font-semibold`}>
        {so(h.can)}
        {laSp && h.can != null && h.dvtDat !== h.dvt && (
          <span className="font-sans font-normal text-neutral-600">{` ${h.dvtDat}`}</span>
        )}
      </td>
      <td className={SO}>{so(h.dat, true)}</td>
      <td className={`${SO} ${h.phaiDat ? 'font-bold' : ''}`}>{so(h.chuaDat, true)}</td>
      <td className={SO}>{so(h.ve, true)}</td>
      <td className={SO}>{so(h.chuaVe, true)}</td>
      <td className={`${O} whitespace-nowrap ${h.henTre ? 'font-bold' : ''}`}>{h.hen}</td>
      <td className={`${O} whitespace-nowrap`}>{h.ttChu}</td>
      <td className={`${O} align-top text-[10px] leading-[1.2] text-neutral-700`}>
        {h.ghiMoi}
      </td>
    </tr>
  )
}

export function BangHop({
  t,
  lenh,
  capNhat,
  loc,
  sangTrang,
}: {
  t: ToXuat
  lenh: string
  capNhat: string
  /** Câu mô tả bộ lọc đang áp; rỗng = in đủ. */
  loc: string
  sangTrang: boolean
}) {
  // STT · Mã kho · Vật tư (phần còn lại) · ĐVT · [ĐM/SP · Cần của sản phẩm] · năm số cả lệnh
  // · Hẹn về · Tình trạng · Ghi chú (mới nhất in sẵn + chỗ viết tay).
  const cot = [
    26,
    92,
    0,
    40,
    ...(t.laSp ? [46, 62] : []),
    74,
    64,
    66,
    64,
    64,
    114,
    // 82: vừa "Chưa gắn mã".
    82,
    // 150: đủ một ghi chú ngắn hai dòng chữ nhỏ, còn chỗ viết tay — lấy từ cột Vật tư.
    150,
  ]
  const soCot = cot.length
  // Số thứ tự chạy suốt tờ: mỗi nhóm bắt đầu sau tổng số hàng của các nhóm trước.
  const dau = t.nhom.map((_, i) =>
    t.nhom.slice(0, i).reduce((s, g) => s + g.hang.length, 0),
  )
  return (
    <section
      className="text-[11px] leading-[1.25]"
      style={sangTrang ? { breakBefore: 'page', paddingTop: 0 } : undefined}
    >
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-[15px] font-bold">
          {`VẬT TƯ LỆNH ${lenh} — ${t.tenDay.toUpperCase()}`}
        </h1>
        <div className="whitespace-nowrap text-neutral-700">{`Số tới ${capNhat}`}</div>
      </div>
      <div className="mb-1 text-neutral-700">
        {[
          t.phu,
          t.n === t.tong ? `${t.n} vật tư` : `${t.n} / ${t.tong} vật tư`,
          `${t.phaiDat} còn phải đặt`,
          t.chuaMa > 0 ? `${t.chuaMa} chưa gắn mã` : '',
          t.choVe > 0 ? `${t.choVe} chờ hàng về` : '',
          loc ? `đang lọc: ${loc}` : '',
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {/* Bề rộng cột cố định, cột Vật tư lấy phần còn lại — để tự do thì cột mã nở ra ép tên vật tư. */}
      <table className="w-full table-fixed border-collapse">
        {/* Bảng cố định chỉ đọc bề rộng ở hàng ĐẦU — tiêu đề hai tầng nên khai bằng <col>. */}
        <colgroup>
          {cot.map((w, i) => (
            <col key={i} style={w ? { width: w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th className={TH} rowSpan={2}>
              STT
            </th>
            <th className={TH} rowSpan={2}>
              Mã kho
            </th>
            <th className={TH} rowSpan={2}>
              Vật tư
            </th>
            <th className={TH} rowSpan={2}>
              ĐVT
            </th>
            {t.laSp && (
              <th className={TH} colSpan={2}>
                Sản phẩm này
              </th>
            )}
            <th className={TH} colSpan={5}>
              Cả lệnh
            </th>
            <th className={TH} rowSpan={2}>
              Hẹn về
            </th>
            <th className={TH} rowSpan={2}>
              Tình trạng
            </th>
            <th className={TH} rowSpan={2}>
              Ghi chú
            </th>
          </tr>
          <tr>
            {t.laSp && <th className={TH}>ĐM/SP</th>}
            {t.laSp && <th className={TH}>Cần</th>}
            {['Cần', 'Đã đặt', 'Chưa đặt', 'Đã về', 'Chưa về'].map((c) => (
              <th key={c} className={TH}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.nhom.map((g, gi) => (
            <NhomHang key={gi} ten={g.ten} n={g.hang.length} soCot={soCot}>
              {g.hang.map((h, i) => (
                <Hang key={i} h={h} stt={dau[gi] + i + 1} laSp={t.laSp} />
              ))}
            </NhomHang>
          ))}
        </tbody>
      </table>
      <div className="mt-1 text-[10px] text-neutral-600">{CHAN}</div>
    </section>
  )
}

function NhomHang({
  ten,
  n,
  soCot,
  children,
}: {
  ten: string
  n: number
  soCot: number
  children: React.ReactNode
}) {
  return (
    <>
      <tr className="break-after-avoid">
        <td colSpan={soCot} className={`${O} bg-neutral-50 font-semibold uppercase`}>
          {ten}
          <span className="font-normal text-neutral-600 normal-case">{` · ${n} vật tư`}</span>
        </td>
      </tr>
      {children}
    </>
  )
}
