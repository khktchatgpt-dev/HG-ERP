'use client'

import { useState, useTransition } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { loiNoiDungGhi, type ThemGhiLenhBody } from '@/lib/vat-tu-ghi-lenh'
import { khoaGhiVtl, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'

/**
 * Ghi chú + dấu "không phải đặt" của MỘT vật tư trong MỘT lệnh (bảng 0332) — toàn bộ
 * state và lượt ghi của hai chỗ trên trang Một vật tư: dải dưới đầu trang (đánh / bỏ dấu)
 * và mục "Ghi chú của lệnh này". Câu chặn bày TẠI CHỖ (`loi`), toast chỉ báo việc đã thành.
 */
export function useGhiLenh(lsxId: string, v: VtlVatTu) {
  const router = useRouterBao()
  const toast = useToast()
  const [dangTai, taiLai] = useTransition()
  const [ban, setBan] = useState(false)
  const [ghi, setGhiS] = useState('')
  const [lyDo, setLyDoS] = useState('')
  /** Dải nhập lý do "không phải đặt" đang mở. */
  const [moDau, setMoDau] = useState(false)
  /** Ghi chú đang được hỏi lại trước khi xoá. */
  const [hoiXoa, setHoiXoa] = useState<string | null>(null)
  /** Câu chặn tại chỗ: `o` nói nó thuộc ô nào. */
  const [loi, setLoi] = useState<{ o: 'ghi' | 'dau' | 'xoa'; chu: string } | null>(null)

  const duong = `/api/dept/supply/vat-tu-lenh/${lsxId}/ghi-chu`

  async function them(loai: 'note' | 'skip', noiDung: string): Promise<boolean> {
    const o = loai === 'note' ? 'ghi' : 'dau'
    const chan = loiNoiDungGhi(noiDung, loai === 'note' ? 'ghi chú' : 'lý do')
    if (chan) {
      setLoi({ o, chu: chan })
      return false
    }
    if (ban) return false
    setBan(true)
    setLoi(null)
    try {
      const body: ThemGhiLenhBody = {
        khoa: khoaGhiVtl(v),
        loai,
        noiDung: noiDung.trim(),
        tenVt: v.ten,
      }
      await api(duong, { method: 'POST', body })
      taiLai(() => router.refresh())
      return true
    } catch (e) {
      setLoi({ o, chu: apiErrorText(e, 'Không ghi được, thử lại.') })
      return false
    } finally {
      setBan(false)
    }
  }

  async function xoa(id: string, xong: string): Promise<void> {
    if (ban) return
    setBan(true)
    setLoi(null)
    try {
      await api(`${duong}/${id}`, { method: 'DELETE' })
      setHoiXoa(null)
      taiLai(() => router.refresh())
      toast.success(xong)
    } catch (e) {
      setHoiXoa(null)
      setLoi({ o: 'xoa', chu: apiErrorText(e, 'Không xoá được, thử lại.') })
      // Người khác vừa xoá trước: tải lại để danh sách đúng.
      taiLai(() => router.refresh())
    } finally {
      setBan(false)
    }
  }

  return {
    ghi,
    setGhi: (s: string) => {
      setGhiS(s)
      setLoi((l) => (l?.o === 'ghi' ? null : l))
    },
    lyDo,
    setLyDo: (s: string) => {
      setLyDoS(s)
      setLoi((l) => (l?.o === 'dau' ? null : l))
    },
    moDau,
    moDanhDau: () => {
      setLoi(null)
      setMoDau(true)
    },
    dongDanhDau: () => {
      setMoDau(false)
      setLyDoS('')
      setLoi((l) => (l?.o === 'dau' ? null : l))
    },
    hoiXoa,
    setHoiXoa,
    loi,
    /** Đang gửi hoặc đang tải lại trang sau lượt ghi — nút khoá để không gửi trùng. */
    ban: ban || dangTai,
    themGhiChu: async () => {
      if (await them('note', ghi)) {
        setGhiS('')
        toast.success('Đã ghi chú')
      }
    },
    danhDau: async () => {
      if (await them('skip', lyDo)) {
        setMoDau(false)
        setLyDoS('')
        toast.success('Đã đánh dấu không phải đặt')
      }
    },
    /**
     * Đánh dấu MỘT BẤM với lý do có sẵn (gợi ý "Dùng tồn kho" khi tồn đủ bù — bản rà 8
     * bước 6). Cùng lượt ghi với nút "Đánh dấu"; câu chặn hiện ở chính dải gợi ý.
     */
    danhDauNhanh: async (lyDoSan: string) => {
      if (await them('skip', lyDoSan)) {
        setMoDau(false)
        setLyDoS('')
        toast.success('Đã đánh dấu không phải đặt')
      }
    },
    boDau: () =>
      v.khongDat ? xoa(v.khongDat.id, 'Đã bỏ dấu không phải đặt') : undefined,
    xoaGhiChu: (id: string) => xoa(id, 'Đã xoá ghi chú'),
  } as const
}

export type GhiLenhCtx = ReturnType<typeof useGhiLenh>
