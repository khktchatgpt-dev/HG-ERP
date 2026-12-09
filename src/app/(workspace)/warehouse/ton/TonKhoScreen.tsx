'use client'

import './ton-ma.css'
import { useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useRouterBao } from '@/lib/tai-trang'
import { useTimUrl } from '../_erp/useTimUrl'
import { ArrowUpFromLine, NotebookPen } from 'lucide-react'
import { useBeRong } from '@/lib/use-be-rong'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  MenuNut,
  PhanTrang,
  Rong,
  So,
  TabNgang,
  ThanhLoc,
  ThanhTT,
} from '../_erp/khung'
import { RO_NHAN, RO_TON, type RoTon } from './ro-ton'
import { lenhGon, type CuaLenh } from './ton-lenh.shared'
import { KhungMa } from './khung-ma'
import type { NguonGia } from '@/lib/kho-gia-tri-ton'

export type TonRow = {
  material_id: string
  code: string
  name: string
  unit: string
  qty_ok: number
  /** Tổng trên sổ (mọi trạng thái) — số Cập nhật số thực tế so với. */
  on_hand: number
  qty_qc: number
  qty_blocked: number
  reserved: number
  available: number
  shelf_location: string | null
  is_low: boolean
  min_stock: number
  /** Đơn giá bình quân (Báo cáo tháng, tháng đang chạy). Null = chưa có giá. */
  don_gia: number | null
  /** Dùng được × đơn giá; null = chưa có giá. */
  gia_tri: number | null
  /** Lần nhập có giá gần nhất. */
  nguon: NguonGia | null
}

/** Tổng giá trị của CẢ rổ + tìm + nhóm đang xem (không chỉ trang này). */
export type TongTon = {
  gia_tri: number
  co_gia: number
  chua_gia: number
  homNay: string
}

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const tien = (n: number) => Math.round(n).toLocaleString('vi-VN')

/**
 * TỒN KHO · THEO MÃ — B3 "Kho cho người mới" (bản vẽ B1
 * https://claude.ai/artifact/QpEkCkMHdMhFhF3WYhEF7z, duyệt 27/10/2026). Viết
 * tay, không kit — khung chung ở `../_erp/khung.tsx`.
 *
 * Câu màn trả lời: "mã này còn bao nhiêu, ở kệ nào, của lệnh nào?". Đo trước khi
 * làm lại: 67 nút ở màn đầu (8 ô rổ, 21 nhóm, ▸ từng dòng), 11 cột. Nay: ô tìm
 * lớn, MỘT ô "Lọc" (tám rổ, kèm số) + ô nhóm, lưới 6 cột; chọn dòng thì khung
 * bên phải (`khung-ma.tsx`) bày mọi thứ về mã đó + Xuất / Cập nhật số thực tế.
 * "Dùng được" vẫn là số tính đủ–thiếu, không phải tổng tồn.
 *
 * Mọi bộ lọc trên URL, server lọc + cắt trang (13.540 mã).
 */
export function TonKhoScreen({
  rows,
  tong,
  cuaLenh,
  counts,
  total,
  trang,
  soTrang,
  ro,
  q: qUrl,
  nhom,
  nhomOptions,
  laTruong,
  canEdit,
  coTheSuaGia = false,
  nhomMacDinh = '',
  roMacDinh = 'has',
  soNhomToi,
}: {
  rows: TonRow[]
  tong: TongTon
  /** Lệnh được chia tồn của từng mã trên trang (cột "Của lệnh"). */
  cuaLenh: Record<string, CuaLenh>
  counts: Record<RoTon, number>
  total: number
  trang: number
  soTrang: number
  ro: RoTon
  q: string
  nhom: string
  nhomOptions: string[]
  /** 'toi' = mở màn là "Nhóm của tôi" (nhân viên Kho đã được gán, 0305). */
  nhomMacDinh?: 'toi' | ''
  /** Rổ khi URL không ghi `ro`: "Đang có tồn", hoặc "Cả danh mục" khi đang tìm (30/11). */
  roMacDinh?: RoTon
  /** Có mục "Nhóm của tôi": số nhóm (nhân viên) · null (thủ kho: mọi nhóm chưa giao người khác) · undefined = không có. */
  soNhomToi?: number | null
  /** Trưởng kho — cập nhật số thực tế trong khung mã đổi tồn ngay. */
  laTruong: boolean
  canEdit: boolean
  /** Trưởng kho / Kế toán trưởng — điền / sửa đơn giá (giá trị tồn B2). */
  coTheSuaGia?: boolean
}) {
  const router = useRouterBao()
  const pathname = usePathname()
  const params = useSearchParams()
  const { q, setQ, dangTim, timNgay } = useTimUrl(qUrl)
  const [chon, setChonId] = useState<string | null>(null)
  /** Khối Cập nhật số thực tế trong khung mã — đổi mã là đóng. */
  const [moCapNhat, setMoCapNhat] = useState(false)
  const setChon = (id: string | null) => {
    if (id !== chon) setMoCapNhat(false)
    setChonId(id)
  }
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  /* Khung hẹp (< 900, laptop phóng to + menu mở): bỏ Kệ, Của lệnh — khung phải
     vẫn bày đủ hai thứ đó cho mã đang chọn. */
  const hep = beRong > 0 && beRong < 900
  /* 900–1200 (laptop 1000px, hay 1280 kèm menu mở): thu Kệ, Của lệnh để tên vật
     tư không bị bóp dưới 200px — tên ở đây dài ("BB Bàn Chữ nhật - KTLL…"). */
  const vua = beRong > 0 && beRong < 1200

  /** Đổi tham số → về trang 1 (giữ trang cũ là lọc xong rơi vào trang trống). */
  const dat = (p: Record<string, string | null>) => {
    const s = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(p)) {
      if (v) s.set(k, v)
      else s.delete(k)
    }
    if (!('trang' in p)) s.delete('trang')
    setChon(null)
    const qs = s.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  // "Nhóm của tôi" / "Mọi nhóm" là phạm vi xem, không phải bộ lọc để Bỏ — chỉ một nhóm cụ thể mới là lọc.
  const locNhom = nhom !== '' && nhom !== 'toi'
  const dangLoc = ro !== roMacDinh || qUrl.trim() !== '' || locNhom
  // Một kết quả tìm duy nhất thì chọn sẵn — tra một mã là việc hay gặp nhất.
  const sel =
    rows.find((r) => r.material_id === chon) ?? (rows.length === 1 ? rows[0] : null)
  const phim = (e: KeyboardEvent<HTMLTableRowElement>, id: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setChon(id)
    }
  }
  const canChon = 'Chọn một dòng trong bảng trước'
  const ma = sel ? encodeURIComponent(sel.code) : ''
  const boLoc = () => {
    setQ('')
    dat({ ro: null, q: null, ...(locNhom ? { nhom: null } : {}) })
  }

  return (
    <KhoKhung label="Tồn kho">
      <DauTrang
        title="Tồn kho"
        ctx={
          <>
            <b>{fmt(counts.has)}</b> mã đang có hàng · {fmt(counts.all)} mã trong danh mục
          </>
        }
        actions={
          <ApNhom>
            <ApNut
              primary
              icon={<NotebookPen size={15} aria-hidden />}
              // Mở khối cập nhật NGAY trong khung mã (28/10/2026), không sang màn khác.
              onClick={sel ? () => setMoCapNhat(true) : undefined}
              why={sel ? null : canChon}
            >
              Cập nhật số thực tế
            </ApNut>
            <ApNut
              icon={<ArrowUpFromLine size={15} aria-hidden />}
              href={sel ? `/warehouse/xuat?ma=${ma}` : undefined}
              why={sel ? null : canChon}
            >
              {sel ? `Xuất ${sel.code}` : 'Xuất mã này'}
            </ApNut>
            <MenuNut
              label="Khác"
              items={[
                {
                  label: 'Thông tin vật tư',
                  href: sel ? `/warehouse/vat-tu?ro=all&q=${ma}` : undefined,
                  why: sel ? null : canChon,
                },
                // Nhiều mã một lượt vẫn ở màn riêng; một mã thì ngay khung bên phải.
                { label: 'Cập nhật nhiều mã', href: '/warehouse/cap-nhat-ton' },
                ...(coTheSuaGia
                  ? [{ label: 'Điền giá nhiều mã', href: '/warehouse/ton/dien-gia' }]
                  : []),
                { label: 'Lập phiếu xuất', href: '/warehouse/xuat' },
                { label: 'Sổ phiếu nhập', href: '/warehouse/phieu-nhap' },
                { label: 'Sổ phiếu xuất', href: '/warehouse/phieu-xuat' },
              ]}
            />
          </ApNhom>
        }
      />

      <TabNgang
        label="Xem tồn kho"
        tabs={[
          { key: 'ma', label: 'Theo mã', on: true, href: '/warehouse/ton', mau: 'c-ok' },
          {
            key: 'lenh',
            label: 'Theo lệnh',
            on: false,
            href: '/warehouse/ton?xem=lenh',
            mau: 'c-xuat',
          },
        ]}
      />

      <ThanhLoc>
        <form
          role="search"
          style={{ display: 'contents' }}
          onSubmit={(e) => {
            e.preventDefault()
            timNgay()
          }}
        >
          <input
            type="search"
            className="tm-tim"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Gõ mã hoặc tên vật tư — tìm trong cả danh mục"
            aria-label="Tìm mã hoặc tên vật tư"
            aria-busy={dangTim || undefined}
          />
        </form>
        <span className="kh-mut" role="status" style={{ minWidth: 70 }}>
          {dangTim ? 'Đang tìm…' : qUrl.trim() ? `${fmt(total)} mã khớp` : ''}
        </span>
        <label className="tm-loc">
          <span>Lọc</span>
          <select
            value={ro}
            className={ro !== roMacDinh ? 'on' : undefined}
            onChange={(e) =>
              dat({ ro: e.target.value === roMacDinh ? null : e.target.value })
            }
            aria-label="Lọc tồn kho"
          >
            {RO_TON.map((id) => (
              <option key={id} value={id}>
                {RO_NHAN[id]} ({fmt(counts[id])})
              </option>
            ))}
          </select>
        </label>
        <select
          value={nhom}
          className={nhom ? 'on' : undefined}
          // Chọn đúng mặc định thì bỏ tham số; "Mọi nhóm" khi mặc định là của tôi phải ghi rõ tat-ca.
          onChange={(e) => {
            const v = e.target.value
            dat({ nhom: v === nhomMacDinh ? null : v || (nhomMacDinh ? 'tat-ca' : null) })
          }}
          aria-label="Nhóm vật tư"
        >
          <option value="">Mọi nhóm vật tư</option>
          {soNhomToi !== undefined && (
            <option value="toi">
              {soNhomToi === null
                ? 'Nhóm của tôi (chưa giao người khác)'
                : `Nhóm của tôi (${soNhomToi} nhóm)`}
            </option>
          )}
          {nhomOptions.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        {dangLoc && (
          <button type="button" className="clr" onClick={boLoc}>
            Bỏ lọc
          </button>
        )}
        {/* Excel cho kế toán (Q5): ĐÚNG bộ lọc đang xem, cả rổ — không phân trang. */}
        <a
          className="tm-xl"
          href={`/api/dept/warehouse/stock/gia-tri${params.toString() ? `?${params.toString()}` : ''}`}
          download
        >
          Xuất Excel giá trị tồn
        </a>
      </ThanhLoc>

      <div className="tm-tong" role="status">
        {ro === 'out' ? (
          <span className="kh-mut">Mã hết dùng được không có giá trị tồn.</span>
        ) : ro === 'chua_gia' ? (
          <span>
            <b className="kh-stop">{fmt(tong.chua_gia)}</b> mã có tồn mà chưa có đơn giá —
            chưa tính vào giá trị tồn.
            {coTheSuaGia && tong.chua_gia > 0 && (
              <>
                {' '}
                <Link href="/warehouse/ton/dien-gia" className="kh-lnk">
                  Điền giá nhiều mã ›
                </Link>
              </>
            )}
          </span>
        ) : (
          <>
            <span>
              Giá trị tồn <b className="kh-num">{tien(tong.gia_tri)}</b> đ
            </span>
            <span className="kh-mut">
              {fmt(tong.co_gia)} mã có giá · bình quân tháng {tong.homNay.slice(5, 7)}{' '}
              tính tới {tong.homNay.slice(8, 10)}/{tong.homNay.slice(5, 7)} · chưa VAT ·
              không gồm chờ kiểm / khoá
            </span>
            {tong.chua_gia > 0 && (
              <button
                type="button"
                className="clr kh-stop"
                onClick={() => dat({ ro: 'chua_gia' })}
              >
                {fmt(tong.chua_gia)} mã chưa có giá, chưa tính vào tổng ›
              </button>
            )}
          </>
        )}
      </div>

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      <div
        className={hep ? 'tm-than hep' : 'tm-than'}
        // Đang tìm: mờ kết quả cũ — nhìn là biết số trên màn chưa phải của chữ vừa gõ.
        style={dangTim ? { opacity: 0.55, transition: 'opacity 0.15s' } : undefined}
        aria-busy={dangTim || undefined}
      >
        {rows.length === 0 ? (
          <Rong
            tieuDe={dangLoc ? `"${RO_NHAN[ro]}" không có mã nào khớp` : 'Kho chưa có mã nào còn tồn'} // prettier-ignore
            lyDo={
              dangLoc
                ? `Không mã nào khớp bộ lọc đang bật. Bỏ lọc để xem lại, hoặc chọn "Cả danh mục" (${fmt(counts.all)} mã).`
                : 'Tồn chỉ tăng khi ghi phiếu nhập. Hàng nhà cung cấp đã giao mà chưa ghi sổ thì chưa tính là tồn.'
            }
            tiep={
              dangLoc ? (
                <button type="button" className="kh-btn" onClick={boLoc}>
                  Bỏ lọc
                </button>
              ) : (
                <Link href="/warehouse/nhap" className="kh-btn p">
                  Sang Nhận hàng
                </Link>
              )
            }
          />
        ) : (
          <div className="kh-grid">
            <table className="kh-tb" aria-label="Tồn kho theo mã">
              <colgroup>
                <col style={{ width: vua ? 96 : 104 }} />
                <col />
                <col style={{ width: 58 }} />
                {!hep && <col style={{ width: vua ? 72 : 84 }} />}
                <col style={{ width: 100 }} />
                <col style={{ width: 88 }} />
                <col style={{ width: 118 }} />
                {!vua && <col style={{ width: 150 }} />}
              </colgroup>
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tên vật tư</th>
                  <th>ĐVT</th>
                  {!hep && <th>Kệ</th>}
                  <th className="r" title="Hàng đạt — không gồm chờ kiểm, khoá">
                    Dùng được
                  </th>
                  <th
                    className="r"
                    title="Bình quân gia quyền như Báo cáo tháng, chưa VAT"
                  >
                    Đơn giá
                  </th>
                  <th className="r" title="Dùng được × Đơn giá">
                    Giá trị
                  </th>
                  {!vua && <th>Của lệnh</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const on = r.material_id === sel?.material_id
                  const cl = cuaLenh[r.material_id]
                  return (
                    <tr
                      key={r.material_id}
                      className={on ? 'd on' : 'd'}
                      tabIndex={0}
                      aria-selected={on}
                      onClick={() => setChon(r.material_id)}
                      onKeyDown={(e) => phim(e, r.material_id)}
                    >
                      <td className="kh-ma">{r.code}</td>
                      <td title={r.name}>{r.name}</td>
                      <td className="kh-mut">{r.unit}</td>
                      {!hep && (
                        <td className={r.shelf_location ? undefined : 'kh-empty'}>
                          {r.shelf_location ?? 'chưa kệ'}
                        </td>
                      )}
                      <td className="r kh-num">
                        <So n={r.qty_ok} tone={r.is_low ? 'stop' : 'b'} />
                        {r.is_low && r.min_stock > 0 && (
                          <span className="kh-pill kh-stop">dưới {fmt(r.min_stock)}</span>
                        )}
                      </td>
                      <td className="r kh-num">
                        {r.don_gia != null ? (
                          tien(r.don_gia)
                        ) : r.qty_ok > 0 ? (
                          <span className="kh-stop">chưa giá</span>
                        ) : (
                          <span className="kh-empty">—</span>
                        )}
                      </td>
                      <td className="r kh-num">
                        {r.gia_tri != null && r.qty_ok > 0 ? (
                          tien(r.gia_tri)
                        ) : (
                          <span className="kh-empty">—</span>
                        )}
                      </td>
                      {!vua && (
                        <td
                          title={cl ? cl.map((c) => `${c.code} ${fmt(c.qty)}`).join(' · ') : undefined} // prettier-ignore
                          style={{ fontSize: 12 }}
                        >
                          {cl ? (
                            cl.map((c, i) => (
                              <span key={c.lsx_id}>
                                {i > 0 && ' · '}
                                <span className="tm-chip">{lenhGon(c.code)}</span>
                              </span>
                            ))
                          ) : r.qty_ok > 0 ? (
                            <span className="tm-chip chung">tồn chung</span>
                          ) : (
                            <span className="kh-empty">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <KhungMa
          key={sel?.material_id ?? 'rong'}
          row={sel}
          cuaLenh={sel ? (cuaLenh[sel.material_id] ?? []) : []}
          laTruong={laTruong}
          canEdit={canEdit}
          coTheSuaGia={coTheSuaGia}
          moCapNhat={moCapNhat}
          onMoCapNhat={setMoCapNhat}
        />
      </div>

      <ThanhTT
        left="Số lượng theo ĐVT từng mã, không cộng dồn · Giá trị = Dùng được × Đơn giá bình quân · bấm dòng xem chi tiết bên phải"
        right={
          <>
            <PhanTrang
              trang={trang}
              soTrang={soTrang}
              onDoi={(t) => dat({ trang: t > 1 ? String(t) : null })}
            />
            <b>
              {rows.length} / {fmt(total)}
            </b>{' '}
            mã
          </>
        }
      />
    </KhoKhung>
  )
}
