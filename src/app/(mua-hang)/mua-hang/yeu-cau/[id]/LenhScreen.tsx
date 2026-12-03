'use client'

import './lenh.css'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'
import { KIND_THEO_DINH_MUC } from '@/lib/npl-con-phai-dat'
import type { TrangThaiLenhDoi } from '@/modules/dept/supply/lenh-doi.service'
import type { LsxBangKe } from '@/modules/dept/supply/lsx-bang-ke.service'
import type { LsxSupplyDetail } from '@/modules/dept/supply/lsx-supply.service'
import { LuoiCanDoi } from './luoi-can-doi'
import { LuoiDon } from './luoi-don'
import { TabThayDoi } from './tab-thay-doi'
import { ThanhLoc } from './thanh-loc'
import { LuoiVatTu } from './luoi-vat-tu'
import { ngay, type LenhXem } from './lenh.shared'
import { SanPham } from './san-pham'
import { useLenh } from './useLenh'

/**
 * MỘT LỆNH SẢN XUẤT CỦA CUNG ỨNG (/mua-hang/yeu-cau/[id]) — khuôn D · Chứng từ, lối
 * ERP KHÔNG kit (docs/erp-khong-kit.md). Dựng lại 03/12/2026 theo bản vẽ duyệt
 * https://claude.ai/artifact/V3TnMB1etmsKTkA4g1Nn36 (tầng 2), BƯỚC 2: đầu trang +
 * dữ kiện + Việc cần làm + bốn tab (Đơn mua & lịch về, Cân đối vật tư, Theo vật
 * tư, Thay đổi). BƯỚC 3: Cân đối vật tư chỉ ĐỌC; chọn NCC + lên đơn vẫn ở Kế
 * hoạch mua (`/mua-hang/bang-ke/[id]`), Thay đổi chỉ tóm tắt và trỏ sang trang
 * Soát thay đổi (nơi ghi mốc soát) — chưa gộp hai màn đó vào đây.
 */
export function LenhScreen({
  lsx,
  today,
  imageUrls,
  canEdit,
  xem,
  bangKe,
  choSoat,
}: {
  lsx: LsxSupplyDetail
  today: string
  imageUrls: Record<string, string>
  canEdit: boolean
  xem: LenhXem
  /** Chỉ nạp khi `xem = vat-tu` — bảng kê nặng, không bắt tab Đơn mua chờ nó. */
  bangKe: LsxBangKe | null
  /** Chỉ nạp khi `xem = thay-doi`. */
  choSoat: TrangThaiLenhDoi | null
}) {
  const d = useLenh(lsx, today)

  /* CHỐT CHIỀU CAO = 100dvh − đỉnh màn: chỉ lưới cuộn, đầu cột + chân tổng dính. */
  const goc = useRef<HTMLDivElement>(null)
  const [cao, setCao] = useState('calc(100dvh - 60px)')
  useLayoutEffect(() => {
    const el = goc.current
    if (!el) return
    const doi = () =>
      setCao(`calc(100dvh - ${Math.round(el.getBoundingClientRect().top)}px)`)
    doi()
    window.addEventListener('resize', doi)
    return () => window.removeEventListener('resize', doi)
  }, [])

  const base = `/mua-hang/yeu-cau/${lsx.id}`
  const nVatTu = bangKe?.rows.filter((r) => r.pos.length > 0).length
  const nCanDat =
    xem === 'can-doi' && bangKe
      ? bangKe.rows.filter(
          (r) =>
            r.suggest > 0 &&
            r.qty_needed > 0 &&
            (KIND_THEO_DINH_MUC as readonly string[]).includes(r.kind ?? ''),
        ).length
      : undefined
  const conTxt =
    d.con == null
      ? ''
      : d.con < 0
        ? ` · quá ${-d.con} ngày`
        : d.con <= 7
          ? ` · còn ${d.con} ngày`
          : ''

  return (
    <div className="ln ln" ref={goc} style={{ height: cao }}>
      <div className="ln-ph">
        <span className="crumb">
          <Link href="/mua-hang/yeu-cau">Lệnh sản xuất</Link> ›
        </span>
        <h1>{lsx.code}</h1>
        <span className="ctx">{lsx.customer_name}</span>
        <span className="act">
          <Link className="nut" href={`${base}/ho-so`}>
            Hồ sơ lệnh
          </Link>
          <Link className="nut" href={`/mua-hang/bang-ke/${lsx.id}`}>
            Kế hoạch mua
          </Link>
          {canEdit && (
            <Link className="nut pri" href={`/mua-hang/don/moi?lsx=${lsx.id}`}>
              + Đặt thêm
            </Link>
          )}
          <details className="mn">
            <summary className="nut">Thêm ▾</summary>
            <div className="mn-l">
              <a href={`/print/lsx/${lsx.id}`} target="_blank" rel="noreferrer">
                In LSX
              </a>
              <a href={`/api/dept/production/lsx/${lsx.id}/export`}>Xuất LSX (.xlsx)</a>
              <a href={`/api/dept/supply/lsx-report?lsx=${lsx.id}&loai=lsx`}>
                Báo cáo lệnh (.xlsx)
              </a>
              {canEdit && (
                <Link href={`/mua-hang/don?lsx=${lsx.id}`}>Lọc đơn của lệnh</Link>
              )}
            </div>
          </details>
        </span>
      </div>

      <dl className="ln-facts">
        <div>
          <dt>Mốc vật tư</dt>
          <dd className={d.moc ? (d.con != null && d.con < 0 ? 'st-x' : '') : 'st-w'}>
            {d.moc ? (
              <>
                <span className="mono">{ngay(d.moc)}</span>
                {!lsx.materials_due_at && <span className="mut"> theo ngày xuất</span>}
                {conTxt}
              </>
            ) : (
              'chưa có'
            )}
          </dd>
        </div>
        <div>
          <dt>Giao khách</dt>
          <dd className={lsx.ship_date ? '' : 'st-w'}>
            {lsx.ship_date ? (
              <span className="mono">{ngay(lsx.ship_date)}</span>
            ) : (
              'chưa có'
            )}
          </dd>
        </div>
        <div>
          <dt>Đơn hàng</dt>
          <dd className="mono">
            {lsx.order_codes.length > 0 ? lsx.order_codes.join(', ') : 'không gắn'}
          </dd>
        </div>
        <div>
          <dt>Đơn mua</dt>
          <dd>
            <span className="mono">{lsx.pos.length}</span> · về hết{' '}
            <span
              className={`mono ${d.veHet === lsx.pos.length && d.veHet > 0 ? 'st-d' : ''}`}
            >
              {d.veHet}
            </span>{' '}
            · đang về <span className="mono">{d.dangVe}</span>
          </dd>
        </div>
        <div>
          <dt>Sản phẩm</dt>
          <dd>
            {lsx.products.length === 0 ? (
              <span className="st-w">
                {lsx.order_codes.length > 0
                  ? 'Bán hàng chưa soạn dòng lệnh'
                  : 'chưa có dòng lệnh, chưa gắn đơn hàng khách'}
              </span>
            ) : (
              <>
                <span className="mono">{lsx.products.length}</span> mã ·{' '}
                <span className="mono">{d.tongSp}</span>
                {d.thieuAnh > 0 && (
                  <span className="st-w"> · {d.thieuAnh} chưa có ảnh</span>
                )}{' '}
                <button
                  type="button"
                  className="lnk"
                  aria-expanded={d.moSp}
                  onClick={() => d.setMoSp(!d.moSp)}
                >
                  {d.moSp ? 'Thu gọn' : 'Xem từng SP'}
                </button>
              </>
            )}
          </dd>
        </div>
        {lsx.container_summary && (
          <div>
            <dt>Container</dt>
            <dd>{lsx.container_summary}</dd>
          </div>
        )}
      </dl>

      <SanPham d={d} imageUrls={imageUrls} />

      <nav className="ln-tabs" aria-label="Các mục của lệnh">
        <Link
          className="ln-tab"
          href={base}
          scroll={false}
          aria-current={xem === 'don' ? 'page' : undefined}
        >
          Đơn mua &amp; lịch về <span className="c">{lsx.pos.length}</span>
        </Link>
        <Link
          className="ln-tab"
          href={`${base}?xem=can-doi`}
          scroll={false}
          aria-current={xem === 'can-doi' ? 'page' : undefined}
          title="Còn cần · khả dụng · đã đặt · còn phải đặt (ngũ kim, bao bì)"
        >
          Cân đối vật tư {nCanDat != null && <span className="c">{nCanDat}</span>}
        </Link>
        <Link
          className="ln-tab"
          href={`${base}?xem=vat-tu`}
          scroll={false}
          aria-current={xem === 'vat-tu' ? 'page' : undefined}
          title="Gộp dòng các đơn của lệnh theo mã vật tư"
        >
          Theo vật tư {nVatTu != null && <span className="c">{nVatTu}</span>}
        </Link>
        <Link
          className="ln-tab"
          href={`${base}?xem=thay-doi`}
          scroll={false}
          aria-current={xem === 'thay-doi' ? 'page' : undefined}
          title="Lệnh đổi gì từ lần soát cuối"
        >
          Thay đổi
        </Link>
      </nav>

      {xem === 'vat-tu' && bangKe ? (
        <LuoiVatTu bk={bangKe} canEdit={canEdit} tongDon={lsx.pos.length} />
      ) : xem === 'can-doi' && bangKe ? (
        <LuoiCanDoi bk={bangKe} canEdit={canEdit} soSp={lsx.products.length} />
      ) : xem === 'thay-doi' ? (
        <TabThayDoi tt={choSoat} lsxId={lsx.id} />
      ) : xem !== 'don' ? (
        <div className="ln-gw">
          <p style={{ padding: '10px 14px', margin: 0 }} className="st-w">
            Không nạp được bảng kê của lệnh lúc này. Tải lại trang, hoặc mở Kế hoạch mua.
          </p>
        </div>
      ) : (
        <>
          <ThanhLoc d={d} />
          <LuoiDon d={d} canEdit={canEdit} />
        </>
      )}

      <div className="ln-sb">
        <span>
          {lsx.order_codes.length > 0
            ? `Đơn hàng: ${lsx.order_codes.join(', ')}`
            : 'Không gắn đơn hàng'}
        </span>
        <span>
          {d.moc
            ? `Mốc vật tư ${ngay(d.moc)}${lsx.materials_due_at ? '' : ' (theo ngày xuất)'}`
            : 'Chưa đặt mốc vật tư'}
        </span>
        <span>
          <b>{lsx.pos.length}</b> đơn
        </span>
        <span>“Sẽ trễ” = đơn đã chốt, hẹn về sau mốc vật tư</span>
      </div>
    </div>
  )
}
