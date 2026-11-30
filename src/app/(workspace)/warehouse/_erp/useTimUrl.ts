'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

/** Ngừng gõ bấy lâu thì tìm — đủ để không gửi mỗi phím, đủ ngắn để thấy "gõ là ra". */
export const TRE_TIM_MS = 350

/**
 * Ô TÌM GHI LÊN URL (`?q=`) MÀ GÕ LÀ RA (30/11/2026, chủ dự án: "tìm vật tư khá
 * khó… không biết là đang tìm kiếm hay không"). Trước đó ô tìm của Tồn kho và
 * Danh mục vật tư phải bấm Enter, và lúc máy chủ đang lọc thì màn đứng im.
 *
 * - Ngừng gõ `TRE_TIM_MS` thì tự tìm; Enter (`timNgay`) tìm ngay.
 * - `dangTim` = máy chủ đang dựng lại (transition) — màn bày "Đang tìm…".
 * - Dùng `router.replace` TRẦN, CỐ Ý không qua `useRouterBao`: lớp chờ chuyển
 *   trang nuốt mọi cú bấm/phím, gõ tiếp sẽ mất chữ. Tìm là đổi tại chỗ, không
 *   phải sang trang; replace để nút Back không đi qua từng chữ đã gõ.
 * - Kết quả về muộn KHÔNG đè chữ đang gõ dở: chỉ nhận `qUrl` mới khi nó không
 *   phải chính câu mình vừa gửi (đổi từ ngoài: "Bỏ lọc", bấm link `?q=`).
 */
export function useTimUrl(qUrl: string) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [q, setQ] = useState(qUrl)
  const [gui, setGui] = useState(qUrl.trim())
  const [seen, setSeen] = useState(qUrl)
  if (seen !== qUrl) {
    setSeen(qUrl)
    if (qUrl.trim() !== gui) {
      setGui(qUrl.trim())
      setQ(qUrl)
    }
  }
  const [dangTim, start] = useTransition()

  const di = useCallback(
    (v: string) => {
      const t = v.trim()
      const s = new URLSearchParams(params.toString())
      if ((s.get('q') ?? '') === t) return
      if (t) s.set('q', t)
      else s.delete('q')
      s.delete('trang')
      setGui(t)
      const qs = s.toString()
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }))
    },
    [params, pathname, router],
  )

  useEffect(() => {
    const h = window.setTimeout(() => di(q), TRE_TIM_MS)
    return () => window.clearTimeout(h)
  }, [q, di])

  return { q, setQ, dangTim, timNgay: () => di(q) } as const
}
