'use client'

import { useMemo, useState } from 'react'
import {
  Btn,
  Grid,
  GridBody,
  GridHead,
  GridRow,
  Pick,
  Sheet,
  SheetActions,
  Tag,
  Td,
  TextArea,
  Th,
} from '@/components/kit'
import { api, apiErrorText } from '@/lib/api'
import type { PoMaterial } from '@/lib/po-material.types'
import {
  PASTE_ROLE_LABEL,
  parsePoPaste,
  sameUnit,
  type PasteRole,
  type PastedPoLine,
  type PoPasteResult,
} from '@/lib/po-paste'
import { FREE_LINE_TEMPLATES, type PoTemplate } from '@/lib/po-template'
import {
  HAI_GIA,
  lineAmount,
  newLine,
  type Line,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import {
  dongTuDan,
  dongTuDoTuDan,
  giaKhacDv,
  lechTien,
  tienKhop,
} from '@/app/(mua-hang)/mua-hang/don/_lib/dan-excel'
import { money } from './don-chung-tu.shared'

/**
 * DÁN TỪ EXCEL — hai nhịp: (1) dán, thấy ngay máy hiểu từng cột là gì và sửa được;
 * (2) khớp mã, soát, vào đơn. Không nuốt dòng nào im lặng, và tiền đọc được phải
 * đối chiếu với tổng ghi trên tờ (25/12/2026 — tờ Trung Nam từng bị đọc GIÁ thành SL).
 */
type MatchResult = { match: PoMaterial | null; candidates: PoMaterial[]; confidence: 'code' | 'sure' | 'fuzzy' | null } // prettier-ignore
type PasteRow = {
  pasted: PastedPoLine
  result: MatchResult
  choice: 'skip' | 'free' | number
}

/** Dòng đơn đã dựng xong — màn chỉ việc nối vào lưới. */
export type PasteConfirm = { lines: Line[] }

const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
const VAI = Object.entries(PASTE_ROLE_LABEL) as [PasteRole, string][]

export function DanExcelSheet({
  template,
  currency,
  onClose,
  onConfirm,
}: {
  template: PoTemplate
  currency: string
  onClose: () => void
  onConfirm: (picked: PasteConfirm) => void
}) {
  /** Mẫu gỗ / gia công: dòng không khớp được chuyển thành dòng tự gõ. */
  const allowFree = FREE_LINE_TEMPLATES.includes(template)
  const [text, setText] = useState('')
  const [roles, setRoles] = useState<Record<number, PasteRole | null>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rows, setRows] = useState<PasteRow[] | null>(null)

  const doc = useMemo(
    () => parsePoPaste(text, 100, { currency, giaQuyDoi: !!HAI_GIA[template], roles }),
    [text, currency, template, roles],
  )

  /** Một vai một cột (trừ Ghi chú): chọn vai cho cột này thì cột đang giữ vai đó nhả ra. */
  const doiVai = (i: number, role: PasteRole | null) =>
    setRoles((m) => {
      const next = { ...m, [i]: role }
      if (role && role !== 'note') {
        doc.cols.forEach((c, j) => {
          if (j !== i && c.role === role) next[j] = null
        })
      }
      return next
    })

  async function analyze() {
    if (doc.lines.length === 0) {
      setErr('Không đọc được dòng nào. Dán vùng bảng từ Excel có cột tên hàng (SL, giá nếu có).') // prettier-ignore
      return
    }
    setBusy(true)
    setErr(null)
    try {
      const { results } = await api<{ results: MatchResult[] }>('/api/dept/supply/po-materials/match', { method: 'POST', body: { items: doc.lines.map((l) => ({ name: l.name.slice(0, 200), code: l.code?.slice(0, 60) })) } }) // prettier-ignore
      setRows(
        doc.lines.map((pasted, i) => {
          const r = results[i]
          const idx = r.match ? Math.max(0, r.candidates.findIndex((c) => c.id === r.match!.id)) : -1 // prettier-ignore
          const candidates = r.match && r.candidates.length === 0 ? [r.match] : r.candidates // prettier-ignore
          return { pasted, result: { ...r, candidates }, choice: r.match ? idx : 'skip' }
        }),
      )
    } catch (e) {
      setErr(`Khớp mã thất bại: ${apiErrorText(e)}`)
    } finally {
      setBusy(false)
    }
  }

  /** Dòng đơn của từng dòng tờ; null = chưa chọn mã, sẽ không vào đơn. */
  const dong = useMemo(
    () =>
      (rows ?? []).map((r): Line | null => {
        if (r.choice === 'skip') return null
        if (r.choice === 'free') return dongTuDoTuDan(template, r.pasted)
        const m = r.result.candidates[r.choice]
        return m ? dongTuDan(template, newLine(template, m), r.pasted) : null
      }),
    [rows, template],
  )
  const vao = dong.filter((l): l is Line => l != null)
  const tienVao = vao.reduce((s, l) => s + lineAmount(template, l), 0)
  const lech = dong.filter((l, i) => l && lechTien(template, l, rows![i].pasted, currency) != null).length // prettier-ignore
  const fuzzy = (rows ?? []).filter((r) => r.result.confidence === 'fuzzy' && r.choice !== 'skip').length // prettier-ignore
  const none = dong.length - vao.length

  return (
    <Sheet
      open
      onClose={onClose}
      width={960}
      title="Dán từ Excel"
      subtitle="Dán cả bảng trên tờ, kèm hàng tiêu đề và dòng tổng. Máy đọc cột, khớp mã, bạn soát rồi vào đơn một lượt."
      footer={
        rows ? (
          <>
            <Btn icon="quayLai" onClick={() => setRows(null)}>
              Sửa cột / dán lại
            </Btn>
            <SheetActions
              busy={busy}
              disabled={vao.length === 0}
              onCancel={onClose}
              onConfirm={() => {
                onConfirm({ lines: vao })
                onClose()
              }}
              confirmLabel={`Thêm ${vao.length} dòng vào đơn`}
            />
          </>
        ) : (
          <SheetActions busy={busy} disabled={doc.lines.length === 0} onCancel={onClose} onConfirm={() => void analyze()} confirmLabel={doc.lines.length ? `Khớp mã ${doc.lines.length} dòng` : 'Khớp mã'} /> // prettier-ignore
        )
      }
    >
      {!rows ? (
        <>
          <TextArea
            value={text}
            onChange={(v) => {
              setText(v)
              setRoles({})
              setErr(null)
            }}
            rows={text.trim() ? 4 : 12}
            placeholder={'Tên hàng\tSố lượng\tĐơn giá\nThép hộp 40x40x1.2\t2000\t18000\nSơn tĩnh điện đen\t120\t80000'} // prettier-ignore
          />
          {text.trim() ? (
            <CotTrenTo doc={doc} currency={currency} onDoi={doiVai} />
          ) : (
            <p className="text-k-sm mt-2 text-[var(--ink-3)]">
              Số kiểu Việt (1.234,5) và kiểu Anh (1,234.5) đều đọc được. Tờ có cả giá USD
              và VND thì lấy cột đúng tiền của đơn ({currency}).
            </p>
          )}
          {err && <p className="k-t-stop text-k-sm mt-2">{err}</p>}
        </>
      ) : (
        <>
          <div className="text-k-sm mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[var(--ink-2)]">
            <span>
              Vào đơn <b className="num">{vao.length}</b>/{rows.length} dòng ·{' '}
              <b className="num">{money(tienVao, currency)}</b>
              {doc.total != null && <> · tờ ghi {money(doc.total, currency)}</>}
            </span>
            {none > 0 && (
              <span className="k-t-stop">
                <b className="num">{none}</b> dòng chưa có mã, sẽ không vào đơn
              </span>
            )}
            {lech > 0 && (
              <span className="k-t-stop">
                <b className="num">{lech}</b> dòng lệch tiền với tờ
              </span>
            )}
            {fuzzy > 0 && (
              <span className="k-t-warn">
                <b className="num">{fuzzy}</b> dòng máy đề cử, soát lại
              </span>
            )}
          </div>
          <Grid minWidth={860}>
            <GridHead>
              <Th>Trên tờ</Th>
              <Th num width={70}>
                SL
              </Th>
              <Th num width={90}>
                Giá
              </Th>
              <Th num width={120}>
                Tiền trên tờ
              </Th>
              <Th width={70}>Khớp</Th>
              <Th>Vật tư trong danh mục</Th>
            </GridHead>
            <GridBody>
              {rows.map((r, i) => {
                const p = r.pasted
                const l = dong[i]
                const tone = r.result.confidence === 'fuzzy' ? 'warn' : r.result.confidence ? 'done' : 'neutral' // prettier-ignore
                const label = r.result.confidence === 'code' ? 'theo mã' : r.result.confidence === 'sure' ? 'chắc' : r.result.confidence === 'fuzzy' ? 'đề cử' : 'không' // prettier-ignore
                const app = l ? lechTien(template, l, p, currency) : null
                const khacDvt = !!l && !sameUnit(p.unit, l.unit)
                const phu = [p.product ?? p.code, p.spec, p.grade].filter(Boolean)
                return (
                  <GridRow key={i}>
                    <Td>
                      {p.name}
                      {phu.length > 0 && (
                        <span className="text-k-sm block text-[var(--ink-3)]">
                          {phu.join(' · ')}
                        </span>
                      )}
                    </Td>
                    <Td num>
                      {p.qty != null ? num(p.qty) : '—'}
                      {khacDvt && (
                        <span className="k-t-warn text-k-sm block">
                          tờ {p.unit}, mã {l.unit}
                        </span>
                      )}
                    </Td>
                    <Td num>
                      {p.price != null ? num(p.price) : '—'}
                      {l && p.price != null && giaKhacDv(template, l.unit, p) && (
                        <span className="k-t-warn text-k-sm block">
                          giá /{p.pricePer}, chưa lấy
                        </span>
                      )}
                    </Td>
                    <Td num>
                      {p.amount != null ? num(p.amount) : '—'}
                      {app != null && (
                        <span className="k-t-stop text-k-sm block">
                          đơn tính {num(app)}
                        </span>
                      )}
                    </Td>
                    <Td>
                      <Tag tone={tone}>{label}</Tag>
                    </Td>
                    <Td>
                      <Pick
                        width={270}
                        label={`Chọn mã cho ${p.name}`}
                        value={String(r.choice)}
                        onChange={(v) => setRows((rs) => rs!.map((x, j) => (j === i ? { ...x, choice: v === 'skip' || v === 'free' ? v : Number(v) } : x)))} // prettier-ignore
                        options={[
                          ...r.result.candidates.map((c, k) => ({ value: String(k), label: `${c.code} · ${c.name} · ${c.unit}` })), // prettier-ignore
                          ...(allowFree
                            ? [
                                {
                                  value: 'free',
                                  label: '— dòng tự gõ (giữ tên trên tờ) —',
                                },
                              ]
                            : []),
                          { value: 'skip', label: '— bỏ dòng này —' },
                        ]}
                      />
                    </Td>
                  </GridRow>
                )
              })}
            </GridBody>
          </Grid>
        </>
      )}
    </Sheet>
  )
}

/** Nhịp 1: máy hiểu mỗi cột là gì, kèm vài dòng đầu để đối chiếu bằng mắt. */
function CotTrenTo({
  doc,
  currency,
  onDoi,
}: {
  doc: PoPasteResult
  currency: string
  onDoi: (i: number, role: PasteRole | null) => void
}) {
  const tong = doc.lines.reduce((s, l) => s + (l.amount ?? 0), 0)
  const coTien = doc.lines.some((l) => l.amount != null)
  const thieu = (['qty', 'price'] as const).filter((r) => !doc.cols.some((c) => c.role === r)) // prettier-ignore
  return (
    <div className="mt-3">
      <div className="text-k-sm mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[var(--ink-2)]">
        <span>
          Đọc được <b className="num">{doc.lines.length}</b> dòng hàng
          {doc.skipped > 0 && <>, bỏ {doc.skipped} dòng tổng / trống</>}
        </span>
        {doc.total != null &&
          coTien &&
          (tienKhop(tong, doc.total, currency) ? (
            <span className="k-t-done">
              Cộng các dòng khớp tổng trên tờ: {money(doc.total, currency)}
            </span>
          ) : (
            <span className="k-t-stop">
              Cộng các dòng {money(tong, currency)}, tờ ghi {money(doc.total, currency)}.
              Thiếu dòng hoặc sai cột
            </span>
          ))}
        {!doc.headerDetected && (
          <span className="k-t-warn">
            Không thấy hàng tiêu đề, máy đang đoán cột. Xem lại bên dưới
          </span>
        )}
        {doc.giaKhacTien && (
          <span className="k-t-stop">
            Giá trên tờ là {doc.priceCurrency}, đơn đang để {currency}: chưa lấy giá. Đổi
            ô Tiền ở đầu đơn nếu đặt bằng {doc.priceCurrency}
          </span>
        )}
        {thieu.length > 0 && !doc.giaKhacTien && (
          <span className="k-t-warn">
            Chưa thấy cột {thieu.map((r) => PASTE_ROLE_LABEL[r].toLowerCase()).join(', ')}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-4 pb-2">
        {doc.cols.map((c, i) =>
          !c.header && !c.role && !c.mau.length ? null : (
            <div
              key={i}
              className={`w-[128px] flex-none border-l border-[var(--hair)] pl-2 ${c.role ? '' : 'text-[var(--ink-3)]'}`}
            >
              <div className="text-k-sm mb-1 truncate" title={c.header}>
                {c.header || `Cột ${i + 1}`}
              </div>
              <Pick
                label={`Cột ${c.header || i + 1} là gì`}
                width={118}
                value={c.role ?? ''}
                onChange={(v) => onDoi(i, (v || null) as PasteRole | null)}
                options={[
                  { value: '', label: '— không lấy —' },
                  ...VAI.map(([value, label]) => ({ value, label })),
                ]}
              />
              {c.mau.map((m, k) => (
                <div key={k} className="text-k-sm mt-1 truncate" title={m}>
                  {m || '·'}
                </div>
              ))}
            </div>
          ),
        )}
      </div>
    </div>
  )
}
