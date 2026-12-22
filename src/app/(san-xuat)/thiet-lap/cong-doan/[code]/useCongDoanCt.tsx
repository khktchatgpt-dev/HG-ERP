'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import type { StageProductsPayload } from '@/modules/dept/production/stage-products.service'
import {
  AP_CHO_MAC_DINH,
  AP_CHO_NHOM,
  countingOf,
  type CoreField,
  type StageMeta,
} from '@/lib/stage-config'
import { lyDoThuTu, theoThuTu, type MucThuTu } from '@/lib/thu-tu-cong-doan'
import {
  doiBatBuoc,
  doiHien,
  fromView,
  lyDoChuaLuu,
  thayDoi,
  toKey,
  type BanNhap,
  type MaLoi,
  type ORieng,
  DAU,
  thuTuMoi,
} from '../cong-doan.shared'

/** Bốn phần gập được (FastTab, dáng Dynamics) — Mã lỗi gập sẵn như bản vẽ. */
export type Phan = 'chung' | 'sp' | 'to' | 'o' | 'loi'

/**
 * Trạng thái + xử lý của TRANG MỘT CÔNG ĐOẠN. Bản nháp (`nhap`, `sau`) tách khỏi
 * payload máy chủ; "Lưu · N thay đổi" đếm bằng `thayDoi` (thuần, có test). Lưu = PATCH
 * cấu hình (API sẵn có) rồi, nếu đổi chỗ đứng, PUT thứ tự — luật thứ tự kiểm TRƯỚC
 * bằng `lyDoThuTu`, cùng hàm máy chủ chặn lần cuối.
 */
export function useCongDoanCt(
  initial: StageConfigPayload,
  code: string,
  spGoc: StageProductsPayload,
) {
  const router = useRouterBao()
  const [data, setData] = useState(initial)
  const stage = data.stages.find((s) => s.code === code)!
  const goc = useMemo(() => fromView(stage), [stage])
  const [nhap, setNhap] = useState<BanNhap>(() => fromView(stage))

  const dangDung = useMemo(() => data.stages.filter((s) => s.is_active), [data])
  const sauGoc = useMemo(() => {
    const i = dangDung.findIndex((s) => s.code === code)
    return i > 0 ? dangDung[i - 1].code : DAU
  }, [dangDung, code])
  const [sau, setSau] = useState(sauGoc)

  const [mo, setMo] = useState<Record<Phan, boolean>>({
    chung: true,
    sp: true,
    to: true,
    o: true,
    loi: false,
  })
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [thongBao, setThongBao] = useState<string | null>(null)
  const [hoiNgung, setHoiNgung] = useState(false)
  /** Mã đi qua (vòng 2 D4/Q2): thêm / bỏ vào BẢN NHÁP, ghi cùng nút Lưu. id SP → thêm? */
  const [sp, setSp] = useState(spGoc)
  const [spDoi, setSpDoi] = useState<ReadonlyMap<string, boolean>>(new Map())

  const labelOf = useCallback(
    (c: string | null) => data.stages.find((s) => s.code === c)?.label ?? c ?? '',
    [data],
  )
  const tenTo = useCallback(
    (id: string) => data.teams.find((t) => t.id === id)?.name ?? 'tổ',
    [data],
  )

  const doiCfg = useMemo(
    () => thayDoi(goc, nhap, { goc: sauGoc, moi: sau }, { to: tenTo }),
    [goc, nhap, sauGoc, sau, tenTo],
  )
  const maCua = useCallback(
    (id: string) =>
      sp.di_qua.find((p) => p.product_id === id)?.code ??
      sp.ung_vien.find((p) => p.product_id === id)?.code ??
      'mã',
    [sp],
  )
  const doi = useMemo(
    () => [
      ...doiCfg,
      ...[...spDoi].map(([id, them]) => ({
        k: `sp:${id}`,
        txt: `${them ? 'Thêm' : 'Bỏ'} ${maCua(id)}`,
      })),
    ],
    [doiCfg, spDoi, maCua],
  )
  /** Thêm (them) / bỏ một mã đi qua trong bản nháp; về đúng trạng thái gốc thì không còn là thay đổi. */
  const datSp = useCallback(
    (id: string, them: boolean) => {
      const dangCo = sp.di_qua.some((p) => p.product_id === id)
      setSpDoi((m) => {
        const n = new Map(m)
        if (them === dangCo) n.delete(id)
        else n.set(id, them)
        return n
      })
      setLoi(null)
      setThongBao(null)
    },
    [sp],
  )
  const doiKeys = useMemo(() => new Set(doi.map((x) => x.k)), [doi])

  /* ── thứ tự + mốc đếm nếu lưu bản nháp ── */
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
  const codesMoi = useMemo(
    () =>
      stage.is_active
        ? thuTuMoi(
            dsThuTu.map((s) => s.code),
            code,
            sau,
          )
        : dsThuTu.map((s) => s.code),
    [dsThuTu, code, sau, stage.is_active],
  )
  const dsSau = useMemo(
    () =>
      theoThuTu(
        dsThuTu.map((s) =>
          s.code === code ? { ...s, label: nhap.label || s.label, meta: nhap.meta } : s,
        ),
        codesMoi,
      ),
    [dsThuTu, code, nhap, codesMoi],
  )
  const doiDem = nhap.meta.count_level !== goc.meta.count_level
  const doiCho = sau !== sauGoc
  const thuTuWhy = useMemo(() => {
    if (!doiDem && !doiCho) return null
    if (doiDem && doiCho)
      return 'Đổi "Đếm bằng" và "Đứng sau" cùng lúc — lưu một việc trước, rồi đổi việc kia'
    return lyDoThuTu(dsThuTu, dsSau)
  }, [doiDem, doiCho, dsThuTu, dsSau])
  const mocSau = useMemo(() => countingOf(dsSau.filter((s) => s.is_active)), [dsSau])
  const viTri = dsSau.filter((s) => s.is_active).findIndex((s) => s.code === code) + 1

  const luuWhy = lyDoChuaLuu(nhap) ?? thuTuWhy

  /* ── sửa bản nháp ── */
  const sua = useCallback((f: (n: BanNhap) => BanNhap) => {
    setNhap(f)
    setLoi(null)
    setThongBao(null)
  }, [])
  const doiNhap = useCallback(
    (patch: Partial<BanNhap>) => sua((n) => ({ ...n, ...patch })),
    [sua],
  )
  const doiMeta = useCallback(
    (patch: Partial<StageMeta>) => sua((n) => ({ ...n, meta: { ...n.meta, ...patch } })),
    [sua],
  )
  const tickCore = useCallback(
    (f: CoreField, cot: 'hien' | 'bb', on: boolean) =>
      sua((n) => {
        const m = n.meta.core[f]
        const next = cot === 'hien' ? doiHien(m, on) : doiBatBuoc(m, on)
        return { ...n, meta: { ...n.meta, core: { ...n.meta.core, [f]: next } } }
      }),
    [sua],
  )
  const doiSau = useCallback((c: string) => {
    setSau(c)
    setLoi(null)
    setThongBao(null)
  }, [])

  const themTo = useCallback(
    (id: string) =>
      sua((n) => (n.team_ids.includes(id) ? n : { ...n, team_ids: [...n.team_ids, id] })),
    [sua],
  )
  const boTo = useCallback(
    (id: string) => sua((n) => ({ ...n, team_ids: n.team_ids.filter((t) => t !== id) })),
    [sua],
  )

  const toggleApCho = useCallback(
    (g: string) =>
      sua((n) => {
        const macDinh = AP_CHO_MAC_DINH[n.code] ?? []
        const cur = n.meta.ap_cho ?? [...macDinh]
        const next = (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]).sort(
          (a, b) => AP_CHO_NHOM.indexOf(a) - AP_CHO_NHOM.indexOf(b),
        )
        // Trùng mặc định thì về null — bật rồi tắt không thành "đã đổi".
        const giong =
          next.length === macDinh.length && next.every((x) => macDinh.includes(x))
        return { ...n, meta: { ...n.meta, ap_cho: giong ? null : next } }
      }),
    [sua],
  )

  const themORieng = useCallback(
    () =>
      sua((n) => ({
        ...n,
        fields: [
          ...n.fields,
          {
            id: null,
            field_key: '',
            label: '',
            kind: 'text',
            options_text: '',
            required: false,
            min_value: '',
            max_value: '',
          },
        ],
      })),
    [sua],
  )
  const suaORieng = useCallback(
    (i: number, patch: Partial<ORieng>) =>
      sua((n) => ({
        ...n,
        fields: n.fields.map((f, k) => {
          if (k !== i) return f
          const next = { ...f, ...patch }
          // Khoá tự sinh từ tên khi ô còn MỚI (Q7) — ô đã có khoá trong sổ thì không đổi.
          if (patch.label !== undefined && f.id === null)
            next.field_key = toKey(patch.label)
          return next
        }),
      })),
    [sua],
  )
  const boORieng = useCallback(
    (i: number) => sua((n) => ({ ...n, fields: n.fields.filter((_, k) => k !== i) })),
    [sua],
  )

  const themMaLoi = useCallback(
    () =>
      sua((n) => ({
        ...n,
        defect_codes: [...n.defect_codes, { id: null, code: '', label: '' }],
      })),
    [sua],
  )
  const suaMaLoi = useCallback(
    (i: number, label: string) =>
      sua((n) => ({
        ...n,
        defect_codes: n.defect_codes.map((d: MaLoi, k) =>
          k !== i
            ? d
            : { ...d, label, code: d.id === null ? `${n.code}_${toKey(label)}` : d.code },
        ),
      })),
    [sua],
  )
  const boMaLoi = useCallback(
    (i: number) =>
      sua((n) => ({ ...n, defect_codes: n.defect_codes.filter((_, k) => k !== i) })),
    [sua],
  )

  /** Bấm nút đang khoá: nói vì sao tại chỗ (dải đỏ dưới đầu trang), không im lặng. */
  const baoChan = useCallback((m: string) => {
    setThongBao(null)
    setLoi(m)
  }, [])

  const lat = useCallback((p: Phan) => setMo((m) => ({ ...m, [p]: !m[p] })), [])
  const moPhan = useCallback((p: Phan) => setMo((m) => ({ ...m, [p]: true })), [])

  const apDung = useCallback(
    (payload: StageConfigPayload) => {
      setData(payload)
      const v = payload.stages.find((s) => s.code === code)
      if (v) setNhap(fromView(v))
      const dd = payload.stages.filter((s) => s.is_active)
      const i = dd.findIndex((s) => s.code === code)
      setSau(i > 0 ? dd[i - 1].code : DAU)
      // Danh sách, Lộ trình, Ghi sản lượng đọc cùng danh mục — làm mới RSC.
      router.refresh()
    },
    [code, router],
  )

  const huy = useCallback(() => {
    setNhap(goc)
    setSau(sauGoc)
    setSpDoi(new Map())
    setLoi(null)
  }, [goc, sauGoc])

  const luu = useCallback(async () => {
    if (luuWhy || doi.length === 0 || busy) return
    setBusy(true)
    setLoi(null)
    setThongBao(null)
    const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')))
    const body: Record<string, unknown> = {}
    if (nhap.label !== goc.label) body.label = nhap.label.trim()
    if (JSON.stringify(nhap.meta) !== JSON.stringify(goc.meta)) body.meta = nhap.meta
    if (JSON.stringify(nhap.team_ids) !== JSON.stringify(goc.team_ids))
      body.team_ids = nhap.team_ids
    if (JSON.stringify(nhap.fields) !== JSON.stringify(goc.fields)) {
      body.fields = nhap.fields.map((f, i) => ({
        field_key: f.field_key,
        label: f.label.trim(),
        kind: f.kind,
        options:
          f.kind === 'select'
            ? f.options_text
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : null,
        required: f.required,
        min_value: f.kind === 'number' ? num(f.min_value) : null,
        max_value: f.kind === 'number' ? num(f.max_value) : null,
        sort_order: (i + 1) * 10,
      }))
    }
    if (JSON.stringify(nhap.defect_codes) !== JSON.stringify(goc.defect_codes)) {
      body.defect_codes = nhap.defect_codes.map((d, i) => ({
        code: d.code,
        label: d.label.trim(),
        sort_order: (i + 1) * 10,
      }))
    }
    const gio = () =>
      new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    let payload: StageConfigPayload | null = null
    try {
      if (Object.keys(body).length > 0)
        payload = await api<StageConfigPayload>(
          `/api/dept/production/cau-hinh/cong-doan/${encodeURIComponent(code)}`,
          { method: 'PATCH', body },
        )
      if (doiCho)
        payload = await api<StageConfigPayload>(
          '/api/dept/production/cau-hinh/cong-doan/thu-tu',
          { method: 'PUT', body: { codes: codesMoi } },
        )
      if (payload) apDung(payload)
      // Mã đi qua: route sẵn có, từng mã một — mỗi mã một lộ trình hồ sơ SP riêng.
      let spMoi: StageProductsPayload | null = null
      let spHong: string | null = null
      for (const [id, them] of spDoi) {
        try {
          spMoi = await api<StageProductsPayload>(
            `/api/dept/production/cau-hinh/cong-doan/${encodeURIComponent(code)}/san-pham`,
            { method: 'POST', body: { product_id: id, them } },
          )
          setSpDoi((m) => {
            const n = new Map(m)
            n.delete(id)
            return n
          })
        } catch (e) {
          spHong = `${maCua(id)}: ${apiErrorText(e, 'không ghi được')}`
          break
        }
      }
      if (spMoi) setSp(spMoi)
      if (spHong) {
        setLoi(`Đã lưu phần trước; mã đi qua chưa ghi được — ${spHong}`)
        return
      }
      setThongBao(
        `Đã lưu ${nhap.label.trim()} lúc ${gio()} — áp cho lần ghi sổ sau, phiếu đã ghi giữ nguyên`,
      )
    } catch (e) {
      // PATCH qua mà PUT hỏng: cấu hình đã ghi, chỉ thứ tự chưa — nói rõ phần nào.
      if (payload) apDung(payload)
      setLoi(
        payload
          ? `Đã lưu cấu hình nhưng chưa đổi được chỗ đứng: ${apiErrorText(e, 'thử lại')}`
          : apiErrorText(e, 'Lưu không được, thử lại'),
      )
    } finally {
      setBusy(false)
    }
  }, [luuWhy, doi, busy, nhap, goc, code, doiCho, codesMoi, apDung, spDoi, maCua])

  const ngungWhy =
    stage.doc_count > 0
      ? `Đã có ${stage.doc_count.toLocaleString('vi-VN')} phiếu — không ngừng dùng được, chỉ bỏ khỏi lộ trình SP`
      : doi.length > 0
        ? 'Lưu hoặc bỏ thay đổi trước'
        : null

  const datDung = useCallback(
    async (active: boolean) => {
      setBusy(true)
      setLoi(null)
      setThongBao(null)
      try {
        const payload = await api<StageConfigPayload>(
          `/api/dept/production/cau-hinh/cong-doan/${encodeURIComponent(code)}`,
          { method: 'PATCH', body: { is_active: active } },
        )
        apDung(payload)
        setHoiNgung(false)
        setThongBao(
          active
            ? `Đã dùng lại ${stage.label} — cột hiện lại ở Lộ trình và Ghi sản lượng`
            : `Đã ngừng dùng ${stage.label} — cột ẩn khỏi Lộ trình và Ghi sản lượng`,
        )
      } catch (e) {
        setLoi(apiErrorText(e, 'Không đổi được, thử lại'))
      } finally {
        setBusy(false)
      }
    },
    [code, stage.label, apDung],
  )

  /* ── ‹ › công đoạn kề (theo thứ tự danh mục, cả ngừng dùng) ── */
  const i = data.stages.findIndex((s) => s.code === code)
  const truoc = i > 0 ? data.stages[i - 1] : null
  const ke = i >= 0 && i < data.stages.length - 1 ? data.stages[i + 1] : null

  return {
    data,
    stage,
    sp,
    spDoi,
    datSp,
    goc,
    nhap,
    sau,
    sauGoc,
    dangDung,
    doi,
    doiKeys,
    viTri,
    mocSau,
    luuWhy,
    thuTuWhy,
    busy,
    loi,
    thongBao,
    mo,
    lat,
    moPhan,
    baoChan,
    hoiNgung,
    setHoiNgung,
    ngungWhy,
    datDung,
    truoc,
    ke,
    labelOf,
    tenTo,
    doiNhap,
    doiMeta,
    tickCore,
    doiSau,
    themTo,
    boTo,
    toggleApCho,
    themORieng,
    suaORieng,
    boORieng,
    themMaLoi,
    suaMaLoi,
    boMaLoi,
    luu,
    huy,
  } as const
}

export type CtCtx = ReturnType<typeof useCongDoanCt>
