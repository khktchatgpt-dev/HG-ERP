'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import { doiCho, lyDoThuTu, theoThuTu, type MucThuTu } from '@/lib/thu-tu-cong-doan'
import { trongTab, type CongDoanCtx, type TabCd } from './cong-doan.shared'

export const hrefCongDoan = (code: string) =>
  `/thiet-lap/cong-doan/${encodeURIComponent(code)}`

/** Trang Thêm công đoạn (B3, Q6); `sau` = mở từ dòng đang chọn — đứng sau, đếm như nó. */
export const hrefThem = (sau?: string | null) =>
  `/thiet-lap/cong-doan/moi${sau ? `?sau=${encodeURIComponent(sau)}` : ''}`

/**
 * Trạng thái + xử lý của DANH SÁCH công đoạn (B2 bản vẽ dựng lại 21/12/2026, Q3).
 * Không còn bản nháp sửa ở đây — sửa ở trang riêng từng công đoạn (`[code]`). Còn
 * lại: tab lọc, dòng đang chọn (đích của ↑ ↓ / "Mở …" / "Thêm"). Thêm công đoạn là
 * trang riêng (`moi/`, B3).
 */
export function useCongDoan(initial: StageConfigPayload): CongDoanCtx {
  const router = useRouterBao()
  const [data, setData] = useState(initial)
  const [tab, setTabRaw] = useState<TabCd>('dang')
  const [code, setCode] = useState<string | null>(
    initial.stages.find((s) => s.is_active)?.code ?? initial.stages[0]?.code ?? null,
  )
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  const [tim, setTim] = useState('')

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
    tim,
    setTim,
    lyDoNhich,
    nhich,
  }
}
