'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { tenDiemGon } from '@/lib/lam-ngoai'
import { BangSo } from './bang-so'
import { BangPhieuGc } from './bang-phieu-gc'
import { BangDiem } from './bang-diem'
import { XuatThang } from './xuat-thang'
import {
  TAB_SO,
  fmt,
  hopTab,
  phieuHref,
  type SoPayload,
  type TabSo,
} from './gia-cong.shared'

/**
 * SỔ GIA CÔNG — B2 Màn 1 + Màn 5 (bản vẽ CqEaovg9cit5uZL1ZyqpsR). KHÔNG kit, khung
 * `_erp` của Sản xuất. Khuôn C gom theo ĐIỂM (Thống kê làm việc với người mang giấy
 * tới, không theo lệnh). Lọc điểm / lệnh / tìm tại trình duyệt — tab đếm SAU lọc
 * nên số trên tab = số dòng bấm vào thấy.
 */
export function GiaCongScreen({
  data,
  tabDau,
  diemDau,
  ghi,
}: {
  data: SoPayload
  tabDau: TabSo
  diemDau: string
  ghi: string | null
}) {
  const [tab, setTab] = useState<TabSo>(tabDau)
  const [diem, setDiem] = useState(diemDau)
  const [lenh, setLenh] = useState('')
  const [tim, setTim] = useState('')
  const [baoGhi, setBaoGhi] = useState(ghi)

  const dsDiem = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of data.rows) m.set(r.supplier_id, r.supplier_name)
    return [...m]
      .map(([id, ten]) => [id, tenDiemGon(ten)] as const)
      .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
  }, [data.rows])
  const dsLenh = useMemo(
    () => [...new Set(data.rows.map((r) => r.lsx_code))].sort(),
    [data.rows],
  )

  const q = tim.trim().toLowerCase()
  const loc = useMemo(
    () =>
      data.rows.filter(
        (r) =>
          (!diem || r.supplier_id === diem) &&
          (!lenh || r.lsx_code === lenh) &&
          (!q ||
            `${r.lsx_code} ${r.product_code} ${r.cluster_name ?? 'cả sp'} ${r.supplier_name}`
              .toLowerCase()
              .includes(q)),
      ),
    [data.rows, diem, lenh, q],
  )
  const dem = (t: TabSo) => loc.filter((r) => hopTab(t, r.tinh_trang)).length
  const rows =
    tab === 'phieu' || tab === 'diem' ? [] : loc.filter((r) => hopTab(tab, r.tinh_trang))
  const oDiem = rows.reduce((a, r) => a + Math.max(0, r.so.o_diem), 0)
  const ghiHref = (loai: string) =>
    `/thongke/gia-cong/ghi?loai=${loai}${diem ? `&diem=${diem}` : ''}`
  const doiTab = (t: TabSo) => {
    setTab(t)
    const u = new URL(window.location.href)
    u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u)
  }

  return (
    <SxKhung bare label="Gia công ngoài">
      <div className="sx-body">
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">Thống kê</span>
            <h1>
              Gia công ngoài{' '}
              <span className="mut" style={{ fontWeight: 400, fontSize: 12.5 }}>
                · hàng đang ở điểm · hôm nay {data.today.split('-').reverse().join('/')}
              </span>
            </h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            {data.can_edit && (
              <ApNhomNhan lb="Ghi phiếu">
                <ApNut href={ghiHref('giao')}>Giao đi</ApNut>
                <ApNut href={ghiHref('chuyen')}>Chuyển điểm</ApNut>
                <ApNut primary href={ghiHref('nhan')}>
                  Ghi nhận về
                </ApNut>
              </ApNhomNhan>
            )}
            <XuatThang
              today={data.today}
              diem={data.diem}
              ghiHref={data.can_edit ? ghiHref('giao') : null}
            />
          </div>
        </div>

        <TabNgang
          label="Sổ gia công"
          tabs={TAB_SO.map((t) => ({
            key: t.key,
            label: t.label,
            n:
              t.key === 'phieu'
                ? data.phieu.length
                : t.key === 'diem'
                  ? data.diem.filter((d) => d.is_active).length
                  : dem(t.key),
            on: tab === t.key,
            onClick: () => doiTab(t.key),
          }))}
        />

        {tab !== 'diem' && tab !== 'phieu' && (
          <div className="sx-hc">
            <label className="c">
              Điểm
              <select
                value={diem}
                onChange={(e) => setDiem(e.target.value)}
                aria-label="Lọc điểm"
              >
                <option value="">tất cả</option>
                {dsDiem.map(([id, ten]) => (
                  <option key={id} value={id}>
                    {ten}
                  </option>
                ))}
              </select>
            </label>
            <label className="c">
              Lệnh
              <select
                value={lenh}
                onChange={(e) => setLenh(e.target.value)}
                aria-label="Lọc lệnh"
              >
                <option value="">tất cả</option>
                {dsLenh.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <input
              className="sx-in"
              value={tim}
              onChange={(e) => setTim(e.target.value)}
              placeholder="Tìm lệnh, mã, cụm, điểm…"
              aria-label="Tìm khoản gia công"
              style={{ width: 260 }}
            />
            <span className="mut">
              Gom theo điểm · bấm mã lệnh → tab Làm ngoài của lệnh
            </span>
          </div>
        )}

        {baoGhi && (
          <div className="sx-note ok">
            <span>
              Đã ghi <b>{baoGhi}</b> ·{' '}
              <Link className="lnk" href={phieuHref(baoGhi)}>
                Mở phiếu ›
              </Link>
            </span>
            <button type="button" className="lnk mut" onClick={() => setBaoGhi(null)}>
              Đóng
            </button>
          </div>
        )}

        {tab === 'diem' ? (
          <BangDiem data={data} />
        ) : tab === 'phieu' ? (
          <BangPhieuGc data={data} />
        ) : (
          <BangSo data={data} rows={rows} tab={tab} ghiHref={ghiHref} />
        )}

        <ThanhTT
          left={
            tab === 'diem' ? (
              <>
                {data.diem.filter((d) => d.is_active).length} điểm đang dùng ·{' '}
                {data.diem.filter((d) => !d.is_active).length} ngừng dùng
              </>
            ) : tab === 'phieu' ? (
              <>{data.phieu.length} phiếu trong 92 ngày gần nhất</>
            ) : (
              <>
                {rows.length} khoản · ở điểm <b>{fmt(oDiem)}</b>
              </>
            )
          }
          right="Ở điểm = đã giao − đã rời điểm (đạt + lỗi về + chuyển đi) · cùng một hàm cho sổ, phiếu, Hồ sơ lệnh"
        />
      </div>
    </SxKhung>
  )
}
