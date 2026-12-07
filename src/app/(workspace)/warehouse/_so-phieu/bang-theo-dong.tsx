'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { nhanLyDo } from '@/lib/kho-ma-ly-do'
import { dongTinh, type SoPhieuDongVt, type SoPhieuLoai } from '@/lib/kho-so-phieu'

const fmt = (n: number) => n.toLocaleString('vi-VN')
const fmtSl = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
const ngayNgan = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** Cộng các dòng tính được: SL theo từng ĐVT (không cộng chéo đơn vị), tiền, số dòng thiếu giá. */
export function tongTheoDong(ds: readonly SoPhieuDongVt[]) {
  const sl = new Map<string, number>()
  let tien = 0
  let thieu = 0
  let ngoai = 0
  for (const d of ds) {
    if (!dongTinh(d)) {
      ngoai++
      continue
    }
    sl.set(d.unit, (sl.get(d.unit) ?? 0) + d.qty)
    if (d.thanh_tien == null) thieu++
    else tien += d.thanh_tien
  }
  return { sl, tien, thieu, ngoai }
}

/**
 * TAB "THEO DÒNG" (Kho B4, 07/12/2026 — Q5; chép SAP MB51 / Dynamics Item
 * transactions): mỗi hàng một dòng phiếu — mã nào ra / vào, cho ai, bao nhiêu,
 * đáng bao nhiêu. Dòng của phiếu đảo / đã bị đảo / từ chối bày mờ, không cộng.
 * Chân bảng cộng SL CHỈ khi cả tập một ĐVT — cộng "Cái" với "kg" là số vô nghĩa.
 */
export function BangTheoDong({
  loai,
  ds,
  coGia,
  gon,
  chan,
}: {
  loai: SoPhieuLoai
  ds: SoPhieuDongVt[]
  coGia: boolean
  gon: boolean
  chan: ReactNode
}) {
  const nhap = loai === 'receipt'
  const t = tongTheoDong(ds)
  const motDvt = t.sl.size === 1 ? [...t.sl.entries()][0] : null
  const truocSl = 5
  return (
    <div className="kh-grid">
      <table className="kh-tb" aria-label={nhap ? 'Dòng phiếu nhập' : 'Dòng phiếu xuất'}>
        <colgroup>
          <col style={{ width: 58 }} />
          <col style={{ width: 122 }} />
          <col style={{ width: 96 }} />
          <col />
          <col style={{ width: 50 }} />
          <col style={{ width: 76 }} />
          {coGia && <col style={{ width: 96 }} />}
          {coGia && <col style={{ width: 116 }} />}
          <col style={{ width: 112 }} />
          {!gon && <col style={{ width: 150 }} />}
        </colgroup>
        <thead>
          <tr>
            <th>Ngày</th>
            <th>Số phiếu</th>
            <th>Mã</th>
            <th>Vật tư</th>
            <th>ĐVT</th>
            <th className="r">SL</th>
            {coGia && <th className="r">Đơn giá</th>}
            {coGia && <th className="r">Thành tiền</th>}
            <th>Lý do</th>
            {!gon && <th>{nhap ? 'Nhà cung cấp' : 'Nơi nhận'}</th>}
          </tr>
        </thead>
        <tbody>
          {ds.map((d) => {
            const tinh = dongTinh(d)
            const ly = d.dao_cua ? 'Phiếu đảo' : (nhanLyDo(d.ma) ?? '—')
            return (
              <tr
                key={d.id}
                className={tinh ? 'd' : 'd sp-dao'}
                title={
                  d.dao_cua
                    ? 'Dòng của phiếu đảo — không cộng'
                    : d.dao_boi
                      ? 'Phiếu đã bị đảo — không cộng'
                      : d.tu_choi
                        ? 'Phiếu chưa ghi sổ — không cộng'
                        : undefined
                }
              >
                <td className="kh-num">{ngayNgan(d.doc_date)}</td>
                <td>
                  <Link href={`/warehouse/phieu/${d.doc_id}`} className="kh-lnk sp-ma">
                    {d.doc_code}
                  </Link>
                </td>
                <td className="kh-num">{d.code}</td>
                <td title={d.name}>{d.name}</td>
                <td>{d.unit}</td>
                <td className="r kh-num">{fmtSl(d.qty)}</td>
                {coGia && (
                  <td className="r kh-num">
                    {d.don_gia == null ? (
                      <span className="sp-thieu">chưa có giá</span>
                    ) : (
                      fmtSl(d.don_gia)
                    )}
                  </td>
                )}
                {coGia && (
                  <td className="r kh-num">
                    {d.thanh_tien == null ? '' : fmt(d.thanh_tien)}
                  </td>
                )}
                <td
                  title={[d.ma && `${d.ma} · ${ly}`, d.lenh.join(', ')].filter(Boolean).join(' — ') || undefined} // prettier-ignore
                >
                  {ly}
                </td>
                {!gon && (
                  <td title={d.ben ?? undefined}>
                    {d.ben ?? <span className="kh-empty">—</span>}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={truocSl}>
              {chan}
              {t.sl.size > 1 &&
                ` · ${fmt(t.sl.size)} ĐVT khác nhau, không cộng SL — tìm một mã để ra tổng`}
            </td>
            <td className="r kh-num">{motDvt ? fmtSl(motDvt[1]) : ''}</td>
            {coGia && <td />}
            {coGia && <td className="r kh-num">{fmt(t.tien)}</td>}
            <td colSpan={gon ? 1 : 2} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
