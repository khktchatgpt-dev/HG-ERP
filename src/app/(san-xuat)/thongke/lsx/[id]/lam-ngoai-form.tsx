'use client'

import { useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn, maskVnDate, vnToIso } from '@/lib/date-vn'
import {
  canCua,
  chanPhuongAn,
  khoang,
  type PhamVi,
  type PhuongAn,
  tenDiemGon,
  type StageRef,
} from '@/lib/lam-ngoai'
import type { LamNgoaiPayload } from '@/modules/dept/production/lam-ngoai.service'
import { cx, fmt } from './ho-so-lenh.shared'

/**
 * KHUNG KHAI / SỬA PHƯƠNG ÁN LÀM NGOÀI (bản vẽ B1 XjhnTj3k…, Màn 1 + Màn 3). Câu chặn
 * là `chanPhuongAn` — CÙNG hàm máy chủ kiểm, nên nút Lưu không bao giờ sáng cho một
 * lượt máy chủ sẽ từ chối.
 */

export type Moc = { kieu: 'them' } | { kieu: 'sua'; pa: PhuongAn }

const soLuong = (s: string): number | null => {
  const t = s.replace(/[.\s]/g, '').replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

export function LamNgoaiForm({
  moc,
  lsxId,
  stages,
  phamVi,
  ln,
  onXong,
  onHuy,
}: {
  moc: Moc
  lsxId: string
  stages: StageRef[]
  phamVi: PhamVi[]
  ln: LamNgoaiPayload
  onXong: (msg: string, giuMo?: boolean) => void
  onHuy: () => void
}) {
  const sua = moc.kieu === 'sua' ? moc.pa : null
  const dau = stages[0]?.code ?? ''
  const cuoi = stages[stages.length - 1]?.code ?? ''
  const han = stages.some((s) => s.code === 'han') ? 'han' : dau

  const [ma, setMa] = useState(sua?.product_code ?? phamVi[0]?.product_code ?? '')
  const pv = phamVi.find((p) => p.product_code === ma)
  const coCum = (pv?.clusters.length ?? 0) > 0
  const [caSp, setCaSp] = useState(sua ? sua.cluster_name == null : true)
  const [cum, setCum] = useState<string[]>(sua?.cluster_name ? [sua.cluster_name] : [])
  const [tu, setTu] = useState(sua?.stage_from ?? dau)
  const [den, setDen] = useState(sua?.stage_to ?? cuoi)
  const [diem, setDiem] = useState(sua?.supplier_id ?? '')
  const [sl, setSl] = useState(sua?.qty != null ? fmt(sua.qty) : '')
  const [hanDiem, setHanDiem] = useState(isoToVn(sua?.due_date))
  const [don, setDon] = useState(sua?.po_id ?? '')
  const [ghiChu, setGhiChu] = useState(sua?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [moDiem, setMoDiem] = useState(false)
  const [boCho, setBoCho] = useState(false)

  const qty = soLuong(sl)
  const hanIso = hanDiem.trim() ? vnToIso(hanDiem) : null
  const clusterNames = sua
    ? sua.cluster_name
      ? [sua.cluster_name]
      : null
    : caSp
      ? null
      : cum
  const khac = ln.plans.filter((p) => p.id !== sua?.id)
  const chan = [
    ...(Number.isNaN(qty) ? ['Số lượng không đọc được — gõ số, hoặc để trống'] : []),
    ...(hanDiem.trim() && !hanIso ? ['Hạn điểm chưa đúng dạng dd/mm/yyyy'] : []),
    ...chanPhuongAn(
      {
        product_code: ma,
        cluster_names: clusterNames,
        stage_from: tu,
        stage_to: den,
        supplier_id: diem,
        qty: Number.isNaN(qty) ? null : qty,
      },
      { stages, phamVi, plans: khac },
    ),
  ]
  const phamViDau = clusterNames?.[0] ?? null
  const can = pv ? canCua(pv, phamViDau) : null
  const daKhai = khac
    .filter((p) => p.product_code === ma && p.cluster_name === phamViDau && p.qty != null)
    .reduce((s, p) => s + (p.qty ?? 0), 0)
  const soPa = clusterNames ? clusterNames.length : 1

  const doiCaSp = (v: boolean) => {
    setCaSp(v)
    if (v) {
      setTu(dau)
      setDen(cuoi)
    } else {
      setTu(han)
      setDen(han)
    }
  }

  async function luu() {
    if (chan.length || busy) return
    setBusy(true)
    setLoi(null)
    const body = {
      stage_from: tu,
      stage_to: den,
      supplier_id: diem,
      qty: Number.isNaN(qty) ? null : qty,
      due_date: hanIso,
      po_id: don || null,
      note: ghiChu.trim() || null,
    }
    try {
      if (sua) {
        await api(`/api/dept/production/lam-ngoai/${sua.id}`, { method: 'PATCH', body })
        onXong(`Đã lưu phương án ${ma}`)
      } else {
        const r = await api<{ n: number }>('/api/dept/production/lam-ngoai', {
          method: 'POST',
          body: { ...body, lsx_id: lsxId, product_code: ma, cluster_names: clusterNames },
        })
        onXong(`Đã khai ${r.n} phương án cho ${ma}`)
      }
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** Bỏ HAI NHỊP tại chỗ (UX vòng 1 U2): nhịp một đổi chữ nút, nhịp hai mới xoá. */
  async function bo() {
    if (!sua || busy) return
    if (!boCho) {
      setBoCho(true)
      return
    }
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/lam-ngoai/${sua.id}`, { method: 'DELETE' })
      onXong(`Đã bỏ phương án ${ma} · ${sua.supplier_name}`)
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  if (moDiem)
    return (
      <ThemDiem
        stages={stages}
        tuKhoa=""
        onHuy={() => setMoDiem(false)}
        onXong={(id, reused) => {
          setDiem(id)
          setMoDiem(false)
          onXong(
            reused
              ? 'Tên trùng một NCC đã có — dùng lại NCC đó, đã gắn nhãn Gia công'
              : 'Đã thêm điểm gia công vào danh mục NCC',
            true,
          )
        }}
      />
    )

  return (
    <aside className="sx-lnf" aria-label="Phương án làm ngoài">
      <h3>{sua ? `Phương án · ${ma}` : 'Thêm phương án'}</h3>
      <label>
        <span>Sản phẩm</span>
        {sua ? (
          <b className="ma">
            {ma} <span className="mut">{pv?.product_name}</span>
          </b>
        ) : (
          <select
            value={ma}
            onChange={(e) => {
              setMa(e.target.value)
              setCum([])
            }}
          >
            {phamVi.map((p) => (
              <option key={p.product_code} value={p.product_code}>
                {p.product_code} · {p.product_name} · {fmt(p.qty)}
              </option>
            ))}
          </select>
        )}
      </label>
      <div className="f">
        <span>Làm ngoài</span>
        {sua ? (
          <b>{sua.cluster_name ?? 'Cả SP'}</b>
        ) : (
          <span className="seg">
            <button type="button" aria-pressed={caSp} onClick={() => doiCaSp(true)}>
              Cả SP
            </button>
            <button
              type="button"
              aria-pressed={!caSp}
              aria-disabled={!coCum || undefined}
              title={
                coCum
                  ? undefined
                  : 'SP chưa có bảng chi tiết trên lệnh — chỉ khai được cả SP'
              }
              onClick={() => coCum && doiCaSp(false)}
            >
              Chọn cụm
            </button>
          </span>
        )}
      </div>
      {!sua && !caSp && pv && (
        <fieldset className="cum">
          <legend>Cụm</legend>
          {pv.clusters.map((c) => (
            <label key={c.name}>
              <input
                type="checkbox"
                checked={cum.includes(c.name)}
                onChange={(e) =>
                  setCum((xs) =>
                    e.target.checked ? [...xs, c.name] : xs.filter((x) => x !== c.name),
                  )
                }
              />
              {c.name} <span className="mut">×{fmt(c.qty_per_unit)}</span>
              <span className="num r">{fmt(c.can)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="f">
        <span>Từ – đến</span>
        <span className="two">
          <select
            value={tu}
            onChange={(e) => setTu(e.target.value)}
            aria-label="Từ công đoạn"
          >
            {stages.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
          →
          <select
            value={den}
            onChange={(e) => setDen(e.target.value)}
            aria-label="Đến công đoạn"
          >
            {stages.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
        </span>
      </div>
      <label>
        <span>Điểm</span>
        <select value={diem} onChange={(e) => setDiem(e.target.value)}>
          <option value="">— chọn điểm gia công —</option>
          {ln.diem.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
              {x.short_name && x.short_name !== x.name ? ` · ${x.name}` : ''}
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="lnk them" onClick={() => setMoDiem(true)}>
        + Thêm điểm mới
      </button>
      <label>
        <span>Số lượng</span>
        <input
          className="num"
          value={sl}
          onChange={(e) => setSl(e.target.value)}
          placeholder="trống = theo thực tế"
          inputMode="numeric"
        />
      </label>
      {can != null && (
        <p className="goi">
          Trống = theo thực tế giao. Cần {fmt(can)} · đã khai {fmt(daKhai)} ở phương án
          khác
          {soPa > 1 && ` · số này áp cho từng cụm`}
        </p>
      )}
      <label>
        <span>Hạn điểm</span>
        <input
          className="num"
          value={hanDiem}
          onChange={(e) => setHanDiem(maskVnDate(e.target.value))}
          placeholder="dd/mm/yyyy"
          inputMode="numeric"
        />
      </label>
      <label>
        <span>Đơn gia công</span>
        {ln.don.length ? (
          <select value={don} onChange={(e) => setDon(e.target.value)}>
            <option value="">— không gắn —</option>
            {ln.don.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code}
              </option>
            ))}
          </select>
        ) : (
          <span className="mut">lệnh chưa có đơn mẫu Gia công</span>
        )}
      </label>
      <label>
        <span>Ghi chú</span>
        <input
          value={ghiChu}
          onChange={(e) => setGhiChu(e.target.value)}
          maxLength={500}
        />
      </label>
      {tu && den && khoang(stages, tu, den).length > 0 && (
        <p className="goi">
          Đi ngoài:{' '}
          {khoang(stages, tu, den)
            .map((c) => stages.find((s) => s.code === c)?.label)
            .join(' → ')}
        </p>
      )}
      {chan.length > 0 && (
        <ul className="chan" aria-live="polite">
          {chan.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      {loi && <div className="sx-err">{loi}</div>}
      <div className="nut">
        <button
          type="button"
          className="sx-btn p"
          aria-disabled={chan.length > 0 || busy || undefined}
          onClick={luu}
        >
          {busy ? 'Đang lưu…' : sua ? 'Lưu' : soPa > 1 ? `Lưu ${soPa} phương án` : 'Lưu'}
        </button>
        <button type="button" className="sx-btn" onClick={onHuy} disabled={busy}>
          Huỷ
        </button>
        {sua && (
          <button
            type="button"
            className={cx('sx-btn', 'xoa', boCho && 'hoi')}
            onClick={bo}
            onBlur={() => setBoCho(false)}
            disabled={busy}
          >
            {boCho
              ? `Bấm lần nữa để bỏ · ${tenDiemGon(sua.supplier_name)}`
              : 'Bỏ phương án'}
          </button>
        )}
        <span className="sr-only" aria-live="polite">
          {boCho && sua
            ? `Bấm lần nữa để bỏ phương án ${ma} · ${sua.cluster_name ?? 'cả SP'} · ${sua.supplier_name}`
            : ''}
        </span>
      </div>
    </aside>
  )
}

/** Thêm điểm gia công tại chỗ (Màn 3) — vào danh mục NCC, nhãn Gia công. */
function ThemDiem({
  stages,
  tuKhoa,
  onXong,
  onHuy,
}: {
  stages: StageRef[]
  tuKhoa: string
  onXong: (id: string, reused: boolean) => void
  onHuy: () => void
}) {
  const [ten, setTen] = useState(tuKhoa)
  const [cty, setCty] = useState('')
  const [lh, setLh] = useState('')
  const [dt, setDt] = useState('')
  const [cd, setCd] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const chan = ten.trim().length < 2 ? 'Gõ tên gọi ngắn (ít nhất 2 ký tự)' : null

  async function luu() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ id: string; reused: boolean }>(
        '/api/dept/production/diem-gia-cong',
        {
          method: 'POST',
          body: {
            short_name: ten.trim(),
            company_name: cty.trim() || null,
            contact_name: lh.trim() || null,
            contact_phone: dt.trim() || null,
            stage_label: cd || null,
          },
        },
      )
      onXong(r.id, r.reused)
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <aside className="sx-lnf" aria-label="Thêm điểm gia công">
      <h3>Thêm điểm gia công vào danh mục NCC</h3>
      <label>
        <span>Tên gọi ngắn</span>
        <input
          value={ten}
          onChange={(e) => setTen(e.target.value)}
          placeholder="Trang Phúc (A.Tỵ)"
        />
      </label>
      <label>
        <span>Tên công ty</span>
        <input
          value={cty}
          onChange={(e) => setCty(e.target.value)}
          placeholder="tuỳ — điền nếu có hoá đơn"
        />
      </label>
      <label>
        <span>Người liên hệ</span>
        <input value={lh} onChange={(e) => setLh(e.target.value)} />
      </label>
      <label>
        <span>Điện thoại</span>
        <input value={dt} onChange={(e) => setDt(e.target.value)} inputMode="tel" />
      </label>
      <label>
        <span>Làm công đoạn</span>
        <select value={cd} onChange={(e) => setCd(e.target.value)}>
          <option value="">—</option>
          {stages.map((s) => (
            <option key={s.code} value={s.label}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <p className="goi">
        Điểm lưu vào danh mục NCC với nhãn <b>Gia công</b>. Tên trùng một NCC đã có thì
        dùng lại NCC đó. Cung ứng bổ sung MST / tài khoản khi lập đơn.
      </p>
      {chan && (
        <ul className="chan">
          <li>{chan}</li>
        </ul>
      )}
      {loi && <div className="sx-err">{loi}</div>}
      <div className="nut">
        <button
          type="button"
          className="sx-btn p"
          aria-disabled={!!chan || busy || undefined}
          onClick={luu}
        >
          {busy ? 'Đang lưu…' : 'Thêm điểm'}
        </button>
        <button type="button" className="sx-btn" onClick={onHuy} disabled={busy}>
          Quay lại
        </button>
      </div>
    </aside>
  )
}
