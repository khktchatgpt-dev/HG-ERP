'use client'

import { VIEC_NHAN } from '@/lib/lsx-viec-can-lam'
import type { LenhCtx } from './useLenh'

const NGAN = {
  qua_hen: 'Quá hẹn',
  se_tre: 'Sẽ trễ',
  chua_hen: 'Chưa có hẹn',
  chua_gui: 'Chưa gửi NCC',
  chua_giao: 'Chưa giao ai',
} as const

/**
 * THANH LỌC của lưới đơn. Hàng trên: "Việc cần làm" — mỗi việc là một nút lọc kèm
 * số đơn (đếm bằng `demViec`, đúng hàm của cột "Cần làm" và chân lưới). Hàng dưới:
 * trạng thái, NCC, người phụ trách và ô tìm. Ô chọn chỉ liệt kê giá trị CÓ trên
 * lệnh này, kèm số đơn.
 */
export function ThanhLoc({ d }: { d: LenhCtx }) {
  const tong = d.lsx.pos.length
  return (
    <div className="ln-fb2">
      <div className="r1" role="group" aria-label="Việc cần làm">
        <span className="lb">Việc cần làm</span>
        <span className="seg">
          <button
            type="button"
            aria-pressed={d.viec === null}
            onClick={() => d.setViec(null)}
          >
            Tất cả <span className="mono">{tong}</span>
          </button>
          {d.viecKeys.map((k) => (
            <button
              key={k}
              type="button"
              className={d.dem[k].n === 0 ? 'zero' : VIEC_NHAN[k].tone}
              aria-pressed={d.viec === k}
              disabled={d.dem[k].n === 0}
              title={VIEC_NHAN[k].hint}
              onClick={() => d.setViec(d.viec === k ? null : k)}
            >
              {NGAN[k]} <span className="mono">{d.dem[k].n}</span>
            </button>
          ))}
        </span>
        {!d.moc && tong > 0 && (
          <span className="st-w">chưa có mốc vật tư nên chưa tính “sẽ trễ”</span>
        )}
      </div>
      <div className="r2">
        <label>
          Trạng thái
          <select value={d.trangThai} onChange={(e) => d.setTrangThai(e.target.value)}>
            <option value="">Tất cả</option>
            {d.opts.tt.map((o) => (
              <option key={o.v} value={o.v}>
                {o.label} ({o.n})
              </option>
            ))}
          </select>
        </label>
        <label>
          NCC
          <select value={d.ncc} onChange={(e) => d.setNcc(e.target.value)}>
            <option value="">Tất cả</option>
            {d.opts.nc.map((o) => (
              <option key={o.v} value={o.v}>
                {o.label} ({o.n})
              </option>
            ))}
          </select>
        </label>
        <label>
          Phụ trách
          <select value={d.pt} onChange={(e) => d.setPt(e.target.value)}>
            <option value="">Tất cả</option>
            {d.opts.ph.map((o) => (
              <option key={o.v} value={o.v}>
                {o.label} ({o.n})
              </option>
            ))}
          </select>
        </label>
        <input
          type="search"
          aria-label="Tìm đơn của lệnh"
          placeholder="Tìm mã đơn, số ĐH của NCC…"
          value={d.q}
          onChange={(e) => d.setQ(e.target.value)}
        />
        {d.coLoc && (
          <button type="button" className="lnk" onClick={d.boLoc}>
            Bỏ lọc ({d.dons.length}/{tong} đơn)
          </button>
        )}
      </div>
    </div>
  )
}
