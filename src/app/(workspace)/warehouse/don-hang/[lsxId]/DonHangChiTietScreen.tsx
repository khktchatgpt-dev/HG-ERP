'use client'

import '../don-hang.css'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { ArrowDownToLine, FileText } from 'lucide-react'
import { isoToVn } from '@/lib/date-vn'
import type { DhLenh, DhMa } from '@/lib/kho-don-hang'
import { nganCua, phieuCuaLenh, type KdDonLenh } from '@/lib/kho-don-theo-lenh'
import { useBeRong } from '@/lib/use-be-rong'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  MenuNut,
  TabNgang,
  ThanhTT,
} from '../../_erp/khung'
import { DH_TINH_NHAN, donHref, lyDoKhoaNhan, URL_DON_HANG } from '../don-hang.shared'
import { DonMuaTab, khopNgan, type NganLoc } from './don-mua-tab'
import { PhieuNhapTab } from './phieu-nhap-tab'
import { VatTuTab, type VtLoc } from './vat-tu-tab'

export type DhTab = 'don-mua' | 'vat-tu' | 'phieu-nhap'
const TAB_TEN: Record<DhTab, string> = {
  'don-mua': 'Đơn mua',
  'vat-tu': 'Vật tư',
  'phieu-nhap': 'Phiếu nhập',
}

/**
 * KHO · TRANG MỘT LỆNH — khuôn D (bản vẽ 3, Q14 duyệt 01/12/2026). Bản 1 có dải
 * 5 ô "Đường đi" + khối "Vướng gì" — cùng năm con số lặp ba chỗ, lưới còn 13
 * dòng ở màn 800px; chủ dự án chê "rối, thừa". Nay: đầu trang (mã · khách — Kho
 * không theo lịch xuất hàng) · MỘT dòng nhắc đỏ khi có hàng ra kho chưa phiếu ·
 * tab Đơn mua (mặc định) / Vật tư / Phiếu nhập — mỗi tab tự có thanh lọc một dòng.
 */
export function DonHangChiTietScreen({
  lenh,
  ma,
  rows,
  today,
  canEdit,
  giu,
  tab: tabDau,
}: {
  lenh: DhLenh
  ma: DhMa[]
  rows: KdDonLenh[]
  today: string
  canEdit: boolean
  giu?: Record<string, { ten: string; khac: boolean }>
  tab: DhTab | null
}) {
  const router = useRouterBao()
  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung)
  const hep = beRong > 0 && beRong < 1000
  const [tab, setTab] = useState<DhTab>(tabDau ?? 'don-mua')
  // Đơn mua: mở ở "Chờ hàng"; hết chờ thì "Tất cả" (Q14).
  const [ngan, setNgan] = useState<NganLoc>(
    rows.some((r) => khopNgan(r, 'cho')) ? 'cho' : 'all',
  )
  const [qDon, setQDon] = useState('')
  const [nccDon, setNccDon] = useState('')
  const [loc, setLoc] = useState<VtLoc>('all')
  const [qMa, setQMa] = useState('')
  const [nhomMa, setNhomMa] = useState('')
  const [nccMa, setNccMa] = useState('')
  const [chonMa, setChonMa] = useState<string | null>(null)
  const [chonDon, setChonDon] = useState<string | null>(null)
  const phieu = phieuCuaLenh(rows)
  const nccTheoDon = Object.fromEntries(rows.map((r) => [r.po_id, r.supplier]))
  const raKho = ma.filter((m) => m.tinh === 'ra_kho')

  const doiTab = (t: DhTab) => {
    setTab(t)
    const url = `${window.location.pathname}${t === 'don-mua' ? '' : `?tab=${t}`}`
    window.history.replaceState(null, '', url)
  }
  const xemRaKho = () => {
    setLoc('ra_kho')
    setQMa('')
    setNhomMa('')
    setNccMa('')
    doiTab('vat-tu')
  }

  // Đơn để "Nhận hàng": dòng đang chọn ở tab Đơn mua; ở tab Vật tư thì mã đang
  // chọn phải có ĐÚNG MỘT đơn đang chờ hàng.
  const maChon = ma.find((m) => m.ma === chonMa) ?? null
  const choCuaMa = maChon
    ? rows.filter(
        (r) =>
          nganCua(r.tinh) === 'cho' &&
          maChon.dons.some((x) => x.po_id === r.po_id && !x.nhap),
      )
    : []
  const donNhan =
    tab === 'don-mua'
      ? (rows.find((r) => r.key === chonDon) ?? null)
      : tab === 'vat-tu' && choCuaMa.length === 1
        ? choCuaMa[0]
        : null
  const khoa =
    tab === 'vat-tu' && maChon && choCuaMa.length !== 1
      ? choCuaMa.length === 0
        ? `${maChon.ma} không còn đơn mua nào đang chờ hàng`
        : `${maChon.ma} có ${choCuaMa.length} đơn đang chờ — chọn đơn ở tab Đơn mua`
      : tab === 'phieu-nhap'
        ? 'Mở tab Đơn mua để chọn đơn cần nhận'
        : lyDoKhoaNhan(donNhan, canEdit)

  return (
    <KhoKhung label={`Đơn mua của lệnh ${lenh.code}`}>
      <DauTrang
        crumb={
          <>
            Kho › <Link href={`${URL_DON_HANG}?chon=${lenh.id}`}>Đơn mua theo lệnh</Link>
          </>
        }
        title={<span className="kh-num">{lenh.code}</span>}
        ctx={
          <>
            {lenh.khach ?? 'chưa ghi khách'}
            {!lenh.chay && ' · lệnh đã xong'}
          </>
        }
        actions={
          <ApNhom>
            <ApNut
              primary
              icon={<ArrowDownToLine size={15} aria-hidden />}
              href={donNhan && !khoa ? `/warehouse/nhap/${donNhan.po_id}` : undefined}
              why={khoa}
            >
              {donNhan && !hep ? `Nhận hàng ${donNhan.po_code}` : 'Nhận hàng'}
            </ApNut>
            {!hep && (
              <ApNut
                icon={<FileText size={15} aria-hidden />}
                href={donNhan ? donHref(donNhan.po_id, lenh.id) : undefined}
                why={donNhan ? null : 'Chọn một đơn trong bảng trước'}
              >
                Xem đơn
              </ApNut>
            )}
            <MenuNut
              label="⋯"
              items={[
                ...(hep
                  ? [
                      {
                        label: 'Xem đơn',
                        href: donNhan ? donHref(donNhan.po_id, lenh.id) : undefined,
                        why: donNhan ? null : 'Chọn một đơn trong bảng trước',
                      },
                    ]
                  : []),
                { label: 'Lập phiếu xuất', href: '/warehouse/xuat' },
                {
                  label: 'Tồn kho theo lệnh này',
                  href: `/warehouse/ton?xem=lenh&lenh=${lenh.id}`,
                },
                { label: 'Sổ phiếu nhập', href: '/warehouse/phieu-nhap' },
              ]}
            />
          </ApNhom>
        }
      />

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {raKho.length > 0 && (
        <div className="dh-nhac" role="status">
          <b title={raKho.map((m) => `${m.ma} ${m.ten}`).join('\n')}>
            {raKho.length} mã đã về mà kho không còn, chưa có phiếu xuất
          </b>
          <span className="go">
            <button type="button" className="dh-lnk" onClick={xemRaKho}>
              Xem {raKho.length} mã
            </button>
            <Link href="/warehouse/xuat" className="dh-lnk">
              Ghi phiếu xuất bù ›
            </Link>
          </span>
        </div>
      )}

      <TabNgang
        label="Nội dung lệnh"
        tabs={(['don-mua', 'vat-tu', 'phieu-nhap'] as const).map((t) => ({
          key: t,
          label: TAB_TEN[t],
          on: tab === t,
          n:
            t === 'don-mua'
              ? rows.filter((r) => r.tinh !== 'huy').length
              : t === 'vat-tu'
                ? ma.length
                : phieu.length,
          onClick: () => doiTab(t),
          mau: 'c-nhap',
        }))}
      />

      {khoa && tab !== 'phieu-nhap' && (tab === 'don-mua' ? chonDon : chonMa) && (
        <div className="kh-note mut">
          <span className="tag">Chưa nhận được</span>
          <span>{khoa}.</span>
        </div>
      )}

      {tab === 'don-mua' ? (
        <DonMuaTab
          lsxId={lenh.id}
          rows={rows}
          ngan={ngan}
          setNgan={(n) => {
            setNgan(n)
            setChonDon(null)
          }}
          ncc={nccDon}
          setNcc={setNccDon}
          q={qDon}
          setQ={setQDon}
          chon={chonDon}
          setChon={setChonDon}
          moDon={(r) => router.push(donHref(r.po_id, lenh.id))}
          today={today}
          giu={giu}
        />
      ) : tab === 'vat-tu' ? (
        <VatTuTab
          ma={ma}
          loc={loc}
          setLoc={setLoc}
          q={qMa}
          setQ={setQMa}
          nhom={nhomMa}
          setNhom={setNhomMa}
          ncc={nccMa}
          setNcc={setNccMa}
          nccTheoDon={nccTheoDon}
          chon={chonMa}
          setChon={setChonMa}
          today={today}
        />
      ) : (
        <PhieuNhapTab
          lsxId={lenh.id}
          phieu={phieu}
          rows={rows}
          xemDonCho={() => {
            setNgan('cho')
            doiTab('don-mua')
          }}
        />
      )}

      <ThanhTT
        left={
          tab === 'vat-tu' && maChon ? (
            <>
              Đang chọn <b className="kh-num">{maChon.ma}</b> ·{' '}
              {DH_TINH_NHAN[maChon.tinh].toLowerCase()}
              {maChon.dons.length > 0 && ` · ${maChon.dons.length} đơn mua`}
            </>
          ) : tab === 'don-mua' ? (
            <>Bấm dòng chọn đơn · bấm mã đơn hoặc Enter mở trang đơn</>
          ) : tab === 'vat-tu' ? (
            <>Bấm dòng chọn mã → “Nhận hàng” khi mã chỉ có một đơn đang chờ</>
          ) : (
            <>Bấm mã phiếu để mở phiếu · bấm mã đơn để mở trang đơn</>
          )
        }
        right={
          <span>
            {lenh.phieu_cuoi
              ? `nhập cuối ${isoToVn(lenh.phieu_cuoi.date)}`
              : 'chưa có phiếu nhập'}
          </span>
        }
      />
    </KhoKhung>
  )
}
