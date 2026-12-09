'use client'

import { useEffect, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import type { DongXuat } from '@/lib/kho-phieu-xuat'
import {
  docSo,
  doanLoai,
  dongTuLuu,
  giaiDong,
  heSoCua,
  layHet,
  loaiCua,
  veSoKho,
  type DonViKhac,
  type DongDonVi,
  type LoaiHeSo,
} from '@/lib/don-vi-khac'
import { OChu, OSo, docSoVn } from '../_erp/o-nhap'

const THEM = '__them__'
/** Bày 4 số lẻ (cột hẹp); sổ vẫn lưu 6 (0315). */
const fmt4 = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

/** Đổi số / đơn vị của một dòng: ĐVT kho thì gõ thẳng; đơn vị khác thì quy về kho. */
export function doiDv(
  r: DongXuat,
  so: number,
  unit: string,
  ds: DonViKhac[],
): Partial<DongXuat> | null {
  if (unit === r.unit) return { qty: so, dv: undefined, so_dv: undefined }
  const f = heSoCua(unit, r.unit, ds)
  // Lấy hết thì sổ về đúng 0 (luật 5): sát tồn trong nửa đơn vị → ghi đúng số tồn.
  return f == null
    ? null
    : { qty: layHet(veSoKho(so, f), r.qty_ok, f), dv: unit, so_dv: so }
}

/** Gõ theo đơn vị khác có hệ số CÂN ĐO (ước lượng, 0316) — số quy về là số gần đúng. */
export function laUocLuong(r: DongXuat, ds: DonViKhac[]): boolean {
  if (!r.dv) return false
  const d = ds.find((x) => x.unit.toLowerCase() === r.dv?.toLowerCase())
  return !!d && loaiCua(d) === 'uoc_luong'
}

/**
 * Chữ cột "Sổ ghi": số trừ sổ theo ĐVT kho — "0,25 Kg"; quy theo hệ số cân đo thì
 * "≈0,25 Kg" (luật 2). Dòng đang khai thì chưa biết.
 */
export function chuSoGhi(r: DongXuat, ds: DonViKhac[] = []): string | null {
  if (r.khai || !(r.qty > 0)) return null
  return `${laUocLuong(r, ds) ? '≈' : ''}${fmt4(r.qty)} ${r.unit}`
}

/**
 * Ô "Xuất" của dòng: số + đơn vị (bản vẽ Xuất hàng 09/12/2026). Mã có ĐƠN VỊ KHÁC
 * (0314) thì chọn được đơn vị; người có quyền sửa danh mục còn có "+ Thêm đơn vị…" —
 * mở hàng khai NGAY dưới dòng (`KhaiDv`, lưới vẽ). Số trừ sổ bày ở cột riêng "Sổ ghi",
 * không chen thêm hàng chữ dưới ô như bản trước — mỗi dòng giữ một hàng.
 */
export function OLanNay({
  r,
  i,
  ds,
  patch,
  tone,
  canKhai,
}: {
  r: DongXuat
  i: number
  ds: DonViKhac[]
  patch: (i: number, p: Partial<DongXuat>) => void
  tone?: 'need'
  /** Có quyền sửa danh mục (`warehouse.material.update`) — mới được khai tại chỗ. */
  canKhai: boolean
}) {
  const dv = r.dv ?? r.unit
  const hien = r.dv ? (r.so_dv ?? 0) : r.qty
  const doi = (so: number, unit: string) => {
    const p = doiDv(r, so, unit, ds)
    if (p) patch(i, p)
  }
  const coChon = ds.length > 0 || canKhai
  return (
    <span className="kh-o-xuat">
      <OSo
        id={`xuat-qty-${i}`}
        value={String(hien)}
        onCommit={(v) => doi(docSoVn(v), dv)}
        label={`Lần này ${r.code}`}
        tone={tone}
      />
      {coChon ? (
        <select
          className="kh-o"
          value={r.khai ? THEM : dv}
          onChange={(e) => {
            if (e.target.value === THEM) return patch(i, { khai: true })
            patch(i, { khai: false })
            doi(hien, e.target.value)
          }}
          aria-label={`Đơn vị ${r.code}`}
        >
          {[r.unit, ...ds.map((d) => d.unit)].map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
          {canKhai && <option value={THEM}>+ Thêm đơn vị…</option>}
        </select>
      ) : (
        <span className="dv kh-mut">{r.unit}</span>
      )}
    </span>
  )
}

/**
 * Hàng khai đơn vị dưới dòng: "1 Kg = [650] [Con] ⇄ · Lưu đơn vị · Thôi". Lưu qua cùng
 * `PUT materials/[id]/units` với hộp Sửa mã; xong thì dòng chuyển sang đơn vị vừa khai,
 * GIỮ số đang gõ (gõ 400 rồi mới khai Con = 400 Con). Chưa Lưu / Thôi thì phiếu chưa ghi
 * sổ được (`kiemTruocGhiSoXuat` · dang_khai_dv).
 */
export function KhaiDv({
  r,
  i,
  ds,
  patch,
  onDaKhai,
}: {
  r: DongXuat
  i: number
  ds: DonViKhac[]
  patch: (i: number, p: Partial<DongXuat>) => void
  onDaKhai: (materialId: string, ds: DonViKhac[]) => void
}) {
  const [unit, setUnit] = useState('')
  const [n, setN] = useState('')
  const [dao, setDao] = useState(true)
  /** null = theo đoán (`doanLoai`) cho tới khi người khai tự chọn. */
  const [loaiChon, setLoaiChon] = useState<LoaiHeSo | null>(null)
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  /** Hệ số Cung ứng đã ghi cho mã (luật 3) — điền sẵn, gõ khác thì cảnh báo. */
  const [cu, setCu] = useState<DongDonVi | null>(null)
  useEffect(() => {
    let huy = false
    api<{ goi_y: DongDonVi | null }>(`/api/dept/warehouse/materials/${r.id}/units`)
      .then((x) => {
        const g = x?.goi_y
        if (huy || !g || heSoCua(g.unit, r.unit, ds) != null) return
        setCu(g)
        setUnit((u) => u || g.unit)
        setN((v) => v || g.n)
        setDao(g.dao)
      })
      .catch(() => {}) // gợi ý thôi — hỏng thì khai tay như thường
    return () => {
      huy = true
    }
  }, [r.id, r.unit, ds])
  const loai = loaiChon ?? (unit.trim() ? doanLoai(unit, r.unit) : 'uoc_luong')
  const dong = [...dongTuLuu(ds, r.unit), { unit, n, ve: r.unit, dao, loai }]
  const loiDong = giaiDong(dong, r.unit).loi[dong.length - 1] ?? null
  const chan = !unit.trim() ? 'gõ tên đơn vị' : !n.trim() ? 'gõ số quy đổi' : loiDong
  /** Khai cùng đơn vị Cung ứng đã có mà số khác → nói ngay (hai nguồn một hệ số). */
  const lechCu =
    cu &&
    unit.trim().toLowerCase() === cu.unit.toLowerCase() &&
    dao === cu.dao &&
    Math.abs(docSo(n) - docSo(cu.n)) > 1e-9
      ? `Cung ứng đang ghi 1 ${r.unit} ≈ ${cu.n} ${cu.unit} — số này khác`
      : null

  async function luu() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const res = await api<{ units: DonViKhac[] }>(
        `/api/dept/warehouse/materials/${r.id}/units`,
        { method: 'PUT', body: { dong } },
      )
      const k = unit.trim().toLowerCase()
      const moi = res.units.find((d) => d.unit.toLowerCase() === k)?.unit ?? unit.trim()
      onDaKhai(r.id, res.units)
      const hien = r.dv ? (r.so_dv ?? 0) : r.qty
      patch(i, { khai: false, ...(doiDv(r, hien, moi, res.units) ?? {}) })
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  const oDv = (
    <span style={{ width: 70 }}>
      <OChu
        id={dao ? undefined : `xuat-khai-${i}`}
        value={unit}
        onCommit={setUnit}
        label={`Đơn vị mới ${r.code}`}
        placeholder="Con…"
      />
    </span>
  )
  const oSo = (
    <span style={{ width: 76 }}>
      <OSo
        id={dao ? `xuat-khai-${i}` : undefined}
        value={n}
        onCommit={setN}
        label={`Số quy đổi ${r.code}`}
      />
    </span>
  )
  const canh = loi ?? (unit.trim() && n.trim() ? chan : null)
  return (
    // Enter trong hàng khai không được nhảy sang ô số dòng dưới (sangO của lưới).
    <div className="kh-khai-dv" onKeyDown={(e) => e.stopPropagation()}>
      <span>
        Khai đơn vị cho <b className="kh-ma">{r.code}</b>:
      </span>
      <span>1</span>
      {dao ? <b>{r.unit}</b> : oDv}
      <span>=</span>
      {oSo}
      {dao ? oDv : <b>{r.unit}</b>}
      <button
        type="button"
        className="kh-btn"
        aria-label="Đảo chiều"
        title="Đảo chiều — hàng theo thùng / cuộn: 1 Thùng = 20 Kg"
        onClick={() => setDao(!dao)}
      >
        ⇄
      </button>
      <select
        className="kh-o"
        style={{ width: 'auto' }}
        value={loai}
        onChange={(e) => setLoaiChon(e.target.value as LoaiHeSo)}
        aria-label={`Loại hệ số ${r.code}`}
        title="Cố định: theo quy cách đóng gói, đúng mãi. Cân đo: đổi theo lô, màn bày ≈"
      >
        <option value="co_dinh">cố định (đóng gói)</option>
        <option value="uoc_luong">≈ cân đo, đổi theo lô</option>
      </select>
      <button
        type="button"
        className="kh-btn p"
        aria-disabled={!!chan || busy || undefined}
        title={chan ?? undefined}
        onClick={() => void luu()}
      >
        {busy ? 'Đang lưu…' : 'Lưu đơn vị'}
      </button>
      <button type="button" className="kh-btn" onClick={() => patch(i, { khai: false })}>
        Thôi
      </button>
      {lechCu && !canh ? (
        <span className="kh-warn" role="alert">
          {lechCu}
        </span>
      ) : canh ? (
        <span className="kh-stop" role="alert">
          {canh}
        </span>
      ) : (
        <span className="kh-mut">
          {cu && unit.trim().toLowerCase() === cu.unit.toLowerCase()
            ? 'điền sẵn theo số Cung ứng đã ghi · lưu vào danh mục'
            : 'số trên bao bì hoặc phiếu giao NCC · lưu vào danh mục'}
        </span>
      )}
    </div>
  )
}
