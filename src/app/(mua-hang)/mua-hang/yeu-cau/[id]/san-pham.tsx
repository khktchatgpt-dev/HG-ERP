'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import { sl } from './lenh.shared'
import type { LenhCtx } from './useLenh'

/**
 * BẢNG SẢN PHẨM của lệnh — chỉ hiện khi bấm "Xem từng sản phẩm" ở dải dữ kiện
 * (Q12 bản vẽ: người mua vào đây để lo đơn, không phải để xem ảnh). Bấm một dòng
 * mở ảnh lớn NGAY DƯỚI dòng đó, không cửa sổ che màn.
 */
export function SanPham({
  d,
  imageUrls,
}: {
  d: LenhCtx
  imageUrls: Record<string, string>
}) {
  const ps = d.lsx.products
  if (!d.moSp || ps.length === 0) return null
  return (
    <div className="ln-sp">
      <div className="bd">
        <table className="ln-t">
          <thead>
            <tr>
              <th style={{ width: 44 }} />
              <th style={{ width: 150 }}>Mã SP</th>
              <th>Tên sản phẩm</th>
              <th className="r" style={{ width: 110 }}>
                Số lượng
              </th>
              <th style={{ width: 70 }}>ĐVT</th>
            </tr>
          </thead>
          <tbody>
            {ps.map((p) => {
              const src = p.image_file_id ? imageUrls[p.image_file_id] : undefined
              const on = d.spXem === p.code
              return (
                <Fragment key={p.code}>
                  <tr
                    className={`pick${on ? ' on' : ''}`}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('a')) return
                      d.setSpXem(on ? null : p.code)
                    }}
                  >
                    <td>
                      {src ? (
                        // eslint-disable-next-line @next/next/no-img-element -- ảnh ngoài, kích thước theo hồ sơ SP
                        <img className="thumb" src={src} alt="" loading="lazy" />
                      ) : (
                        <span className="em">—</span>
                      )}
                    </td>
                    <td>
                      {p.product_id ? (
                        <Link
                          className="lnk mono"
                          href={`/thu-vien/${p.product_id}`}
                          title="Mở hồ sơ sản phẩm"
                        >
                          {p.code}
                        </Link>
                      ) : (
                        <span
                          className="mono mut"
                          title="Dòng lệnh gõ tay — không trỏ vào hồ sơ SP nào"
                        >
                          {p.code}
                        </span>
                      )}
                    </td>
                    <td title={p.name}>{p.name}</td>
                    <td className="r">{sl(p.qty)}</td>
                    <td className="mut">{p.unit ?? '—'}</td>
                  </tr>
                  {on && (
                    <tr className="xem">
                      <td colSpan={5}>
                        {src ? (
                          // eslint-disable-next-line @next/next/no-img-element -- ảnh ngoài, không biết trước kích thước
                          <img src={src} alt={p.code} />
                        ) : (
                          <span className="mut">
                            Hồ sơ sản phẩm chưa có ảnh. Kỹ thuật nạp ảnh vào hồ sơ thì màn này
                            hiện theo.
                          </span>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
