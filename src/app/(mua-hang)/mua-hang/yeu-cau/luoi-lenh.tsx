'use client'

import Link from 'next/link'
import { MEETING_LEVEL, MEETING_STOP_DAYS } from '@/lib/supply-meeting'
import { useRouterBao } from '@/lib/tai-trang'
import type { YeuCauCtx } from './useYeuCau'
import {
  conLai,
  lopMuc,
  mocCuaLenh,
  ngay,
  SO_CAN,
  type YeuCauRow,
} from './yeu-cau.shared'

/** Số cột của lưới. */
const SO_COT = 14

const COT: { w?: number; label: string; r?: boolean; sr?: boolean; tip?: string }[] = [
  { w: 128, label: 'Lệnh' },
  { w: 132, label: 'Mức' },
  // Năm cột dưới đây hẹp lại 40px (27/12/2026) để nhường chỗ cho cột "Vật tư" mà cột
  // "Vướng gì · việc tiếp" — cột người mua đọc nhiều nhất — gần như giữ nguyên bề rộng.
  { w: 140, label: 'Khách · SP' },
  { w: 118, label: 'Mốc vật tư' },
  { w: 40, label: 'Đơn', r: true },
  { w: 62, label: 'Chưa gửi', r: true },
  { w: 62, label: 'Đang mở', r: true },
  { w: 78, label: 'Về kho', r: true },
  { w: 62, label: 'Quá hẹn', r: true },
  { w: 54, label: 'Sẽ trễ', r: true },
  {
    w: 54,
    label: 'Vật tư',
    tip: 'Mở Vật tư theo lệnh: cần gì, đã đặt, đã về, còn phải đặt. Chữ xám = lệnh chưa có số cần',
  },
  { label: 'Vướng gì · việc tiếp' },
  { w: 78, label: 'Cầm bóng' },
  { w: 100, label: 'Đảm nhận' },
]

/**
 * Lưới lệnh sản xuất — đầu cột dính, chân tổng dính, mỗi lệnh MỘT hàng với số
 * liệu tóm tắt của các đơn mua; bấm vào hàng để sang trang chi tiết của lệnh (đơn
 * mua, cân đối vật tư, hồ sơ lệnh).
 */
export function LuoiLenh({ d, today }: { d: YeuCauCtx; today: string }) {
  return (
    <div className="yc-gw">
      <table className="yc-g">
        <colgroup>
          {COT.map((c) => (
            <col key={c.label} style={c.w ? { width: c.w } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COT.map((c) => (
              <th key={c.label} className={c.r ? 'r' : undefined} title={c.tip}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {d.kept.length === 0 ? (
            <Rong d={d} />
          ) : (
            d.kept.map((r) => <Lenh key={r.id} r={r} d={d} today={today} />)
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>Cộng {d.kept.length} lệnh đang hiện</td>
            <td className="r">{d.tong.don || ''}</td>
            <td className="r">{d.tong.chuaGui || ''}</td>
            <td className="r">{d.tong.dangMo || ''}</td>
            <td className="r">
              {d.tong.linesTotal > 0 ? `${d.tong.linesDone}/${d.tong.linesTotal}` : ''}
            </td>
            <td className="r">{d.tong.quaHen || ''}</td>
            <td className="r">{d.tong.seTre || ''}</td>
            <td />
            <td colSpan={3}>
              <span className="sub">
                mức rủi ro tính bằng đúng hàm của bảng họp và file Excel họp
              </span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Rong({ d }: { d: YeuCauCtx }) {
  const khongCoLenh = d.allRows.length === 0
  const khongCuaToi = !khongCoLenh && d.rows.length === 0
  return (
    <tr className="empty">
      <td colSpan={SO_COT}>
        {khongCoLenh
          ? 'Chưa có lệnh sản xuất nào đang chạy. Kế hoạch SX phát lệnh thì nó hiện ở đây.'
          : khongCuaToi
            ? `Bạn chưa có đơn mua nào trên ${d.allRows.length} lệnh đang chạy — lệnh của tôi tính theo đơn tôi phụ trách.`
            : `Không có lệnh nào ở khung nhìn “${d.nhanTab}”${d.q.trim() ? ` và từ khoá “${d.q.trim()}”` : ''}.`}
        {khongCuaToi && (
          <>
            {' · '}
            <button type="button" className="lnk" onClick={() => d.setScope('phong')}>
              Xem cả phòng ({d.allRows.length})
            </button>
          </>
        )}
        {d.coLoc && (
          <>
            {' · '}
            <button type="button" className="lnk" onClick={d.boLoc}>
              Bỏ lọc
            </button>
          </>
        )}
      </td>
    </tr>
  )
}

function Lenh({ r, d, today }: { r: YeuCauRow; d: YeuCauCtx; today: string }) {
  const router = useRouterBao()
  const href = `/mua-hang/yeu-cau/${r.id}`
  const moc = mocCuaLenh(r)
  const con = conLai(moc, today)
  const seTre = d.seTre.get(r.id) ?? 0
  const lineDone = r.pos.reduce((s, p) => s + p.lines_done, 0)
  const lineTotal = r.pos.reduce((s, p) => s + p.lines_total, 0)
  return (
    <tr
      className="d"
      onClick={(e) => {
        // Bấm vào link / nút trong dòng thì để chúng tự xử lý.
        if ((e.target as HTMLElement).closest('a,button')) return
        router.push(href)
      }}
    >
      <td>
        <Link className="ma" href={href} title={`Mở lệnh ${r.code}`}>
          {r.code}
        </Link>
      </td>
      <td className={lopMuc(r.level)}>{MEETING_LEVEL[r.level].label}</td>
      <td
        title={`${r.customer_name} · ${r.products} SP${r.order_codes.length > 0 ? ` · Đơn hàng ${r.order_codes.join(', ')}` : ''}`}
      >
        {r.customer_name} <span className="mut">· {r.products} SP</span>
      </td>
      <td>
        {moc ? (
          <>
            <span className="mono">{ngay(moc)}</span>
            {con != null && con <= MEETING_STOP_DAYS && r.level !== 'ready' && (
              <span className="past"> {con < 0 ? `quá ${-con}n` : `còn ${con}n`}</span>
            )}
            {!r.materials_due_at && <span className="mut"> ngày xuất</span>}
          </>
        ) : (
          <span className="st-w">chưa có mốc</span>
        )}
      </td>
      <td className="r">{r.posTotal || <span className="em">–</span>}</td>
      <td className={`r ${r.posUnsent ? 'st-w' : ''}`}>
        {r.posUnsent || <span className="em">–</span>}
      </td>
      <td className="r">{r.posOpen || <span className="em">–</span>}</td>
      <td className="r">
        {lineTotal > 0 ? `${lineDone}/${lineTotal}` : <span className="em">–</span>}
      </td>
      <td className={`r ${r.posLate ? 'st-x' : ''}`}>
        {r.posLate || <span className="em">–</span>}
      </td>
      <td className={`r ${seTre ? 'st-w' : ''}`}>
        {seTre || <span className="em">–</span>}
      </td>
      <td>
        <Link
          className={r.soCan === 'chua' ? 'vt chua' : 'vt'}
          href={`/mua-hang/lenh-vat-tu/${r.id}`}
          title={`${r.soCan ? `${SO_CAN[r.soCan]}. ` : ''}Mở vật tư của lệnh ${r.code}`}
        >
          mở ›
        </Link>
      </td>
      <td className="mut" title={r.action ? `${r.reason} → ${r.action}` : r.reason}>
        {r.reason}
      </td>
      <td className="mut">{r.owner}</td>
      <td className="mut">
        {r.buyers.length > 0 ? (
          r.buyers.join(', ')
        ) : (
          <span className="st-w">chưa ai có đơn</span>
        )}
      </td>
    </tr>
  )
}
