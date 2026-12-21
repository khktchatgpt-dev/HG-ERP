'use client'

import Link from 'next/link'
import type { StageConfigView } from '@/modules/dept/production/stage-config.service'
import type { SpDiQua } from '@/lib/sp-di-qua'
import { DEM_TEN, demOPhieu } from './cong-doan.shared'
import { hrefCongDoan } from './useCongDoan'

const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const so = (n: number) => n.toLocaleString('vi-VN')
/** Bày tối đa chừng này mã; còn lại nói số. */
const TOI_DA = 8

/**
 * FACTBOX của danh sách công đoạn (bản vẽ EQefhMcfPqMFK5B7L6AdUe bảng 1, 22/12/2026):
 * tóm tắt công đoạn đang chọn — đủ để thống kê biết "ghi nó thế nào, tổ nào làm, mã
 * nào đi qua" mà chưa phải mở hồ sơ. Sửa vẫn ở hồ sơ từng công đoạn.
 */
export function FactBoxDs({
  s,
  moc,
  apCho,
  tos,
  diQua,
  chungLoi,
}: {
  s: StageConfigView
  /** Mốc đếm suy từ cấu hình ("Ghép chi tiết → cụm" …), rỗng nếu không là mốc. */
  moc: string
  apCho: string
  tos: string[]
  /** SP khai đi qua ở hồ sơ SP (lib/sp-di-qua). */
  diQua: SpDiQua[]
  chungLoi: number
}) {
  const o = demOPhieu(s.meta.core, s.fields)
  const tinh = s.meta.count_level === 'unit'
  return (
    <aside className="cd-fb-w" aria-label={`Tóm tắt công đoạn ${s.label}`}>
      <div className="cd-fb">
        <span className="lb">{s.is_active ? 'Đang chọn' : 'Ngừng dùng'}</span>
        <b style={{ fontSize: 15 }}>{s.label}</b>
        <span className="kv">
          <span className="mut">Đếm bằng</span>
          <span>
            {DEM_TEN[s.meta.count_level]}
            {moc && <span className="mut"> · {moc}</span>}
          </span>
        </span>
        <span className="kv">
          <span className="mut">Áp cho</span>
          <span style={{ textAlign: 'right' }}>{apCho}</span>
        </span>
        <span className="kv">
          <span className="mut">Tổ</span>
          <span
            className={tos.length ? undefined : 'warn'}
            style={{ textAlign: 'right' }}
          >
            {tos.length ? tos.join(', ') : 'chưa có tổ'}
          </span>
        </span>
        <span className="kv">
          <span className="mut">Ô trên phiếu</span>
          <span>
            <span className="num">{o.hien}</span> hiện ·{' '}
            <span className="num">{o.batBuoc}</span> bắt buộc
          </span>
        </span>
        <span className="kv">
          <span className="mut">Mã lỗi</span>
          <span>
            <span className="num">{s.defect_codes.length}</span> riêng ·{' '}
            <span className="num">{chungLoi}</span> chung
          </span>
        </span>
        <span className="kv">
          <span className="mut">Phiếu đã ghi</span>
          <span>
            <span className="num">{so(s.doc_count)}</span>
            {s.doc_last && <span className="mut"> · cuối {dmy(s.doc_last)}</span>}
          </span>
        </span>
        {!s.doc_count && (
          <span className="cd-hint">Chưa có phiếu — còn đổi được cách đếm</span>
        )}
      </div>

      <div className="cd-fb">
        <span className="lb">
          Sản phẩm đi qua · {tinh ? 'mọi SP' : `${diQua.length} mã khai`}
        </span>
        {tinh ? (
          <span className="cd-hint">
            Đếm theo bộ — mọi sản phẩm của lệnh đều qua, không cần khai.
          </span>
        ) : diQua.length ? (
          <>
            {diQua.slice(0, TOI_DA).map((p) => (
              <span key={p.product_id} className="kv" title={p.name}>
                <span className="num">{p.code}</span>
                <span className="mut num">
                  {p.cum_qua}/{p.cum_tong} cụm
                </span>
              </span>
            ))}
            {diQua.length > TOI_DA && (
              <span className="mut">và {diQua.length - TOI_DA} mã nữa</span>
            )}
          </>
        ) : (
          <span className="cd-hint">Chưa hồ sơ SP nào khai riêng công đoạn này.</span>
        )}
        {!tinh && (
          <span className="cd-hint">
            Theo lộ trình khai ở hồ sơ SP. Cụm chưa khai đi theo nhóm vật tư (khung → Phôi
            · Hàn · Nguội · Sơn).
          </span>
        )}
      </div>

      <div className="cd-fb">
        <Link href={hrefCongDoan(s.code)} className="lnk">
          Mở hồ sơ {s.label} ›
        </Link>
      </div>
    </aside>
  )
}
