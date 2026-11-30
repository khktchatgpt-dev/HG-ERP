'use client'

import { useMemo, useState } from 'react'
import {
  Affected,
  Btn,
  Consequence,
  DateInput,
  Sheet,
  SheetActions,
  TextArea,
  useToast,
} from '@/components/kit'
import { api, apiErrorText } from '@/lib/api'
import { fmtMoney } from '@/lib/po-line'
import { PO_STATUS_LABEL, type PoStatus } from '@/lib/po-status'
import { isMissingEta } from '@/lib/late-risk'
import { isMyPo } from '@/lib/supply-scope'
import { useRouterBao } from '@/lib/tai-trang'
import type { Po } from '@/app/(mua-hang)/mua-hang/don/_lib/po-types'
import { bulkActionsFor, type BulkAction } from './actions'
import { BanGiaoSheet } from './ban-giao-sheet'

/**
 * CHỌN NHIỀU ĐƠN trên màn Đơn mua — bản vẽ `5VRuDBQEeHpNJYefViZZXc`, duyệt Q1–Q7
 * ngày 30/11/2026. Đo 29/11: 72 đơn còn mở (52 nháp), 0 việc làm được ngay trên
 * danh sách — trình GĐ 13 đơn một đợt là mở 13 trang.
 *
 * Khác lần bỏ 17/09: bấm dòng VẪN mở đơn, chỉ ô tích mới chọn; không khay.
 * KHÔNG MỞ ĐƯỜNG GHI MỚI: mỗi việc gọi đúng route từng đơn mà trang đơn gọi
 * (`actions.ts`), tuần tự, đơn nào hỏng thì giữ tích kèm lý do (Q4).
 *
 * Bàn giao (bước 2) đi MỘT route gộp (`pos/reassign`) để người nhận được MỘT chuông (Q6).
 */

export type ChonPerm = {
  /** Admin / `supply.po.manage_any` — thao tác mọi đơn như người phụ trách. */
  manageAny: boolean
  approve: boolean
  /** Người xem là trưởng phòng CƯ? Thiếu = bước trưởng phòng xem không áp. */
  tpToi?: boolean
  /** Đơn chờ duyệt đã có dấu "trưởng phòng đã xem". */
  daXem: string[]
  /** Bàn giao được (trưởng phòng CƯ / GĐ / admin) — cùng hàng rào `posService.reassign`. */
  reassign?: boolean
  /** Người nhận bàn giao: nhân sự có quyền làm đơn mua, đang hoạt động. */
  nhan?: { id: string; name: string }[]
}

const NO_PERM: ChonPerm = { manageAny: false, approve: false, daXem: [] }

type KetQua = { label: string; ok: string[]; loi: { id: string; why: string }[] }

export function useChonNhieu({
  shown,
  pos,
  people,
  meId,
  perm: permIn,
}: {
  shown: Po[]
  /** Cả sổ — đếm số đơn còn mở mỗi người nhận đang giữ. */
  pos: Po[]
  people: { id: string; name: string }[]
  meId: string
  /** Thiếu = người xem không thao tác được đơn (không có ô tích). */
  perm?: ChonPerm
}) {
  const perm = permIn ?? NO_PERM
  const router = useRouterBao()
  const toast = useToast()
  const [tich, setTich] = useState<Set<string>>(() => new Set())
  const [sheet, setSheet] = useState<BulkAction | null>(null)
  const [reason, setReason] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  /** Người nhận đang chọn trong hộp Bàn giao. */
  const [nguoi, setNguoi] = useState('')
  const [ketQua, setKetQua] = useState<KetQua | null>(null)
  /** Nút xám vừa bấm — hiện lý do tại chỗ (Q3). */
  const [xam, setXam] = useState<BulkAction | null>(null)

  const byId = useMemo(() => new Map(shown.map((p) => [p.id, p])), [shown])
  /*
    CHỌN = tích ∩ đang hiện (Q5). Đổi bộ lọc làm một đơn khuất đi thì nó không
    bị động vào — thanh luôn nói đúng số đơn người dùng NHÌN THẤY đã tích.
  */
  const chon = useMemo(() => shown.filter((p) => tich.has(p.id)), [shown, tich])
  const daXem = useMemo(() => new Set(perm.daXem), [perm.daXem])

  const viec = useMemo(
    () =>
      bulkActionsFor(
        chon.map((p) => {
          const minh = isMyPo({ assigned_to: p.assigned_to ?? null, created_by: p.created_by }, meId) // prettier-ignore
          return {
            id: p.id,
            status: p.status as PoStatus,
            own: perm.manageAny || minh,
            noEta: isMissingEta(p) || !p.expected_at,
            tpMinh: minh,
            daXem: daXem.has(p.id),
          }
        }),
        { approve: perm.approve, reassign: perm.reassign, tpToi: perm.tpToi },
      ),
    [chon, meId, perm.manageAny, perm.approve, perm.reassign, perm.tpToi, daXem],
  )

  const code = (id: string) => byId.get(id)?.code ?? id
  const ownerOf = (id: string) => {
    const p = byId.get(id)
    return p ? (p.assigned_to ?? p.created_by ?? null) : null
  }
  /** Số đơn CÒN MỞ mỗi người đang giữ — để chọn người nhận còn rảnh. */
  const giu = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of pos) {
      if (p.status === 'received' || p.status === 'cancelled') continue
      const o = p.assigned_to ?? p.created_by
      if (o) m.set(o, (m.get(o) ?? 0) + 1)
    }
    return m
  }, [pos])
  const set = (id: string, v: boolean) => {
    setKetQua(null)
    setXam(null)
    setTich((s) => {
      const n = new Set(s)
      if (v) n.add(id)
      else n.delete(id)
      return n
    })
  }
  const boChon = (ids: string[]) => {
    setXam(null)
    setTich((s) => {
      const n = new Set(s)
      for (const id of ids) n.delete(id)
      return n
    })
  }
  const caTich = shown.length > 0 && chon.length === shown.length
  const tichHet = (v: boolean) => {
    setKetQua(null)
    setXam(null)
    setTich(v ? new Set(shown.map((p) => p.id)) : new Set())
  }

  function bam(v: BulkAction) {
    if (v.blocked) return setXam(xam?.action.id === v.action.id ? null : v)
    setXam(null)
    setReason('')
    setDate('')
    setNguoi('')
    setSheet(v)
  }

  const sheetInvalid =
    sheet != null &&
    ((sheet.action.needReason && reason.trim().length < (sheet.action.minReason ?? 1)) ||
      (sheet.action.needDate && !date) ||
      (sheet.action.needPerson && !nguoi))

  async function chay() {
    if (!sheet) return
    setBusy(true)
    const ok: string[] = []
    const loi: KetQua['loi'] = sheet.skip.map((s) => ({ id: s.id, why: s.why }))
    if (sheet.action.id === 'reassign') {
      // MỘT lượt gọi → MỘT chuông cho người nhận. Đơn đã của chính người đó thì bỏ qua.
      const da = sheet.run.filter((r) => ownerOf(r.id) === nguoi).map((r) => r.id)
      for (const id of da) loi.push({ id, why: 'đã do chính người này phụ trách' })
      const ids = sheet.run.map((r) => r.id).filter((id) => !da.includes(id))
      try {
        if (ids.length > 0) {
          const r = await api<{ ok: { id: string }[]; loi: { id: string; why: string }[] }>('/api/dept/supply/pos/reassign', { method: 'POST', body: { ids, user_id: nguoi } }) // prettier-ignore
          ok.push(...r.ok.map((x) => x.id))
          loi.push(...r.loi)
        }
      } catch (e) {
        for (const id of ids) loi.push({ id, why: apiErrorText(e) })
      }
    } else
      // TUẦN TỰ, không song song: hàng rào server đọc rồi ghi từng đơn; bắn 20 lượt
      // cùng lúc thì lỗi 409 / quá tải lẫn vào lỗi nghiệp vụ, người dùng không gỡ được.
      for (const r of sheet.run) {
        try {
          for (const c of r.action.build!({ id: r.id, reason: reason.trim(), date }))
            await api(c.path, { method: c.method, body: c.body })
          ok.push(r.id)
        } catch (e) {
          loi.push({ id: r.id, why: apiErrorText(e) })
        }
      }
    boChon(ok) // Q4: xong thì bỏ tích, hỏng / bỏ qua thì giữ tích
    setKetQua({ label: sheet.action.done ?? sheet.action.label, ok, loi })
    setBusy(false)
    setSheet(null)
    const ten =
      sheet.action.id === 'reassign'
        ? ` cho ${perm.nhan?.find((u) => u.id === nguoi)?.name ?? ''}`
        : ''
    if (ok.length > 0) toast.success(`${sheet.action.done} ${ok.length} đơn${ten}`)
    if (ok.length === 0) toast.error(`Không đơn nào làm được: ${sheet.action.label}`)
    router.refresh()
  }

  function xuat() {
    window.open(`/api/dept/supply/pos/export-list?ids=${chon.map((p) => p.id).join(',')}`, '_blank') // prettier-ignore
  }

  return {
    tick: { on: (id: string) => tich.has(id), set },
    chon,
    viec,
    caTich,
    tichHet,
    boChon,
    bam,
    xam,
    sheet,
    setSheet,
    reason,
    setReason,
    date,
    setDate,
    busy,
    sheetInvalid,
    chay,
    xuat,
    ketQua,
    setKetQua,
    code,
    po: (id: string) => byId.get(id),
    nguoi,
    setNguoi,
    ownerOf,
    giu,
    tenNguoi: (id: string | null) => (id ? (people.find((u) => u.id === id)?.name ?? perm.nhan?.find((u) => u.id === id)?.name ?? 'người khác') : 'chưa giao ai'), // prettier-ignore
    nhan: perm.nhan ?? [],
  } as const
}

export type ChonCtx = ReturnType<typeof useChonNhieu>

const lst = (ids: string[], code: (id: string) => string, max = 4) =>
  ids.slice(0, max).map(code).join(' · ') +
  (ids.length > max ? ` · +${ids.length - max}` : '')

/** Tiền đơn đã chọn, cộng riêng từng loại tiền như chân bảng — không quy đổi. */
function tienChon(chon: Po[]) {
  const m: Record<string, number> = {}
  for (const p of chon) if (p.status !== 'cancelled') m[p.currency] = (m[p.currency] ?? 0) + (p.total ?? 0) // prettier-ignore
  return Object.entries(m)
    .filter(([, v]) => v > 0)
    .map(([c, v]) => `${fmtMoney(v, c)} ${c === 'VND' ? 'đ' : c}`)
    .join(' · ')
}

/** Nhịp xám của nút không làm được: trông như nút khoá nhưng VẪN bấm được để nghe lý do. */
const XAM =
  'border-[var(--line-faint)] bg-[var(--surface-raised)] font-normal text-[var(--ink-3)] hover:border-[var(--line)] hover:bg-[var(--surface-raised)]'

/**
 * THANH CHỌN (Q1) — chỉ hiện khi tích ≥ 1 đơn, chen giữa hàng lọc và bảng. Kèm
 * hai dòng phụ: đơn sẽ bị bỏ qua (vàng) / lý do nút xám, và kết quả lượt vừa chạy.
 */
export function ThanhChon({ d }: { d: ChonCtx }) {
  const { chon, viec } = d
  if (chon.length === 0 && !d.ketQua) return null
  const steps = [...new Set(chon.map((p) => PO_STATUS_LABEL[p.status as PoStatus] ?? p.status))] // prettier-ignore
  const dem = new Map<string, number>()
  for (const p of chon) {
    const s = PO_STATUS_LABEL[p.status as PoStatus] ?? p.status
    dem.set(s, (dem.get(s) ?? 0) + 1)
  }
  // Dòng vàng: đơn BỎ QUA của việc đầu tiên còn làm được (khung 1 của bản vẽ).
  const boQua = viec.find((v) => !v.blocked && v.skip.length > 0)
  const tien = tienChon(chon)
  const kq = d.ketQua
  return (
    <div className="border-t border-[var(--line)]">
      {chon.length > 0 && (
        <div
          className="flex min-h-10 flex-wrap items-center gap-2 bg-[var(--act-wash)] px-3 py-1"
          role="region"
          aria-label="Việc với các đơn đã chọn"
        >
          <span className="text-k-sm mr-2">
            <b>Đã chọn {chon.length} đơn</b>
            {d.caTich && ' (tất cả đơn đang hiện)'}
            {tien && <span className="num"> · {tien}</span>}
            <span className="text-[var(--ink-3)]">
              {' · '}
              {steps.length === 1
                ? `cùng bước ${steps[0]}`
                : `lẫn ${steps.length} bước: ${[...dem].map(([s, n]) => `${s} ${n}`).join(' · ')}`}
            </span>
          </span>
          {viec.map((v, i) => {
            const n = v.run.length
            const la = !v.blocked && i === viec.findIndex((x) => !x.blocked)
            return (
              <Btn
                key={v.action.id}
                primary={la}
                className={v.blocked ? XAM : undefined}
                aria-expanded={v.blocked ? d.xam?.action.id === v.action.id : undefined}
                title={v.blocked}
                onClick={() => d.bam(v)}
              >
                {v.action.label}
                {!v.blocked && n !== chon.length && ` (${n})`}
              </Btn>
            )
          })}
          <Btn
            icon="excel"
            onClick={d.xuat}
            title={`Xuất ${chon.length} đơn đã chọn ra Excel`}
          >
            Xuất {chon.length} đơn
          </Btn>
          <button
            type="button"
            className="text-k-sm ml-auto font-semibold text-[var(--act)] hover:underline"
            onClick={() => d.tichHet(false)}
          >
            Bỏ chọn
          </button>
        </div>
      )}
      {d.xam && chon.length > 0 && (
        <div
          className="text-k-sm flex flex-wrap items-center gap-3 border-t border-[var(--line-faint)] bg-[var(--surface-raised)] px-3 py-1.5"
          role="status"
          aria-label="Vì sao nút xám"
        >
          <span>
            <b>{d.xam.action.label}</b>: {d.xam.blocked}
            {d.xam.lack.length > 0 && (
              <>
                {' '}
                — <span className="num">{lst(d.xam.lack, d.code)}</span>
              </>
            )}
          </span>
          {d.xam.lack.length > 0 && d.xam.lack.length < chon.length && (
            <button
              type="button"
              className="font-semibold text-[var(--act)] hover:underline"
              onClick={() => d.boChon(d.xam!.lack)}
            >
              Bỏ chọn{' '}
              {d.xam.lack.length === 1
                ? d.code(d.xam.lack[0])
                : `${d.xam.lack.length} đơn này`}
            </button>
          )}
        </div>
      )}
      {!d.xam && boQua && chon.length > 0 && (
        <div
          className="text-k-sm flex flex-wrap items-center gap-3 border-t border-[var(--line-faint)] bg-[var(--warn-wash)] px-3 py-1.5"
          role="status"
          aria-label="Đơn bị bỏ qua"
        >
          <span>
            <b>
              {boQua.action.label}: bỏ qua {boQua.skip.length}
            </b>{' '}
            —{' '}
            {boQua.skip.length === 1 ? (
              <>
                <span className="num">{d.code(boQua.skip[0].id)}</span>{' '}
                {boQua.skip[0].why}
              </>
            ) : (
              <span className="num">
                {lst(
                  boQua.skip.map((s) => s.id),
                  d.code,
                )}
              </span>
            )}
          </span>
          <button
            type="button"
            className="font-semibold text-[var(--act)] hover:underline"
            onClick={() => d.boChon(boQua.skip.map((s) => s.id))}
          >
            Bỏ chọn {boQua.skip.length === 1 ? 'đơn này' : `${boQua.skip.length} đơn này`}
          </button>
        </div>
      )}
      {kq && (
        <div
          className={`text-k-sm flex flex-wrap items-center gap-3 border-t border-[var(--line-faint)] px-3 py-1.5 ${kq.ok.length > 0 ? 'bg-[var(--done-wash)]' : 'bg-[var(--warn-wash)]'}`}
          role="status"
          aria-label="Kết quả lượt vừa chạy"
        >
          <span>
            <b>
              Xong {kq.ok.length}/{kq.ok.length + kq.loi.length}
            </b>
            {kq.ok.length > 0 && (
              <>
                {' '}
                — {kq.label} <span className="num">{lst(kq.ok, d.code, 6)}</span>
              </>
            )}
            {kq.loi.map((l) => (
              <span key={l.id} className="block">
                Còn tích <span className="num">{d.code(l.id)}</span>: {l.why}
              </span>
            ))}
          </span>
          <button
            type="button"
            className="ml-auto font-semibold text-[var(--act)] hover:underline"
            onClick={() => d.setKetQua(null)}
          >
            Đóng
          </button>
        </div>
      )}
    </div>
  )
}

/** Hộp hỏi thêm trước khi chạy — cùng ô ngày / lý do như hộp ở trang đơn. */
export function ChonSheet({ d }: { d: ChonCtx }) {
  const s = d.sheet
  if (!s) return null
  if (s.action.id === 'reassign') return <BanGiaoSheet d={d} />
  const a = s.action
  const n = s.run.length
  return (
    <Sheet
      open
      onClose={() => !d.busy && d.setSheet(null)}
      title={`${a.label} · ${n} đơn`}
      subtitle={s.skip.length > 0 ? `Bỏ qua ${s.skip.length} đơn không làm được — vẫn để tích sau khi chạy.` : undefined} // prettier-ignore
      stakes={a.stakes}
      footer={
        <SheetActions
          stakes={a.stakes}
          busy={d.busy}
          onCancel={() => d.setSheet(null)}
          onConfirm={() => void d.chay()}
          cancelLabel="Thôi"
          confirmLabel={`${a.confirmLabel ?? a.label} · ${n} đơn`}
          disabled={d.sheetInvalid}
        />
      }
    >
      {a.consequence && <Consequence>{a.consequence}</Consequence>}
      {a.needDate && (
        <label className="mb-3 block">
          <span className="text-k-label mb-1 block font-bold tracking-[.07em] text-[var(--ink-3)] uppercase">
            Ngày giao mới (áp cho cả {n} đơn)
          </span>
          <DateInput value={d.date} onChange={d.setDate} label="Ngày giao mới" />
        </label>
      )}
      {(a.needReason || a.optReason) && (
        <label className="mb-3 block">
          <span className="text-k-label mb-1 block font-bold tracking-[.07em] text-[var(--ink-3)] uppercase">
            {a.reasonLabel}
          </span>
          <TextArea value={d.reason} onChange={d.setReason} rows={3} />
          <span className="text-k-sm mt-1 block leading-relaxed text-[var(--ink-3)]">
            {a.reasonHint} Một câu ghi cho cả {n} đơn.
          </span>
        </label>
      )}
      {d.sheetInvalid && (
        <p className="text-k-sm mb-3 font-semibold text-[var(--warn)]">
          {a.needDate && !d.date
            ? 'Chọn ngày giao mới trước đã.'
            : 'Viết một câu — người sau đọc để khỏi hỏi lại.'}
        </p>
      )}
      <Affected
        max={10}
        items={s.run.map((r) => {
          const p = d.po(r.id)
          return { code: d.code(r.id), label: p?.supplier_name, amount: p?.total ? `${fmtMoney(p.total, p.currency)} ${p.currency === "VND" ? "đ" : p.currency}` : undefined } // prettier-ignore
        })}
      />
    </Sheet>
  )
}
