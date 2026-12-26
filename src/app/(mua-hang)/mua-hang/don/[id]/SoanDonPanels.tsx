'use client'

import { useState } from 'react'
import {
  Btn,
  Consequence,
  DateInput,
  Grid,
  GridBody,
  GridBtn,
  GridFoot,
  GridHead,
  GridRow,
  NumInput,
  Sheet,
  Tag,
  Td,
  Th,
  Tick,
} from '@/components/kit'
import type { CatalogSuggestion } from '@/lib/po-catalog-backfill'
import { validateShipments } from '@/lib/po-shipments'
import type { Line } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { columnsToShipments, planLeft, type Need, type PlanColumn } from './soan-don'

/**
 * KHỐI SOẠN ĐƠN dựng bằng kit — chuyển từ bản cũ (`NeedsPanel`,
 * `ShipmentPlanPanel`, hộp cập nhật danh mục sau lưu) sang
 * ngôn ngữ ERP: lưới + Sheet, không Modal/Card của hệ cũ. Logic thuần dùng
 * chung với bản cũ: `lib/po-
 * shipments` (kiểm đợt), `soan-don.ts` (cột đợt, nhu cầu còn thiếu).
 */

const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })

/* ══ 1. NHU CẦU THEO LỆNH — Dynamics "planned orders", SAP MRP ═══════════
   Đường tắt, không phải cửa bắt buộc: số từ bảng chi tiết lệnh (nhập tay ưu
   tiên, thiếu mới BOM × SL). Lệnh chưa có định mức thì nói thẳng. */
export function NhuCauGrid({
  needs,
  loading,
  usedIds,
  onAdd,
}: {
  needs: Need[]
  loading: boolean
  usedIds: Set<string>
  onAdd: (list: Need[]) => void
}) {
  if (loading) {
    return <div className="px-[var(--gutter)] py-3 text-k-sm text-[var(--ink-3)]">Đang nạp nhu cầu của lệnh…</div> // prettier-ignore
  }
  if (needs.length === 0) {
    return (
      <div className="text-k-sm px-[var(--gutter)] py-3 text-[var(--ink-2)]">
        <b>Lệnh này chưa có định mức để gợi ý.</b> Nhu cầu lấy từ bảng chi tiết lệnh (ưu
        tiên số nhập tay, thiếu mới nhân BOM × SL). Cứ chọn vật tư ở ô tìm như thường.
      </div>
    )
  }
  return (
    <Grid minWidth={760}>
      <GridHead>
        <Th>Mã · tên vật tư</Th>
        <Th width={60}>ĐVT</Th>
        <Th num>Cần</Th>
        <Th num>Tồn</Th>
        <Th num>Đã đặt</Th>
        <Th num>Đề xuất mua</Th>
        <Th width={120}>Trên đơn</Th>
        <Th width={80} />
      </GridHead>
      <GridBody>
        {needs.map((n) => {
          const on = usedIds.has(n.material_id)
          const cap = n.max_stock != null && n.max_stock > 0 ? Math.max(n.max_stock - (n.on_hand ?? 0) - (n.ordered ?? 0), 0) : null // prettier-ignore
          return (
            <GridRow key={n.material_id}>
              <Td>
                <span className="num k-strong">{n.material_code}</span> ·{' '}
                {n.material_name}
              </Td>
              <Td>{n.unit}</Td>
              <Td num>{num(n.qty_needed)}</Td>
              <Td num>{n.on_hand != null ? num(n.on_hand) : '—'}</Td>
              <Td num>{n.ordered != null ? num(n.ordered) : '—'}</Td>
              <Td num tone={n.suggest > 0 ? 'warn' : undefined}>
                <b>{num(n.suggest)}</b>
                {cap != null && n.suggest > cap && (
                  <span className="k-t-warn text-k-label block">
                    vượt trần tồn {num(cap)}
                  </span>
                )}
              </Td>
              <Td>
                {on ? (
                  <Tag tone="done">đã có dòng</Tag>
                ) : n.suggest <= 0 ? (
                  <Tag>đủ</Tag>
                ) : (
                  <Tag tone="warn">còn thiếu</Tag>
                )}
              </Td>
              <Td>{!on && <GridBtn onClick={() => onAdd([n])}>+ Thêm</GridBtn>}</Td>
            </GridRow>
          )
        })}
      </GridBody>
    </Grid>
  )
}

/* ══ 3. CHIA ĐỢT GIAO LÚC SOẠN — mỗi đợt một CỘT (NCC giao theo CHUYẾN) ═══
   Cột dọc thì ngày khai một lần cho mọi vật tư trong chuyến; người mua đọc
   ngang một hàng là thấy trọn đường đi của một vật tư. In lên phiếu gửi NCC. */
export function ChiaDotSoanGrid({
  lines,
  columns,
  onChange,
}: {
  lines: Line[]
  columns: PlanColumn[]
  onChange: (next: PlanColumn[]) => void
}) {
  /*
    MỌI DÒNG ĐỀU CHIA ĐỢT ĐƯỢC, KỂ CẢ DÒNG TỰ DO (chốt 14/09/2026).

    Trước đó lọc bỏ `is_free` với lý do "nghiệm thu ngoài sổ kho". Lý do ấy chỉ
    đúng cho MỘT trong hai công dụng của đợt giao:

      · đối chiếu phiếu nhập kho — dòng tự do không có, đúng là không dùng được;
      · IN LỊCH GIAO LÊN PHIẾU GỬI NCC — dùng được, và đây mới là lý do khối
        này ra đời (28/08/2026): tờ giấy NCC ký phải nói được "1.200 tấm xin
        giao 700 ngày 10 + 500 ngày 20".

    NCC gỗ cũng giao theo chuyến. Đo 14/09/2026: 21/67 đơn (31%) toàn dòng tự
    do — tức gần một phần ba số đơn bị cấm ghi lịch giao vì một lý do chỉ đúng
    một nửa.

    Vòng đời không đổi: server vẫn cho đơn toàn dòng tự do chốt thẳng sang
    'received' (nghiệm thu ngoài sổ), nên đợt của chúng không kẹt đơn ở
    'đang giao'. `validateShipments` không phân biệt loại dòng.
  */
  const rows = lines.map((l, i) => ({ l, i }))
  const soTuDo = lines.filter((l) => l.is_free).length
  const qtyOf = (l: Line) => (typeof l.qty === 'number' ? l.qty : 0)
  const setCol = (ci: number, patch: Partial<PlanColumn>) => onChange(columns.map((c, j) => (j === ci ? { ...c, ...patch } : c))) // prettier-ignore
  const setQty = (ci: number, li: number, v: number | '') => onChange(columns.map((c, j) => (j === ci ? { ...c, qty: { ...c.qty, [li]: v } } : c))) // prettier-ignore
  const drafts = columnsToShipments(columns)
  // Kiểm bằng CHÍNH hàm server dùng (chỉ số dòng đóng vai id).
  const v = validateShipments(
    drafts.map((d) => ({ expected_date: d.expected_date, lines: d.lines.map((l) => ({ po_line_id: String(l.line_index), qty: l.qty })) })), // prettier-ignore
    rows.map(({ l, i }) => ({ id: String(i), qty_ordered: qtyOf(l), name: l.name })),
  )

  /* Trạng thái rỗng phải nói lý do VÀ việc làm tiếp (luật kiểm màn, mục 05). */
  if (rows.length === 0) {
    return (
      <div className="text-k-sm px-[var(--gutter)] py-3 leading-relaxed text-[var(--ink-2)]">
        <b className="text-[var(--ink)]">Chưa có dòng hàng nào để chia đợt.</b>
        <div className="mt-1 text-[var(--ink-3)]">
          Thêm dòng ở khối <b>Dòng đơn hàng</b> phía trên, rồi quay lại đây xếp lịch giao.
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="text-k-sm flex flex-wrap items-center gap-2 px-[var(--gutter)] py-2 text-[var(--ink-2)]">
        {drafts.length > 0 ? (
          <span>
            <b className="num">{drafts.length}</b> đợt — in lên phiếu gửi NCC. Ô để trống
            = không nằm trong đợt đó.
          </span>
        ) : (
          <span>
            Tuỳ chọn — hàng về nhiều chuyến thì thêm cột, mỗi cột một ngày giao.
          </span>
        )}
        {/*
          DÒNG TỰ GÕ chưa có mã lúc soạn: đợt của nó chưa nối được phiếu nhập.
          Từ 19/10/2026 server cấp mã vật tư khi LƯU đơn — lưu xong dòng thành dòng
          kho, xếp đợt và nhận hàng như mọi dòng (nút "Nghiệm thu ngoài sổ" đã gỡ).
        */}
        {soTuDo > 0 && (
          <span className="text-[var(--ink-3)]">
            {soTuDo === lines.length ? 'Đơn hàng gỗ/gia công' : `${soTuDo} dòng tự do`}:
            lưu đơn để hệ thống cấp mã vật tư, rồi mới nhận hàng theo đợt được.
          </span>
        )}
        <span className="ml-auto">
          <GridBtn onClick={() => onChange([...columns, { date: '', qty: {} }])}>
            + Thêm đợt
          </GridBtn>
        </span>
      </div>
      {columns.length > 0 && (
        <Grid minWidth={520 + columns.length * 150}>
          <GridHead>
            <Th>Vật tư</Th>
            <Th num width={90}>
              SL đặt
            </Th>
            {columns.map((c, ci) => (
              <Th key={ci} width={150}>
                <span className="flex items-center gap-1">
                  <DateInput
                    value={c.date}
                    onChange={(d) => setCol(ci, { date: d })}
                    label={`Ngày đợt ${ci + 1}`}
                  />
                  <GridBtn
                    title="Bỏ đợt"
                    onClick={() => onChange(columns.filter((_, j) => j !== ci))}
                  >
                    ×
                  </GridBtn>
                </span>
              </Th>
            ))}
            <Th num width={100}>
              Chưa xếp
            </Th>
          </GridHead>
          <GridBody>
            {rows.map(({ l, i }) => {
              const left = planLeft(columns, i, qtyOf(l))
              return (
                <GridRow key={i}>
                  <Td>
                    <span className="num k-strong">{l.code}</span> · {l.name}
                  </Td>
                  <Td num>
                    {num(qtyOf(l))} {l.unit}
                  </Td>
                  {columns.map((c, ci) => (
                    <Td key={ci} num>
                      <NumInput
                        value={
                          c.qty[i] === undefined || c.qty[i] === ''
                            ? ''
                            : String(c.qty[i])
                        }
                        aria-label={`SL đợt ${ci + 1} của ${l.name}`}
                        onCommit={(raw) => {
                          const n = Number(raw.replace(',', '.'))
                          setQty(ci, i, raw.trim() === '' || !(n >= 0) ? '' : n)
                        }}
                      />
                    </Td>
                  ))}
                  <Td num tone={left < 0 ? 'stop' : left > 0 ? 'warn' : undefined}>
                    {left === 0 ? '✓' : num(left)}
                  </Td>
                </GridRow>
              )
            })}
          </GridBody>
          <GridFoot>
            <Td colSpan={2 + columns.length}>
              {v.errors.length > 0 ? (
                <span className="k-t-stop font-normal">{v.errors.join(' · ')}</span>
              ) : v.warnings.length > 0 ? (
                <span className="k-t-warn font-normal">{v.warnings.join(' · ')}</span>
              ) : (
                <span className="font-normal text-[var(--ink-3)]">
                  Cột chưa có ngày hoặc không có số sẽ không lưu.
                </span>
              )}
            </Td>
            <Td />
          </GridFoot>
        </Grid>
      )}
    </>
  )
}

/* ══ 4. CẬP NHẬT DANH MỤC SAU KHI LƯU — không tự ghi ngầm ═══════════════
   Server trả "gõ trên dòng mà danh mục đang trống"; người soạn duyệt rồi mới
   ghi. Fill-empty không bao giờ đè; chỉ giá mua gần nhất là đè có chủ đích. */
export function CapNhatDanhMucSheet({
  items,
  busy,
  onSkip,
  onConfirm,
}: {
  items: CatalogSuggestion[]
  busy: boolean
  onSkip: () => void
  onConfirm: (picked: CatalogSuggestion[]) => void
}) {
  const [off, setOff] = useState<Set<string>>(new Set())
  const picked = items.filter((s) => !off.has(s.material_id))
  return (
    <Sheet
      open
      onClose={onSkip}
      width={720}
      title="Đơn đã lưu — cập nhật danh mục vật tư?"
      subtitle="Những thông số bạn gõ trên dòng mà danh mục đang để trống. Ghi vào thì lần đặt sau tự điền sẵn."
      footer={
        <>
          <Btn onClick={onSkip} disabled={busy}>
            Để sau
          </Btn>
          <Btn
            primary
            disabled={busy || picked.length === 0}
            onClick={() => onConfirm(picked)}
          >
            {busy ? 'Đang ghi…' : `Cập nhật ${picked.length} vật tư`}
          </Btn>
        </>
      }
    >
      <Grid minWidth={600}>
        <GridHead>
          <Th width={30} />
          <Th>Vật tư</Th>
          <Th>Ghi vào danh mục</Th>
        </GridHead>
        <GridBody>
          {items.map((s) => (
            <GridRow key={s.material_id}>
              <Td>
                <Tick
                  checked={!off.has(s.material_id)}
                  onChange={() => setOff((o) => { const n = new Set(o); if (n.has(s.material_id)) n.delete(s.material_id); else n.add(s.material_id); return n })} // prettier-ignore
                  label={`Cập nhật ${s.code}`}
                />
              </Td>
              <Td>
                <span className="num k-strong">{s.code}</span> · {s.name}
              </Td>
              <Td>
                <div className="flex flex-wrap gap-x-3 whitespace-normal">
                  {s.fields.map((f) => (
                    <span key={f.field}>
                      {f.label}:{' '}
                      <b className="num">
                        {f.overwrite && f.before != null ? `${f.before} → ` : ''}
                        {String(f.value)}
                      </b>
                    </span>
                  ))}
                </div>
              </Td>
            </GridRow>
          ))}
        </GridBody>
      </Grid>
      <Consequence>
        Chỉ điền ô đang trống; giá mua gần nhất thì đè có chủ ý. Kho vẫn thấy vết “vì đơn
        nào”.
      </Consequence>
    </Sheet>
  )
}
