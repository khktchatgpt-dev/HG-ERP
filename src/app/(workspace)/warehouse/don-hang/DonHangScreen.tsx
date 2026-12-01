'use client'

import './don-hang.css'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { ArrowDownToLine, FolderOpen } from 'lucide-react'
import { isoToVn } from '@/lib/date-vn'
import {
  DH_RO,
  demLenh,
  roLenh,
  xepLenh,
  type DhLenh,
  type DhRo,
  type LocNhom,
} from '@/lib/kho-don-hang'
import { searchMatcher } from '@/lib/search-text'
import { useBeRong } from '@/lib/use-be-rong'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  MenuNut,
  Rong,
  So,
  ThanhTT,
} from '../_erp/khung'
import { donHangHref, URL_DON_HANG } from './don-hang.shared'

/** Phạm vi lệnh: đang chạy (mặc định) · đã xong mà còn hàng của nó · tất cả. */
export type DhPham = 'chay' | 'xong' | 'all'
const PHAM_NHAN: Record<DhPham, string> = {
  chay: 'Đang chạy',
  xong: 'Đã xong còn hàng',
  all: 'Mọi lệnh',
}
const RO_NHAN: Record<DhRo, string> = {
  cho: 'Chờ hàng',
  tre: 'Trễ hẹn',
  chua_dat: 'Chưa đặt',
  ra_kho: 'Ra kho chưa phiếu',
  all: 'Tất cả',
}
const RO_RONG: Record<DhRo, string> = {
  cho: 'Không lệnh nào còn đơn mua đang chờ hàng.',
  tre: 'Không đơn mua nào NCC đã xác nhận mà quá hẹn về.',
  chua_dat: 'Không lệnh nào còn đơn mua nháp / chờ duyệt.',
  ra_kho: 'Không lệnh nào có hàng đã về mà kho hết khi chưa có phiếu xuất.',
  all: 'Không có lệnh nào trong phạm vi này.',
}

/**
 * KHO › ĐƠN MUA THEO LỆNH — danh sách (khuôn C, bản vẽ 3 duyệt 01/12/2026).
 * Bốn tầng: đầu trang · thanh lọc MỘT dòng · lưới · thanh trạng thái. Mỗi con số
 * một chỗ: nút lọc đếm lệnh, cột đếm đơn mua — đều qua `demLenh` sau lọc Khách /
 * Nhóm, nên số trên nút = số dòng bấm vào thấy. Ba khổ: ≥1.000px đủ cột · nhỏ hơn
 * bỏ cột NCC trễ / Nhập cuối và thu nút lọc vào hộp chọn · dưới 600px là thẻ.
 */
export function DonHangScreen({
  lenh,
  tim,
  today,
  ro: roDau,
  pham: phamDau,
  khach: khachDau,
  nhom: nhomDau,
  nhomMacDinh,
  nhomToi,
  nhomOptions,
  chon: chonDau,
}: {
  lenh: DhLenh[]
  /** Chuỗi tìm của từng lệnh (số đơn mua, NCC, mã + tên vật tư). */
  tim: Record<string, string>
  /** Ngày VN (YYYY-MM-DD) từ server — client không đọc đồng hồ. */
  today: string
  ro: DhRo
  pham: DhPham
  khach: string
  /** '' = mọi nhóm · 'toi' = nhóm của tôi · còn lại = một nhóm. */
  nhom: string
  nhomMacDinh: '' | 'toi'
  /** Nhóm được giao cho người xem (null = chưa giao ai / mọi nhóm). */
  nhomToi: LocNhom
  nhomOptions: string[]
  chon: string | null
}) {
  const router = useRouterBao()
  const [ro, setRo] = useState<DhRo>(roDau)
  const [pham, setPham] = useState<DhPham>(phamDau)
  const [khach, setKhach] = useState(khachDau)
  const [nhom, setNhom] = useState(nhomDau)
  const [q, setQ] = useState('')
  const [chon, setChon] = useState<string | null>(chonDau)
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const the = beRong > 0 && beRong < 600
  const hep = beRong > 0 && beRong < 1000

  useEffect(() => {
    if (!chonDau) return
    // Hoãn một nhịp: khung chốt chiều cao trong layout effect của cha.
    const h = window.setTimeout(
      () => document.getElementById(`dh-${chonDau}`)?.scrollIntoView({ block: 'center' }),
      60,
    )
    return () => window.clearTimeout(h)
  }, [chonDau])

  const ghiUrl = (p: {
    ro?: DhRo
    pham?: DhPham
    khach?: string
    nhom?: string
    chon?: string | null
  }) => {
    const v = { ro, pham, khach, nhom, chon, ...p }
    const s = new URLSearchParams()
    if (v.ro !== 'cho') s.set('ro', v.ro)
    if (v.pham !== 'chay') s.set('pham', v.pham)
    if (v.khach) s.set('khach', v.khach)
    if (v.nhom !== nhomMacDinh) s.set('nhom', v.nhom || 'tat-ca')
    if (v.chon) s.set('chon', v.chon)
    const qs = s.toString()
    window.history.replaceState(null, '', qs ? `${URL_DON_HANG}?${qs}` : URL_DON_HANG)
  }
  const datRo = (r: DhRo) => (setRo(r), ghiUrl({ ro: r }))
  const datPham = (p: DhPham) => (setPham(p), ghiUrl({ pham: p }))
  const datKhach = (k: string) => (setKhach(k), ghiUrl({ khach: k }))
  const datNhom = (n: string) => (setNhom(n), ghiUrl({ nhom: n }))
  const chonLenh = (id: string) => (setChon(id), ghiUrl({ chon: id }))
  const mo = (id: string) => router.push(donHangHref(id))
  const phim = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      mo(id)
    } else if (e.key === ' ') {
      e.preventDefault()
      chonLenh(id)
    }
  }

  const loc: LocNhom =
    nhom === 'toi' ? nhomToi : nhom && nhom !== 'tat-ca' ? { in: [nhom] } : null
  const khachs = useMemo(
    () => [...new Set(lenh.map((l) => l.khach).filter((k): k is string => !!k))].sort(),
    [lenh],
  )
  const khop = searchMatcher(q)
  // Lọc phạm vi + khách + tìm → đếm (sau lọc nhóm) → nút lọc → xếp.
  const truocRo = lenh
    .filter((l) => (pham === 'chay' ? l.chay : pham === 'xong' ? !l.chay : true))
    .filter((l) => !khach || l.khach === khach)
    .filter((l) => khop([l.code, l.khach ?? '', tim[l.id] ?? '']))
    .map((l) => ({ ...l, d: demLenh(l, loc) }))
    .filter((l) => !loc || l.d.dat + l.d.nhap + l.d.ra > 0)
  const dem = Object.fromEntries(
    DH_RO.map((r) => [r, truocRo.filter((l) => roLenh(l.d)[r]).length]),
  ) as Record<DhRo, number>
  const ds = truocRo.filter((l) => roLenh(l.d)[ro]).sort(xepLenh)
  const lenhChon = ds.find((l) => l.id === chon) ?? null
  const dangLoc = !!khach || nhom !== nhomMacDinh || pham !== 'chay' || !!q.trim()
  const boLoc = () => {
    setQ('')
    setKhach('')
    setNhom(nhomMacDinh)
    setPham('chay')
    ghiUrl({ khach: '', nhom: nhomMacDinh, pham: 'chay' })
  }

  const nutRo = (r: DhRo) => (
    <button
      key={r}
      type="button"
      role="radio"
      aria-checked={ro === r}
      onClick={() => datRo(r)}
      className={r === 'ra_kho' && dem[r] > 0 ? 'dh-seg-stop' : undefined}
    >
      {RO_NHAN[r]} <span className="kh-num">{dem[r]}</span>
    </button>
  )

  return (
    <KhoKhung label="Đơn mua theo lệnh">
      <DauTrang
        title="Đơn mua theo lệnh"
        actions={
          <ApNhom>
            <ApNut
              primary
              icon={<FolderOpen size={15} aria-hidden />}
              href={lenhChon ? donHangHref(lenhChon.id) : undefined}
              why={lenhChon ? null : 'Chọn một lệnh trong bảng trước'}
            >
              {lenhChon && !hep ? `Mở ${lenhChon.code}` : 'Mở lệnh'}
            </ApNut>
            {!the && (
              <ApNut
                icon={<ArrowDownToLine size={15} aria-hidden />}
                href="/warehouse/nhap"
              >
                Nhận hàng
              </ApNut>
            )}
            <MenuNut
              label="⋯"
              items={[
                ...(the ? [{ label: 'Nhận hàng', href: '/warehouse/nhap' }] : []),
                { label: 'Lập phiếu xuất', href: '/warehouse/xuat' },
                { label: 'Sổ phiếu nhập', href: '/warehouse/phieu-nhap' },
              ]}
            />
          </ApNhom>
        }
      />

      <div className="kh-fb dh-fb">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm lệnh, số đơn, NCC, mã…"
          aria-label="Tìm lệnh, khách, số đơn mua, NCC, mã vật tư"
        />
        {hep ? (
          <select
            className="on"
            value={ro}
            onChange={(e) => datRo(e.target.value as DhRo)}
            aria-label="Tình trạng đơn mua"
          >
            {DH_RO.map((r) => (
              <option key={r} value={r}>
                {RO_NHAN[r]} · {dem[r]}
              </option>
            ))}
          </select>
        ) : (
          <div className="kh-seg" role="radiogroup" aria-label="Tình trạng đơn mua">
            {DH_RO.map(nutRo)}
          </div>
        )}
        <select
          value={pham}
          className={pham !== 'chay' ? 'on' : undefined}
          onChange={(e) => datPham(e.target.value as DhPham)}
          aria-label="Phạm vi lệnh"
        >
          {(Object.keys(PHAM_NHAN) as DhPham[]).map((p) => (
            <option key={p} value={p}>
              {PHAM_NHAN[p]}
            </option>
          ))}
        </select>
        <select
          value={khach}
          className={khach ? 'on' : undefined}
          onChange={(e) => datKhach(e.target.value)}
          aria-label="Khách"
        >
          <option value="">Mọi khách</option>
          {khachs.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
        <select
          value={nhom === 'tat-ca' ? '' : nhom}
          className={nhom && nhom !== 'tat-ca' ? 'on' : undefined}
          onChange={(e) => datNhom(e.target.value)}
          aria-label="Nhóm vật tư"
        >
          <option value="">Mọi nhóm vật tư</option>
          {nhomToi && <option value="toi">Nhóm của tôi</option>}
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
      </div>

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {ds.length === 0 ? (
        <Rong
          tieuDe={`Không có lệnh nào “${RO_NHAN[ro]}”${dangLoc ? ' với bộ lọc đang bật' : ''}`}
          lyDo={
            dangLoc
              ? 'Bộ lọc Khách / Nhóm / Phạm vi / ô tìm đang thu hẹp danh sách.'
              : RO_RONG[ro]
          }
          tiep={
            <button
              type="button"
              className="kh-btn"
              onClick={() => (dangLoc ? boLoc() : datRo('all'))}
            >
              {dangLoc ? 'Bỏ lọc' : `Xem tất cả · ${dem.all} lệnh`}
            </button>
          }
        />
      ) : the ? (
        <div className="kh-grid dh-the" role="list" aria-label="Lệnh và đơn mua">
          {ds.map((l) => (
            <Link
              key={l.id}
              id={`dh-${l.id}`}
              href={donHangHref(l.id)}
              role="listitem"
              className="dh-the-o"
            >
              <span className="t">
                <b className="kh-ma">{l.code}</b>
                <span className="kh-mut kh-num">
                  về {l.d.du}/{l.d.dat} đơn
                </span>
              </span>
              <span className="kh-mut">{l.khach ?? 'chưa ghi khách'}</span>
              <span className="chips">
                {l.d.cho > 0 && <span className="chip">{l.d.cho} chờ hàng</span>}
                {l.d.tre > 0 && <span className="chip warn">{l.d.tre} trễ</span>}
                {l.d.nhap > 0 && <span className="chip">{l.d.nhap} chưa đặt</span>}
                {l.d.ra > 0 && <span className="chip stop">{l.d.ra} mã ra kho</span>}
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Lệnh và đơn mua">
            <colgroup>
              <col style={{ width: 190 }} />
              <col style={{ width: 78 }} />
              <col style={{ width: 122 }} />
              <col style={{ width: 86 }} />
              <col style={{ width: 80 }} />
              <col style={{ width: 82 }} />
              <col style={{ width: 142 }} />
              {!hep && <col />}
              {!hep && <col style={{ width: 92 }} />}
            </colgroup>
            <thead>
              <tr>
                <th>Lệnh sản xuất</th>
                <th className="r" title="Đơn đã đặt (duyệt trở đi) — không gồm nháp, huỷ">
                  Đơn mua
                </th>
                <th title="Đơn về đủ / đơn đã đặt">Về đủ</th>
                <th className="r">Chờ hàng</th>
                <th className="r" title="Đơn NCC đã xác nhận, còn chờ, quá hẹn về">
                  Trễ hẹn
                </th>
                <th className="r" title="Đơn nháp / chờ duyệt">
                  Chưa đặt
                </th>
                <th
                  className="r"
                  title="Mã đã về cho lệnh, kho không còn phần cho lệnh, chưa có phiếu xuất"
                >
                  Ra kho chưa phiếu
                </th>
                {!hep && <th>NCC đang trễ</th>}
                {!hep && <th className="r">Nhập cuối</th>}
              </tr>
            </thead>
            <tbody>
              {ds.map((l) => {
                const on = l.id === chon
                const pDu = l.d.dat > 0 ? (l.d.du / l.d.dat) * 100 : 0
                return (
                  <tr
                    key={l.id}
                    id={`dh-${l.id}`}
                    className={['d', on && 'on', !l.chay && 'dh-xong']
                      .filter(Boolean)
                      .join(' ')}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => chonLenh(l.id)}
                    onDoubleClick={() => mo(l.id)}
                    onKeyDown={(e) => phim(e, l.id)}
                  >
                    <td title={l.khach ? `${l.code} · ${l.khach}` : l.code}>
                      <Link
                        href={donHangHref(l.id)}
                        className="kh-ma kd-lnk"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {l.code}
                      </Link>
                      <span className="dh-phu">
                        {l.khach ?? 'chưa ghi khách'}
                        {!l.chay && ' · đã xong'}
                      </span>
                    </td>
                    <td className="r kh-num kh-b">
                      <So n={l.d.dat} />
                    </td>
                    <td className="kh-num">
                      {l.d.dat > 0 ? (
                        <>
                          <span className="kd-bar" aria-hidden style={{ width: 46 }}>
                            <i style={{ width: `${pDu}%` }} />
                          </span>
                          {l.d.du}/{l.d.dat}
                        </>
                      ) : (
                        <span className="kh-empty">chưa đặt đơn nào</span>
                      )}
                    </td>
                    <td className="r kh-num">
                      <So n={l.d.cho} />
                    </td>
                    <td className="r kh-num">
                      <So n={l.d.tre} tone="warn" />
                    </td>
                    <td className="r kh-num kh-mut">
                      <So n={l.d.nhap} />
                    </td>
                    <td className="r kh-num">
                      <So n={l.d.ra} tone="stop" />
                    </td>
                    {!hep && (
                      <td title={l.d.ncc_tre.join(', ')}>
                        {l.d.ncc_tre.length === 0 ? (
                          <span className="kh-empty">—</span>
                        ) : l.d.ncc_tre.length > 3 ? (
                          `${l.d.ncc_tre.slice(0, 3).join(', ')} +${l.d.ncc_tre.length - 3}`
                        ) : (
                          l.d.ncc_tre.join(', ')
                        )}
                      </td>
                    )}
                    {!hep && (
                      <td className="r kh-num kh-mut">
                        {l.phieu_cuoi ? isoToVn(l.phieu_cuoi.date).slice(0, 5) : '—'}
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={hep ? 7 : 9}>
                  {ds.length} / {dem.all} lệnh · Đơn mua = đơn đã đặt (không gồm nháp,
                  huỷ) · Ra kho chưa phiếu đếm MÃ
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <ThanhTT
        left={
          lenhChon ? (
            <>
              Đang chọn <b className="kh-num">{lenhChon.code}</b> · Enter hoặc bấm mã để
              mở
            </>
          ) : (
            <>Xếp: lệnh có đơn trễ trước, rồi lệnh còn chờ hàng · Enter mở lệnh</>
          )
        }
        right={<span>số tính tới {isoToVn(today)}</span>}
      />
    </KhoKhung>
  )
}
