'use client'

import '../../vtl.css'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { tenTabVtl, type VtlDong } from '@/lib/vat-tu-theo-lenh'
import { useCao } from '../../o-luoi'
import { duongTo, GOC, lop, TO_HOI } from '../../vtl.shared'
import { BangCanHoi } from './bang-can-hoi'
import { LuoiBangKe } from './luoi-bang-ke'
import { NganHoSo } from './ngan-ho-so'
import { NganSua } from './ngan-sua'
import { NganThem } from './ngan-them'
import { NganXem } from './ngan-xem'
import { useBangKe, type BangKeCtx, type BangKeProps } from './useBangKe'

/**
 * VẬT TƯ THEO LỆNH · trang BẢNG KÊ MUA (/mua-hang/lenh-vat-tu/[lsx]/bang-ke) — lối ERP
 * không kit. Bản vẽ 5 duyệt 23/12/2026: https://claude.ai/artifact/8R1LGi1RVU45A5LKHMQNrQ
 *
 * Câu màn trả lời: bảng kê mua của sản phẩm này đã đúng chưa — dòng nào chưa rà, chưa
 * có mã kho, trống định mức, còn phải hỏi ai. Đây là nơi Cung ứng SỬA (định mức, đơn
 * vị, quy đổi, mã kho, không so, đã rà); phòng khác vào chỉ xem. Dữ liệu là của SẢN
 * PHẨM, dùng cho mọi lệnh có mã đó — nên trang không bày số đặt, số về: đó là trang
 * Vật tư của từng lệnh (`../vat-tu/VatTuScreen.tsx`), tách ra vì chủ dự án thấy gộp một trang
 * "các phần đảm nhận công việc khác nhau mà không phân biệt".
 *
 * Mỗi sản phẩm một tờ; "Cần hỏi" (chỗ máy chưa tự quyết được, của cả lệnh) là nút ở góc
 * phải đầu trang — sáu tờ đã chiếm trọn dải tờ ở 1280. Ngăn dưới lưới có bốn dáng: xem
 * dòng đang chọn, sửa dòng đó (kèm xoá dòng), thêm vật tư (bước 3 của bản vẽ 4), hoặc
 * cập nhật một loại vào định mức hồ sơ sản phẩm (`ngan-ho-so.tsx`, 24/12/2026).
 */
export function BangKeScreen(props: BangKeProps) {
  const d = useBangKe(props)
  const tenTab = tenTabVtl(d.sp.map((s) => s.ten))
  const { goc, cao } = useCao()
  const dai = useRef<HTMLDivElement>(null)

  // Lệnh nhiều sản phẩm: tab đang mở phải nằm trong tầm nhìn của dải tab cuộn ngang.
  useEffect(() => {
    dai.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [d.to])

  const sp = d.spDang
  const daRa = d.sp.reduce((s, x) => s + x.daRa, 0)
  // Lệnh chưa có dòng bảng kê nào: "0 dòng · đã rà 0" không nói được gì.
  const boiCanh = [
    d.tienTo,
    `${d.sp.length} sản phẩm`,
    ...(d.dong.length > 0
      ? [`${d.dong.length} dòng`, `đã rà ${daRa}`]
      : ['chưa có dòng nào']),
  ]
    .filter(Boolean)
    .join(' · ')
  const theoDoi = sp ? duongTo(d.lenh.id, { sp: sp.id }) : `${GOC}/${d.lenh.id}`

  return (
    <div className="vtl vtl" ref={goc} style={{ height: cao }}>
      <div className="v-ph">
        <div>
          <div className="crumb">
            {'Cung ứng › '}
            <LoiRa d={d} href={GOC}>
              Vật tư theo lệnh
            </LoiRa>
            {' › '}
            <LoiRa d={d} href={theoDoi}>
              <span className="m">{d.lenh.code}</span>
            </LoiRa>
          </div>
          <div className="dong">
            <h1>Bảng kê mua</h1>
            <span className="ctx">{boiCanh}</span>
          </div>
        </div>
        <div className="v-ap">
          <button
            type="button"
            className="b"
            aria-pressed={d.to === TO_HOI}
            title="Chỗ máy không tự quyết được khi dựng bảng kê, của mọi sản phẩm"
            onClick={() => d.setTo(d.to === TO_HOI ? d.spCuoi : TO_HOI)}
          >
            Cần hỏi
            <span className="m">{d.canRa.length}</span>
          </button>
          <LoiRa d={d} href={theoDoi} nut title="Số cần, đã đặt, đã về của lệnh này">
            ‹ Theo dõi
          </LoiRa>
        </div>
      </div>

      <div className="v-tabs" role="tablist" aria-label="Tờ sản phẩm">
        <div
          className="cuon"
          role="presentation"
          ref={dai}
          onWheel={(e) => {
            if (e.deltaY) e.currentTarget.scrollLeft += e.deltaY
          }}
        >
          {d.sp.map((s, i) => {
            const chuaRa = s.soDong - s.daRa
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                className="v-tab"
                aria-selected={d.to === s.id}
                title={`${s.ten} · ${s.code}`}
                onClick={() => d.setTo(s.id)}
              >
                <span className="tn">{tenTab[i]}</span>
                <span className={lop('th', s.soDong === 0 && 'z')}>
                  {s.soDong === 0
                    ? 'chưa có'
                    : chuaRa > 0
                      ? `chưa rà ${chuaRa}`
                      : 'đã rà'}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {d.laSp ? <LuoiBangKe d={d} /> : <BangCanHoi d={d} />}

      {d.veHoSo && sp ? (
        <NganHoSo key={`${sp.id}:${d.veHoSo}`} d={d} loai={d.veHoSo} />
      ) : d.themDang ? (
        <NganThem d={d} />
      ) : (
        d.dongChon &&
        d.vtChon &&
        (d.dangSua ? (
          <NganSua d={d} dong={d.dongChon} v={d.vtChon} />
        ) : (
          <NganXem d={d} dong={d.dongChon} v={d.vtChon} />
        ))
      )}

      <div className="v-st" aria-live="polite">
        <span>
          {d.ban ? (
            'Đang lưu…'
          ) : sp ? (
            <>
              {'Sửa ở đây áp cho '}
              <span className="m">{sp.code}</span>
              {' ở mọi lệnh'}
            </>
          ) : (
            'Bấm tên vật tư để mở dòng cần rà'
          )}
        </span>
        <span className="l">{sp ? chuNguonSp(d.dongSp) : ''}</span>
      </div>
    </div>
  )
}

/**
 * Lối rời trang (về Theo dõi, về danh sách lệnh). Đang sửa / thêm dở một dòng thì KHÔNG phải
 * liên kết mà là nút giữ lại và nói vì sao — bấm liên kết là mất bản nháp không một lời,
 * và lớp chờ chuyển trang nghe cú bấm `<a>` ở pha bắt nên không chặn bằng
 * `preventDefault` được.
 */
function LoiRa({
  d,
  href,
  nut,
  title,
  children,
}: {
  d: BangKeCtx
  href: string
  /** Dáng nút (góc phải đầu trang); không có thì là chữ liên kết trong dòng. */
  nut?: boolean
  title?: string
  children: React.ReactNode
}) {
  if (d.nhapDo)
    return (
      <button
        type="button"
        className={nut ? 'b' : 'lk'}
        title={title}
        onClick={d.giuNhap}
      >
        {children}
      </button>
    )
  return (
    <Link className={nut ? 'b' : undefined} href={href} title={title}>
      {children}
    </Link>
  )
}

/** Nguồn của bảng kê một sản phẩm: nguồn nhiều dòng nhất, kèm số nguồn còn lại. */
function chuNguonSp(ds: VtlDong[]): string {
  const dem = new Map<string, number>()
  for (const d of ds) if (d.nguon) dem.set(d.nguon, (dem.get(d.nguon) ?? 0) + 1)
  const xep = [...dem.entries()].sort((a, b) => b[1] - a[1])
  if (xep.length === 0) return ''
  return `Nguồn: ${xep[0][0]}${xep.length > 1 ? ` + ${xep.length - 1} nguồn khác` : ''}`
}
