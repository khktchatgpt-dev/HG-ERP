'use client'

import Link from 'next/link'
import { isBlocking, type LineMatch, type SheetLine } from '@/lib/lsx-tu-file'
import { hauToPhan } from '@/lib/cum-phan-khach'
import { gocDomId } from './tu-file.shared'
import type { TuFileCtx } from './useTuFile'

/** Một cột của lưới soát (khoá · bề rộng · tiêu đề · căn phải). */
export type Cot = { k: string; w?: number; h: string; r?: boolean }

/** Một mục của lưới soát trong một PO: dòng SP nguyên chiếc, hoặc nhóm chi tiết dưới SP gốc. */
export type Muc =
  { kind: 'line'; l: SheetLine } | { kind: 'goc'; parent: string; ls: SheetLine[] }

/** Gom dòng của MỘT PO theo thứ tự tờ: chi tiết cùng mã gốc về hàng SP gốc lần đầu gặp. */
export function gomMuc(ls: SheetLine[], matchOf: Map<number, LineMatch>): Muc[] {
  const out: Muc[] = []
  const goc = new Map<string, SheetLine[]>()
  for (const l of ls) {
    const parent = matchOf.get(l.row)?.parent
    if (!parent) {
      out.push({ kind: 'line', l })
      continue
    }
    const xs = goc.get(parent)
    if (xs) xs.push(l)
    else {
      const arr = [l]
      goc.set(parent, arr)
      out.push({ kind: 'goc', parent, ls: arr })
    }
  }
  return out
}

function cachRa(m: LineMatch): string {
  if (m.how === 'ma') return 'mã khách'
  if (m.how === 'ma11') return 'mã khách .11'
  if (m.how === 'lenh') return 'lệnh trước'
  if (m.how === 'chon') return 'chọn tay'
  return ''
}

/**
 * HÀNG SP GỐC (B3; dựng lại thẳng cột 16/12/2026): ảnh 34px · mã HG · tên hồ sơ nằm trên
 * các cột đầu; số chi tiết dưới cột số; "gốc … · cách tìm" dưới cột Quy cách; "Đổi" dưới
 * cột Xuất. Chưa ra gốc → nền đỏ nhạt, ô chọn hồ sơ gốc trải hết phần phải — chọn MỘT
 * lần, cả nhóm chi tiết theo.
 */
export function HangGoc({
  d,
  gi,
  parent,
  ls,
  cols,
}: {
  d: TuFileCtx
  gi: number
  parent: string
  ls: SheetLine[]
  cols: Cot[]
}) {
  const p = d.p!
  const m = d.matchOf.get(ls[0].row)!
  const pr = m.product_id ? d.productOf.get(m.product_id) : null
  const open = d.isOpen(gi, parent)
  const warn = ls.filter((l) => d.warnRows.has(l.row)).length
  const bad = isBlocking(m)
  const edit = bad || d.editParent === parent
  const cand = new Set(m.candidates)

  const iTen = cols.findIndex((c) => c.k === 'ten')
  const iHoSo = cols.findIndex((c) => c.k === 'hoso')
  const lead = Math.max(iTen, iHoSo) + 1
  const iQc = cols.findIndex((c) => c.k === 'qc')
  const rest = cols.length - lead
  // giữa: các cột số trước Quy cách; cột Quy cách (nếu có); cột cuối (Xuất) cho "Đổi"
  const mid = iQc > 0 ? iQc - lead : rest - 1
  const how = iQc > 0 ? 1 : 0

  const dau = (
    <td colSpan={lead}>
      <span className="sp-cell">
        <button
          type="button"
          className="tg"
          onClick={() => d.toggleOpen(gi, parent)}
          aria-expanded={open}
          aria-label={`${open ? 'Gập' : 'Mở'} ${ls.length} chi tiết của mã gốc ${parent}`}
        >
          {open ? '▾' : '▸'}
        </button>
        {pr?.image_src ? (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh ký URL nội bộ, cỡ ô lưới
          <img src={pr.image_src} alt="" className="anh" />
        ) : (
          <span className="no-anh" title="Hồ sơ gốc chưa có ảnh — thêm ở hồ sơ SP">
            {bad ? '?' : 'chưa ảnh'}
          </span>
        )}
        {bad ? (
          <>
            <span className="stop">
              {m.status === 'many'
                ? `${m.candidates.length} hồ sơ cùng mã gốc`
                : 'Chưa có SP gốc'}
            </span>
            <span className="g">
              mã gốc <span className="m">{parent}</span> · {ls.length} chi tiết
            </span>
          </>
        ) : (
          <>
            <Link href={`/thu-vien/${pr!.id}`} target="_blank" className="lnk">
              {pr!.code}
            </Link>
            <span className="nm" title={pr!.name}>
              {pr!.name}
            </span>
          </>
        )}
      </span>
    </td>
  )

  if (edit) {
    return (
      <tr id={gocDomId(gi, parent)} className={bad ? 'sp bad' : 'sp'}>
        {dau}
        <td colSpan={rest}>
          <span className="sp-cell">
            <select
              aria-label={`Chọn hồ sơ gốc cho mã gốc ${parent}`}
              className={bad ? 'bad' : undefined}
              value={bad ? '' : (m.product_id ?? '')}
              onChange={(e) => e.target.value && d.chooseParent(parent, e.target.value)}
            >
              <option value="">
                Chọn hồ sơ gốc của {p.customer?.code ?? 'khách'}… (cho cả {ls.length} chi
                tiết)
              </option>
              {cand.size > 0 && (
                <optgroup label="Cùng mã gốc">
                  {p.products
                    .filter((x) => cand.has(x.id))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.code} · {x.name}
                        {x.customer_item_code ? ` (${x.customer_item_code})` : ''}
                      </option>
                    ))}
                </optgroup>
              )}
              <optgroup label={`Hồ sơ của ${p.customer?.code ?? 'khách'}`}>
                {p.products
                  .filter((x) => x.own && !cand.has(x.id))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.code} · {x.name}
                      {x.customer_item_code ? ` (${x.customer_item_code})` : ''}
                    </option>
                  ))}
              </optgroup>
            </select>
            {!bad && (
              <button
                type="button"
                className="lk"
                style={{ fontSize: 12 }}
                onClick={() => d.setEditParent(null)}
              >
                Thôi
              </button>
            )}
          </span>
        </td>
      </tr>
    )
  }

  // C2: chi tiết nào chưa có cụm mang đúng mã phần trên hồ sơ gốc (K2: vẫn tạo được).
  const cumCua = (pr && p.cum_phan[pr.id]) || {}
  const choCum = ls.filter((l) => {
    const ph = hauToPhan(l.code)
    return !!ph && !cumCua[ph]
  }).length
  const goc = (
    <>
      gốc <span className="m">{parent}</span> · {cachRa(m)}
    </>
  )
  const cum = (
    <span
      className={choCum ? 'warn' : 'g'}
      title={
        choCum
          ? 'Kỹ thuật chưa chia cụm mang mã phần này ở Hồ sơ SP › Định mức — lệnh vẫn tạo, dòng "chờ chia cụm"'
          : 'Mọi chi tiết đều có cụm cùng mã phần'
      }
    >
      {choCum ? `${choCum} chờ chia cụm` : 'đủ cụm'}
    </span>
  )
  return (
    <tr id={gocDomId(gi, parent)} className="sp">
      {dau}
      {mid > 0 && (
        <td colSpan={mid} className="how">
          {ls.length} chi tiết · {cum}
          {!how && <> · {goc}</>}
        </td>
      )}
      {how > 0 && (
        <td className="how" title={`mã gốc ${parent} · tìm theo ${cachRa(m)}`}>
          {warn > 0 ? <span className="warn">{warn} dòng cần xem</span> : goc}
        </td>
      )}
      <td className="r">
        <button
          type="button"
          className="lk"
          style={{ fontSize: 12 }}
          onClick={() => d.setEditParent(parent)}
        >
          Đổi
        </button>
      </td>
    </tr>
  )
}
