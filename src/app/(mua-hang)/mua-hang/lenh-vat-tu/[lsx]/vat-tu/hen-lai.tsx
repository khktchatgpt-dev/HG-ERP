'use client'

import { useState, useTransition } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, apiErrorText } from '@/lib/api'
import { tenNccGon } from '@/lib/che-do-vat-tu'
import { isoToVn, maskVnDate } from '@/lib/date-vn'
import {
  duocHenLai,
  ghiChuHenLai,
  ngayHenMoi,
  type DuocHenLai,
  type ToiHenLai,
} from '@/lib/hen-lai-don'
import { useRouterBao } from '@/lib/tai-trang'
import { GHI_TOI_DA, GHI_TOI_THIEU, type ThemGhiLenhBody } from '@/lib/vat-tu-ghi-lenh'
import { khoaGhiVtl, type VtlDonCuaVt, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'

/**
 * GHI HẸN LẠI trên hàng đơn (bản rà 8 bước 5, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — dùng ở chế độ Hàng về của màn Vật
 * tư và ở bảng Đơn mua của trang Một vật tư.
 *
 * KHÔNG mở đường ghi mới: ngày hẹn ghi bằng đúng route dời hẹn của trang đơn mua (luật
 * quyền, vết "cũ → mới" trên đơn, dời các đợt chưa giao đều do route đó lo); lý do — nếu
 * có — ghi thêm một dòng vào Ghi chú của vật tư trong lệnh (bảng 0332) để cột "Ghi chú
 * mới nhất" của Hàng về thấy ngay. Hai lượt ghi nối nhau: đơn dời xong mà ghi chú hỏng
 * thì nói đúng như vậy, không báo cả lượt là hỏng (bấm lại sẽ dời hẹn lần hai).
 */

/** Hàng đang ghi hẹn lại: một vật tư trên một đơn. */
export type DichHen = { v: VtlVatTu; don: VtlDonCuaVt }

type Loi = { o: 'ngay' | 'ly' | 'chung'; chu: string }

export function useHenLai({
  lsxId,
  homNay,
  toi,
}: {
  lsxId: string
  homNay: string
  toi: ToiHenLai
}) {
  const router = useRouterBao()
  const toast = useToast()
  const [dangTai, taiLai] = useTransition()
  const [mo, setMo] = useState<DichHen | null>(null)
  const [ngay, setNgayS] = useState('')
  const [lyDo, setLyDoS] = useState('')
  const [ban, setBan] = useState(false)
  const [loi, setLoi] = useState<Loi | null>(null)
  /** Câu báo còn lại trên màn sau lượt ghi (đơn đã dời mà lý do chưa vào được ghi chú). */
  const [sau, setSau] = useState<string | null>(null)

  const dong = () => {
    setMo(null)
    setNgayS('')
    setLyDoS('')
    setLoi(null)
  }

  async function luu() {
    if (!mo || ban) return
    const kq = ngayHenMoi(ngay, homNay, mo.don.hen)
    if ('loi' in kq) {
      setLoi({ o: 'ngay', chu: kq.loi })
      return
    }
    const ld = lyDo.trim()
    if (ld && ld.length < GHI_TOI_THIEU) {
      setLoi({ o: 'ly', chu: `Lý do gõ ít nhất ${GHI_TOI_THIEU} ký tự, hoặc để trống.` })
      return
    }
    setBan(true)
    setLoi(null)
    try {
      await api(`/api/dept/supply/pos/${mo.don.po_id}/reschedule`, {
        method: 'POST',
        body: { expected_at: kq.iso, reason: ld },
      })
    } catch (e) {
      setLoi({ o: 'chung', chu: apiErrorText(e, 'Không ghi được hẹn mới, thử lại.') })
      setBan(false)
      return
    }
    // Đơn đã dời. Lý do vào Ghi chú của lệnh — hỏng bước này thì nói thật, không coi cả
    // lượt là hỏng.
    let ghiHong: string | null = null
    if (ld) {
      try {
        const body: ThemGhiLenhBody = {
          khoa: khoaGhiVtl(mo.v),
          loai: 'note',
          noiDung: ghiChuHenLai(mo.don.po_code, mo.don.hen, kq.iso, ld),
          tenVt: mo.v.ten,
        }
        await api(`/api/dept/supply/vat-tu-lenh/${lsxId}/ghi-chu`, {
          method: 'POST',
          body,
        })
      } catch (e) {
        ghiHong = apiErrorText(e, 'không ghi được')
      }
    }
    const cau = `Đã ghi hẹn mới ${isoToVn(kq.iso)} cho đơn ${mo.don.po_code}`
    setBan(false)
    dong()
    if (ghiHong)
      setSau(`${cau}. Lý do CHƯA vào được Ghi chú của lệnh (${ghiHong}) — ghi tay ở trang vật tư.`) // prettier-ignore
    else {
      setSau(null)
      toast.success(cau)
    }
    taiLai(() => router.refresh())
  }

  return {
    mo,
    /** Mở dải cho một hàng; bấm lại đúng hàng đang mở là đóng. */
    moHen: (d: DichHen) => {
      if (mo && mo.v.key === d.v.key && mo.don.po_id === d.don.po_id) {
        dong()
        return
      }
      setMo(d)
      setNgayS('')
      setLyDoS('')
      setLoi(null)
      setSau(null)
    },
    dong,
    ngay,
    setNgay: (s: string) => {
      setNgayS(maskVnDate(s))
      setLoi((l) => (l?.o === 'ngay' || l?.o === 'chung' ? null : l))
    },
    lyDo,
    setLyDo: (s: string) => {
      setLyDoS(s)
      setLoi((l) => (l?.o === 'ly' ? null : l))
    },
    loi,
    sau,
    dongSau: () => setSau(null),
    ban: ban || dangTai,
    luu,
    /** Đơn này người đang xem có ghi hẹn lại được không — kèm lý do khi không. */
    duoc: (d: VtlDonCuaVt): DuocHenLai => duocHenLai(d, toi),
    laDangMo: (vKey: string, poId: string) =>
      !!mo && mo.v.key === vKey && mo.don.po_id === poId,
  } as const
}

export type HenLaiCtx = ReturnType<typeof useHenLai>

const GHI_DUOI =
  'Dời hẹn của cả đơn, bằng đường dời hẹn của trang đơn. Lý do ghi vào Ghi chú của vật tư này trong lệnh.'

/** Nút "Ghi hẹn lại" của một hàng đơn; đơn không ghi được thì nút khoá, bấm ra lý do. */
export function NutHenLai({
  h,
  v,
  don,
  ngan,
}: {
  h: HenLaiCtx
  v: VtlVatTu
  don: VtlDonCuaVt
  /** Chữ ngắn "Hẹn lại" cho cột hẹp của lưới Hàng về. */
  ngan?: boolean
}) {
  const g = h.duoc(don)
  const chu = ngan ? 'Hẹn lại' : 'Ghi hẹn lại'
  if (!g.ok)
    return (
      <span className="hl-khoa" title={g.lyDo}>
        {chu}
      </span>
    )
  return (
    <button
      type="button"
      className="lk"
      data-hl={`${v.key}|${don.po_id}`}
      aria-expanded={h.laDangMo(v.key, don.po_id)}
      aria-label={`Ghi hẹn lại cho đơn ${don.po_code}`}
      title="Ghi ngày hẹn mới nhà cung cấp vừa báo, kèm lý do"
      onClick={() => h.moHen({ v, don })}
    >
      {chu}
    </button>
  )
}

/** Dải nhập "Hẹn mới + lý do" — hiện khi một hàng đang ghi hẹn lại; và câu báo sau lượt ghi. */
export function DaiHenLai({ h }: { h: HenLaiCtx }) {
  if (!h.mo)
    return h.sau ? (
      <div className="v-chon vuong" role="alert">
        <span>{h.sau}</span>
        <span className="day" />
        <button type="button" className="lk" onClick={h.dongSau}>
          Đã hiểu
        </button>
      </div>
    ) : null
  const { v, don } = h.mo
  const loi = h.loi
  const ncc = don.ncc ? tenNccGon(don.ncc) : ''
  return (
    <form
      className="v-chon kdat mo hlai"
      onSubmit={(e) => {
        e.preventDefault()
        void h.luu()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') h.dong()
      }}
    >
      <span className="nh">
        {'Hẹn lại '}
        <span className="m">{don.po_code}</span>
      </span>
      <span className="ld l" title={[v.ten, don.ncc].filter(Boolean).join(' · ')}>
        {[ncc, don.hen ? `hẹn cũ ${isoToVn(don.hen)}` : 'chưa ghi hẹn']
          .filter(Boolean)
          .join(' · ')}
      </span>
      <label className="nhan" htmlFor="vtl-hen-moi">
        Hẹn mới
      </label>
      <input
        id="vtl-hen-moi"
        className="o ngay m"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        value={h.ngay}
        maxLength={10}
        aria-invalid={loi?.o === 'ngay' ? true : undefined}
        aria-describedby={loi ? 'vtl-loi-hl' : undefined}
        onChange={(e) => h.setNgay(e.target.value)}
        ref={(el) => {
          // Mở dải là gõ ngày được ngay; chỉ lấy tiêu điểm một lần lúc gắn vào trang.
          if (el && !el.dataset.daNham) {
            el.dataset.daNham = '1'
            el.focus()
          }
        }}
      />
      <label className="nhan" htmlFor="vtl-hen-ly-do">
        Lý do
      </label>
      <input
        id="vtl-hen-ly-do"
        className="o"
        autoComplete="off"
        placeholder="Nhà cung cấp nói gì (không bắt buộc)"
        value={h.lyDo}
        maxLength={GHI_TOI_DA - 80}
        aria-invalid={loi?.o === 'ly' ? true : undefined}
        aria-describedby={loi ? 'vtl-loi-hl' : undefined}
        onChange={(e) => h.setLyDo(e.target.value)}
      />
      <button type="submit" className="b chinh" disabled={h.ban}>
        Lưu
      </button>
      <button type="button" className="lk" onClick={h.dong}>
        Huỷ
      </button>
      {loi ? (
        <span id="vtl-loi-hl" className="loi xuong" role="alert">
          {loi.chu}
        </span>
      ) : (
        <span className="l xuong pc">{GHI_DUOI}</span>
      )}
    </form>
  )
}
