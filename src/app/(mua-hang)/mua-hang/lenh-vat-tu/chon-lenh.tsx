'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { GOC, type LenhGon } from './vtl.shared'

/**
 * Ô chọn lệnh ở đầu trang: ‹ [lệnh] ›. Đổi lệnh là về màn Tổng quan của lệnh đó — sản
 * phẩm của hai lệnh khác nhau nên không giữ tờ đang mở. Dùng chung cho màn Tổng quan và
 * màn các tờ vật tư.
 *
 * Xếp theo NGÀY XUẤT, lệnh xuất sớm nhất đứng đầu (bản rà 8 bước 8, 26/12/2026) — người
 * mua lo lệnh gấp trước; lệnh chưa có ngày xuất đứng cuối. Mỗi dòng ghi ngày xuất, và lệnh
 * chưa có số cần (chưa có bảng kê mua, hồ sơ chưa có định mức vật tư mua) ghi rõ điều đó
 * ngay trong ô chọn — trước đây phải mở lệnh ra mới biết. Trước 26/12 ô chọn chia ba nhóm
 * theo nguồn số cần, nên lệnh sắp xuất có thể nằm tít dưới.
 */

const ngayXuat = (iso: string | null | undefined) =>
  iso ? `xuất ${iso.slice(8, 10)}/${iso.slice(5, 7)}` : 'chưa có ngày xuất'

const nhanLenh = (l: LenhGon) =>
  [l.code, ngayXuat(l.ngayXuat), !l.coBangKe && !l.coHoSo ? 'chưa có số cần' : '']
    .filter(Boolean)
    .join(' · ')

export function ChonLenh({ lenh, dsLenh }: { lenh: LenhGon; dsLenh: LenhGon[] }) {
  const router = useRouterBao()
  const ds = useMemo(
    () =>
      [...dsLenh].sort((a, b) => {
        const x = a.ngayXuat ?? ''
        const y = b.ngayXuat ?? ''
        if (x !== y) return !x ? 1 : !y ? -1 : x < y ? -1 : 1
        return a.code.localeCompare(b.code)
      }),
    [dsLenh],
  )
  const i = ds.findIndex((l) => l.id === lenh.id)
  const truoc = ds[i - 1]
  const sau = ds[i + 1]
  return (
    <span className="buoc">
      {truoc ? (
        <Link
          className="b"
          href={`${GOC}/${truoc.id}`}
          aria-label={`Lệnh xuất trước đó: ${truoc.code}`}
          title={nhanLenh(truoc)}
        >
          ‹
        </Link>
      ) : (
        <span className="b tat" aria-hidden>
          ‹
        </span>
      )}
      <select
        className="sel m"
        value={lenh.id}
        aria-label="Chọn lệnh — xếp theo ngày xuất"
        title="Các lệnh đang chạy, xuất sớm nhất đứng đầu"
        onChange={(e) => router.push(`${GOC}/${e.target.value}`)}
      >
        {ds.map((l) => (
          <option key={l.id} value={l.id}>
            {nhanLenh(l)}
          </option>
        ))}
        {i < 0 && <option value={lenh.id}>{lenh.code}</option>}
      </select>
      {sau ? (
        <Link
          className="b"
          href={`${GOC}/${sau.id}`}
          aria-label={`Lệnh xuất kế tiếp: ${sau.code}`}
          title={nhanLenh(sau)}
        >
          ›
        </Link>
      ) : (
        <span className="b tat" aria-hidden>
          ›
        </span>
      )}
    </span>
  )
}
