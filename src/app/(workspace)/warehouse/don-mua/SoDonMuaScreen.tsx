'use client'

import '../don-hang/don-hang.css'
import './so-don-mua.css'
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { FileSpreadsheet } from 'lucide-react'
import { useRouterBao } from '@/lib/tai-trang'
import { isoToVn } from '@/lib/date-vn'
import { useBeRong } from '@/lib/use-be-rong'
import { useLocalPref } from '@/lib/use-local-pref'
import { useTimKhap } from '@/lib/use-tim-khap'
import {
  LOC_TRONG,
  NGOAI_LENH,
  SDM_RO,
  SDM_RO_NHAN,
  dangLoc,
  demRo,
  dongKhop,
  dsTrongRo,
  khuChoChu,
  locDon,
  roHien,
  type SdmDon,
  type SdmKy,
  type SdmLoc,
  type SdmRo,
  KHOA_DON_MO,
  KHOA_URL_SO,
  soDonMuaUrl,
  lienHeChu,
  tenGon,
  tinhChu,
} from '@/lib/kho-so-don-mua'
import { ApNhom, ApNut, DauTrang, KhoKhung, Rong, TabNgang, ThanhTT } from '../_erp/khung'
import { donDongHref, donHref } from '../don-hang/don-hang.shared'
import { lenhGon } from '../ton/ton-lenh.shared'

/** Một đơn bày tối đa ngần này dòng vật tư khớp; còn nữa thì một dòng "+n". */
const DONG_KHOP_TOI_DA = 5
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const ngan = (iso: string | null) => (iso ? isoToVn(iso).slice(0, 5) : '—')
const TINH_LOP: Record<SdmDon['tinh'], string> = {
  chua_dat: 'kh-mut',
  chua_ve: 'kh-mut',
  mot_phan: 'kh-warn',
  du: 'kh-ok',
  huy: 'kh-stop',
}
const KY_NHAN: Record<SdmKy, string> = {
  '': 'Nhận: mọi lúc',
  '7': 'Nhận trong 7 ngày',
  '30': 'Nhận trong 30 ngày',
  '90': 'Nhận trong 90 ngày',
}
/** V2: nhớ tab + bộ lọc trên máy người dùng (không nhớ ô tìm). */
const KHOA = 'kho-so-don-mua-v1'
type Nho = { ro: SdmRo } & Omit<SdmLoc, 'q'>
const NHO_DAU: Nho = { ro: 'all', ...LOC_TRONG }
const LOC_KHONG_Q: Omit<SdmLoc, 'q'> = { lenh: '', ncc: '', nhom: '', nguoi: '', ky: '' }

function docNho(s: string): Nho {
  try {
    const v = JSON.parse(s) as Partial<Nho>
    return {
      ...NHO_DAU,
      ...v,
      ro: (SDM_RO as readonly string[]).includes(v.ro ?? '') ? (v.ro as SdmRo) : 'all',
    }
  } catch {
    return NHO_DAU
  }
}

/**
 * KHO › SỔ ĐƠN MUA — khuôn C (B1, bản vẽ 1YfP3gef…, duyệt 07/12/2026).
 * Sáu tầng: đầu trang + Action Pane (Excel) · tab có số · thanh lọc · lưới · thanh
 * trạng thái. Số trên tab = `demRo` trên tập đã lọc các trục khác; lưới =
 * `dsTrongRo` — cùng lõi với file Excel, nên số tab = số dòng = số dòng Excel.
 * Bấm dòng / Enter mở trang một đơn (nhận hàng ở đó — quyết định 03/12).
 */
export function SoDonMuaScreen({
  dons,
  today,
}: {
  dons: SdmDon[]
  /** Ngày VN (YYYY-MM-DD) từ server — client không đọc đồng hồ. */
  today: string
}) {
  // Từ khoá đọc từ URL ở PHÍA TRÌNH DUYỆT, không nhận qua prop từ server: bấm Back
  // thì Next dựng lại màn từ payload lưu lúc mở đầu (prop cũ = ô tìm trống), còn
  // `useSearchParams` theo đúng địa chỉ hiện tại — gồm cả `replaceState` bên dưới.
  const sp = useSearchParams()
  const qDau = sp.get('q')?.trim().slice(0, 80) ?? ''
  const tuNgoai = sp.get('tu') === 'ngoai'
  const router = useRouterBao()
  const [nhoRaw, ghiNho] = useLocalPref(KHOA, JSON.stringify(NHO_DAU))
  // Mở từ "Tìm trong mọi đơn →": bỏ qua bộ lọc đã nhớ cho lượt này, để từ khoá
  // không bị một bộ lọc cũ giấu mất kết quả.
  const [boQuaNho, setBoQuaNho] = useState(!!qDau && tuNgoai)
  const nho = boQuaNho ? NHO_DAU : docNho(nhoRaw)
  const [q, setQ] = useState(qDau)
  const loc: SdmLoc = { ...nho, q }
  const dat = (p: Partial<Nho>) => {
    setBoQuaNho(false)
    ghiNho(JSON.stringify({ ...nho, ...p }))
  }
  // B2 (22/12/2026): gõ tìm thì tìm ở "Tất cả", không ở tab đã nhớ; bấm tab khi đang
  // tìm chỉ thu hẹp lượt tìm đó; xoá ô tìm thì về tab cũ (`useTimKhap`).
  const [ro, chonRo] = useTimKhap<SdmRo>(q, nho.ro, (r) => dat({ ro: r }), 'all')

  // Ô tìm lên URL (thay, không thêm lịch sử — Back vẫn về màn trước đó) + nhớ địa
  // chỉ cho link "Kho › Đơn mua" ở trang một đơn. State PHẢI null: Next coi state
  // mang cờ nội bộ là lệnh của chính nó (xem CLAUDE.md, phân công việc).
  const url = soDonMuaUrl(q, boQuaNho)
  useEffect(() => {
    if (location.pathname + location.search !== url) history.replaceState(null, '', url)
    try {
      sessionStorage.setItem(KHOA_URL_SO, url)
    } catch {
      // trình duyệt chặn lưu — link quay lại về sổ trống, không phải lỗi
    }
  }, [url])

  // Đơn vừa mở: tô dòng + cuộn tới + đặt con trỏ khi quay lại sổ.
  const [donMo, ghiDonMo] = useLocalPref(KHOA_DON_MO, '', 'session')
  const bang = useRef<HTMLTableSectionElement>(null)
  useEffect(() => {
    if (!donMo) return
    const tr = bang.current?.querySelector<HTMLElement>(`tr[data-id="${donMo}"]`)
    tr?.scrollIntoView({ block: 'center' })
    tr?.focus({ preventScroll: true })
    // Chỉ lúc vào màn: gõ tìm tiếp thì không giật con trỏ về dòng cũ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const hep = beRong > 0 && beRong < 1000
  // Dưới 1.180px (sidebar mở ở 1280) bỏ cột "Nhận cuối" và cột Phụ trách chỉ còn
  // tên: NCC là cột co giãn duy nhất, không nhường thì nó bị bóp về 0. Cột Phụ
  // trách thì GIỮ (bước 3, 11/12/2026) — trước đây nó bị bỏ ở đúng khổ Kho dùng.
  const vua = beRong > 0 && beRong < 1180

  const chon = useMemo(() => {
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort()
    return {
      lenh: uniq(dons.flatMap((d) => d.lenh)),
      ncc: uniq(dons.map((d) => d.ncc)),
      nguoi: uniq(dons.map((d) => d.nguoi)),
      nhom: uniq(dons.flatMap((d) => d.dong.map((x) => x.nhom ?? ''))),
    }
  }, [dons])

  const truocRo = locDon(dons, loc, today)
  const dem = demRo(truocRo)
  const ds = dsTrongRo(dons, loc, ro, today)
  const coLoc = dangLoc(loc)
  const boLoc = () => {
    setQ('')
    dat(LOC_KHONG_Q)
  }

  const excel = () => {
    const s = new URLSearchParams()
    for (const [k, v] of Object.entries(loc)) if (v) s.set(k, v)
    // `loc` mang cả tab ĐÃ NHỚ — đặt tab đang bày SAU để Excel đúng thứ đang thấy.
    s.set('ro', ro)
    return `/api/dept/warehouse/don-mua/excel?${s}`
  }
  const mo = (id: string, dongId?: string) => {
    ghiDonMo(id)
    router.push(dongId ? donDongHref(id, dongId) : donHref(id))
  }
  const phim = (e: KeyboardEvent<HTMLTableRowElement>, id: string) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      mo(id)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      // Bỏ qua các dòng vật tư khớp nằm xen giữa hai đơn.
      let toi = e.currentTarget as Element | null
      do
        toi =
          e.key === 'ArrowDown' ? toi!.nextElementSibling : toi!.previousElementSibling
      while (toi && !toi.classList.contains('d'))
      ;(toi as HTMLElement | null)?.focus()
    }
  }

  const hienCuoi = !hep && !vua
  // Dưới 1.000px cột Phụ trách cũng nhường NCC — người phụ trách vào chú thích ô NCC.
  const hienPhuTrach = !hep
  const cot = 8 + (hienCuoi ? 1 : 0) + (hienPhuTrach ? 1 : 0)
  return (
    <KhoKhung label="Đơn mua">
      <DauTrang
        title="Đơn mua"
        ctx="mọi đơn mua · gồm đơn nháp (chỉ xem) và đơn ngoài lệnh"
        actions={
          <ApNhom>
            <ApNut
              href={ds.length ? excel() : undefined}
              why={ds.length ? null : 'Không có đơn nào để xuất'}
              icon={<FileSpreadsheet size={15} aria-hidden />}
            >
              Xuất Excel
            </ApNut>
          </ApNhom>
        }
      />
      <TabNgang
        label="Tình trạng đơn"
        tabs={roHien(dem, ro).map((r) => ({
          key: r,
          label: SDM_RO_NHAN[r],
          n: dem[r],
          tone: r === 'khu_cho' || r === 'huy' ? 'red' : 'mut',
          on: ro === r,
          onClick: () => chonRo(r),
        }))}
      />
      <div className="kh-fb sdm-fb">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tên hàng, NCC, quy cách, mã đơn, lệnh…"
          aria-label="Tìm theo mã đơn, NCC, lệnh, mã hoặc tên vật tư, quy cách, ghi chú, số phiếu giao NCC"
          style={{ width: 260 }}
        />
        <select
          value={nho.lenh}
          className={nho.lenh ? 'on' : undefined}
          onChange={(e) => dat({ lenh: e.target.value })}
          aria-label="Lệnh sản xuất"
        >
          <option value="">Mọi lệnh</option>
          <option value={NGOAI_LENH}>Ngoài lệnh</option>
          {chon.lenh.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <select
          value={nho.ncc}
          className={nho.ncc ? 'on' : undefined}
          onChange={(e) => dat({ ncc: e.target.value })}
          aria-label="Nhà cung cấp"
        >
          <option value="">Mọi NCC</option>
          {chon.ncc.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select
          value={nho.nhom}
          className={nho.nhom ? 'on' : undefined}
          onChange={(e) => dat({ nhom: e.target.value })}
          aria-label="Nhóm vật tư"
        >
          <option value="">Mọi nhóm vật tư</option>
          {chon.nhom.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select
          value={nho.nguoi}
          className={nho.nguoi ? 'on' : undefined}
          onChange={(e) => dat({ nguoi: e.target.value })}
          aria-label="Người phụ trách đơn"
        >
          <option value="">Mọi phụ trách</option>
          {chon.nguoi.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <select
          value={nho.ky}
          className={nho.ky ? 'on' : undefined}
          onChange={(e) => dat({ ky: e.target.value as SdmKy })}
          aria-label="Lần nhận gần nhất"
        >
          {(Object.keys(KY_NHAN) as SdmKy[]).map((k) => (
            <option key={k} value={k}>
              {KY_NHAN[k]}
            </option>
          ))}
        </select>
        {coLoc && (
          <button type="button" className="clr" onClick={boLoc}>
            Bỏ lọc
          </button>
        )}
      </div>

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {ds.length === 0 ? (
        <Rong
          tieuDe={
            q.trim()
              ? `Không đơn nào khớp “${q.trim()}” ở tab ${SDM_RO_NHAN[ro]}`
              : `Không có đơn nào ở tab ${SDM_RO_NHAN[ro]}`
          }
          lyDo={
            coLoc
              ? 'Ô tìm hoặc bộ lọc Lệnh / NCC / Nhóm / Phụ trách / Ngày nhận đang thu hẹp danh sách.'
              : 'Không đơn mua nào ở tình trạng này.'
          }
          tiep={(() => {
            // Đang tìm thì việc tiếp GIỮ từ khoá (B2): trước hết mở rộng tab, rồi
            // bỏ các lọc khác — "Bỏ lọc" xoá sạch chỉ khi không còn cách nào khác.
            const tk = q.trim()
            const [nhan, lam] =
              tk && ro !== 'all' && dem.all > 0
                ? [`Xem ${dem.all} đơn khớp ở Tất cả`, () => chonRo('all')]
                : tk && dangLoc({ ...loc, q: '' })
                  ? [
                      `Bỏ lọc khác, giữ “${tk}” · ${locDon(dons, { ...LOC_TRONG, q }, today).length} đơn`,
                      () => dat(LOC_KHONG_Q),
                    ]
                  : coLoc
                    ? ['Bỏ lọc', boLoc]
                    : [`Xem tất cả · ${dem.all} đơn`, () => dat({ ro: 'all' })]
            return (
              <button type="button" className="kh-btn" onClick={lam}>
                {nhan}
              </button>
            )
          })()}
        />
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Đơn mua">
            <colgroup>
              <col style={{ width: 118 }} />
              <col style={{ width: 108 }} />
              <col />
              <col style={{ width: hep ? 92 : 178 }} />
              <col style={{ width: 108 }} />
              <col style={{ width: 76 }} />
              <col style={{ width: 96 }} />
              <col style={{ width: 64 }} />
              {hienCuoi && <col style={{ width: 86 }} />}
              {hienPhuTrach && <col style={{ width: vua ? 104 : 196 }} />}
            </colgroup>
            <thead>
              <tr>
                <th>Đơn</th>
                <th>Lệnh</th>
                <th>NCC</th>
                <th className="r">Hẹn giao</th>
                <th>Tình trạng</th>
                <th className="r" title="Dòng về đủ (hoặc đã chốt thiếu) / số dòng hàng">
                  Dòng đủ
                </th>
                <th className="r" title="Hàng hỏng / sai đang ở khu chờ · sự cố còn mở">
                  Khu chờ
                </th>
                <th
                  className="r"
                  title="Phiếu nhập còn hiệu lực (phiếu đã đảo không tính)"
                >
                  Phiếu
                </th>
                {hienCuoi && <th className="r">Nhận cuối</th>}
                {hienPhuTrach && (
                  <th title="Người Cung ứng phụ trách đơn — rê chuột xem chức danh, số điện thoại">
                    Phụ trách
                  </th>
                )}
              </tr>
            </thead>
            <tbody ref={bang}>
              {ds.map((d) => {
                const kc = khuChoChu(d, so)
                const khop = dongKhop(d, q)
                return (
                  <Fragment key={d.id}>
                    <tr
                      data-id={d.id}
                      className={d.id === donMo ? 'd sdm-vua' : 'd'}
                      title={d.id === donMo ? 'Đơn vừa mở' : undefined}
                      tabIndex={0}
                      onClick={() => mo(d.id)}
                      onKeyDown={(e) => phim(e, d.id)}
                    >
                      <td>
                        <Link
                          href={donHref(d.id)}
                          className="kh-ma kd-lnk"
                          tabIndex={-1}
                          onClick={(e) => {
                            e.stopPropagation()
                            ghiDonMo(d.id)
                          }}
                        >
                          {d.code}
                        </Link>
                      </td>
                      <td
                        className="sdm-cat kh-num"
                        title={d.lenh.join(' · ') || 'Ngoài lệnh'}
                      >
                        {d.lenh.length === 0 ? (
                          <span className="kh-mut">Ngoài lệnh</span>
                        ) : (
                          <>
                            {lenhGon(d.lenh[0])}
                            {d.lenh.length > 1 && (
                              <span className="kh-mut"> +{d.lenh.length - 1}</span>
                            )}
                          </>
                        )}
                      </td>
                      <td
                        className="sdm-cat"
                        title={
                          hienPhuTrach
                            ? d.ncc
                            : `${d.ncc}\nPhụ trách: ${lienHeChu({ ten: d.nguoi, chuc: d.nguoi_chuc, sdt: d.nguoi_sdt })}`
                        }
                      >
                        {d.ncc || <span className="kh-empty">—</span>}
                      </td>
                      <td className="r kh-num">
                        {d.tre ? (
                          <span className="kh-stop" title={`Hẹn ${isoToVn(d.hen!)}`}>
                            {ngan(d.hen)}
                            {!hep && ` · trễ ${d.tre} ngày`}
                          </span>
                        ) : (
                          ngan(d.hen)
                        )}
                      </td>
                      <td
                        className={TINH_LOP[d.tinh]}
                        title={
                          d.tinh === 'chua_dat'
                            ? 'Chưa duyệt — Kho chỉ xem, chưa nhận hàng được'
                            : undefined
                        }
                      >
                        {tinhChu(d)}
                      </td>
                      <td className="r kh-num">
                        {d.dong_du}/{d.dong_tong}
                      </td>
                      <td className="r kh-num">
                        {kc || d.su_co > 0 ? (
                          <span className="kh-warn">
                            {[kc, d.su_co > 0 && `${d.su_co} sự cố`]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        ) : (
                          <span className="kh-empty">—</span>
                        )}
                      </td>
                      <td
                        className="r kh-num"
                        title={
                          d.phieu_cuoi
                            ? `Phiếu nhập gần nhất ${isoToVn(d.phieu_cuoi)}`
                            : undefined
                        }
                      >
                        {d.phieu || <span className="kh-empty">0</span>}
                      </td>
                      {hienCuoi && (
                        <td className="r kh-num kh-mut">{ngan(d.phieu_cuoi)}</td>
                      )}
                      {hienPhuTrach && (
                        <td
                          className="sdm-cat"
                          title={lienHeChu({
                            ten: d.nguoi,
                            chuc: d.nguoi_chuc,
                            sdt: d.nguoi_sdt,
                          })}
                        >
                          {d.nguoi ? (
                            tenGon(d.nguoi)
                          ) : (
                            <span className="kh-empty">—</span>
                          )}
                          {!vua && d.nguoi_sdt && (
                            <span className="kh-mut kh-num"> · {d.nguoi_sdt}</span>
                          )}
                        </td>
                      )}
                    </tr>
                    {khop.slice(0, DONG_KHOP_TOI_DA).map((x) => (
                      <tr
                        key={x.id}
                        className="sdm-dong"
                        onClick={() => mo(d.id, x.id)}
                        title={[
                          `${x.ma} ${x.ten}`,
                          x.quy_cach,
                          x.ghi_chu,
                          `Bấm để mở ${d.code} ở đúng dòng này`,
                        ]
                          .filter(Boolean)
                          .join('\n')}
                      >
                        <td aria-hidden className="kh-mut r">
                          ↳
                        </td>
                        <td colSpan={cot - 1}>
                          <mark>{x.ma}</mark> {x.ten}
                          {x.quy_cach && ` · ${x.quy_cach}`}
                          <span className="kh-mut">
                            {' '}
                            · đặt {so(x.dat)} · đã về {so(x.ve)} {x.dvt}
                          </span>
                          {' · '}
                          {x.con > 0 ? (
                            <span className="kh-warn">
                              còn chờ {so(x.con)} {x.dvt}
                            </span>
                          ) : (
                            <span className="kh-ok">đủ</span>
                          )}
                          {x.khu_cho > 0 && (
                            <span className="kh-stop"> · khu chờ {so(x.khu_cho)}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {khop.length > DONG_KHOP_TOI_DA && (
                      <tr className="sdm-dong" onClick={() => mo(d.id)}>
                        <td aria-hidden />
                        <td colSpan={cot - 1} className="kh-mut">
                          +{khop.length - DONG_KHOP_TOI_DA} dòng nữa · mở đơn để xem đủ
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={cot}>
                  {ds.length} / {dem.all} đơn · đơn nháp / chờ duyệt chỉ để xem, xếp cuối
                  · đơn huỷ chỉ hiện khi còn hàng trong kho · “Đã về” không tính hàng ở
                  khu chờ
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <ThanhTT
        left={<>Bấm dòng hoặc Enter để mở đơn · ↑↓ chọn dòng</>}
        right={<span>số tính tới {isoToVn(today)}</span>}
      />
    </KhoKhung>
  )
}
