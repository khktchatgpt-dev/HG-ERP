'use client'

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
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
import { traiCo } from '@/lib/khop-co'
import type { PoMaterial } from '@/lib/po-material.types'
import {
  PASTE_ROLE_LABEL,
  parsePoPaste,
  sameUnit,
  type PasteRole,
  type PastedPoLine,
  type PoPasteResult,
} from '@/lib/po-paste'
import { FREE_LINE_TEMPLATES, PO_TEMPLATE_META, type PoTemplate } from '@/lib/po-template'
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
import {
  dvtLa,
  maMoiTuDong,
  thanMaMoi,
  thieuGi,
  type MaMoi,
} from '@/app/(mua-hang)/mua-hang/don/_lib/ma-moi'
import { invalidateMaterialPickCache } from '@/components/supply/MaterialPicker'
import type { MaterialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'
import { KhaiMaMoi, NhomPick, TAX_RONG, TimMaKhac, taoMotMa } from './dan-excel-ma-moi'
import { money } from './don-chung-tu.shared'
import { Download } from 'lucide-react'
import { TonTrongHopDan, useTonKhiMua, type DonDeDocTon } from './ton-vat-tu'

/**
 * DÁN TỪ EXCEL — hai nhịp: (1) dán, thấy ngay máy hiểu từng cột là gì và sửa được;
 * (2) khớp mã, soát, vào đơn. Không nuốt dòng nào im lặng, và tiền đọc được phải
 * đối chiếu với tổng ghi trên tờ (25/12/2026 — tờ Trung Nam từng bị đọc GIÁ thành SL).
 */
type MatchResult = { match: PoMaterial | null; candidates: PoMaterial[]; confidence: 'code' | 'sure' | 'fuzzy' | null; dungCo?: number } // prettier-ignore
type PasteRow = {
  pasted: PastedPoLine
  result: MatchResult
  choice: Choice
  /** Mã mới đang khai; giữ lại khi đổi qua lựa chọn khác rồi quay về. */
  moi: MaMoi
  loi?: string
  /** Id mã vừa tạo từ dòng này — hiện nhãn "mã mới". */
  vuaTao?: string
}
type Choice = 'skip' | 'free' | 'moi' | 'tim' | number

/** Dòng đơn đã dựng xong — màn chỉ việc nối vào lưới. */
export type PasteConfirm = { lines: Line[] }

/** Có mã đúng tên đúng cỡ nhưng hơn một: người soạn chọn, đừng mở mã mới hàng loạt. */
const phaiChon = (r: PasteRow) =>
  r.choice === 'skip' && !r.result.match && !r.vuaTao && (r.result.dungCo ?? 0) > 1
const chuaCoMa = (r: PasteRow) =>
  r.choice === 'skip' && !r.result.match && !r.vuaTao && !phaiChon(r)
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
const VAI = Object.entries(PASTE_ROLE_LABEL) as [PasteRole, string][]

const taiNhom = () => api<MaterialTaxonomy>('/api/dept/warehouse/material-taxonomy').catch(() => null) // prettier-ignore

export function DanExcelSheet({
  template,
  currency,
  don,
  onClose,
  onConfirm,
}: {
  template: PoTemplate
  currency: string
  /** Đơn đang soạn — để đọc tồn, hàng đang về (không tính chính đơn này). */
  don: DonDeDocTon
  onClose: () => void
  onConfirm: (picked: PasteConfirm) => void
}) {
  /** Mẫu gỗ / gia công: dòng không khớp được chuyển thành dòng tự gõ. */
  const allowFree = FREE_LINE_TEMPLATES.includes(template)
  const ton = useTonKhiMua(don)
  const [text, setText] = useState('')
  const [roles, setRoles] = useState<Record<number, PasteRole | null>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [rows, setRows] = useState<PasteRow[] | null>(null)
  const [tax, setTax] = useState<MaterialTaxonomy>(TAX_RONG)
  const [daSoat, setDaSoat] = useState(false)
  // Tải sẵn lúc mở hộp: lượt này có khi 6 giây, chờ tới lúc bấm "Khớp mã" mới tải là đứng hộp.
  const nhomSan = useRef<ReturnType<typeof taiNhom> | null>(null)
  useEffect(() => {
    nhomSan.current ??= taiNhom()
  }, [])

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
      // Danh sách nhóm / ĐVT chỉ cần cho dòng phải mở mã: hỏng thì vẫn khớp mã được.
      const { results } = await api<{ results: MatchResult[] }>('/api/dept/supply/po-materials/match', { method: 'POST', body: { items: doc.lines.map((l) => ({ name: l.name.slice(0, 200), code: l.code?.slice(0, 60), spec: l.spec?.slice(0, 200), unit: l.unit?.slice(0, 60) })) } }) // prettier-ignore
      const nhom = (await nhomSan.current) ?? (await taiNhom()) ?? TAX_RONG
      setTax(nhom)
      setDaSoat(false)
      setRows(
        doc.lines.map((pasted, i) => {
          const r = results[i]
          const idx = r.match ? Math.max(0, r.candidates.findIndex((c) => c.id === r.match!.id)) : -1 // prettier-ignore
          const candidates = r.match && r.candidates.length === 0 ? [r.match] : r.candidates // prettier-ignore
          return {
            pasted,
            result: { ...r, candidates },
            choice: r.match ? idx : 'skip',
            moi: maMoiTuDong(template, pasted, candidates, nhom),
          }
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
        if (r.choice === 'skip' || r.choice === 'moi' || r.choice === 'tim') return null
        if (r.choice === 'free') return dongTuDoTuDan(template, r.pasted)
        const m = r.result.candidates[r.choice]
        return m ? dongTuDan(template, newLine(template, m, currency), r.pasted) : null
      }),
    [rows, template, currency],
  )
  const vao = dong.filter((l): l is Line => l != null)
  const tienVao = vao.reduce((s, l) => s + lineAmount(template, l), 0)
  const lech = dong.filter((l, i) => l && lechTien(template, l, rows![i].pasted, currency) != null).length // prettier-ignore
  const fuzzy = (rows ?? []).filter((r) => r.result.confidence === 'fuzzy' && r.choice !== 'skip').length // prettier-ignore
  const none = (rows ?? []).filter((r, i) => !dong[i] && r.choice !== 'moi').length
  const chuaMa = (rows ?? []).filter(chuaCoMa).length
  const canChon = (rows ?? []).filter(phaiChon).length
  const cho = (rows ?? []).filter((r) => r.choice === 'moi')
  const thieu = cho.filter((r) => thieuGi(r.moi).length > 0).length
  /** Dòng phải nhìn lại trước khi mở mã: đang có mã gần giống, hoặc ĐVT lạ. */
  const canSoat = cho.filter((r) => r.result.candidates.length > 0 || dvtLa(r.moi, tax)).length // prettier-ignore

  const sua = (i: number, patch: Partial<PasteRow>) =>
    setRows((rs) => rs!.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  /** Đưa một mã vào danh sách chọn của dòng rồi chọn nó. */
  const nhanMa = (r: PasteRow, m: PoMaterial, them: Partial<PasteRow> = {}): PasteRow => {
    const k = r.result.candidates.findIndex((c) => c.id === m.id)
    const candidates = k < 0 ? [...r.result.candidates, m] : r.result.candidates
    return { ...r, ...them, loi: undefined, result: { ...r.result, candidates }, choice: k < 0 ? candidates.length - 1 : k } // prettier-ignore
  }
  function khaiHet() {
    setDaSoat(false)
    setRows((rs) => rs!.map((r) => (chuaCoMa(r) ? { ...r, choice: 'moi' } : r)))
  }

  /** Tạo lần lượt — số mã cấp nối tiếp theo nhóm nên không gửi song song. */
  async function taoMa() {
    if (busy || !rows) return
    setBusy(true)
    setErr(null)
    const xong = new Map<number, string>()
    const hong = new Map<number, string>()
    for (const [i, r] of rows.entries()) {
      if (r.choice !== 'moi') continue
      const kq = await taoMotMa(thanMaMoi(template, r.moi, r.pasted, tax))
      if ('id' in kq) xong.set(i, kq.id)
      else hong.set(i, kq.loi)
    }
    invalidateMaterialPickCache()
    try {
      const ids = [...new Set(xong.values())]
      const { materials } = ids.length
        ? await api<{ materials: PoMaterial[] }>(`/api/dept/supply/po-materials?ids=${ids.join(',')}`) // prettier-ignore
        : { materials: [] }
      setRows(
        rows.map((r, i) => {
          const m = materials.find((x) => x.id === xong.get(i))
          return m ? nhanMa(r, m, { vuaTao: m.id }) : { ...r, loi: hong.get(i) }
        }),
      )
      if (hong.size) setErr(`${hong.size} mã chưa tạo được, xem lý do ở từng dòng`)
    } catch (e) {
      // Mã đã nằm trong danh mục; bấm lại thì máy chủ trả đúng mã đó, không mở trùng.
      setErr(`Đã tạo ${xong.size} mã nhưng chưa đọc lại được (${apiErrorText(e)}). Bấm lại lần nữa`) // prettier-ignore
    } finally {
      setBusy(false)
    }
  }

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
              disabled={
                cho.length ? thieu > 0 || (canSoat > 0 && !daSoat) : vao.length === 0
              }
              onCancel={onClose}
              onConfirm={() => {
                if (cho.length) return void taoMa()
                onConfirm({ lines: vao })
                onClose()
              }}
              confirmLabel={
                cho.length
                  ? `Tạo ${cho.length} mã mới`
                  : `Thêm ${vao.length} dòng vào đơn`
              }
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
          {!text.trim() && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                href={`/api/dept/supply/pos/mau-dan?template=${template}&currency=${currency}`}
                download
                className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--surface-card)] px-3 text-[13px] font-semibold text-[var(--ink)] hover:border-[var(--act)]"
              >
                <Download size={15} strokeWidth={1.8} aria-hidden />
                Tải file mẫu
              </a>
              <span className="text-k-sm text-[var(--ink-2)]">
                Cột theo mẫu đơn {PO_TEMPLATE_META[template].label}, có dòng ví dụ
              </span>
            </div>
          )}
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
            {canChon > 0 && (
              <span className="k-t-warn">
                <b className="num">{canChon}</b> dòng có nhiều mã đúng cỡ, chọn một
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
          {(chuaMa > 0 || cho.length > 0) && (
            <div className="text-k-sm mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-[var(--hair)] py-2">
              {chuaMa > 0 && (
                <Btn onClick={khaiHet}>Tạo mã mới cho cả {chuaMa} dòng chưa có mã</Btn>
              )}
              {cho.length > 0 && (
                <>
                  <span>
                    Đang khai <b className="num">{cho.length}</b> mã mới
                    {thieu > 0 && (
                      <span className="k-t-stop">
                        {' '}
                        · {thieu} mã còn thiếu nhóm, tên hoặc ĐVT
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    Nhóm cho cả {cho.length} mã
                    <NhomPick
                      label="Nhóm cho mọi mã mới"
                      tax={tax}
                      value={
                        cho.every((r) => r.moi.group === cho[0].moi.group)
                          ? cho[0].moi.group
                          : ''
                      }
                      onChange={(group) => setRows((rs) => rs!.map((r) => (r.choice === 'moi' ? { ...r, moi: { ...r.moi, group } } : r)))} // prettier-ignore
                    />
                  </span>
                  {tax.groups.length === 0 && (
                    <span className="k-t-stop">
                      Chưa tải được danh sách nhóm. Bấm “Sửa cột / dán lại” rồi khớp mã
                      lại
                    </span>
                  )}
                  {canSoat > 0 && (
                    <label className="k-t-warn inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={daSoat}
                        onChange={(e) => setDaSoat(e.target.checked)}
                      />
                      Đã xem {canSoat} dòng có mã gần giống hoặc ĐVT lạ, đúng là hàng khác
                    </label>
                  )}
                </>
              )}
            </div>
          )}
          {err && <p className="k-t-stop text-k-sm mb-2">{err}</p>}
          <Grid minWidth={820}>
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
                const tone = r.result.confidence === 'fuzzy' || phaiChon(r) ? 'warn' : r.result.confidence ? 'done' : 'neutral' // prettier-ignore
                const label = r.result.confidence === 'code' ? 'theo mã' : r.result.confidence === 'sure' ? 'chắc' : r.result.confidence === 'fuzzy' ? 'đề cử' : phaiChon(r) ? 'chọn mã' : 'không' // prettier-ignore
                const app = l ? lechTien(template, l, p, currency) : null
                const khacDvt = !!l && !sameUnit(p.unit, l.unit)
                const phu = [p.product ?? p.code, p.spec, p.grade].filter(Boolean)
                const chon = typeof r.choice === 'number' ? r.result.candidates[r.choice] : null // prettier-ignore
                const khacCo = !!chon && traiCo(p.spec, chon)
                return (
                  <Fragment key={i}>
                    <GridRow>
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
                        {chon && chon.id === r.vuaTao ? (
                          <Tag tone="done">mã mới</Tag>
                        ) : (
                          <Tag tone={tone}>{label}</Tag>
                        )}
                      </Td>
                      <Td>
                        <Pick
                          width={230}
                          label={`Chọn mã cho ${p.name}`}
                          value={String(r.choice)}
                          onChange={(v) => {
                            setDaSoat(false)
                            sua(i, {
                              choice: /^\d+$/.test(v) ? Number(v) : (v as Choice),
                            })
                          }}
                          options={[
                            ...r.result.candidates.map((c, k) => ({ value: String(k), label: [c.code, c.name, c.spec, c.unit].filter(Boolean).join(' · ') })), // prettier-ignore
                            { value: 'moi', label: '+ tạo mã mới từ dòng này' },
                            { value: 'tim', label: '— tìm mã khác trong danh mục —' },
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
                        {chon && chon.id !== r.vuaTao && (
                          <TonTrongHopDan
                            m={chon}
                            ton={ton}
                            sl={khacDvt ? null : p.qty}
                          />
                        )}
                        {khacCo && (
                          <span className="k-t-warn text-k-sm block">
                            {chon!.spec ? `mã quy cách ${chon!.spec}` : 'mã chưa ghi cỡ'},
                            tờ {p.spec}
                          </span>
                        )}
                      </Td>
                    </GridRow>
                    {(r.choice === 'moi' || r.choice === 'tim') && (
                      <GridRow>
                        <Td colSpan={6}>
                          {r.choice === 'moi' ? (
                            <KhaiMaMoi
                              moi={r.moi}
                              tax={tax}
                              gan={r.result.candidates}
                              loi={r.loi}
                              onDoi={(patch) => {
                                setDaSoat(false)
                                sua(i, { moi: { ...r.moi, ...patch }, loi: undefined })
                              }}
                              onDung={(k) => sua(i, { choice: k, loi: undefined })}
                            />
                          ) : (
                            <TimMaKhac onChon={(m) => setRows((rs) => rs!.map((x, j) => (j === i ? nhanMa(x, m) : x)))} /> // prettier-ignore
                          )}
                        </Td>
                      </GridRow>
                    )}
                  </Fragment>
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
          {doc.skipped > 0 && <>, bỏ {doc.skipped} dòng tổng / trống / ví dụ</>}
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
