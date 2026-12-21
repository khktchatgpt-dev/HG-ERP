'use client'

import { useEffect, useRef } from 'react'
import { COUNT_LEVELS, type CountLevel } from '@/lib/stage-config'
import { DEM_TEN as DEM, type CongDoanCtx } from './cong-doan.shared'

/**
 * THANH THÊM CÔNG ĐOẠN — khung 3 bản vẽ Lộ trình 21/12/2026: một dải ngay dưới đầu
 * trang danh sách (tên · mã · đếm bằng · đứng sau). Mở ra đã điền sẵn "đứng sau" =
 * công đoạn đang chọn và đếm như nó; mã tự sinh từ tên (Q7). Câu chặn nằm cạnh nút
 * Thêm, gồm cả luật thứ tự (`themWhy` — cùng hàm máy chủ kiểm). Thêm xong sang trang
 * công đoạn mới. B3 (Q6) thay dải này bằng trang Thêm riêng.
 */
export function ThemCongDoan({ d }: { d: CongDoanCtx }) {
  const t = d.them!
  const tenRef = useRef<HTMLInputElement>(null)
  useEffect(() => tenRef.current?.focus(), [])

  const trung = d.stages.some((s) => s.code === t.code)
  const why =
    t.label.trim() === ''
      ? 'Nhập tên công đoạn'
      : t.code === ''
        ? 'Mã trống'
        : !/^[a-z0-9_]+$/.test(t.code)
          ? 'Mã chỉ gồm chữ thường, số, gạch dưới'
          : trung
            ? `Mã "${t.code}" đã có`
            : d.themWhy
  const dangDung = d.stages.filter((s) => s.is_active)

  return (
    <form
      className="sx-hc cd-them"
      aria-label="Thêm công đoạn"
      onSubmit={(e) => {
        e.preventDefault()
        if (!why && !d.busy) void d.taoCongDoan()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') d.dongThem()
      }}
    >
      <span className="lb">Thêm công đoạn</span>
      <label className="c">
        Tên
        <input
          ref={tenRef}
          value={t.label}
          placeholder="Dán giấy"
          style={{ width: 130 }}
          onChange={(e) => d.doiThem({ label: e.target.value })}
        />
      </label>
      <label
        className={trung ? 'c bad' : 'c'}
        title="Mã đi vào sổ, không đổi sau khi dùng"
      >
        Mã
        <input
          className="ma"
          value={t.code}
          placeholder="dan_giay"
          style={{ width: 96 }}
          aria-invalid={trung || undefined}
          onChange={(e) => d.doiThem({ code: e.target.value })}
        />
      </label>
      <label className="c">
        Đếm bằng
        <select
          value={t.count_level}
          onChange={(e) => d.doiThem({ count_level: e.target.value as CountLevel })}
        >
          {COUNT_LEVELS.map((lv) => (
            <option key={lv} value={lv}>
              {DEM[lv]}
            </option>
          ))}
        </select>
      </label>
      <label className="c">
        Đứng sau
        <select
          value={t.after ?? ''}
          onChange={(e) => d.doiThem({ after: e.target.value || null })}
        >
          {dangDung.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <span className="cd-them-nut">
        {why && (
          <span className="sx-why" role="status">
            {why}
          </span>
        )}
        <button
          type="submit"
          className="sx-btn p"
          aria-disabled={!!why || d.busy || undefined}
          aria-busy={d.busy || undefined}
        >
          {d.busy ? 'Đang thêm…' : 'Thêm'}
        </button>
        <button type="button" className="sx-btn" onClick={d.dongThem}>
          Huỷ
        </button>
      </span>
    </form>
  )
}
