'use client'

import { useMemo, useState, useTransition } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, ApiError, apiErrorText } from '@/lib/api'
import type { TraMaKq } from '@/lib/bang-ke-mua-sua'
import {
  bodyGanMa,
  bodyGoLai,
  dichGanMa,
  vatTuCuaDong,
  type DichGanMa,
  type LuotGan,
} from '@/lib/gan-ma-luoi'
import { useRouterBao } from '@/lib/tai-trang'
import type { VtlDong, VtlVatTu } from '@/lib/vat-tu-theo-lenh'

/**
 * GẮN MÃ NGAY TRÊN LƯỚI (bản rà 8 bước 2, duyệt 25/12/2026) — state và lượt ghi dùng
 * chung cho màn Vật tư (nút ở ô Mã của hàng chưa có mã) và trang Một vật tư (nút ở đầu
 * trang). Hai nhịp: chọn mã ở ô tra → dải nói rõ gắn mã nào cho mấy dòng → bấm Gắn.
 *
 * Ghi qua ĐÚNG đường lưu của trang Bảng kê mua (`PATCH bang-ke-mua/[id]`): cùng quyền,
 * cùng khoá phiên bản, cùng nhật ký. Câu chặn bày tại chỗ (`loi`); toast chỉ báo việc đã
 * thành. Sau lượt gắn dải báo còn lại để GỠ LẠI được ngay (bấm nhầm mã).
 */
export function useGanMa(p: {
  vatTu: readonly VtlVatTu[]
  dong: readonly VtlDong[]
  /** Sản phẩm đang xem — dòng của nó nhận lời gọi; null (tờ Cả lệnh) = dòng đầu. */
  spDang: string | null
  duocSua: boolean
}) {
  const router = useRouterBao()
  const toast = useToast()
  const [dangTai, taiLai] = useTransition()
  const [dangGhi, setDangGhi] = useState(false)
  /** Khoá của vật tư đang mở dải gắn mã. */
  const [mo, setMo] = useState<string | null>(null)
  /** Mã vừa chọn ở ô tra, chờ bấm Gắn. */
  const [chon, setChon] = useState<TraMaKq | null>(null)
  const [loi, setLoi] = useState<{ chu: string; taiLai: boolean } | null>(null)
  /** Lượt vừa gắn xong — để nói vật tư nay ở đâu và để gỡ lại. */
  const [luot, setLuot] = useState<LuotGan | null>(null)
  const ban = dangGhi || dangTai

  /** Vật tư chưa có mã → các dòng phải ghi, hoặc lý do không gắn được ở đây. */
  const dich = useMemo(() => {
    const m = new Map<string, DichGanMa>()
    for (const v of p.vatTu)
      if (v.ma.length === 0) m.set(v.key, dichGanMa(v, p.dong, p.spDang))
    return m
  }, [p.vatTu, p.dong, p.spDang])

  // Vật tư vừa có mã (mình hay người khác gắn) thì dải tự đóng: không còn gì để gắn.
  const vMo = mo ? (p.vatTu.find((v) => v.key === mo) ?? null) : null
  const dMo = vMo ? dich.get(vMo.key) : undefined
  const dang = vMo && dMo?.duoc ? { v: vMo, dich: dMo, chon } : null

  // Dữ liệu tải lại xong mới biết vật tư nay ở tình trạng nào; còn đúng mã vừa gắn thì
  // mới cho gỡ lại.
  const nay = luot ? vatTuCuaDong(p.vatTu, p.dong, luot.dongId) : null
  const conMa = !!luot && !!nay && nay.ma.some((m) => m.id === luot.ma.id)
  const xong = luot ? { luot, nay: conMa ? nay : null } : null

  const duong = (dongId: string) => `/api/dept/supply/bang-ke-mua/${dongId}`
  const baoLoi = (e: unknown, chu: string) =>
    setLoi({
      chu: apiErrorText(e, chu),
      // Dòng vừa bị người khác sửa hoặc xoá: tải bản mới rồi bấm lại.
      taiLai: e instanceof ApiError && (e.code === 'DA_DOI' || e.status === 404),
    })

  const gan = async () => {
    if (!dang || !chon || ban) return
    const { v, dich: k } = dang
    setDangGhi(true)
    setLoi(null)
    try {
      await api(duong(k.chinh.id), { method: 'PATCH', body: bodyGanMa(k, chon.id) })
      setLuot({
        dongId: k.chinh.id,
        dongIds: [k.chinh.id, ...k.khac.map((d) => d.id)],
        ma: { id: chon.id, code: chon.code },
        ten: v.ten,
      })
      setMo(null)
      setChon(null)
      taiLai(() => router.refresh())
      toast.success(`Đã gắn mã ${chon.code}`)
    } catch (e) {
      baoLoi(e, 'Không gắn được, thử lại.')
    } finally {
      setDangGhi(false)
    }
  }

  const goLai = async () => {
    if (!luot || ban) return
    const d = p.dong.find((x) => x.id === luot.dongId)
    if (!d) {
      setLoi({ chu: 'Dòng bảng kê này không còn — tải lại trang.', taiLai: true })
      return
    }
    setDangGhi(true)
    setLoi(null)
    try {
      await api(duong(d.id), { method: 'PATCH', body: bodyGoLai(luot, d.phienBan) })
      setLuot(null)
      taiLai(() => router.refresh())
      toast.success(`Đã gỡ mã ${luot.ma.code}`)
    } catch (e) {
      baoLoi(e, 'Không gỡ được, thử lại.')
    } finally {
      setDangGhi(false)
    }
  }

  return {
    duocSua: p.duocSua,
    /** Vật tư chưa có mã: gắn ở đây được không (và vì sao không). null = đã có mã. */
    dichCua: (key: string): DichGanMa | null => dich.get(key) ?? null,
    /** Khoá của vật tư đang mở dải — để tô hàng của nó. */
    dangMo: dang?.v.key ?? null,
    dang,
    xong,
    loi,
    /** Đang gửi hoặc đang tải lại sau lượt ghi — nút khoá để không gửi trùng. */
    ban,
    moGan: (key: string) => {
      setMo(key)
      setChon(null)
      setLoi(null)
      setLuot(null)
    },
    dongLai: () => {
      setMo(null)
      setChon(null)
      setLoi(null)
    },
    chonMa: (m: TraMaKq) => {
      setChon(m)
      setLoi(null)
    },
    boChon: () => {
      setChon(null)
      setLoi(null)
    },
    gan,
    goLai,
    dongXong: () => {
      setLuot(null)
      setLoi(null)
    },
    taiBanMoi: () => {
      setLoi(null)
      taiLai(() => router.refresh())
    },
  } as const
}

export type GanMaCtx = ReturnType<typeof useGanMa>
