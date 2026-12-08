'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { SU_KIEN_TAI_TRANG } from '@/lib/tai-trang'

/** Ngừng gõ bấy lâu thì tìm — đủ để không gửi mỗi phím, đủ ngắn để thấy "gõ là ra". */
export const TRE_TIM_MS = 350
/** Nhường một lượt chuyển trang tối đa bấy lâu (bằng chốt an toàn của lớp chờ). */
export const NHUONG_TOI_DA_MS = 15_000

/**
 * Ô TÌM GHI LÊN URL (`?q=`) MÀ GÕ LÀ RA (30/11/2026, chủ dự án: "tìm vật tư khá
 * khó… không biết là đang tìm kiếm hay không"). Trước đó ô tìm của Tồn kho và
 * Danh mục vật tư phải bấm Enter, và lúc máy chủ đang lọc thì màn đứng im.
 *
 * - Ngừng gõ `TRE_TIM_MS` thì tự tìm; Enter (`timNgay`) tìm ngay.
 * - `dangTim` = bảng đang bày CHƯA khớp chữ trong ô (đang gõ dở, hoặc máy chủ đang
 *   dựng lại) — màn bày "Đang tìm…" và làm mờ bảng.
 * - Dùng `router.replace` TRẦN, CỐ Ý không qua `useRouterBao`: lớp chờ chuyển
 *   trang nuốt mọi cú bấm/phím, gõ tiếp sẽ mất chữ. Tìm là đổi tại chỗ, không
 *   phải sang trang; replace để nút Back không đi qua từng chữ đã gõ.
 *
 * Ô GÕ LÀ CỦA NGƯỜI GÕ (08/12/2026, chủ dự án: "gõ tìm kiếm nhảy giá trị liên
 * tục"). Bản đầu gửi một lượt tìm sau MỖI nhịp nghỉ và chỉ nhớ câu gửi SAU CÙNG;
 * máy chủ trả chậm hơn nhịp gõ (đo ~1,2 s một lượt) thì kết quả của câu cũ về lúc
 * câu mới đã gửi, bị coi là "URL đổi từ ngoài" và chép đè lên ô — gõ "nhom hop
 * 20x40" nhịp 0,42 s/phím ra "nhoo20x40". Ba luật chữa, có test từng luật:
 *
 * 1. MỘT LƯỢT MỘT LÚC — còn lượt tìm đang bay thì chưa gửi câu mới; nó về là gửi
 *    câu đang nằm trong ô (đã ngừng gõ đủ lâu thì gửi ngay, không chờ thêm nhịp).
 *    Bảng cũng thôi nháy qua từng kết quả trung gian.
 * 2. KẾT QUẢ CỦA CÂU MÌNH GỬI KHÔNG BAO GIỜ ĐỤNG Ô GÕ — nhớ MỌI câu đã gửi chưa về
 *    (`cho`), không chỉ câu cuối. Chỉ `qUrl` không nằm trong đó mới là đổi từ
 *    ngoài ("Bỏ lọc", bấm link `?q=`, nút Back) và ô gõ mới theo URL.
 * 3. NHƯỜNG LƯỢT CHUYỂN TRANG — màn gọi `router.push` (tab, nhóm, "Bỏ lọc", sang
 *    trang) qua `useRouterBao()` thì có tín hiệu `SU_KIEN_TAI_TRANG`; ô tìm chờ URL
 *    đổi rồi mới gửi, dựng trên tham số MỚI. Không nhường thì 350 ms sau nó dựng
 *    URL từ tham số CŨ và đè lượt kia: "Bỏ lọc" xong nhóm vẫn còn, bấm tab không ăn.
 */
export function useTimUrl(qUrl: string) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [q, setQGo] = useState(qUrl)
  /** Các câu ĐÃ GỬI mà URL chưa về tới, theo thứ tự gửi. */
  const [cho, setCho] = useState<string[]>([])
  const [seen, setSeen] = useState(qUrl)
  if (seen !== qUrl) {
    setSeen(qUrl)
    const i = cho.lastIndexOf(qUrl.trim())
    if (i >= 0) {
      // Kết quả của câu mình gửi: bỏ nó cùng các câu gửi trước nó, ô gõ để yên.
      setCho(cho.slice(i + 1))
    } else {
      // Đổi từ ngoài: ô gõ theo URL.
      setCho([])
      setQGo(qUrl)
    }
  }
  const [dangBay, start] = useTransition()
  /** Lúc gõ phím cuối — để tính phần còn lại của nhịp chờ khi lượt trước về. */
  const lucGo = useRef(0)
  /** Đang có lượt chuyển trang của màn (tab, nhóm, "Bỏ lọc") chưa về. */
  const nhuong = useRef(false)
  /** Tăng khi hết hạn nhường — để lượt gửi được xét lại. */
  const [nhip, setNhip] = useState(0)

  const setQ = useCallback((v: string) => {
    lucGo.current = Date.now()
    setQGo(v)
  }, [])

  const di = useCallback(
    (v: string) => {
      const t = v.trim()
      const s = new URLSearchParams(params.toString())
      if ((s.get('q') ?? '').trim() === t) return
      if (t) s.set('q', t)
      else s.delete('q')
      s.delete('trang')
      setCho((c) => [...c, t])
      const qs = s.toString()
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))
    },
    [params, pathname, router],
  )

  useEffect(() => {
    let h: number | undefined
    const onChuyenTrang = (e: Event) => {
      let toi: URL
      try {
        toi = new URL((e as CustomEvent<string>).detail, window.location.href)
      } catch {
        return
      }
      const { pathname: p, search: s } = window.location
      if (toi.pathname === p && toi.search === s) return // không đi đâu cả
      nhuong.current = true
      window.clearTimeout(h)
      h = window.setTimeout(() => {
        nhuong.current = false
        setNhip((n) => n + 1)
      }, NHUONG_TOI_DA_MS)
    }
    window.addEventListener(SU_KIEN_TAI_TRANG, onChuyenTrang)
    return () => {
      window.removeEventListener(SU_KIEN_TAI_TRANG, onChuyenTrang)
      window.clearTimeout(h)
    }
  }, [])

  // URL đổi = lượt chuyển trang kia đã tới nơi. Đặt TRƯỚC effect gửi: cùng một
  // lượt dựng, effect gửi phải thấy cờ nhường đã hạ.
  useEffect(() => {
    nhuong.current = false
  }, [pathname, params])

  /** Bảng đang bày chưa khớp chữ trong ô. */
  const lech = q.trim() !== qUrl.trim()

  useEffect(() => {
    if (!lech || dangBay) return
    const con = Math.max(0, TRE_TIM_MS - (Date.now() - lucGo.current))
    const h = window.setTimeout(() => {
      if (!nhuong.current) di(q)
    }, con)
    return () => window.clearTimeout(h)
  }, [lech, dangBay, q, di, nhip])

  const timNgay = () => {
    lucGo.current = 0 // hết nhịp chờ: lượt đang bay về là câu này đi ngay
    if (!dangBay && !nhuong.current) di(q)
  }

  return { q, setQ, dangTim: dangBay || lech, timNgay } as const
}
