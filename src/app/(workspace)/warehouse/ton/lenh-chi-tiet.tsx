'use client'

import { useState } from 'react'
import Link from 'next/link'
import { isoToVn } from '@/lib/date-vn'
import { lenhGon, type LenhDong, type MaChiTiet } from './ton-lenh.shared'

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
const EPS = 1e-6

type Ngan = 'con' | 'het' | 'du'

/**
 * CHI TIẾT MỘT LỆNH — mở NGAY DƯỚI DÒNG của Tồn kho theo lệnh (Kho lối ERP · B1,
 * K2: chi tiết dưới dòng thay hộp nổi). Chỉ để xem; bấm mã sang Tồn kho
 * theo mã, nơi có các phiếu gần nhất.
 *
 * Ba ngăn: Còn trong kho · Kho hết · Đã xuất đủ (phiếu có ghi lệnh). Mã chung với lệnh khác thì nói
 * rõ lệnh kia; ở ngăn Kho hết mỗi dòng nói VÌ SAO (tồn 0, hay tồn đang chia cho
 * lệnh hạn xuất sớm hơn — NK-0044 của 06-MX đang chia cho YOTRIO).
 */
export function LenhChiTiet({ lenh, rows }: { lenh: LenhDong; rows: MaChiTiet[] }) {
  const con = rows.filter((r) => r.con > EPS && r.chia > EPS)
  const het = rows.filter((r) => r.con > EPS && r.chia <= EPS)
  const du = rows.filter((r) => r.con <= EPS)
  const [ngan, setNgan] = useState<Ngan>(con.length > 0 ? 'con' : het.length > 0 ? 'het' : 'du') // prettier-ignore
  const theoMa = (a: MaChiTiet, b: MaChiTiet) => a.code.localeCompare(b.code, 'vi')
  const ds = (ngan === 'con' ? con : ngan === 'het' ? het : du).slice().sort(theoMa)

  return (
    <div role="region" aria-label={`Hàng của lệnh ${lenh.code}`}>
      <div className="kh-in-tabs" role="tablist" aria-label="Hàng của lệnh">
        {(
          [
            ['con', 'Còn trong kho', con.length],
            ['het', 'Kho hết', het.length],
            ['du', 'Đã xuất đủ', du.length],
          ] as const
        ).map(([id, ten, n]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={ngan === id}
            onClick={() => setNgan(id)}
          >
            {ten} <span className="kh-num">{n}</span>
          </button>
        ))}
        <span className="sp">
          {lenh.xuat_cuoi
            ? `phiếu cũ có ghi lệnh: ${isoToVn(lenh.xuat_cuoi)}`
            : 'không có phiếu xuất nào ghi lệnh này'}
        </span>
      </div>

      {ds.length === 0 ? (
        <div className="kh-in-rong">
          {ngan === 'con'
            ? 'Kho không còn hàng nào của lệnh này.'
            : ngan === 'het'
              ? 'Không mã nào của lệnh đã hết trong kho.'
              : 'Không mã nào xuất đủ theo phiếu có ghi lệnh. Phiếu từ 04/12/2026 không ghi lệnh.'}
        </div>
      ) : (
        <table
          className="kh-in"
          aria-label={
            ngan === 'con'
              ? 'Mã còn trong kho'
              : ngan === 'het'
                ? 'Mã kho hết'
                : 'Mã đã xuất đủ'
          }
        >
          <colgroup>
            <col style={{ width: 96 }} />
            <col />
            <col style={{ width: 56 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 84 }} />
            {ngan === 'con' && <col style={{ width: 88 }} />}
            {ngan !== 'du' && <col style={{ width: ngan === 'con' ? 190 : 280 }} />}
          </colgroup>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Tên vật tư</th>
              <th>ĐVT</th>
              <th className="r">Đã về</th>
              <th
                className="r"
                title="Phiếu xuất có ghi lệnh; phiếu từ 04/12/2026 không ghi"
              >
                Đã xuất
              </th>
              {ngan === 'con' && (
                <th className="r" title="Phần tồn thật máy ước cho lệnh này">
                  Kho còn
                </th>
              )}
              {ngan !== 'du' && <th>{ngan === 'con' ? 'Ghi chú' : 'Vì sao kho hết'}</th>}
            </tr>
          </thead>
          <tbody>
            {ds.map((r) => (
              <tr key={r.material_id}>
                <td>
                  <Link
                    href={`/warehouse/ton?ro=all&q=${encodeURIComponent(r.code)}`}
                    className="kh-ma kh-lnk"
                    title="Xem tồn và phiếu gần nhất của mã"
                  >
                    {r.code}
                  </Link>
                </td>
                <td title={r.name} className={ngan === 'het' ? 'kh-mut' : undefined}>
                  {r.name}
                </td>
                <td className="kh-mut">{r.unit}</td>
                <td className="r kh-num">{so(r.ve)}</td>
                <td className="r kh-num kh-mut">{r.xuat > EPS ? so(r.xuat) : '·'}</td>
                {ngan === 'con' && <td className="r kh-num kh-b">{so(r.chia)}</td>}
                {ngan !== 'du' && (
                  <td
                    title={
                      r.chung.length > 0 ? `Chung với ${r.chung.join(', ')}` : undefined
                    }
                  >
                    {ngan === 'con' ? (
                      <>
                        {r.chung.length > 0 && (
                          <span className="kh-tag">
                            chung {r.chung.map(lenhGon).join(', ')}
                          </span>
                        )}
                      </>
                    ) : r.ton > EPS && r.chung.length > 0 ? (
                      `Kho còn ${so(r.ton)}, đang chia cho ${r.chung.map(lenhGon).join(', ')}`
                    ) : (
                      'Tồn dùng được bằng 0'
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="kh-in-rong" style={{ padding: '6px 12px', fontSize: 11.5 }}>
        Số theo ĐVT từng mã, không cộng dồn.
      </div>
    </div>
  )
}
