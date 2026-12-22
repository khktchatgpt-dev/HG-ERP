'use client'

import { useMemo, useState } from 'react'
import {
  bamO,
  diQua,
  gomTheoMa,
  oDoi,
  trangThaiO,
  type DongLt,
  type HangSp,
  type LoTrinhDong,
} from '@/lib/lo-trinh-sp'
import type { StageConfig } from '@/lib/stage-config'
import { apTheoHoSo, lechHoSo } from '@/lib/lo-trinh-tong'
import type { DinhHinhProps } from '@/app/(san-xuat)/thongke/lsx/[id]/dinh-hinh/dinh-hinh.shared'
import { useDinhHinh } from '@/app/(san-xuat)/thongke/lsx/[id]/dinh-hinh/useDinhHinh'

/** Bỏ dấu + chữ thường — ô Tìm gõ "dan giay" vẫn ra "Dán giấy". */
const bo = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

/**
 * State + xử lý lưới Lộ trình theo SP. Bản nháp và đường Lưu là của `useDinhHinh`
 * (cùng API định hình, ghi ngược hồ sơ SP); hook này chỉ dịch qua lại giữa ô
 * (mã × công đoạn) và lộ trình trên từng dòng bảng chi tiết — lib/lo-trinh-sp.
 */
export function useLoTrinhSp(p: DinhHinhProps, hoSo: Record<string, string[]> = {}) {
  const d = useDinhHinh(p)
  const cfg = p.stageCfg
  const [tim, setTim] = useState('')
  /** Câu báo sau một lần bấm ô không bỏ được hết (đã ghi sổ / công đoạn duy nhất). */
  const [baoO, setBaoO] = useState<string | null>(null)
  const [daLuu, setDaLuu] = useState<string | null>(null)

  // Bản đang có trên lệnh — mốc so "đổi n ô" và chỗ trả dòng về nguyên trạng.
  const gocRows = useMemo<DongLt[]>(
    () =>
      p.initialRows.map((r) => ({
        key: r.id ?? '',
        id: r.id ?? null,
        production_order_line_id: r.production_order_line_id,
        kind: r.kind,
        cluster: r.cluster ?? '',
        group_code: r.group_code,
        stages: r.stages ?? null,
        first_stage: r.first_stage,
        final_stage: r.final_stage,
      })),
    [p.initialRows],
  )
  const gocTheoId = useMemo(
    () =>
      new Map<string, LoTrinhDong>(
        gocRows
          .filter((r) => r.id)
          .map((r) => [
            r.id!,
            { stages: r.stages, first_stage: r.first_stage, final_stage: r.final_stage },
          ]),
      ),
    [gocRows],
  )

  const hangs = useMemo(() => gomTheoMa(p.orderLines, d.rows), [p.orderLines, d.rows])
  const { byLine } = d
  const oCua = useMemo(() => {
    const m = new Map<string, ReturnType<typeof trangThaiO>[]>()
    for (const h of hangs) {
      const rs = h.lineIds.flatMap((id) => byLine.get(id) ?? [])
      m.set(
        h.ma,
        cfg.map((s) => trangThaiO(s, rs, cfg)),
      )
    }
    return m
  }, [hangs, byLine, cfg])
  /** mã → cột hồ sơ SP khai (◐ khi lệnh chưa có). */
  const hsCua = useMemo(() => {
    const m = new Map<string, boolean[]>()
    for (const h of hangs)
      m.set(
        h.ma,
        cfg.map((s) => (hoSo[h.ma] ?? []).includes(s.code)),
      )
    return m
  }, [hangs, cfg, hoSo])
  /** Số ô lệch hồ sơ SP trên lệnh (◐) — nút "Áp theo hồ sơ SP". */
  const nLech = hangs.reduce(
    (n, h) =>
      n + oCua.get(h.ma)!.filter((t, i) => lechHoSo(t, hsCua.get(h.ma)![i])).length,
    0,
  )
  const apHoSo = (chiMa?: string) => {
    if (!d.editable || d.busy) return
    const r = apTheoHoSo(
      hangs
        .filter((h) => !chiMa || h.ma === chiMa)
        .map((h) => ({ lineIds: h.lineIds, hs: hsCua.get(h.ma)! })),
      d.rows,
      cfg,
      { goc: (x) => (x.id ? gocTheoId.get(x.id) : undefined), coSo: d.soO },
    )
    d.patchMany(r.doi)
    setDaLuu(null)
    setBaoO(
      r.so
        ? `Đã áp ${r.so} ô theo hồ sơ SP${chiMa ? ` cho ${chiMa}` : ''} — kiểm lại rồi bấm Lưu lộ trình.`
        : 'Không còn ô nào khác hồ sơ SP để áp.',
    )
  }
  const doi = useMemo(
    () => oDoi(hangs, cfg, gocRows, d.rows),
    [hangs, cfg, gocRows, d.rows],
  )

  const q = bo(tim.trim())
  const hien = q ? hangs.filter((h) => bo(`${h.ma} ${h.ten}`).includes(q)) : hangs
  /** Chân cột: số mã (đang bày) đi qua từng công đoạn. */
  const chan = cfg.map((_, i) => hien.filter((h) => diQua(oCua.get(h.ma)![i])).length)
  const choDinhMuc = hangs.filter((h) => h.chuaBang).length

  const bam = (h: HangSp, s: StageConfig) => {
    if (!d.editable || d.busy) return
    const rs = h.lineIds.flatMap((id) => byLine.get(id) ?? [])
    const r = bamO(s, rs, cfg, {
      goc: (x) => (x.id ? gocTheoId.get(x.id) : undefined),
      coSo: d.soO,
    })
    d.patchMany(r.doi)
    setDaLuu(null)
    const nSo = r.giu.filter((g) => g.ly_do === 'co_so').length
    const nCuoi = r.giu.filter((g) => g.ly_do === 'cuoi_cung').length
    setBaoO(
      nSo || nCuoi
        ? `${h.ma} · ${s.label}: ${[
            nSo > 0 && `${nSo} phần đã ghi sổ ở công đoạn này nên giữ lại`,
            nCuoi > 0 && `${nCuoi} chi tiết khung chỉ còn công đoạn này, không bỏ được`,
          ]
            .filter(Boolean)
            .join(' · ')}`
        : null,
    )
  }

  const nDoi = doi.o.size
  /** Vì sao chưa lưu được (khi ĐÃ có ô đổi) — lỗi bảng chi tiết phải sửa ở màn Bảng chi tiết. */
  const chanLuu = nDoi > 0 && d.luuWhy && d.luuWhy !== 'Chưa đổi gì' ? d.luuWhy : null

  const luu = async () => {
    if (nDoi === 0 || chanLuu) return
    const res = await d.save()
    if (!res) return
    const gio = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    })
    const nhan = res.routes_synced.length
    const chiLenh = new Set(
      [...res.routes_skipped, ...res.routes_missing].map((x) => x.product_code),
    ).size
    setBaoO(null)
    setDaLuu(
      `Đã lưu lúc ${gio}${nhan ? ` · hồ sơ SP nhận lộ trình: ${nhan} mã` : ''}${chiLenh ? ` · ${chiLenh} mã chỉ ghi trên lệnh` : ''}`,
    )
  }
  const boThayDoi = () => {
    d.boThayDoi()
    setBaoO(null)
  }

  return {
    d,
    p,
    cfg,
    tim,
    setTim,
    hangs,
    hien,
    oCua,
    hsCua,
    nLech,
    apHoSo,
    doi,
    nDoi,
    chan,
    choDinhMuc,
    bam,
    luu,
    boThayDoi,
    chanLuu,
    baoO,
    setBaoO,
    daLuu,
  } as const
}

export type LoTrinhSpCtx = ReturnType<typeof useLoTrinhSp>
