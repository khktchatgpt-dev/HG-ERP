'use client'

import { useState, useTransition } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import {
  GHI_TOI_DA,
  LY_DO_KHONG_DAT,
  loiNoiDungGhi,
  type ThemGhiLenhBody,
} from '@/lib/vat-tu-ghi-lenh'
import { conViec, khoaGhiVtl, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'

/**
 * "KHÔNG PHẢI ĐẶT" CHO NHIỀU HÀNG (bản rà 8 bước 6, duyệt 25/12/2026:
 * https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj): tick nhiều vật tư ở màn Vật tư, gõ
 * MỘT lý do, đánh dấu cả loạt.
 *
 * KHÔNG mở đường ghi mới: mỗi vật tư là một lượt gọi đúng route của nút "Không phải đặt"
 * trên trang Một vật tư (bảng 0332) — cùng quyền, cùng luật "một vật tư một dấu". Ghi lần
 * lượt, không song song: lượt nào hỏng thì dừng ở vật tư đó nói rõ; cái đã đánh dấu là đã
 * đánh dấu, không gửi lại cả loạt.
 *
 * Chỉ vật tư còn việc (còn phải đặt, hoặc chưa gắn mã) mới đánh dấu được — đúng điều kiện
 * của nút trên trang Một vật tư; hàng khác trong các dòng đã chọn được đếm riêng, nói
 * trước khi bấm.
 */

export type KetQuaKd = {
  /** Số vật tư đã đánh dấu được trong lượt vừa rồi. */
  xong: number
  /** Vật tư chưa đánh dấu được, kèm lý do máy chủ trả. */
  hong: { ten: string; lyDo: string }[]
}

export function useKhongDatNhieu({
  lsxId,
  chon,
  boTick,
}: {
  lsxId: string
  /** Vật tư đang được chọn trên lưới (mỗi vật tư một lần). */
  chon: VtlVatTu[]
  boTick: () => void
}) {
  const router = useRouterBao()
  const toast = useToast()
  const [dangTai, taiLai] = useTransition()
  const [mo, setMo] = useState(false)
  const [lyDo, setLyDoS] = useState('')
  const [ban, setBan] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [kq, setKq] = useState<KetQuaKd | null>(null)

  const duoc = chon.filter((v) => conViec(v.tt))

  const dong = () => {
    setMo(false)
    setLyDoS('')
    setLoi(null)
  }

  async function danhDau() {
    if (ban) return
    const chan = loiNoiDungGhi(lyDo, 'lý do')
    if (chan) {
      setLoi(chan)
      return
    }
    if (duoc.length === 0) {
      setLoi('Không có vật tư nào trong các dòng đã chọn còn phải đặt.')
      return
    }
    setBan(true)
    setLoi(null)
    let xong = 0
    const hong: KetQuaKd['hong'] = []
    for (const v of duoc) {
      try {
        const body: ThemGhiLenhBody = {
          khoa: khoaGhiVtl(v),
          loai: 'skip',
          noiDung: lyDo.trim(),
          tenVt: v.ten,
        }
        await api(`/api/dept/supply/vat-tu-lenh/${lsxId}/ghi-chu`, {
          method: 'POST',
          body,
        })
        xong += 1
      } catch (e) {
        hong.push({ ten: v.ten, lyDo: apiErrorText(e, 'không ghi được') })
      }
    }
    setBan(false)
    dong()
    boTick()
    if (hong.length === 0) {
      setKq(null)
      toast.success(`Đã đánh dấu ${xong} vật tư không phải đặt`)
    } else setKq({ xong, hong })
    taiLai(() => router.refresh())
  }

  return {
    mo,
    moRa: () => {
      setKq(null)
      setLoi(null)
      setMo(true)
    },
    dong,
    lyDo,
    setLyDo: (s: string) => {
      setLyDoS(s)
      setLoi(null)
    },
    loi,
    ban: ban || dangTai,
    duoc,
    /** Số dòng đã chọn mà KHÔNG đánh dấu được (đã đủ, chờ về, không so, đã có dấu). */
    boQua: chon.length - duoc.length,
    kq,
    dongKq: () => setKq(null),
    danhDau,
  } as const
}

export type KhongDatNhieuCtx = ReturnType<typeof useKhongDatNhieu>

/** Dải nhập lý do cho cả loạt, và câu báo khi có vật tư chưa đánh dấu được. */
export function DaiKhongDatNhieu({ k }: { k: KhongDatNhieuCtx }) {
  if (!k.mo)
    return k.kq ? (
      <div className="v-chon vuong" role="alert">
        <span
          className="kd"
          title={k.kq.hong.map((x) => `${x.ten}: ${x.lyDo}`).join('\n')}
        >
          {`Đã đánh dấu ${k.kq.xong} vật tư. ${k.kq.hong.length} vật tư CHƯA đánh dấu được — ${k.kq.hong[0].ten}: ${k.kq.hong[0].lyDo}`}
          {k.kq.hong.length > 1 ? ` (+${k.kq.hong.length - 1})` : ''}
        </span>
        <span className="day" />
        <button type="button" className="lk" onClick={k.dongKq}>
          Đã hiểu
        </button>
      </div>
    ) : null
  return (
    <form
      className="v-chon kdat mo"
      onSubmit={(e) => {
        e.preventDefault()
        void k.danhDau()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') k.dong()
      }}
    >
      <label className="nh" htmlFor="vtl-ly-do-kdn">
        {`Lý do không phải đặt · ${k.duoc.length} vật tư`}
      </label>
      <input
        id="vtl-ly-do-kdn"
        className="o"
        value={k.lyDo}
        maxLength={GHI_TOI_DA}
        autoComplete="off"
        aria-invalid={k.loi ? true : undefined}
        aria-describedby={k.loi ? 'vtl-loi-kdn' : undefined}
        onChange={(e) => k.setLyDo(e.target.value)}
        ref={(el) => {
          if (el && !el.dataset.daNham) {
            el.dataset.daNham = '1'
            el.focus()
          }
        }}
      />
      <span className="cg" role="group" aria-label="Lý do bấm nhanh">
        {LY_DO_KHONG_DAT.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => k.setLyDo(s)}>
            {s}
          </button>
        ))}
      </span>
      <button type="submit" className="b chinh" disabled={k.ban}>
        {`Đánh dấu ${k.duoc.length} vật tư`}
      </button>
      <button type="button" className="lk" onClick={k.dong}>
        Huỷ
      </button>
      {k.loi ? (
        <span id="vtl-loi-kdn" className="loi xuong" role="alert">
          {k.loi}
        </span>
      ) : (
        k.boQua > 0 && (
          <span className="l xuong">
            {`${k.boQua} dòng đã chọn không còn việc đặt (đã đủ, chờ về, không so) — bỏ qua.`}
          </span>
        )
      )}
    </form>
  )
}
