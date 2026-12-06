'use client'

import Link from 'next/link'
import { api } from '@/lib/api'
import { Grid, GridBody, GridHead, GridRow, Tag, Td, Th } from '@/components/kit'
import type { Props } from './don-chung-tu.shared'
import type { PoIssue } from '@/modules/dept/supply/po-tracking.repo'
import { phieuCuaSuCo } from '@/lib/kho-lech-nhan'
import { phieuCuaAnh } from '@/lib/anh-phieu-giao'
import { choLapLai } from './tong-quan'

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const LINK = 'font-semibold text-[var(--act)] hover:underline'

type Doc = Props['warehouseDocs'][number]

const LOAI: Record<string, { label: string; tone: 'done' | 'stop' | 'neutral' }> = {
  receipt: { label: 'Phiếu nhập kho', tone: 'done' },
  return: { label: 'Xuất trả NCC', tone: 'stop' },
  reversal: { label: 'Phiếu đảo', tone: 'neutral' },
  adjustment: { label: 'Điều chỉnh', tone: 'neutral' },
}

/** Câu tình trạng của một phiếu — đảo / sửa lại / điều chỉnh / còn hiệu lực. */
function tinhTrang(d: Doc, dieuChinh: string[]): { text: string; dead: boolean } {
  if (d.reversed_by) return { text: `Đã đảo bởi ${d.reversed_by} — số không còn tính`, dead: true } // prettier-ignore
  if (d.kind === 'reversal') return { text: d.reversal_of ? `Đảo ${d.reversal_of}` : 'Đảo phiếu khác', dead: false } // prettier-ignore
  if (d.kind === 'adjustment') return { text: `Chênh lệch của ${d.adjust_of ?? 'phiếu khác'}`, dead: false } // prettier-ignore
  const them = [
    d.fix_of ? `lập lại thay ${d.fix_of}` : null,
    dieuChinh.length ? `đã điều chỉnh bởi ${dieuChinh.join(', ')}` : null,
  ].filter(Boolean)
  return { text: ['Còn hiệu lực', ...them].join(' · '), dead: false }
}

/**
 * CHỨNG TỪ KHO CỦA ĐƠN (dọn 02/10/2026). Mỗi phiếu nói TÌNH TRẠNG của nó — phiếu
 * đã đảo vẫn nằm đây (vết), nhưng gạch đi và chỉ ra phiếu đảo; phiếu đảo không còn
 * bị gọi nhầm là "Xuất trả NCC" (cùng chiều xuất nhưng khác nghiệp vụ).
 *
 * Mỗi phiếu có Xem · In (bản in) và — với phiếu nhập còn hiệu lực — Sửa: mở đúng
 * hộp Sửa phiếu ở Đã về (một hộp, một đường; server quyết ai sửa được).
 */
export function ChungTuKhoGrid({
  docs,
  poId,
  coSua = true,
  issues = [],
  anh = [],
}: {
  docs: Doc[]
  /** Sự cố của đơn — cột Lệch đếm sự cố mang mã phiếu ở đầu câu (B5, 06/12/2026). */
  issues?: PoIssue[]
  /** Ảnh phiếu giao NCC của đơn (B4) — nối theo mã phiếu ở đầu tên tệp. */
  anh?: { id: string; filename: string }[]
  /** Có thì phiếu đảo-để-sửa còn dở hiện nút "Lập lại phiếu" (mở phiếu nhập điền sẵn). */
  poId?: string
  coSua?: boolean
}) {
  const doDang = new Set(choLapLai(docs).map((x) => x.doc_id))
  return (
    <Grid minWidth={980}>
      <GridHead>
        <Th width={124}>Phiếu</Th>
        <Th width={120}>Loại</Th>
        <Th>Tình trạng</Th>
        <Th width={170}>Người nhận · số phiếu NCC</Th>
        <Th width={190}>Lệch · ảnh phiếu giao</Th>
        <Th num width={110}>
          Số lượng
        </Th>
        <Th num width={96}>
          Ngày chứng từ
        </Th>
        <Th width={110}>Thao tác</Th>
      </GridHead>
      <GridBody>
        {docs.map((d) => {
          const loai = LOAI[d.kind] ?? LOAI.return
          const tt = tinhTrang(
            d,
            docs
              .filter((x) => x.adjust_of === d.code && !x.reversed_by)
              .map((x) => x.code),
          )
          const suaDuoc = coSua && d.kind === 'receipt' && !d.reversed_by
          return (
            <GridRow key={d.doc_id}>
              <Td>
                <span
                  className={`num k-strong ${tt.dead ? 'text-[var(--ink-3)] line-through' : ''}`}
                >
                  {d.code}
                </span>
              </Td>
              <Td>
                <Tag tone={loai.tone}>{loai.label}</Tag>
              </Td>
              <Td>
                <span
                  className={`text-k-sm ${tt.dead ? 'text-[var(--warn)]' : 'text-[var(--ink-2)]'}`}
                >
                  {tt.text}
                </span>
              </Td>
              <Td>
                <span className="text-k-sm">
                  {d.nguoi_lap ?? '—'}
                  <span className={d.so_ncc ? 'num block' : 'block text-[var(--ink-3)]'}>
                    {d.so_ncc ?? (d.kind === 'receipt' ? 'chưa ghi số NCC' : '')}
                  </span>
                </span>
              </Td>
              <Td>
                <LechAnh
                  issues={issues.filter((i) => phieuCuaSuCo(i.description) === d.code)}
                  anh={anh.filter((f) => phieuCuaAnh(f.filename) === d.code)}
                />
              </Td>
              <Td num>
                <span
                  className={tt.dead ? 'text-[var(--ink-3)] line-through' : undefined}
                >
                  {(d.units?.length ?? 0) > 1 ? (
                    <span
                      className="k-t-mut"
                      title={`Phiếu có ${d.units!.length} ĐVT (${d.units!.join(', ')}) — không cộng chung được; xem từng dòng ở Xem.`}
                    >
                      {d.units!.length} ĐVT
                    </span>
                  ) : (
                    <>
                      {d.kind === 'adjustment' && d.qty_total > 0 ? '+' : ''}
                      {num(d.qty_total)}
                      {d.units?.[0] ? <span className="k-t-mut"> {d.units[0]}</span> : null}
                    </>
                  )}
                </span>
              </Td>
              <Td num>{dmy(d.at.slice(0, 10))}</Td>
              <Td>
                <span className="text-k-sm flex gap-3">
                  <Link href={`/print/warehouse/${d.doc_id}`} className={LINK}>
                    Xem · In
                  </Link>
                  {poId && doDang.has(d.doc_id) && (
                    <Link
                      href={`/mua-hang/don/${poId}/nhan?sua=${d.doc_id}`}
                      className={LINK}
                    >
                      Lập lại phiếu
                    </Link>
                  )}
                  {suaDuoc && (
                    <Link
                      href={`/mua-hang/theo-doi/da-ve?sua=${d.doc_id}`}
                      className={LINK}
                    >
                      Sửa
                    </Link>
                  )}
                </span>
              </Td>
            </GridRow>
          )
        })}
      </GridBody>
    </Grid>
  )
}

/** Ô Lệch · ảnh của một phiếu: số sự cố còn mở / đã xử lý + link ảnh phiếu giao. */
function LechAnh({
  issues,
  anh,
}: {
  issues: PoIssue[]
  anh: { id: string; filename: string }[]
}) {
  const mo = issues.filter((i) => i.status === 'mo').length
  const xong = issues.length - mo
  if (issues.length === 0 && anh.length === 0)
    return <span className="text-k-sm text-[var(--ink-3)]">—</span>
  return (
    <span className="text-k-sm flex flex-col">
      {issues.length > 0 && (
        <span title={issues.map((i) => i.description).join('\n')}>
          {mo > 0 && <Tag tone="warn">{mo} lệch chờ quyết</Tag>}
          {xong > 0 && <span className="ml-1 text-[var(--ink-2)]">{xong} đã xử lý</span>}
        </span>
      )}
      {anh.map((f, i) => (
        <button
          key={f.id}
          type="button"
          className={`${LINK} text-left`}
          title={f.filename}
          onClick={() => void moAnh(f.id)}
        >
          Ảnh phiếu giao{anh.length > 1 ? ` ${i + 1}` : ''} ↗
        </button>
      ))}
    </span>
  )
}

/** Mở ảnh / PDF phiếu giao ở tab mới — endpoint tệp trả URL ký sẵn, không trả thẳng tệp. */
async function moAnh(id: string) {
  const w = window.open('', '_blank')
  try {
    const { url } = await api<{ url: string }>(`/api/files/${id}`)
    if (w) w.location.href = url
    else window.open(url, '_blank')
  } catch {
    w?.close()
  }
}
