'use client'

import '../_so-phieu/so-phieu.css'
import './so-xuat.css'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Download } from 'lucide-react'
import { useRouterBao } from '@/lib/tai-trang'
import { isoToVn } from '@/lib/date-vn'
import { KY_TAT_CA, doiKy, nhanKy } from '@/lib/kho-so-phieu'
import { searchMatcher } from '@/lib/search-text'
import {
  NHOM_NOI_NHAN,
  THU_TU_NHOM,
  gomTheoThang,
  gomTheoVatTu,
  khoangSo,
  thanhTien,
  tongSoXuat,
  type DongSoXuat,
} from '@/lib/kho-noi-nhan'
import type {
  NoiNhanCoSo,
  SoXuatNoiNhan,
} from '@/modules/dept/warehouse/noi-nhan.service'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  Rong,
  TabNgang,
  ThanhLoc,
  ThanhTT,
} from '../_erp/khung'

type Tab = 'phieu' | 'vat-tu' | 'thang'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const tien = (n: number | null) =>
  n == null ? '—' : Math.round(n).toLocaleString('vi-VN')

/**
 * SỔ XUẤT THEO NƠI NHẬN — khuôn C (bản vẽ XPaESqZXtiSYfWvDcP5QHf, duyệt
 * 05/12/2026). Trái: nơi nhận theo nhóm + số dòng của kỳ. Phải: sổ của nơi đang
 * chọn, ba góc nhìn (theo phiếu · theo vật tư · tháng). Phiếu đã đảo gạch ngang,
 * không cộng; hoàn kho là dòng âm; giá = bình quân HIỆN TẠI (xuất không ghi giá).
 * Đổi nơi / kỳ là điều hướng server (URL), tab + tìm là việc của client.
 */
export function SoXuatScreen({
  ky,
  today,
  noiNhan,
  chonId,
  so,
  tab: tabBanDau,
}: {
  ky: string
  today: string
  noiNhan: NoiNhanCoSo[]
  chonId: string | null
  so: SoXuatNoiNhan | null
  tab: Tab
}) {
  const router = useRouterBao()
  const [tab, setTab] = useState<Tab>(tabBanDau)
  const [q, setQ] = useState('')

  const href = (p: { id?: string | null; ky?: string; tab?: Tab }) => {
    const s = new URLSearchParams()
    const id = p.id === undefined ? chonId : p.id
    if (id) s.set('id', id)
    s.set('ky', p.ky ?? ky)
    const t = p.tab ?? tab
    if (t !== 'phieu') s.set('tab', t)
    return `/warehouse/so-xuat?${s.toString()}`
  }
  const doiTab = (t: Tab) => {
    setTab(t)
    window.history.replaceState(null, '', href({ tab: t }))
  }
  const thangNay = today.slice(0, 7)

  const rows = useMemo(() => so?.rows ?? [], [so])
  const ds: DongSoXuat[] = useMemo(() => {
    if (!q.trim()) return rows
    const khop = searchMatcher(q)
    return rows.filter((r) => khop([r.name, r.code, r.doc_code, r.note ?? '']))
  }, [rows, q])
  const tong = tongSoXuat(ds)
  const theoVatTu = useMemo(() => gomTheoVatTu(ds), [ds])
  const theoThang = useMemo(() => gomTheoThang(ds), [ds])
  const daDao = ds.filter((r) => r.da_dao).length

  const nhom = THU_TU_NHOM.map((g) => ({
    g,
    ds: noiNhan.filter((n) => n.grp === g),
  })).filter((x) => x.ds.length > 0)
  const chon = noiNhan.find((n) => n.id === chonId) ?? null
  const khoang = khoangSo(ky, today)

  const rong = () => (
    <Rong
      tieuDe={
        q.trim()
          ? `Không dòng nào khớp “${q.trim()}”`
          : `${chon?.name ?? 'Nơi này'} chưa có dòng xuất nào ${ky === KY_TAT_CA ? '' : `trong ${nhanKy(ky).toLowerCase()}`}`.trim()
      }
      lyDo={
        q.trim()
          ? 'Tìm theo tên / mã vật tư, số phiếu, ghi chú.'
          : 'Sổ chỉ có phiếu xuất Kho ghi từ 05/12/2026 kèm “Nơi nhận”; xuất cũ chưa được nạp vào sổ.'
      }
      tiep={
        ky !== KY_TAT_CA && !q.trim() ? (
          <Link href={href({ ky: KY_TAT_CA })} className="kh-btn">
            Xem mọi tháng
          </Link>
        ) : undefined
      }
    />
  )

  return (
    <KhoKhung label="Sổ xuất theo nơi nhận">
      <DauTrang
        crumb="Kho › Sổ sách"
        title="Sổ xuất theo nơi nhận"
        ctx={
          chon && so ? (
            <>
              <b>{chon.name}</b> · <b>{fmt(tong.so_dong)}</b> dòng ·{' '}
              <b>{tien(tong.tien)}</b> đ
            </>
          ) : undefined
        }
        actions={
          <>
            <ApNhom>
              <ApNut
                primary
                icon={<Download size={15} aria-hidden />}
                onClick={() => {
                  if (chon)
                    window.location.assign(
                      `/api/dept/warehouse/noi-nhan/so/excel?id=${chon.id}&tu=${khoang.tu}&den=${khoang.den}`,
                    )
                }}
                why={chon ? null : 'Chọn một nơi nhận trước'}
              >
                Xuất Excel
              </ApNut>
            </ApNhom>
          </>
        }
      />

      <ThanhLoc>
        <div className="sp-ky" role="group" aria-label="Kỳ">
          <button
            type="button"
            aria-label="Tháng trước"
            disabled={ky === KY_TAT_CA}
            onClick={() => router.push(href({ ky: doiKy(ky, -1) }), { scroll: false })}
          >
            ‹
          </button>
          <b>{nhanKy(ky)}</b>
          {ky === KY_TAT_CA ? (
            <button
              type="button"
              onClick={() => router.push(href({ ky: thangNay }), { scroll: false })}
            >
              Về tháng này
            </button>
          ) : (
            <>
              <button
                type="button"
                aria-label="Tháng sau"
                disabled={ky >= thangNay}
                onClick={() => router.push(href({ ky: doiKy(ky, 1) }), { scroll: false })}
              >
                ›
              </button>
              <button
                type="button"
                onClick={() => router.push(href({ ky: KY_TAT_CA }), { scroll: false })}
              >
                Mọi tháng
              </button>
            </>
          )}
        </div>
        <input
          type="search"
          value={q}
          placeholder="Tìm vật tư, mã, số phiếu, ghi chú…"
          aria-label="Tìm trong sổ"
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button type="button" className="clr" onClick={() => setQ('')}>
            Bỏ lọc
          </button>
        )}
      </ThanhLoc>

      <div className="sx-body">
        <nav className="sx-ds" aria-label="Nơi nhận">
          {nhom.map(({ g, ds: list }) => (
            <div key={g}>
              <h3>{NHOM_NOI_NHAN[g]}</h3>
              {list.map((n) => (
                <Link
                  key={n.id}
                  href={href({ id: n.id })}
                  aria-current={n.id === chonId}
                  className={n.so_dong === 0 ? 'z' : undefined}
                  scroll={false}
                >
                  <span title={n.name}>{n.name}</span>
                  <span className="n">{n.so_dong > 0 ? fmt(n.so_dong) : '·'}</span>
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="sx-pa">
          <TabNgang
            label="Góc nhìn"
            tabs={[
              { key: 'phieu', label: 'Theo phiếu', on: tab === 'phieu', n: tong.so_dong, onClick: () => doiTab('phieu') }, // prettier-ignore
              { key: 'vat-tu', label: 'Theo vật tư', on: tab === 'vat-tu', n: theoVatTu.length, onClick: () => doiTab('vat-tu') }, // prettier-ignore
              { key: 'thang', label: 'Tháng', on: tab === 'thang', n: theoThang.length, onClick: () => doiTab('thang') }, // prettier-ignore
            ]}
          />
          {!chon || ds.length === 0 ? (
            rong()
          ) : tab === 'phieu' ? (
            <div className="kh-grid">
              <table className="kh-tb" aria-label="Sổ xuất theo phiếu">
                <colgroup>
                  <col style={{ width: 84 }} />
                  <col style={{ width: 132 }} />
                  <col />
                  <col style={{ width: 52 }} />
                  <col style={{ width: 84 }} />
                  <col style={{ width: 98 }} />
                  <col style={{ width: 112 }} />
                  <col style={{ width: 190 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th>Phiếu</th>
                    <th>Tên vật tư</th>
                    <th>ĐVT</th>
                    <th className="r">SL</th>
                    <th className="r">Đơn giá</th>
                    <th className="r">Thành tiền</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {ds.map((r, i) => (
                    <tr
                      key={`${r.doc_id}|${r.material_id}|${i}`}
                      className={['d', r.da_dao && 'sx-dao', r.qty < 0 && 'sx-hoan']
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <td className="kh-num">{isoToVn(r.doc_date)}</td>
                      <td>
                        <Link
                          href={`/warehouse/phieu/${r.doc_id}`}
                          className="kh-lnk kh-ma"
                        >
                          {r.doc_code}
                        </Link>
                        {r.da_dao && <span className="sp-tag s">đã đảo</span>}
                        {r.kind === 'return' && <span className="sp-tag">hoàn kho</span>}
                      </td>
                      <td title={`${r.code} · ${r.name}`}>{r.name}</td>
                      <td className="kh-mut">{r.unit}</td>
                      <td className="r kh-num am">{fmt(r.qty)}</td>
                      <td className="r kh-num">{tien(r.don_gia)}</td>
                      <td className="r kh-num">{tien(thanhTien(r))}</td>
                      <td className="kh-mut" title={r.note ?? undefined}>
                        {r.note ?? ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6}>
                      {fmt(tong.so_dong)} dòng · {fmt(tong.so_vat_tu)} mã · không gồm{' '}
                      {fmt(daDao)} dòng của phiếu đã đảo · SL không cộng (khác ĐVT)
                      {tong.thieu_gia > 0 && ` · ${fmt(tong.thieu_gia)} dòng chưa có giá`}
                    </td>
                    <td className="r kh-num">{tien(tong.tien)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : tab === 'vat-tu' ? (
            <div className="kh-grid">
              <table className="kh-tb" aria-label="Sổ xuất theo vật tư">
                <colgroup>
                  <col style={{ width: 110 }} />
                  <col />
                  <col style={{ width: 52 }} />
                  <col style={{ width: 110 }} />
                  <col style={{ width: 68 }} />
                  <col style={{ width: 112 }} />
                  <col style={{ width: 90 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Mã</th>
                    <th>Tên vật tư</th>
                    <th>ĐVT</th>
                    <th className="r">SL (xuất − hoàn)</th>
                    <th className="r">Số lần</th>
                    <th className="r">Thành tiền</th>
                    <th>Lần cuối</th>
                  </tr>
                </thead>
                <tbody>
                  {theoVatTu.map((v) => (
                    <tr key={v.material_id} className="d">
                      <td className="kh-ma">{v.code}</td>
                      <td title={v.name}>{v.name}</td>
                      <td className="kh-mut">{v.unit}</td>
                      <td className="r kh-num">{fmt(v.qty)}</td>
                      <td className="r kh-num">{fmt(v.so_lan)}</td>
                      <td className="r kh-num">{tien(v.tien)}</td>
                      <td className="kh-num kh-mut">{isoToVn(v.lan_cuoi)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={5}>
                      {fmt(theoVatTu.length)} mã · SL không cộng (khác ĐVT)
                    </td>
                    <td className="r kh-num">{tien(tong.tien)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="kh-grid">
              <table className="kh-tb" aria-label="Sổ xuất theo tháng">
                <colgroup>
                  <col style={{ width: 140 }} />
                  <col style={{ width: 100 }} />
                  <col style={{ width: 140 }} />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th>Tháng</th>
                    <th className="r">Số dòng</th>
                    <th className="r">Thành tiền</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {theoThang.map((t) => (
                    <tr key={t.thang} className="d">
                      <td>{`Tháng ${t.thang.slice(5, 7)}/${t.thang.slice(0, 4)}`}</td>
                      <td className="r kh-num">{fmt(t.so_dong)}</td>
                      <td className="r kh-num">{tien(t.tien)}</td>
                      <td />
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Cộng</td>
                    <td className="r kh-num">{fmt(tong.so_dong)}</td>
                    <td className="r kh-num">{tien(tong.tien)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </div>

      <ThanhTT
        left={
          chon
            ? 'Phiếu gạch ngang đã bị đảo, không cộng · hoàn kho là dòng âm · giá là bình quân hiện tại của mã'
            : 'Chọn một nơi nhận ở cột trái'
        }
        right={
          <>
            <b>{fmt(noiNhan.filter((n) => n.so_dong > 0).length)}</b> /{' '}
            {fmt(noiNhan.length)} nơi có xuất
          </>
        }
      />
    </KhoKhung>
  )
}
