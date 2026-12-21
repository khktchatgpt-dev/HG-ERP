'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import type { MucThuTu } from '@/lib/thu-tu-cong-doan'
import { toKey } from '../cong-doan.shared'
import { hrefCongDoan } from '../useCongDoan'
import {
  goiYDungSau,
  lyDoChuaThem,
  lyDoThuTuThem,
  maTrongDai,
  metaThem,
  sauKhiThem,
  type BanThem,
} from './them.shared'

/**
 * Trạng thái + xử lý trang Thêm công đoạn (B3, Q6). Bốn ô; mở từ danh sách thì "Đứng
 * sau" = công đoạn đang chọn và đếm như nó (`?sau=`), nên chọn Sơn rồi bấm Thêm là ra
 * Dán giấy đếm cụm đứng ngay sau Sơn mà không phải chỉnh gì. Thêm xong sang trang công
 * đoạn đó (`?moi=1`) để gán tổ, ô trên phiếu, mã lỗi.
 */
export function useThem(data: StageConfigPayload, sauBanDau: string | null) {
  const router = useRouterBao()
  const dangDung = useMemo(() => data.stages.filter((s) => s.is_active), [data])
  const goc = dangDung.find((s) => s.code === sauBanDau) ?? dangDung.at(-1) ?? null

  const [t, setT] = useState<BanThem>(() => ({
    label: '',
    code: '',
    count_level: goc?.meta.count_level ?? 'part',
    after: goc?.code ?? null,
    ap_cho: null,
  }))
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const doi = useCallback((patch: Partial<BanThem>) => {
    setLoi(null)
    setT((cu) => {
      const moi = { ...cu, ...patch }
      // Q7: mã tự sinh từ tên — tới khi người dùng tự sửa mã.
      if (patch.label !== undefined && (cu.code === '' || cu.code === toKey(cu.label)))
        moi.code = toKey(patch.label)
      return moi
    })
  }, [])

  const toggleApCho = useCallback((g: string) => {
    setT((cu) => {
      const dang = cu.ap_cho ?? []
      return {
        ...cu,
        ap_cho: dang.includes(g) ? dang.filter((x) => x !== g) : [...dang, g],
      }
    })
  }, [])

  const ds = useMemo<MucThuTu[]>(
    () =>
      data.stages.map((s) => ({
        code: s.code,
        label: s.label,
        is_active: s.is_active,
        meta: s.meta,
      })),
    [data],
  )

  const chuaWhy = lyDoChuaThem(data.stages, t)
  const thuTuWhy = useMemo(() => lyDoThuTuThem(ds, t), [ds, t])
  const goiY = useMemo(() => (thuTuWhy ? goiYDungSau(ds, t) : null), [ds, t, thuTuWhy])
  const why = chuaWhy ?? thuTuWhy
  /** Dải "Sau khi thêm": công đoạn đang dùng theo thứ tự mới. */
  const dai = useMemo(() => sauKhiThem(ds, t).filter((s) => s.is_active), [ds, t])
  const maMoi = maTrongDai(ds, t)
  const tenOf = useCallback(
    (c: string | null) => data.stages.find((s) => s.code === c)?.label ?? c ?? '',
    [data],
  )

  const tao = useCallback(async () => {
    if (why || busy) return
    setBusy(true)
    setLoi(null)
    try {
      await api<StageConfigPayload>('/api/dept/production/cau-hinh/cong-doan', {
        method: 'POST',
        body: {
          code: t.code,
          label: t.label.trim(),
          after: t.after,
          meta: metaThem(t),
        },
      })
      router.push(`${hrefCongDoan(t.code)}?moi=1`)
    } catch (e) {
      setLoi(apiErrorText(e, 'Thêm không được, thử lại'))
      setBusy(false)
    }
  }, [why, busy, t, router])

  return {
    data,
    t,
    doi,
    toggleApCho,
    dangDung,
    chuaWhy,
    thuTuWhy,
    goiY,
    why,
    dai,
    maMoi,
    tenOf,
    busy,
    loi,
    tao,
  } as const
}

export type ThemCtx = ReturnType<typeof useThem>
