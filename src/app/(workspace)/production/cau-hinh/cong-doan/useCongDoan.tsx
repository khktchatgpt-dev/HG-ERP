'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, apiErrorText } from '@/lib/api'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import { defaultStageMeta } from '@/lib/stage-config'
import {
  chenSau,
  doiCho,
  lyDoThuTu,
  theoThuTu,
  type MucThuTu,
} from '@/lib/thu-tu-cong-doan'
import {
  toKey,
  trongTab,
  type CongDoanCtx,
  type TabCd,
  type ThemCongDoan,
} from './cong-doan.shared'

export const hrefCongDoan = (code: string) =>
  `/production/cau-hinh/cong-doan/${encodeURIComponent(code)}`

/**
 * Trạng thái + xử lý của DANH SÁCH công đoạn (B2 bản vẽ dựng lại 21/12/2026, Q3).
 * Không còn bản nháp sửa ở đây — sửa ở trang riêng từng công đoạn (`[code]`). Còn
 * lại: tab lọc, dòng đang chọn (đích của ↑ ↓ / "Mở …"), thêm công đoạn (dải dưới
 * đầu trang cho tới B3).
 */
export function useCongDoan(initial: StageConfigPayload): CongDoanCtx {
  const router = useRouter()
  const [data, setData] = useState(initial)
  const [tab, setTabRaw] = useState<TabCd>('dang')
  const [code, setCode] = useState<string | null>(
    initial.stages.find((s) => s.is_active)?.code ?? initial.stages[0]?.code ?? null,
  )
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  const [them, setThem] = useState<ThemCongDoan | null>(null)

  const chon = useMemo(
    () => data.stages.find((s) => s.code === code) ?? null,
    [data, code],
  )

  const setTab = useCallback(
    (t: TabCd) => {
      setTabRaw(t)
      // Dòng đang chọn không nằm trong tab mới thì chọn dòng đầu của tab.
      if (!chon || !trongTab(chon, t))
        setCode(data.stages.find((s) => trongTab(s, t))?.code ?? null)
    },
    [chon, data],
  )

  const chonCongDoan = useCallback((c: string) => {
    setCode(c)
    setLoi(null)
  }, [])

  const apDung = useCallback(
    (payload: StageConfigPayload) => {
      setData(payload)
      // Sidebar / màn khác đọc cùng danh mục — làm mới RSC.
      router.refresh()
    },
    [router],
  )

  const moThem = useCallback(() => {
    // Đứng sau công đoạn đang chọn, đếm như nó — chọn Sơn rồi bấm Thêm là ra Dán giấy
    // đếm cụm đứng ngay sau Sơn, không phải chỉnh gì thêm.
    const goc = chon?.is_active ? chon : data.stages.filter((s) => s.is_active).at(-1)
    setThem({
      code: '',
      label: '',
      count_level: goc?.meta.count_level ?? 'part',
      after: goc?.code ?? null,
    })
    setLoi(null)
    setThongBao(null)
  }, [chon, data])

  const dongThem = useCallback(() => setThem(null), [])

  const doiThem = useCallback((patch: Partial<ThemCongDoan>) => {
    setThem((t) => {
      if (!t) return t
      const next = { ...t, ...patch }
      // Q7: mã tự sinh từ tên, sửa được trước khi thêm.
      if (patch.label !== undefined && (t.code === '' || t.code === toKey(t.label))) {
        next.code = toKey(patch.label)
      }
      return next
    })
  }, [])

  /** Danh mục theo thứ tự hiện tại — đầu vào của luật thứ tự (lib/thu-tu-cong-doan). */
  const dsThuTu = useMemo<MucThuTu[]>(
    () =>
      data.stages.map((s) => ({
        code: s.code,
        label: s.label,
        is_active: s.is_active,
        meta: s.meta,
      })),
    [data],
  )
  const labelOf = useCallback(
    (c: string | null) => data.stages.find((s) => s.code === c)?.label ?? c ?? '',
    [data],
  )

  const themWhy = useMemo(() => {
    if (!them) return null
    const moi: MucThuTu = {
      code: them.code || '__moi',
      label: them.label.trim() || 'Công đoạn mới',
      is_active: true,
      meta: { ...defaultStageMeta(them.code), count_level: them.count_level },
    }
    const codes = chenSau(
      dsThuTu.map((s) => s.code),
      moi.code,
      them.after,
    )
    return lyDoThuTu(dsThuTu, theoThuTu([...dsThuTu, moi], codes))
  }, [them, dsThuTu])

  const taoCongDoan = useCallback(async () => {
    if (!them || themWhy) return
    setBusy(true)
    setLoi(null)
    try {
      await api<StageConfigPayload>('/api/dept/production/cau-hinh/cong-doan', {
        method: 'POST',
        body: {
          code: them.code,
          label: them.label,
          after: them.after,
          meta: { ...defaultStageMeta(them.code), count_level: them.count_level },
        },
      })
      // Q6: thêm xong sang trang công đoạn đó để gán tổ, ô trên phiếu, mã lỗi.
      router.push(`${hrefCongDoan(them.code)}?moi=1`)
    } catch (e) {
      setLoi(apiErrorText(e, 'Thêm không được, thử lại'))
      setBusy(false)
    }
  }, [them, themWhy, router])

  const lyDoNhich = useCallback(
    (code: string, huong: -1 | 1): string | null => {
      const codes = doiCho(dsThuTu, code, huong)
      if (!codes) return huong < 0 ? 'Đã ở đầu danh mục' : 'Đã ở cuối danh mục'
      return lyDoThuTu(dsThuTu, theoThuTu(dsThuTu, codes))
    },
    [dsThuTu],
  )

  const nhich = useCallback(
    async (code: string, huong: -1 | 1) => {
      if (busy) return
      const ten = labelOf(code)
      const codes = doiCho(dsThuTu, code, huong)
      const why = codes
        ? lyDoThuTu(dsThuTu, theoThuTu(dsThuTu, codes))
        : huong < 0
          ? 'đã ở đầu danh mục'
          : 'đã ở cuối danh mục'
      if (!codes || why) {
        setThongBao(null)
        setLoi(`Không đưa "${ten}" ${huong < 0 ? 'lên' : 'xuống'} được: ${why}`)
        return
      }
      // Công đoạn vừa đổi chỗ với nó (nay đứng ở chỗ cũ của nó) — để câu báo nói rõ "lên trên Sơn".
      const ke = codes[dsThuTu.findIndex((s) => s.code === code)]
      setBusy(true)
      setLoi(null)
      try {
        const payload = await api<StageConfigPayload>(
          '/api/dept/production/cau-hinh/cong-doan/thu-tu',
          { method: 'PUT', body: { codes } },
        )
        apDung(payload)
        setThongBao(
          `Đã đưa "${ten}" ${huong < 0 ? 'lên trên' : 'xuống dưới'} "${labelOf(ke)}" — Lộ trình và Ghi sản lượng bày theo thứ tự mới`,
        )
      } catch (e) {
        setLoi(apiErrorText(e, 'Đổi thứ tự không được, thử lại'))
      } finally {
        setBusy(false)
      }
    },
    [busy, dsThuTu, labelOf, apDung],
  )

  return {
    data,
    stages: data.stages,
    tab,
    setTab,
    chon,
    chonCongDoan,
    busy,
    loi,
    thongBao,
    them,
    moThem,
    dongThem,
    doiThem,
    taoCongDoan,
    themWhy,
    lyDoNhich,
    nhich,
  }
}
