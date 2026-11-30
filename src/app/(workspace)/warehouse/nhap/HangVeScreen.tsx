'use client'

import { Fragment, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useRouterBao } from '@/lib/tai-trang'
import { ArrowDownToLine } from 'lucide-react'
import type { IncomingBucket } from '@/lib/supply-watch'
import {
  docHen,
  dungLich,
  khopO,
  nhanO,
  oCoHangGanNhat,
  oCua,
  thuTuO,
  type OLichKey,
  type SapDatRow,
} from '@/lib/kho-lich-hang-ve'
import { poTemplateShort } from '@/lib/po-template'
import { MOI, NGOAI_LENH, demTheo, khopLenh, tenNccGon } from '@/lib/theo-doi-loc'
import { searchMatcher } from '@/lib/search-text'
import { useLocalPref } from '@/lib/use-local-pref'
import { useBeRong } from '@/lib/use-be-rong'
import {
  chiDongTuDo,
  ngay,
  ngayBatThuong,
  soNgayToi,
  xepHangVe,
  type HangVeRow,
} from '@/lib/kho-hang-ve'
import {
  ApNhom,
  ApNut,
  DaGhiSo,
  DauTrang,
  KhoKhung,
  MenuNut,
  Rong,
  TabNgang,
  ThanhLoc,
  ThanhTT,
} from '../_erp/khung'
import { donHref } from './theo-lenh/theo-lenh.shared'
import { BaoSuCoSheet } from './bao-su-co'
import { LichHangVe } from './lich-hang-ve'
import { NhomSapDat, lyDoSapDat } from './sap-dat'
import { DotCell } from './o-dot'
import { DsDienThoai } from './ds-dien'
import type { HangCuaDonData } from './tai-hang-cua-don'
import { cheDoMacDinh, khopGiu, nhomGon, type CheDoGiu, type NguoiKho } from '@/lib/kho-phu-trach'
import { LocGiu, tenGiu } from './loc-giu'

type Gom = 'moc' | 'lsx' | 'ncc'
const GOM_LABEL: Record<Gom, string> = { moc: 'Mốc hẹn', lsx: 'Lệnh SX', ncc: 'Nhà cung cấp' } // prettier-ignore

const MAU_NHOM: Record<IncomingBucket, string> = {
  overdue: 'c-stop',
  today: 'c-warn',
  week: 'c-nhap',
  later: 'c-mut',
  no_eta: 'c-warn',
}

const nhanHref = (r: HangVeRow) =>
  `/warehouse/nhap/${r.po_id}${r.dot?.ke_tiep ? `?dot=${r.dot.ke_tiep.id}` : ''}`

/**
 * KHO › HÀNG VỀ — Kho lối ERP · B2 (bản vẽ K-2
 * https://claude.ai/artifact/F2uVKzc4tb28FhHZY6BDiR, duyệt 14/10/2026). Viết
 * tay, không kit — khung chung ở `../_erp/khung.tsx`.
 *
 * Câu màn trả lời cho thủ kho: "hôm nay xe nào tới, cái nào trễ, tôi nhận hàng
 * của đơn nào?". Một dòng = một đơn đang về. Tab theo MỐC HẸN đếm bằng CÙNG
 * `bucket` server tính bằng `incomingBucket` (badge menu cũng đếm bằng nó).
 * K3: mở ra đứng ở "Quá hẹn" nếu có đơn, không thì "Hôm nay", không nữa thì
 * "Tất cả".
 *
 * K1: không nút trên dòng — chọn đơn rồi bấm Nhận hàng / Xem hàng của đơn / Báo
 * sự cố ở Action Pane; Enter hoặc bấm đúp trên dòng = Nhận hàng. Bấm mã đơn
 * sang TRANG ĐƠN `/warehouse/don-mua/[id]` (23/11/2026, thay hộp "Hàng của đơn"
 * hiện đè lên màn — chủ dự án: đừng gộp một trang).
 *
 * Hộp Báo sự cố là hộp thoại của Kho (B6).
 *
 * 27/10/2026 — Kho NẮM THÔNG TIN đơn mua, không can thiệp (bản vẽ
 * https://claude.ai/artifact/5iNGTXFgVaL9ZLcNJEEpVp, Q4 + Q6): dải lịch thay
 * hàng tab (`lich-hang-ve.tsx`, từng ngày trong 7 ngày tới), gom theo mốc thì
 * mỗi ngày một nhóm; khối Sắp đặt cuối lưới (`sap-dat.tsx`, chỉ xem); cột
 * Phụ trách luôn hiện (khung < 900px thì xuống dòng hai cột NCC).
 */
export function HangVeScreen({
  rows,
  sapDat,
  today,
  canEdit,
  truncatedAt,
  suCo,
  nguoiKho = [],
  meId = '',
}: {
  rows: HangVeRow[]
  /** Đơn GĐ đã duyệt, NCC chưa xác nhận — chỉ xem, không vào số đang về. */
  sapDat: SapDatRow[]
  today: string
  /** Ghi phiếu kho được (`warehouse.stock.write`). */
  canEdit: boolean
  truncatedAt: number | null
  /** Hộp "Báo sự cố giao hàng" đang mở (`?su_co=`). */
  suCo: HangCuaDonData | null
  /** Nhân viên Kho + thủ kho — lọc "Của tôi" theo nhóm vật tư (0305). */
  nguoiKho?: NguoiKho[]
  meId?: string
}) {
  const router = useRouterBao()
  const pathname = usePathname()
  const params = useSearchParams()
  const thayUrl = (sua: (p: URLSearchParams) => void) => {
    const p = new URLSearchParams(params.toString())
    sua(p)
    const qs = p.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  // Trang đơn của Kho (Q8 bản vẽ 69uVsoei…, 23/11/2026) thay hộp "Hàng của đơn".
  const moDon = (id: string) => router.push(donHref(id))
  const moSuCo = (id: string) => thayUrl((p) => p.set('su_co', id))
  const dongSuCo = () => thayUrl((p) => p.delete('su_co'))
  /* Phiếu VỪA GHI ở form nhận hàng — mã phiếu qua URL để dải "Đã ghi sổ" (có
     nút In) sống qua lần điều hướng. */
  const vuaGhi = params.get('vua_ghi')
  const vuaGhiMa = params.get('ma')
  const dongVuaGhi = () =>
    thayUrl((p) => {
      p.delete('vua_ghi')
      p.delete('ma')
      p.delete('chi_tiet')
    })

  const [q, setQ] = useState('')
  // `?hen=` từ trang Hôm nay / thông báo hàng sắp về mở thẳng đúng ô của dải lịch.
  // Q3: nhân viên Kho có đơn của mình mở là "Của tôi"; thủ kho / người ngoài Kho là "Tất cả".
  const [cheDo, setCheDo] = useState<CheDoGiu>(() =>
    cheDoMacDinh(meId, nguoiKho, rows.map((r) => r.giu ?? [])),
  )
  // Ô lịch mở ra chọn theo đơn ĐANG THẤY (đã lọc người): 25/11 chị Nữ mở màn đứng ở
  // "Quá hẹn" vì cả kho có đơn quá hẹn, trong khi 2 đơn của chị ở T2 30/11 → bảng trống.
  const henUrl = docHen(params.get('hen'))
  const [hen, setHen] = useState<OLichKey>(() => {
    const thay = <T extends HangVeRow | SapDatRow>(ds: T[]) =>
      ds.filter((r) => khopGiu(r.giu ?? [], cheDo, meId))
    const ve = thay(rows)
    return henUrl && [...ve, ...thay(sapDat)].some((r) => khopO(henUrl, r))
      ? henUrl
      : ve.some((r) => r.bucket === 'overdue')
        ? 'overdue'
        : ve.some((r) => r.bucket === 'today')
          ? 'today'
          : 'tat_ca'
  })
  const [lsx, setLsx] = useState<string>(MOI)
  const [ncc, setNcc] = useState('')
  const [loai, setLoai] = useState<string>(MOI)
  const [chon, setChon] = useState<string | null>(null)
  const [gomRaw, setGom] = useLocalPref('hg.kho.hang-ve.gom', 'moc')
  const gom: Gom = gomRaw === 'lsx' || gomRaw === 'ncc' ? gomRaw : 'moc'
  /* Bộ cột theo bề rộng KHUNG: < 1100 bỏ Loại hàng + Phụ trách (còn ở tooltip
     mã đơn); < 900 gộp Trễ vào Hẹn, Lệnh xuống dòng hai của NCC. */
  const khung = useRef<HTMLDivElement>(null)
  // Giả định đầu 1400 (rộng): lần vẽ đầu bày đủ cột rồi co lại theo khung thật.
  const beRong = useBeRong(khung, 1400)
  /* 25/11/2026 (chủ dự án: "nhìn vào không biết loại đơn hàng gì"): cột NHÓM VẬT TƯ
     thay "Loại hàng" và luôn hiện từ 900px. Để có chỗ, khung < 1300 gộp Trễ vào Hẹn
     giao (như < 900), thu Lệnh SX / Người mua / Đợt; "Kho giữ" chỉ khi ≥ 1300. */
  const gon = beRong > 0 && beRong < 1300
  const hep = beRong > 0 && beRong < 900
  /** Điện thoại: danh sách phẳng thay lưới. */
  const dien = beRong > 0 && beRong < 600

  // Một hàm khớp, bỏ được MỘT trục — số trong từng ô chọn đếm trên tập đã lọc các trục khác.
  // Đơn đang về VÀ đơn sắp đặt đi qua cùng một bộ lọc.
  const khop = (r: HangVeRow | SapDatRow, bo?: 'hen' | 'lsx' | 'ncc' | 'loai' | 'giu') => {
    if (bo !== 'giu' && !khopGiu(r.giu ?? [], cheDo, meId)) return false
    if (bo !== 'lsx' && !khopLenh(r.lsx_code, lsx)) return false
    if (bo !== 'ncc' && ncc && r.supplier_name !== ncc) return false
    // Lọc theo NHÓM VẬT TƯ của dòng (25/11/2026) — cùng nguồn với cột Nhóm vật tư; trước
    // đó lọc theo mẫu đơn mua (Mút xốp, Carton, Gia công…), hai cách gọi một thứ.
    if (bo !== 'loai' && loai !== MOI && !(r.nhom_vt ?? []).includes(loai)) return false
    if (bo !== 'hen' && !khopO(hen, r)) return false
    return searchMatcher(q)([r.po_code, r.supplier_name, r.lsx_code, ...r.extra_lsx])
  }
  const kept = rows.filter((r) => khop(r))
  const theoHen = rows.filter((r) => khop(r, 'hen'))
  const sapKept = sapDat
    .filter((s) => khop(s))
    .sort((a, b) => (a.expected_at ?? '9999').localeCompare(b.expected_at ?? '9999') || a.po_code.localeCompare(b.po_code)) // prettier-ignore
  const lich = dungLich(
    theoHen,
    sapDat.filter((s) => khop(s, 'hen')),
    today,
  )
  const ganNhat = oCoHangGanNhat(lich, hen)
  // Dòng phụ ô Quá hẹn: "trễ 1–19 ngày" (bỏ ngày gõ nhầm năm).
  const soTre = theoHen
    .filter(
      (r) =>
        r.bucket === 'overdue' && r.expected_at && !ngayBatThuong(r.expected_at, today),
    ) // prettier-ignore
    .map((r) => -soNgayToi(r.expected_at!, today))
  const treKhoang = soTre.length
    ? `trễ ${Math.min(...soTre)}${Math.max(...soTre) > Math.min(...soTre) ? `–${Math.max(...soTre)}` : ''} ngày` // prettier-ignore
    : null
  const lenh = demTheo(rows.filter((r) => khop(r, 'lsx')), (r) => r.lsx_code) // prettier-ignore
  const ngoaiLenh = rows.filter((r) => khop(r, 'lsx') && r.lsx_code == null).length
  const nccs = demTheo(rows.filter((r) => khop(r, 'ncc')), (r) => r.supplier_name) // prettier-ignore
  // Đơn nhiều nhóm đếm ở mỗi nhóm của nó — đúng số dòng thấy khi chọn nhóm đó.
  const loais = (() => {
    const m = new Map<string, number>()
    for (const r of rows.filter((x) => khop(x, 'loai')))
      for (const g of r.nhom_vt ?? []) m.set(g, (m.get(g) ?? 0) + 1)
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
  })()
  const dangLoc = !!q.trim() || lsx !== MOI || !!ncc || loai !== MOI
  const boLoc = () => {
    setQ('')
    setLsx(MOI)
    setNcc('')
    setLoai(MOI)
  }

  const nhom = useMemo(() => {
    // Gom theo mốc: rổ 7 ngày tách mỗi ngày một nhóm — đúng ô của dải lịch.
    if (gom === 'moc') {
      const m = new Map<OLichKey, HangVeRow[]>()
      for (const r of kept) {
        const k = oCua(r.bucket, r.expected_at)
        m.set(k, [...(m.get(k) ?? []), r])
      }
      return [...m]
        .sort(([a], [b]) => thuTuO(a).localeCompare(thuTuO(b)))
        .map(([k, rs]) => ({
          key: k,
          ten: nhanO(k, today),
          mau: MAU_NHOM[rs[0].bucket],
          rows: rs.sort(xepHangVe),
        }))
    }
    const keyOf =
      gom === 'lsx'
        ? (r: HangVeRow) => r.lsx_code ?? 'Ngoài lệnh SX'
        : (r: HangVeRow) => tenNccGon(r.supplier_name)
    const m = new Map<string, HangVeRow[]>()
    for (const r of kept) m.set(keyOf(r), [...(m.get(keyOf(r)) ?? []), r])
    return [...m]
      .map(([k, rs]) => ({
        key: k,
        ten: k,
        mau: rs.some((r) => r.bucket === 'overdue') ? 'c-stop' : 'c-mut',
        rows: rs.sort(xepHangVe),
      }))
      .sort((a, b) => b.rows.length - a.rows.length || a.ten.localeCompare(b.ten, 'vi'))
  }, [kept, gom, today])

  // Đúng MỘT lệnh đang lọc thì cột Lệnh SX lặp một giá trị — ẩn.
  const hienLenh = !hep && (lsx === MOI || lsx === NGOAI_LENH)
  // Hẹn · Trễ · Đơn · Lệnh · NCC · Loại · Đợt · Về kho · Phụ trách (< 900px: xuống dòng NCC).
  // Cột "Kho giữ" chỉ khi không lọc theo đúng một người (ở "Của tôi" cột lặp một tên) VÀ
  // khung ≥ 1.100px: đo 24/11 khung 981px thêm cột thì NCC còn 27px. Hẹp hơn → tooltip mã đơn.
  const hienGiu = !gon && nguoiKho.length > 0 && cheDo === 'tat_ca'
  // Hẹn · Đơn · NCC · Đợt · Về kho luôn có; Trễ (≥ 1300) · Lệnh · Nhóm + Người mua (≥ 900) · Kho giữ.
  const soCot = 5 + (gon ? 0 : 1) + (hienLenh ? 1 : 0) + (hep ? 0 : 2) + (hienGiu ? 1 : 0)
  const soGo = kept.filter(chiDongTuDo).length
  const choNhan = kept.reduce((s, r) => s + Math.max(0, r.lines_total - r.lines_done), 0)

  const sel = kept.find((r) => r.po_id === chon) ?? null
  // Đơn sắp đặt đang chọn: Nhận hàng khoá, nói ai gỡ được (chỉ xem — không có nút báo).
  const selSap = sel ? null : (sapKept.find((s) => s.po_id === chon) ?? null)
  const lyDoNhan = (r: HangVeRow | null) =>
    selSap && !r
      ? lyDoSapDat(selSap)
      : !r
        ? 'Chọn một đơn trong bảng trước'
        : chiDongTuDo(r)
          ? 'Đơn chỉ có dòng theo mã SP (gỗ…): không vào tồn kho, Cung ứng nghiệm thu ngoài sổ'
          : !canEdit
            ? 'Chỉ phòng Kho ghi phiếu nhập'
            : null
  const nhan = (r: HangVeRow) => {
    if (lyDoNhan(r) == null) router.push(nhanHref(r))
  }
  const phim = (e: KeyboardEvent<HTMLTableRowElement>, r: HangVeRow) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      nhan(r)
    }
  }

  const dong = (r: HangVeRow) => {
    const n = r.expected_at ? soNgayToi(r.expected_at, today) : null
    const la = ngayBatThuong(r.expected_at, today)
    const tuDo = chiDongTuDo(r)
    const on = r.po_id === chon
    const tre = !la && n != null && n < 0 ? -n : 0
    return (
      <tr
        key={r.po_id}
        className={on ? 'd on' : 'd'}
        tabIndex={0}
        aria-selected={on}
        onClick={() => setChon(r.po_id)}
        onDoubleClick={() => nhan(r)}
        onKeyDown={(e) => phim(e, r)}
      >
        <td className="kh-num">
          {r.expected_at ? (
            <>
              <span className={tre ? 'kh-stop' : undefined}>
                {la && gon ? '' : ngay(r.expected_at, today)}
              </span>
              {la && (
                <span
                  className="kh-tag warn"
                  style={{ marginLeft: 4 }}
                  title={`Hẹn ${ngay(r.expected_at, today)} — cách hôm nay hơn một năm, có thể gõ nhầm năm. Nhờ người phụ trách sửa.`}
                >
                  ngày lạ
                </span>
              )}
              {gon && tre > 0 && <span className="kh-stop"> −{tre}</span>}
            </>
          ) : (
            <span className="kh-warn">chưa hẹn</span>
          )}
        </td>
        {!gon && (
          <td className="r kh-num">
            {tre > 0 ? (
              <span className="kh-stop">{tre} ngày</span>
            ) : n === 0 && !la ? (
              <span className="kh-mut">hôm nay</span>
            ) : (
              <span className="kh-empty">·</span>
            )}
          </td>
        )}
        <td>
          <button
            type="button"
            className="kh-lnk"
            title={[
              'Mở trang đơn',
              gon && (poTemplateShort(r.template) ?? r.template),
              hep && r.owner_name && `phụ trách ${r.owner_name}`,
              !hienGiu && nguoiKho.length > 0 && tenGiu(r.giu, nguoiKho) && `Kho giữ: ${tenGiu(r.giu, nguoiKho)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
            onClick={(e) => {
              e.stopPropagation()
              setChon(r.po_id)
              moDon(r.po_id)
            }}
          >
            {r.po_code}
          </button>
          {r.su_co_mo > 0 && (
            <span
              className="kh-tag warn"
              style={{ marginLeft: 6 }}
              title={`${r.su_co_mo} sự cố giao hàng đang chờ Cung ứng xử lý với NCC`}
            >
              {r.su_co_mo} sự cố
            </span>
          )}
        </td>
        {hienLenh && (
          <td
            className="kh-mut"
            title={[r.lsx_code, ...r.extra_lsx].filter(Boolean).join(', ')}
          >
            <span className="kh-num">{r.lsx_code ?? '— ngoài lệnh'}</span>
            {r.extra_lsx.length > 0 && <span> +{r.extra_lsx.length}</span>}
          </td>
        )}
        <td title={r.supplier_name}>
          {tenNccGon(r.supplier_name)}
          {hep && (
            <span className="kh-mut" style={{ display: 'block', fontSize: 11.5 }}>
              {r.lsx_code ?? 'ngoài lệnh'}
              {r.extra_lsx.length > 0 && ` +${r.extra_lsx.length}`}
              {r.owner_name && ` · ${r.owner_name}`}
            </span>
          )}
        </td>
        {!hep && (
          <td title={(r.nhom_vt ?? []).join(', ') || undefined}>
            {(r.nhom_vt ?? []).length > 0 ? (
              (r.nhom_vt ?? []).map(nhomGon).join(' · ')
            ) : (
              <span className="kh-mut">{poTemplateShort(r.template) ?? r.template}</span>
            )}
          </td>
        )}
        <td>
          <DotCell r={r} today={today} hep={gon} />
        </td>
        <td>
          {tuDo ? (
            <span
              className="kh-mut"
              title="Đơn chỉ có dòng theo mã SP — không vào sổ kho"
            >
              ngoài sổ kho
            </span>
          ) : (
            <>
              {!gon && (
                <span className="kh-bar" aria-hidden>
                  <i
                    style={{
                      width: `${Math.round((r.lines_done / r.lines_total) * 100)}%`,
                    }}
                  />
                </span>
              )}
              <span className="kh-num">
                {r.lines_done}/{r.lines_total}
              </span>
            </>
          )}
        </td>
        {!hep && (
          <td className="kh-mut ten-nguoi" title={r.owner_name ?? undefined}>
            {r.owner_name ?? '—'}
          </td>
        )}
        {hienGiu && (
          <td className="kh-mut" title={(r.nhom_vt ?? []).join(', ') || undefined}>
            {tenGiu(r.giu, nguoiKho) || '—'}
          </td>
        )}
      </tr>
    )
  }

  return (
    <KhoKhung label="Nhận hàng">
      <DauTrang
        title="Nhận hàng"
        ctx={
          <>
            {cheDo === 'toi' ? (
              <>
                <b>{rows.filter((r) => khopGiu(r.giu ?? [], 'toi', meId)).length}</b> đơn của bạn /{' '}
              </>
            ) : null}
            <b>{rows.length}</b> đơn đang về
            {sapDat.length > 0 && (
              <>
                {' '}
                · <b>{sapDat.length}</b> đơn sắp đặt
              </>
            )}
          </>
        }
        actions={
          /*
            B4 "Kho cho người mới" (27/10/2026): một nút chính — Nhận hàng của đơn
            đang chọn; năm việc phụ (hàng của đơn, báo sự cố, nhận ngoài đơn, hoàn
            kho, phiếu đã ghi) vào "Khác ▾". Đo trước: 6 nút ngang hàng nhau.
            Điện thoại: chạm dòng là nhận — chỉ còn các việc không theo dòng.
          */
          <ApNhom>
            {!dien && (
              <ApNut
                primary
                icon={<ArrowDownToLine size={15} aria-hidden />}
                href={sel && lyDoNhan(sel) == null ? nhanHref(sel) : undefined}
                why={lyDoNhan(sel)}
              >
                {sel
                  ? `Nhận hàng ${sel.po_code}`
                  : selSap
                    ? `Nhận hàng ${selSap.po_code}`
                    : 'Nhận hàng'}
              </ApNut>
            )}
            <MenuNut
              label="Khác"
              items={[
                ...(dien
                  ? []
                  : [
                      {
                        label: 'Xem đơn',
                        onClick: sel || selSap ? () => moDon((sel ?? selSap)!.po_id) : undefined, // prettier-ignore
                        why: sel || selSap ? null : 'Chọn một đơn trong bảng trước',
                      },
                      {
                        label: 'Báo sự cố giao hàng',
                        onClick: sel ? () => moSuCo(sel.po_id) : undefined,
                        why: selSap
                          ? 'Đơn chưa được NCC xác nhận, chưa có hàng giao'
                          : !sel
                            ? 'Chọn một đơn trong bảng trước'
                            : !canEdit
                              ? 'Chỉ phòng Kho báo sự cố giao hàng'
                              : null,
                      },
                    ]),
                // Hàng về KHÔNG có đơn (N2): có đơn thì vẫn nhận theo đơn.
                { label: 'Nhận không theo đơn', href: '/warehouse/nhap/ngoai-don' },
                { label: 'Hoàn kho từ sản xuất', href: '/warehouse/nhap/hoan-kho' },
                { label: 'Sổ phiếu nhập', href: '/warehouse/phieu-nhap' },
              ]}
            />
          </ApNhom>
        }
      />

      {/* Tab Theo lệnh (23/11/2026, bản vẽ 69uVsoeKimjmBMCiXD9Tsp Q1): cả đơn đã nhận đủ + phiếu nhập theo từng lệnh. */}
      <TabNgang
        label="Cách xem hàng về"
        tabs={[
          { key: 'don', label: 'Đơn đang về', on: true, n: rows.length, mau: 'c-nhap' },
          {
            key: 'lenh',
            label: 'Theo lệnh',
            on: false,
            href: '/warehouse/nhap/theo-lenh',
            mau: 'c-nhap',
          },
        ]}
      />

      {vuaGhi && vuaGhiMa && (
        <DaGhiSo
          code={vuaGhiMa}
          docId={vuaGhi}
          detail={`${params.get('chi_tiet') ?? 'đã vào sổ'} — tồn đã cộng.`}
          soPhieuHref="/warehouse/phieu-nhap"
          onClose={dongVuaGhi}
        />
      )}

      {/* Đơn sắp đặt đang chọn: lý do khoá Nhận hàng nói TẠI CHỖ, không chỉ trong tooltip. */}
      {selSap && (
        <div className="kh-note mut">
          <span className="tag">Sắp đặt</span>
          <span>
            Chưa nhận được <b className="kh-num">{selSap.po_code}</b>:{' '}
            {lyDoSapDat(selSap)}.
          </span>
        </div>
      )}

      <LichHangVe
        lich={lich}
        chon={hen}
        onChon={setHen}
        treKhoang={treKhoang}
        gon={hep}
      />

      <ThanhLoc>
        <LocGiu
          giuCuaDon={rows.filter((r) => khop(r, 'giu')).map((r) => r.giu ?? [])}
          nguoi={nguoiKho}
          meId={meId}
          cheDo={cheDo}
          onDoi={setCheDo}
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm số đơn, NCC, lệnh…"
          aria-label="Tìm số đơn, NCC, lệnh"
        />
        <select
          value={lsx}
          className={lsx !== MOI ? 'on' : undefined}
          onChange={(e) => setLsx(e.target.value)}
          aria-label="Lệnh sản xuất"
        >
          <option value={MOI}>
            Mọi lệnh SX ({rows.filter((r) => khop(r, 'lsx')).length})
          </option>
          {lenh.map(([c, n]) => (
            <option key={c} value={c}>
              {c} ({n})
            </option>
          ))}
          {ngoaiLenh > 0 && (
            <option value={NGOAI_LENH}>Ngoài lệnh SX ({ngoaiLenh})</option>
          )}
        </select>
        <select
          value={ncc}
          className={ncc ? 'on' : undefined}
          onChange={(e) => setNcc(e.target.value)}
          aria-label="Nhà cung cấp"
          style={{ maxWidth: 220 }}
        >
          <option value="">Mọi nhà cung cấp ({nccs.length})</option>
          {nccs.map(([name, n]) => (
            <option key={name} value={name}>
              {tenNccGon(name)} ({n})
            </option>
          ))}
        </select>
        <select
          value={loai}
          className={loai !== MOI ? 'on' : undefined}
          onChange={(e) => setLoai(e.target.value)}
          aria-label="Nhóm vật tư"
        >
          <option value={MOI}>Mọi nhóm vật tư</option>
          {loais.map(([g, n]) => (
            <option key={g} value={g} title={g}>
              {nhomGon(g)} ({n})
            </option>
          ))}
        </select>
        {dangLoc && (
          <button type="button" className="clr" onClick={boLoc}>
            Bỏ lọc
          </button>
        )}
        <span className="sp">
          <select
            value={gom}
            onChange={(e) => setGom(e.target.value)}
            aria-label="Gom theo"
          >
            {(Object.keys(GOM_LABEL) as Gom[]).map((g) => (
              <option key={g} value={g}>
                Gom: {GOM_LABEL[g]}
              </option>
            ))}
          </select>
        </span>
      </ThanhLoc>

      {truncatedAt != null && (
        <div className="kh-note">
          <span className="tag">Cắt đuôi</span>
          <span>
            Sổ đơn chạm trần <b>{truncatedAt} đơn</b> khi nạp — con số trên màn có thể
            thiếu.
          </span>
        </div>
      )}

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {kept.length === 0 && sapKept.length === 0 ? (
        <Rong
          tieuDe={
            rows.length === 0
              ? 'Không có hàng nào đang về'
              : hen !== 'tat_ca' && !dangLoc
                ? `Không có đơn nào ở ô “${nhanO(hen, today)}”`
                : 'Không có đơn nào khớp'
          }
          lyDo={
            rows.length === 0
              ? 'Chỉ đơn NCC đã xác nhận mới nằm ở đây. Khi Cung ứng ghi NCC xác nhận, đơn tự hiện ở màn này. Hàng tới mà không có đơn thì nhận không theo đơn.'
              : `Trong ${rows.length} đơn đang về, không đơn nào khớp ô lịch và bộ lọc hiện tại${q.trim() ? ` với từ khoá “${q.trim()}”` : ''}.`
          }
          tiep={
            rows.length === 0 ? (
              <Link href="/warehouse/nhap/ngoai-don" className="kh-btn p">
                Nhận hàng không theo đơn
              </Link>
            ) : ganNhat && !dangLoc ? (
              <button
                type="button"
                className="kh-btn"
                onClick={() => setHen(ganNhat.key)}
              >
                Xem {ganNhat.nhan} · {ganNhat.n} đơn
              </button>
            ) : (
              <button
                type="button"
                className="kh-btn"
                onClick={() => {
                  boLoc()
                  setHen('tat_ca')
                }}
              >
                Xem cả {rows.length} đơn
              </button>
            )
          }
        />
      ) : dien ? (
        <DsDienThoai
          nhom={nhom}
          sapKept={sapKept}
          today={today}
          nhanDuoc={(r) => lyDoNhan(r) == null}
          onNhan={(r) => router.push(nhanHref(r))}
          onXem={moDon}
        />
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Đơn đang về">
            <colgroup>
              <col style={{ width: gon ? 92 : 78 }} />
              {!gon && <col style={{ width: 72 }} />}
              <col style={{ width: 124 }} />
              {hienLenh && <col style={{ width: gon ? 166 : 158 }} />}
              <col />
              {!hep && <col style={{ width: gon ? 120 : 140 }} />}
              <col style={{ width: gon ? 130 : 204 }} />
              <col style={{ width: gon ? 64 : 112 }} />
              {!hep && <col style={{ width: 150 }} />}
              {hienGiu && <col style={{ width: 130 }} />}
            </colgroup>
            <thead>
              <tr>
                <th>Hẹn giao</th>
                {!gon && <th className="r">Trễ</th>}
                <th>Đơn</th>
                {hienLenh && <th>Lệnh SX</th>}
                <th>Nhà cung cấp</th>
                {!hep && <th title="Nhóm vật tư trên các dòng của đơn">Nhóm vật tư</th>}
                <th>{gon ? 'Đợt' : 'Đợt · xe tới'}</th>
                <th>Về kho</th>
                {!hep && <th title="Người mua bên Cung ứng">Người mua</th>}
                {hienGiu && <th title="Nhân viên Kho giữ nhóm vật tư của đơn">Kho giữ</th>}
              </tr>
            </thead>
            <tbody>
              {nhom.map((g) => {
                const tre = g.rows.filter((r) => r.bucket === 'overdue').length
                const done = g.rows.reduce((s, r) => s + r.lines_done, 0)
                const tot = g.rows.reduce((s, r) => s + r.lines_total, 0)
                return (
                  <Fragment key={g.key}>
                    <tr className={`grp ${g.mau}`}>
                      <td colSpan={soCot}>
                        <span className="ten">{g.ten}</span> ·{' '}
                        <b className="kh-num">{g.rows.length}</b> đơn
                        {gom !== 'moc' && tre > 0 && ` · ${tre} quá hẹn`} · về{' '}
                        <span className="kh-num">
                          {done}/{tot}
                        </span>{' '}
                        dòng
                      </td>
                    </tr>
                    {g.rows.map(dong)}
                  </Fragment>
                )
              })}
              <NhomSapDat
                rows={sapKept}
                today={today}
                soCot={soCot}
                hep={hep}
                gon={gon}
                hienLenh={hienLenh}
                chon={chon}
                onChon={setChon}
                onXem={moDon}
                giuTen={hienGiu ? (s) => tenGiu(s.giu, nguoiKho) : null}
              />
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={soCot}>
                  Cộng {kept.length} đơn · {choNhan} dòng hàng chờ nhận
                  {soGo > 0 ? ` · ${soGo} đơn ngoài sổ kho` : ''} · không gồm đơn nháp
                  {sapKept.length > 0
                    ? ` · ${sapKept.length} đơn sắp đặt chỉ để xem, không tính vào số trên`
                    : ', đơn NCC chưa xác nhận'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <ThanhTT
        left="Enter / bấm đúp = Nhận hàng đơn đang chọn · bấm mã đơn mở trang đơn · “Về kho” = dòng đã nhận đủ hoặc đã chốt thiếu / tổng dòng"
        right={
          <b>
            {kept.length} / {rows.length} đơn
          </b>
        }
      />

      {suCo && <BaoSuCoSheet data={suCo} onClose={dongSuCo} />}
    </KhoKhung>
  )
}
