'use client'

import { Fragment, useRef, useState, type KeyboardEvent } from 'react'
import { thieuTon, tongTheoDvt, type DongXuat } from '@/lib/kho-phieu-xuat'
import { heSoCua, type DonViKhac } from '@/lib/don-vi-khac'
import { useBeRong } from '@/lib/use-be-rong'
import { GoiY, OChu } from '../_erp/o-nhap'
import { KhaiDv, OLanNay, chuSoGhi, laUocLuong } from './o-lan-nay'
import { ChiTietMa } from './chi-tiet-ma'

/** Bày 4 số lẻ (cột hẹp); sổ vẫn lưu 6 (0315). */
const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
const KHONG: DonViKhac[] = []

/** "≈1.300" — tồn quy ra đơn vị dòng đang chọn (Q3: chỉ khi chọn đơn vị khác). */
function quyTon(r: DongXuat, ds: DonViKhac[]): string | null {
  if (!r.dv || r.qty_ok == null) return null
  const f = heSoCua(r.dv, r.unit, ds)
  return f
    ? `≈${Math.floor(Number((r.qty_ok / f).toFixed(6))).toLocaleString('vi-VN')}`
    : null
}

/**
 * LƯỚI PHIẾU XUẤT — dựng lại theo bản vẽ 09/12/2026
 * (https://claude.ai/artifact/1k7KWAHnwjECPKkkf9GWrC, duyệt Q1–Q6). Mỗi dòng MỘT hàng:
 * Mã · Tên · Kệ · Tồn dùng được · Xuất (số + đơn vị) · Sổ ghi (theo ĐVT kho) · Còn lại ·
 * Ghi chú. Thông tin mã (tồn theo kệ, phiếu gần nhất) mở DƯỚI dòng bằng nút ⓘ — không
 * còn ngăn phải bóp cột Tên. Khai đơn vị mới cũng là một hàng dưới dòng. Chân tổng TÁCH
 * theo ĐVT kho. Thiếu tồn không chặn ở lưới (server là người quyết), chỉ tô cột Còn lại.
 * Khung < 600px (điện thoại): mỗi dòng một khối, ô số to.
 */
export function LuoiXuat({
  rows,
  patch,
  xoa,
  keCua,
  donViKhac,
  canKhaiDv,
  onDaKhai,
}: {
  rows: DongXuat[]
  patch: (i: number, p: Partial<DongXuat>) => void
  xoa: (i: number) => void
  /** Kệ của mã (từ tồn nạp sẵn) — thủ kho biết đi lấy ở đâu. */
  keCua: (id: string) => string | null
  /** Đơn vị khác theo mã (0314). */
  donViKhac: Record<string, DonViKhac[]>
  /** Được khai đơn vị khác tại chỗ (quyền sửa danh mục). */
  canKhaiDv: boolean
  onDaKhai: (materialId: string, ds: DonViKhac[]) => void
}) {
  const dsDv = (id: string) => donViKhac[id] ?? KHONG
  const khung = useRef<HTMLDivElement>(null)
  const rong = useBeRong(khung)
  /** Dòng đang mở thông tin mã (ⓘ). Một lúc một dòng. */
  const [moId, setMoId] = useState<string | null>(null)
  const tong = tongTheoDvt(rows)
  /** Có dòng quy theo hệ số cân đo → chân tổng nói số là gần đúng (luật 2). */
  const coUoc = rows.some((r) => r.qty > 0 && laUocLuong(r, dsDv(r.id)))
  /*
    Enter ở ô số: xuống ô số dòng dưới; dòng cuối thì về ô tìm "+ Thêm dòng"
    (27/10/2026) — cả phiếu đi bằng bàn phím: gõ mã ↵ gõ số ↵ gõ mã ↵ …
  */
  const sangO = (i: number) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return
    const ke = document.getElementById(
      i + 1 < rows.length ? `xuat-qty-${i + 1}` : 'xuat-tim',
    ) as HTMLInputElement | null
    ke?.focus()
    ke?.select()
  }
  const oXuat = (r: DongXuat, i: number) => (
    <OLanNay
      r={r}
      i={i}
      ds={dsDv(r.id)}
      patch={patch}
      tone={thieuTon(r) != null ? 'need' : undefined}
      canKhai={canKhaiDv}
    />
  )
  const oGhiChu = (r: DongXuat, i: number) => (
    <OChu
      value={r.note}
      onCommit={(v) => patch(i, { note: v })}
      placeholder="ghi chú (không bắt buộc)"
      label={`Ghi chú ${r.code}`}
    />
  )
  const nutXoa = (i: number, code: string, chu = 'Xoá') => (
    <button
      type="button"
      className={chu === '×' ? 'mo' : 'kh-btn'}
      style={chu === '×' ? { color: 'var(--kh-stop)' } : undefined}
      onClick={() => xoa(i)}
      aria-label={`Xoá dòng ${code}`}
      title="Xoá dòng"
    >
      {chu}
    </button>
  )
  const nutMo = (r: DongXuat) => (
    <button
      type="button"
      className="mo kh-ngan-nut"
      onClick={() => setMoId((x) => (x === r.id ? null : r.id))}
      aria-expanded={moId === r.id}
      aria-label={`Xem tồn và biến động ${r.code}`}
      title="Tồn theo kệ, phiếu gần nhất, đơn vị đã khai"
    >
      ⓘ
    </button>
  )

  if (rong > 0 && rong < 600)
    return (
      <div ref={khung} className="kh-pl" aria-label="Dòng hàng xuất">
        {rows.length === 0 && (
          <div className="kh-pl-dong kh-mut">
            <span className="full">
              Chưa có dòng nào — gõ mã hoặc tên vật tư ở ô “Thêm dòng”.
            </span>
          </div>
        )}
        {rows.map((r, i) => {
          const th = thieuTon(r)
          const sg = chuSoGhi(r, dsDv(r.id))
          return (
            <div key={r.id} className="kh-pl-dong">
              <span style={{ minWidth: 0 }}>
                <span className="kh-ma">{r.code}</span>
                <span style={{ display: 'block', fontWeight: 600 }}>{r.name}</span>
                <span
                  className="kh-mut kh-num"
                  style={{ display: 'block', fontSize: 12 }}
                >
                  tồn {r.qty_ok == null ? '?' : fmt(r.qty_ok)} {r.unit}
                </span>
              </span>
              <span onKeyDown={sangO(i)}>
                {oXuat(r, i)}
                {th != null ? (
                  <GoiY tone="warn">
                    thiếu {fmt(th)} {r.unit}
                  </GoiY>
                ) : (
                  r.dv && sg && <GoiY tone="mut">sổ ghi {sg}</GoiY>
                )}
              </span>
              {r.khai && (
                <span className="full">
                  <KhaiDv r={r} i={i} ds={dsDv(r.id)} patch={patch} onDaKhai={onDaKhai} />
                </span>
              )}
              <span className="full" style={{ display: 'flex', gap: 8 }}>
                <span style={{ flex: 1 }}>{oGhiChu(r, i)}</span>
                {nutXoa(i, r.code)}
              </span>
            </div>
          )
        })}
      </div>
    )

  // Khung hẹp (laptop phóng to): bỏ cột Kệ + Ghi chú (ghi chú xuống dưới tên).
  const gon = rong > 0 && rong < 960
  const soCot = gon ? 8 : 10
  return (
    <div ref={khung} className="kh-grid">
      <table className="kh-tb kh-tb-xuat" aria-label="Dòng hàng xuất">
        <colgroup>
          <col style={{ width: 30 }} />
          <col style={{ width: 104 }} />
          <col />
          {!gon && <col style={{ width: 56 }} />}
          <col style={{ width: 124 }} />
          <col style={{ width: 168 }} />
          <col style={{ width: 96 }} />
          <col style={{ width: 84 }} />
          {!gon && <col style={{ width: rong > 0 && rong < 1100 ? 140 : 190 }} />}
          <col style={{ width: 30 }} />
        </colgroup>
        <thead>
          <tr>
            <th>#</th>
            <th>Mã</th>
            <th>Tên vật tư</th>
            {!gon && <th>Kệ</th>}
            <th className="r">Tồn dùng được</th>
            <th>Xuất · số · đơn vị</th>
            <th className="r" title="Số trừ sổ, theo ĐVT kho">
              Sổ ghi
            </th>
            <th className="r">Còn lại</th>
            {!gon && <th>Ghi chú</th>}
            <th aria-label="Xoá dòng" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const th = thieuTon(r)
            const ds = dsDv(r.id)
            const ke = keCua(r.id)
            const sg = chuSoGhi(r, dsDv(r.id))
            const con =
              r.khai || r.qty_ok == null || !(r.qty > 0) ? null : r.qty_ok - r.qty
            const qt = quyTon(r, ds)
            return (
              <Fragment key={r.id}>
                <tr className={th != null ? 'd f thieu' : 'd f'}>
                  <td className="kh-num kh-mut">{i + 1}</td>
                  <td className="kh-ma">
                    {r.code}
                    {nutMo(r)}
                  </td>
                  <td title={r.name}>
                    <span className="ten1">{r.name}</span>
                    {gon && oGhiChu(r, i)}
                  </td>
                  {!gon && <td className={ke ? 'kh-num' : 'kh-empty'}>{ke ?? '—'}</td>}
                  <td className="r kh-num">
                    {r.qty_ok == null ? (
                      <span className="kh-empty">?</span>
                    ) : (
                      <>
                        {fmt(r.qty_ok)} <span className="kh-mut">{r.unit}</span>
                        {qt && (
                          <span className="kh-mut" title={`quy ra ${r.dv}`}>
                            {' '}
                            {qt}
                          </span>
                        )}
                      </>
                    )}
                  </td>
                  <td className="go" onKeyDown={sangO(i)}>
                    {oXuat(r, i)}
                  </td>
                  <td className="r kh-num">
                    {sg ?? <span className="kh-empty">—</span>}
                  </td>
                  <td className={th != null ? 'r kh-num kh-stop' : 'r kh-num'}>
                    {th != null ? `thiếu ${fmt(th)}` : con == null ? '' : fmt(con)}
                  </td>
                  {!gon && <td className="go">{oGhiChu(r, i)}</td>}
                  <td>{nutXoa(i, r.code, '×')}</td>
                </tr>
                {r.khai && (
                  <tr className="exp">
                    <td colSpan={soCot}>
                      <KhaiDv r={r} i={i} ds={ds} patch={patch} onDaKhai={onDaKhai} />
                    </td>
                  </tr>
                )}
                {moId === r.id && (
                  <tr className="exp">
                    <td colSpan={soCot}>
                      <ChiTietMa id={r.id} code={r.code} unit={r.unit} ds={ds} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={soCot}
                className="kh-mut"
                style={{ textAlign: 'center', padding: 20 }}
              >
                Chưa có dòng nào — gõ mã hoặc tên vật tư ở ô “Thêm dòng” phía trên, hoặc
                bấm “Chọn nhiều từ tồn kho”.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={soCot}>
              <span className="kh-b">Tổng · {rows.length} dòng</span>
              <span className="kh-num" style={{ marginLeft: 16 }}>
                {tong.length === 0
                  ? 'chưa dòng nào có số'
                  : `Sổ ghi theo ĐVT kho: ${tong.map((t) => `${fmt(t.qty)} ${t.unit}`).join(' · ')}`}
              </span>
              {coUoc && (
                <span className="kh-mut" style={{ marginLeft: 16 }}>
                  ≈ quy theo hệ số cân đo (đổi theo lô) — đối chiếu bằng cân khi kiểm kê
                </span>
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
