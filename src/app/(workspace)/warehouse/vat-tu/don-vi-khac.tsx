'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import {
  cauDonVi,
  doanLoai,
  dongTuLuu,
  giaiDong,
  type DongDonVi,
  type DonViKhac,
  type LoaiHeSo,
} from '@/lib/don-vi-khac'
import { OChu, OSo } from '../_erp/o-nhap'

const DONG_TRONG: Omit<DongDonVi, 've'> = { unit: '', n: '', dao: true }

/** Loại của dòng: người khai đã chọn, không thì đoán theo cặp đơn vị (0316). */
const loaiDong = (x: DongDonVi): LoaiHeSo => x.loai ?? doanLoai(x.unit, x.ve)

/**
 * Trạng thái khối "Đơn vị khác" (0314) cho hộp Sửa mã của Kho. Nạp bản đã lưu khi mở
 * mã có sẵn; `ghi(id)` gửi trọn bảng sau khi lưu mã (server giải lại bằng `giaiDong`).
 */
export function useDonViKhac(id: string | null, dvtKho: string) {
  const [goc, setGoc] = useState<DonViKhac[] | null>(id ? null : [])
  const [dong, setDong] = useState<DongDonVi[]>([])
  useEffect(() => {
    if (!id) return
    let live = true
    api<{ units: DonViKhac[] }>(`/api/dept/warehouse/materials/${id}/units`)
      .then((r) => {
        if (!live) return
        setGoc(r.units)
        setDong(dongTuLuu(r.units, dvtKho))
      })
      .catch(() => live && setGoc([]))
    return () => {
      live = false
    }
    // dvtKho chỉ dùng để dựng lần đầu — đổi ĐVT sau đó không dựng lại bảng đang gõ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const kq = giaiDong(dong, dvtKho)
  const soLoi = Object.keys(kq.loi).length
  return {
    dong,
    setDong,
    kq,
    dangNap: goc == null,
    /** Câu chặn Lưu — null = gửi được. */
    chan: soLoi ? `sửa ${soLoi} dòng đơn vị khác` : null,
    async ghi(materialId: string) {
      // Mã mới mà không khai dòng nào thì khỏi gọi.
      if (!id && !kq.ds.length) return
      await api(`/api/dept/warehouse/materials/${materialId}/units`, {
        method: 'PUT',
        body: { dong },
      })
    },
  }
}

export type DonViKhacState = ReturnType<typeof useDonViKhac>

/** Khối gõ: mỗi dòng "1 [A] = [n] [B]", ⇄ đảo chiều, × bỏ dòng. */
export function KhoiDonViKhac({ d, dvtKho }: { d: DonViKhacState; dvtKho: string }) {
  const { dong, setDong, kq } = d
  const sua = (i: number, p: Partial<DongDonVi>) =>
    setDong((ds) => ds.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const kho = dvtKho.trim() || 'ĐVT kho'
  // Quy về: ĐVT kho + các đơn vị đã khai ở dòng khác.
  const veCho = (i: number) => [
    kho,
    ...dong.filter((x, j) => j !== i && x.unit.trim()).map((x) => x.unit.trim()),
  ]
  const oDv = (i: number, x: DongDonVi) => (
    <OChu
      value={x.unit}
      onCommit={(v) => sua(i, { unit: v })}
      label={`Đơn vị khác dòng ${i + 1}`}
      placeholder="Con, Thùng…"
      tone={kq.loi[i] ? 'need' : undefined}
    />
  )
  const oVe = (i: number, x: DongDonVi) => {
    const ds = veCho(i)
    return (
      <select
        className="kh-o"
        value={x.ve || kho}
        onChange={(e) => sua(i, { ve: e.target.value })}
        aria-label={`Quy về dòng ${i + 1}`}
      >
        {[...new Set(ds.includes(x.ve) || !x.ve ? ds : [...ds, x.ve])].map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
    )
  }

  return (
    <div className="kh-sec">
      <div className="st">
        Đơn vị khác
        <span className="o">
          gõ phiếu theo đơn vị nào cũng được · sổ vẫn ghi theo {kho}
        </span>
      </div>
      {d.dangNap ? (
        <p className="kh-mut" style={{ padding: '6px 10px', margin: 0 }}>
          Đang tải…
        </p>
      ) : (
        <div className="kh-dvk">
          {dong.map((x, i) => (
            <div key={i} className="r">
              <span className="mot">1</span>
              {x.dao ? oVe(i, x) : oDv(i, x)}
              <span className="bang">{loaiDong(x) === 'uoc_luong' ? '≈' : '='}</span>
              <OSo
                value={x.n}
                onCommit={(v) => sua(i, { n: v })}
                label={`Số quy đổi dòng ${i + 1}`}
                tone={kq.loi[i] ? 'need' : undefined}
              />{' '}
              {/* prettier-ignore */}
              {x.dao ? oDv(i, x) : oVe(i, x)}
              <button
                type="button"
                className="kh-lnk"
                title="Đảo chiều"
                onClick={() => sua(i, { dao: !x.dao })}
              >
                ⇄
              </button>
              <select
                className="kh-o"
                value={loaiDong(x)}
                onChange={(e) => sua(i, { loai: e.target.value as LoaiHeSo })}
                aria-label={`Loại hệ số dòng ${i + 1}`}
                title="Cố định: theo quy cách đóng gói, đúng mãi. Cân đo: đổi theo lô, màn bày ≈"
              >
                <option value="co_dinh">cố định (đóng gói)</option>
                <option value="uoc_luong">≈ cân đo, đổi theo lô</option>
              </select>
              {/* prettier-ignore */}
              <button type="button" className="kh-lnk" aria-label={`Bỏ dòng ${i + 1}`} onClick={() => setDong((ds) => ds.filter((_, j) => j !== i))}>
                ×
              </button>
              {/* prettier-ignore */}
              <span className={kq.loi[i] ? 'kh-stop g' : 'kh-mut g'}>
                {kq.loi[i] ??
                  (() => {
                    const v = kq.ds.find((y) => y.unit.toLowerCase() === x.unit.trim().toLowerCase())
                    return v && x.ve.trim().toLowerCase() !== kho.toLowerCase() ? `= ${cauDonVi(v, kho)}` : ''
                  })()}
              </span>
              {/* prettier-ignore */}
            </div>
          ))}
          <button
            type="button"
            className="kh-lnk"
            onClick={() => setDong((ds) => [...ds, { ...DONG_TRONG, ve: kho }])}
          >
            + Thêm đơn vị
          </button>
          {!dong.length && (
            <span className="kh-mut">
              Ví dụ: 1 {kho} = 1.200 Con · 1 Thùng = 36 {kho}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
