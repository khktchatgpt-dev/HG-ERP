'use client'

import '../../don-hang/don-hang.css'
import './don-mua.css'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowDownToLine } from 'lucide-react'
import { ngay } from '@/lib/kho-hang-ve'
import { tinhDon, type KdDong } from '@/lib/kho-don-theo-lenh'
import { ngayQua } from '@/lib/npl-theo-lenh'
import { maGon } from '@/lib/kho-don-mua-trang'
import { useBeRong } from '@/lib/use-be-rong'
import { useLocalPref } from '@/lib/use-local-pref'
import { KHOA_URL_SO, URL_SO_DON_MUA } from '@/lib/kho-so-don-mua'
import { KHOA_URL_MON, URL_MON_CHO } from '@/lib/kho-mon-cho'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  MenuNut,
  Rong,
  TabNgang,
  ThanhTT,
} from '../../_erp/khung'
import { BaoSuCoSheet } from '../../nhap/bao-su-co'
import { ThongTinDon } from './thong-tin-don'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { lenhGon } from '../../ton/ton-lenh.shared'
import {
  donHangHref,
  lyDoKhoaNhan,
  TINH_NHAN,
  URL_DON_HANG,
} from '../../don-hang/don-hang.shared'
import { TAB_TEN, type DonTab, type PhanLenh } from './don-mua.shared'
import { DongHang } from './dong-hang'
import { PhieuKho } from './phieu-kho'
import { DotGiao, SuCo } from './dot-su-co'

export type { DonTab, PhanLenh } from './don-mua.shared'

/**
 * KHO · TRANG MỘT ĐƠN MUA — tầng ③ (bản vẽ 2; dọn theo bản vẽ 3 Q16, 01/12/2026;
 * B2 07/12/2026 theo bản vẽ `1YfP3gef9pt79kv2j7NM6u` M2). Đầu trang: mã · NCC +
 * MỘT dòng thông tin; dải thông tin đơn kèm chuỗi Lệnh → đơn → các PNK. Bốn tab
 * giữ nguyên: Dòng hàng (lưới dòng × phiếu, bung lịch sử — `dong-hang.tsx`) ·
 * Phiếu kho (số NCC, ảnh, người ghi — `phieu-kho.tsx`) · Đợt giao và Sự cố CHỈ
 * hiện khi có. Kho chỉ xem và nhận — sửa đơn là việc Cung ứng.
 */
export function DonMuaScreen({
  data,
  phan,
  lenhLink,
  tab: tabDau,
  dongTim = null,
  tuMon = false,
  today,
  canEdit,
}: {
  data: HangCuaDonData
  phan: PhanLenh | null
  /** Lệnh trên URL (kể cả khi đơn không thuộc lệnh đó) — cho đường dẫn quay lại. */
  lenhLink: { id: string; code: string } | null
  tab: DonTab
  /** Dòng vừa bấm ở Nhận hàng › Theo mặt hàng (`?dong=`) — tô sáng, cuộn tới. */
  dongTim?: string | null
  /** Mở từ Nhận hàng › Theo mặt hàng — đường quay lại trỏ về đó. */
  tuMon?: boolean
  today: string
  canEdit: boolean
}) {
  const { po, lines, shipments, docs, issues, free_lines } = data
  const [tab, setTab] = useState<DonTab>(tabDau)
  const [suCo, setSuCo] = useState(false)
  /** Bấm nút đang khoá → câu lý do hiện TẠI CHỖ dưới đầu trang, không chỉ tooltip. */
  const [vuong, setVuong] = useState<string | null>(null)
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  // "Kho › Đơn mua" về đúng lượt tìm vừa xem (sổ ghi địa chỉ vào sessionStorage).
  const [soDaXem] = useLocalPref(KHOA_URL_SO, URL_SO_DON_MUA, 'session')
  const veSo = /^\/warehouse\/don-mua(\?|$)/.test(soDaXem) ? soDaXem : URL_SO_DON_MUA

  const [monDaXem] = useLocalPref(KHOA_URL_MON, URL_MON_CHO, 'session')
  const veMon = /^\/warehouse\/nhap\/mat-hang(\?|$)/.test(monDaXem)
    ? monDaXem
    : URL_MON_CHO

  const doiTab = (t: DonTab) => {
    setTab(t)
    const s = new URLSearchParams(window.location.search)
    if (t === 'dong') s.delete('tab')
    else s.set('tab', t)
    const qs = s.toString()
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}`,
    )
  }

  // Tình trạng cả đơn — cùng luật `tinhDon` của trang lệnh.
  const dongTinh: KdDong[] = lines.map((l) => ({
    id: l.id,
    ma: l.code ?? '',
    ten: l.name,
    dvt: l.unit,
    dat: l.ordered,
    ve: l.received,
    thieu: l.closed_short ? 0 : Math.max(l.open, 0),
    closed: l.closed_short,
    chia: false,
  }))
  const tinh = tinhDon(po.status, dongTinh)
  /** Nháp / chờ duyệt — Kho mở từ sổ Đơn mua để xem trước (22/12/2026), chưa làm gì được. */
  const chuaDuyet = tinh === 'chua_dat'
  const tuDo = lines.length === 0
  const khoa = tuDo
    ? `${po.code} chỉ có dòng theo mã SP (gỗ…), không vào sổ kho — Cung ứng nghiệm thu ngoài sổ`
    : lyDoKhoaNhan({ po_code: po.code, status: po.status, tinh }, canEdit)

  const open = new Map(lines.map((l) => [l.id, l.open]))
  const xongDot = (s: (typeof shipments)[number]) =>
    s.lines.length > 0 && s.lines.every((l) => (open.get(l.po_line_id) ?? 1) <= 0)
  const dotMo = shipments
    .filter((s) => s.status === 'planned' || s.status === 'arrived')
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.seq - b.seq))
    .filter((s) => !xongDot(s))
  const keTiep = dotMo[0] ?? null
  /**
   * Phiếu nhập cho MỘT món: đợt sớm nhất còn mở có chở món đó (không có thì không
   * theo đợt), con trỏ đặt sẵn ở ô "Lần này" của món.
   */
  const hrefNhan = (lineId: string | null) => {
    const dot = lineId
      ? dotMo.find((s) => s.lines.some((l) => l.po_line_id === lineId))
      : keTiep
    const s = new URLSearchParams()
    if (dot) s.set('dot', dot.id)
    if (lineId) s.set('dong', lineId)
    return `/warehouse/nhap/${po.id}${s.size ? `?${s}` : ''}`
  }
  const conCho = lines.filter((l) => l.open > 0 && !l.closed_short).length
  const done = lines.length - conCho
  /** Món vừa tìm còn chờ thì nút Nhận hàng mở thẳng vào ô của nó. */
  const dongTimCho =
    lines.find((l) => l.id === dongTim && l.open > 0 && !l.closed_short)?.id ?? null
  const suCoMo = issues.filter((i) => i.status === 'mo').length
  const tre =
    po.expected_at && (tinh === 'mot_phan' || tinh === 'chua_ve')
      ? ngayQua(po.expected_at, today)
      : 0
  // Phiếu nhập còn hiệu lực, theo ngày — chuỗi đầu trang + "gần nhất".
  const pnk = docs
    .filter((d) => d.kind === 'receipt' && !d.reversed_by)
    .sort((a, b) => a.at.localeCompare(b.at) || a.code.localeCompare(b.code))
  const cuoi = pnk.at(-1)

  const dem: Record<DonTab, number> = {
    dong: lines.length,
    phieu: docs.length,
    dot: shipments.length,
    su_co: issues.length,
  }
  // "Giao tại" là xưởng Hoàng Gia ở 160/224 đơn — lặp lại vô ích. Chỉ bày khi KHÁC
  // xưởng (Kho bên bán, nhà xe…): lúc đó Kho phải đi lấy, nên tô vàng.
  const giaoKhac = !!po.giao_tai && !/HO[ÀA]NG GIA/i.test(po.giao_tai)
  const moTab = (u: string) => window.open(u, '_blank', 'noopener')

  const chuoi = (
    <span className="dm-chuoi" aria-label="Chuỗi chứng từ">
      {po.lsx_code ? (
        <>
          Lệnh{' '}
          {po.lsx_id ? (
            <Link href={donHangHref(po.lsx_id)} className="kh-ma kd-pnk-lnk">
              {po.lsx_code}
            </Link>
          ) : (
            <span className="kh-ma">{po.lsx_code}</span>
          )}
        </>
      ) : (
        <span>Ngoài lệnh</span>
      )}
      {' → đơn này'}
      {pnk.length > 0 && ' → '}
      {pnk.slice(-6).map((d, i) => (
        <span key={d.doc_id}>
          {i > 0 && ' '}
          <Link href={`/warehouse/phieu/${d.doc_id}`} className="kh-ma kd-pnk-lnk">
            {maGon(d.code)}
          </Link>
        </span>
      ))}
      {pnk.length > 6 && <span className="kh-mut"> +{pnk.length - 6}</span>}
    </span>
  )

  return (
    <KhoKhung label={`Đơn mua ${po.code}`}>
      <DauTrang
        crumb={
          lenhLink ? (
            <>
              Kho ›{' '}
              <Link href={`${URL_DON_HANG}?chon=${lenhLink.id}`}>Đơn mua theo lệnh</Link>{' '}
              › <Link href={donHangHref(lenhLink.id)}>{lenhLink.code}</Link>
            </>
          ) : tuMon ? (
            <>
              Kho › Nhận hàng › <Link href={veMon}>Theo mặt hàng</Link>
            </>
          ) : (
            <>
              Kho › <Link href={veSo}>Đơn mua</Link>
            </>
          )
        }
        title={<span className="kh-num">{po.code}</span>}
        ctx={
          <>
            {po.supplier_name}
            <span className="dh-phu" style={{ whiteSpace: 'normal' }}>
              <span className={`kd-tt ${tinh}`}>
                {/* Đơn nháp mở từ sổ Đơn mua (22/12/2026): nói đúng nó đang ở đâu. */}
                {chuaDuyet
                  ? po.status === 'pending_approval'
                    ? 'Chờ GĐ duyệt'
                    : 'Nháp — Cung ứng đang soạn'
                  : TINH_NHAN[tinh]}
              </span>
              {po.status === 'cancelled' && ' · đơn đã huỷ'}
              {!tuDo && ` · ${done}/${lines.length} dòng đủ`}
              {tre > 0 && <span className="kh-stop"> · trễ {tre} ngày</span>}
              {keTiep && ` · đợt kế ${keTiep.seq} · ${ngay(keTiep.date, today)}`}
              {pnk.length > 0 &&
                ` · ${pnk.length} phiếu nhập · gần nhất ${ngay(cuoi!.at, today)}`}
              {suCoMo > 0 && <span className="kh-warn"> · {suCoMo} sự cố đang mở</span>}
              {po.extra_lsx.length > 0 &&
                ` · dùng chung ${po.extra_lsx.map(lenhGon).join(', ')}`}
              {!lenhLink && ` · ${po.lsx_code ?? 'ngoài lệnh'}`}
            </span>
          </>
        }
        actions={
          <>
            <ApNhom>
              <ApNut
                primary
                icon={<ArrowDownToLine size={15} aria-hidden />}
                href={khoa ? undefined : hrefNhan(dongTimCho)}
                why={khoa}
                onWhy={setVuong}
              >
                Nhận hàng
              </ApNut>
              <ApNut
                icon={<AlertTriangle size={15} aria-hidden />}
                onClick={canEdit && !tuDo && !chuaDuyet ? () => setSuCo(true) : undefined}
                why={
                  !canEdit
                    ? 'Chỉ phòng Kho báo sự cố giao hàng'
                    : tuDo
                      ? 'Đơn không có dòng vào sổ kho'
                      : chuaDuyet
                        ? `${po.code} chưa được duyệt — chưa có hàng giao để báo sự cố`
                        : null
                }
                onWhy={setVuong}
              >
                Báo sự cố
              </ApNut>
            </ApNhom>
            <MenuNut
              label="⋯"
              items={[
                { label: 'In đơn mua', onClick: () => moTab(`/print/supply/${po.id}`) },
                {
                  label: 'In biên bản kiểm tra đầu vào',
                  onClick: () => moTab(`/print/warehouse/don/${po.id}/kiem-tra`),
                  why: tuDo
                    ? 'Đơn không có dòng vào sổ kho'
                    : chuaDuyet
                      ? 'Đơn chưa được duyệt — chưa có hàng để kiểm'
                      : conCho === 0
                        ? 'Đơn không còn dòng chờ hàng — biên bản kiểm tra chỉ in dòng còn chờ'
                        : null,
                },
                {
                  label: 'Xuất Excel đơn mua',
                  onClick: () => {
                    window.location.href = `/api/dept/supply/pos/${po.id}/export`
                  },
                },
              ]}
            />
          </>
        }
      />

      {vuong && (
        <div className="kh-note" role="status">
          <span className="tag">Chưa làm được</span>
          <span>{vuong}</span>
          <button
            type="button"
            className="kh-lnk"
            onClick={() => setVuong(null)}
            style={{ marginLeft: 'auto' }}
          >
            Đóng
          </button>
        </div>
      )}
      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      <ThongTinDon po={po} today={today} giaoKhac={giaoKhac} chuoi={chuoi} />
      <TabNgang
        label="Nội dung đơn"
        tabs={(['dong', 'phieu', 'dot', 'su_co'] as const)
          // Đợt giao / Sự cố chỉ hiện khi có (Q16) — hoặc khi đang mở chính tab đó.
          .filter((t) => (t !== 'dot' && t !== 'su_co') || dem[t] > 0 || tab === t)
          .map((t) => ({
            key: t,
            label: TAB_TEN[t],
            on: tab === t,
            n: dem[t],
            onClick: () => doiTab(t),
            mau: 'c-nhap',
          }))}
      />

      {lenhLink && !phan && (
        <div className="kh-note mut">
          <span className="tag">Lưu ý</span>
          <span>
            Đơn này không phục vụ lệnh {lenhLink.code} — đang bày cả đơn, không có cột
            phần của lệnh.
          </span>
        </div>
      )}

      {tab === 'dong' &&
        (tuDo ? (
          <Rong
            tieuDe={`${po.code} không có dòng vào sổ kho`}
            lyDo={`Đơn chỉ có ${free_lines} dòng theo mã SP (gỗ…): không vào tồn kho, Cung ứng nghiệm thu ngoài sổ. Thủ kho chỉ cần biết có xe tới.`}
            tiep={
              <Link href="/warehouse/nhap" className="kh-btn">
                Về Nhận hàng
              </Link>
            }
          />
        ) : (
          <DongHang
            data={data}
            phan={phan}
            beRong={beRong}
            dongTim={dongTim}
            nhanHref={khoa ? null : hrefNhan}
          />
        ))}
      {tab === 'phieu' && (
        <PhieuKho data={data} today={today} onXemDong={() => doiTab('dong')} />
      )}
      {tab === 'dot' && <DotGiao data={data} today={today} xongDot={xongDot} />}
      {tab === 'su_co' && <SuCo data={data} today={today} />}

      <ThanhTT
        left={
          <>
            Chỉ xem. Hẹn lại, chốt thiếu, đòi giao bù là việc của Cung ứng
            {po.assignee_name ? ` (người đặt: ${po.assignee_name})` : ''}
          </>
        }
        right={
          phan?.lenh_chinh ? (
            <span>đơn gộp · lệnh chính {lenhGon(phan.lenh_chinh)}</span>
          ) : phan && phan.gop.length > 0 ? (
            <span>dùng chung {phan.gop.length + 1} lệnh</span>
          ) : undefined
        }
      />

      {suCo && <BaoSuCoSheet data={data} onClose={() => setSuCo(false)} />}
    </KhoKhung>
  )
}
