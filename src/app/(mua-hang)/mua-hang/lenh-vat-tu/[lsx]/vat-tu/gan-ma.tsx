'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { cauDaGan, lechDvtGanMa, phamViGanMa } from '@/lib/gan-ma-luoi'
import { soVtl } from '@/lib/vat-tu-theo-lenh'
import { duongBangKe, duongVatTu, type LocUrl } from '../../vtl.shared'
import { OTraMa } from '../bang-ke/o-tra-ma'
import type { GanMaCtx } from './useGanMa'

/**
 * DẢI GẮN MÃ (bản rà 8 bước 2, duyệt 25/12/2026) — nằm dưới thanh lọc của màn Vật tư và
 * dưới đầu trang Một vật tư. Mở bằng nút "Gắn mã" ở ô Mã của hàng chưa có mã.
 *
 * Nhịp 1: ô tra mã của Bảng kê mua (`OTraMa` — cùng bảng xổ, cùng cách xếp: mã máy gợi ý,
 * rồi mã đã đặt cho lệnh). Nhịp 2: dải nói rõ mã nào, gắn cho mấy dòng, có lệch đơn vị
 * không — bấm "Gắn" mới ghi. Gắn xong dải báo ở lại: vật tư nay ở tình trạng nào, và
 * "Gỡ lại" nếu bấm nhầm.
 *
 * MÃ KHÁC CHỮ ĐƠN VỊ với dòng (mã tính Con, bảng kê ghi cái) mà dòng chưa có quy đổi: máy
 * so một đổi một, như trang Bảng kê mua khi ô quy đổi để nguyên 1. Dải nói rõ điều đó TRÊN
 * NÚT ("Gắn, so 1 Con = 1 cái") và ở dòng ghi chú có lối sang khai quy đổi đúng dòng. Đây
 * KHÔNG phải cảnh báo: đo 25/12/2026 trên sáu sản phẩm ROSCO 02, 106 / 166 cặp dòng–mã đã
 * gắn khác chữ đơn vị mà không khai quy đổi (cái/con 32, cái/thanh 18, cái/thùng 16…) — bảng
 * kê từ BOM gần như luôn ghi "cái". Nên nút vẫn là nút chính, vẫn nhận con trỏ, và dòng
 * ghi chú màu trung tính; tô vàng 2/3 số lượt gắn là dạy người dùng bỏ qua màu vàng.
 *
 * Gắn cho MỌI dòng bảng kê của vật tư. Gắn riêng một dòng, khai quy đổi, đổi mã đã gắn
 * là việc của trang Bảng kê mua — dải chỉ dẫn lối sang.
 */

const KHONG_CO: ReadonlySet<string> = new Set()
const LECH_DAU = 'Mã khác đơn vị với bảng kê — máy so '
const LECH_SAU = '. Khác thì '
const LECH_LOI = 'khai quy đổi ở Bảng kê mua ›'

type Props = {
  g: GanMaCtx
  lenhId: string
  /** Đã đặt cho lệnh theo id mã — ô tra xếp các mã này lên trước. */
  datTheoMa: Record<string, number>
  /** Bộ lọc đang xem ở màn Vật tư — có thì dải báo kèm lối "Xem ›" sang trang vật tư. */
  locUrl?: LocUrl
}

export function DaiGanMa(p: Props) {
  if (p.g.dang) return <DangGan {...p} dang={p.g.dang} />
  if (p.g.xong) return <DaGan {...p} xong={p.g.xong} />
  return null
}

/**
 * Trả con trỏ về nút đã mở dải — người dùng bàn phím không bị rơi về đầu trang. Hẹn bằng
 * `setTimeout` chứ không `requestAnimationFrame`: thẻ đang ở nền thì khung hình không chạy.
 */
const veNut = (key: string) =>
  setTimeout(() => document.querySelector<HTMLElement>(`[data-gm="${key}"]`)?.focus(), 0)

function BaoLoi({ g }: { g: GanMaCtx }) {
  if (!g.loi) return null
  return (
    <span className="loi xuong" role="alert">
      {g.loi.chu}
      {g.loi.taiLai && (
        <>
          {' '}
          <button type="button" className="lk" disabled={g.ban} onClick={g.taiBanMoi}>
            Tải bản mới
          </button>
        </>
      )}
    </span>
  )
}

function DangGan({
  g,
  lenhId,
  datTheoMa,
  dang,
}: Props & { dang: NonNullable<GanMaCtx['dang']> }) {
  const khung = useRef<HTMLDivElement>(null)
  const { v, dich: k, chon } = dang
  const chonId = chon?.id ?? null

  // Mở dải: con trỏ vào ô tra. Vừa chọn mã: con trỏ sang nút Gắn — Enter là ghi.
  useEffect(() => {
    khung.current?.querySelector<HTMLElement>(chonId ? '[data-vao]' : 'input')?.focus()
  }, [v.key, chonId])

  const dongDai = () => {
    g.dongLai()
    veNut(v.key)
  }
  const tatCa = [k.chinh, ...k.khac]
  const lech = chon ? lechDvtGanMa(chon, tatCa) : []
  const goiY = new Set(k.goiY.map((m) => m.id))

  return (
    <div
      className="v-chon gma"
      role="group"
      aria-label={`Gắn mã kho cho ${v.ten}`}
      ref={khung}
      onKeyDown={(e) => {
        if (e.key === 'Escape') dongDai()
      }}
    >
      <span className="nh">Gắn mã</span>
      <span className="ld" title={v.ten}>
        {v.ten}
      </span>
      <span
        className="l pv"
        title="Mã gắn cho mọi dòng bảng kê của vật tư này — gắn riêng từng dòng thì làm ở Bảng kê mua"
      >
        {phamViGanMa(k)}
      </span>
      {chon ? (
        <>
          <span className="mc" title={`${chon.code} · ${chon.ten}`}>
            <span className="m">{chon.code}</span>
            {` ${chon.ten}`}
          </span>
          <span className="l pv">
            {[chon.dvt, `tồn ${soVtl(chon.ton)}`].filter(Boolean).join(' · ')}
          </span>
          <button
            type="button"
            className="b chinh"
            data-vao=""
            disabled={g.ban}
            onClick={() => void g.gan()}
          >
            {lech.length > 0
              ? `Gắn, so ${lech.join(', ')}`
              : `Gắn cho ${tatCa.length} dòng`}
          </button>
          <button type="button" className="lk" disabled={g.ban} onClick={g.boChon}>
            Chọn mã khác
          </button>
        </>
      ) : (
        <>
          {k.goiY.map((m) => (
            <button
              key={m.id}
              type="button"
              className="lk gy"
              title={`Máy gợi ý, chưa ai chọn: ${m.ten}`}
              onClick={() =>
                g.chonMa({
                  id: m.id,
                  code: m.code,
                  ten: m.ten,
                  dvt: m.dvt ?? '',
                  ton: m.ton,
                })
              }
            >
              {`≈ ${m.code}`}
            </button>
          ))}
          <OTraMa
            goiY={goiY}
            dat={datTheoMa}
            daGan={KHONG_CO}
            onChon={g.chonMa}
            can="trai"
          />
        </>
      )}
      <span className="day" />
      <button type="button" className="lk" disabled={g.ban} onClick={dongDai}>
        Huỷ
      </button>
      {lech.length > 0 && (
        <span className="lech xuong">
          {LECH_DAU}
          <b>{lech.join(', ')}</b>
          {LECH_SAU}
          <Link
            className="lk"
            href={duongBangKe(lenhId, { sp: k.chinh.sp_id, dong: k.chinh.id })}
          >
            {LECH_LOI}
          </Link>
        </span>
      )}
      <BaoLoi g={g} />
    </div>
  )
}

function DaGan({
  g,
  lenhId,
  locUrl,
  xong,
}: Props & { xong: NonNullable<GanMaCtx['xong']> }) {
  const { luot, nay } = xong
  const cau = cauDaGan(luot, nay)
  return (
    <div className="v-chon gma xong" role="status">
      <span className="ld" title={cau}>
        {cau}
      </span>
      {nay && locUrl && (
        <Link className="lk" href={duongVatTu(lenhId, nay.key, locUrl)}>
          Xem ›
        </Link>
      )}
      <span className="day" />
      {nay && (
        <button
          type="button"
          className="lk"
          disabled={g.ban}
          onClick={() => void g.goLai()}
          title={`Gỡ mã ${luot.ma.code} khỏi ${luot.dongIds.length} dòng vừa gắn`}
        >
          Gỡ lại
        </button>
      )}
      <button type="button" className="lk" onClick={g.dongXong}>
        Đóng
      </button>
      <BaoLoi g={g} />
    </div>
  )
}
