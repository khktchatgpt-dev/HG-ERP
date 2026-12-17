'use client'

import { Fragment, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Ban } from 'lucide-react'
import { useRouterBao } from '@/lib/tai-trang'
import { usageTotal, type MaterialUsage } from '@/lib/material-usage'
import { canhBaoNhom, nenGiu, neuBo, type SoMa, type TangTrung } from '@/lib/vat-tu-trung'
import {
  ApNhom,
  ApNut,
  DauTrang,
  KhoKhung,
  PhanTrang,
  Rong,
  TabNgang,
  ThanhLoc,
  ThanhTT,
} from '../../_erp/khung'
import { useTimUrl } from '../../_erp/useTimUrl'
import { BoNhieuMaHop } from '../bo-nhieu-ma'
import { tabsVatTu } from '../tab-vat-tu'
import type { RoVatTu } from '../ro-vat-tu'

export type TrungMa = {
  id: string
  code: string
  name: string
  spec: string | null
  unit: string
  group_name: string | null
  shelf_location: string | null
  created_at: string
  /** Chỗ dùng — cùng bảng với hộp Ngừng dùng / xoá. null = đếm hỏng. */
  usage: MaterialUsage | null
  /** Tồn cả kho (on_hand). null = đọc tồn hỏng. */
  ton: number | null
}
export type TrungNhom = { key: string; ten: string; rows: TrungMa[] }

const fmt = (n: number) => n.toLocaleString('vi-VN')
const soCua = (m: TrungMa): SoMa => ({
  ton: m.ton,
  po: m.usage?.po ?? 0,
  dung: m.usage ? usageTotal(m.usage) : null,
})
const NEU_BO = {
  xoa: { t: 'Xoá hẳn', cls: 'kh-mut' },
  ngung: { t: 'Ngừng dùng', cls: 'kh-warn' },
  ket: { t: 'Ngừng · tồn kẹt', cls: 'kh-stop' },
  chua_ro: { t: 'Chưa đếm được', cls: 'kh-mut' },
} as const

/**
 * Tab "Có thể trùng" — khuôn C (danh sách), lối ERP không kit, bản vẽ
 * https://claude.ai/artifact/GRHDLPDJdwrGHUiM9t7C3o (Q1–Q5 duyệt 17/12/2026).
 *
 * Một lưới, mỗi nhóm một hàng đầu (tên · số mã · cảnh báo) rồi các mã. "Nên giữ"
 * chỉ là nhãn — không tự tích (Q4). Cột "Nếu bỏ" đếm bằng đúng bảng hộp xoá dùng;
 * bấm "Bỏ n mã đã tích…" mở chính hộp Ngừng dùng / xoá nhiều mã (`bo-nhieu-ma`).
 */
export function TrungScreen({
  canRetire,
  groups,
  total,
  soMa,
  dem,
  demTab,
  trang,
  soTrang,
  pageSize,
  tang,
  q: qUrl,
  nhom,
  nhomOptions,
  counts,
}: {
  canRetire: boolean
  groups: TrungNhom[]
  /** Số nhóm của tầng đang xem, sau lọc nhóm vật tư / ô tìm. */
  total: number
  /** Số mã trong các nhóm đó. */
  soMa: number
  /** Số nhóm của từng tầng, cùng bộ lọc — số trên dải nút tầng. */
  dem: Record<TangTrung, number>
  /** Số nhóm trùng tên + quy cách trên cả danh mục — số trên tab. */
  demTab: number
  trang: number
  soTrang: number
  /** Số nhóm một trang. */
  pageSize: number
  tang: TangTrung
  q: string
  nhom: string
  nhomOptions: string[]
  counts: Record<RoVatTu, number>
}) {
  const router = useRouterBao()
  const pathname = usePathname()
  const params = useSearchParams()
  const { q, setQ, dangTim, timNgay } = useTimUrl(qUrl)
  const [chon, setChon] = useState<Set<string>>(new Set())
  /** Mã đưa vào hộp bỏ — CHỐT lúc bấm: hộp đếm lại mỗi khi `ds` đổi (useEffect theo `ds`). */
  const [hop, setHop] = useState<{ id: string; code: string; name: string; is_active: boolean }[] | null>(null)
  const [bao, setBao] = useState<{ tone: 'ok' | 'stop'; text: string } | null>(null)

  // Dữ liệu server đổi (đổi tầng, trang, sau khi xoá) thì bỏ tích — mã cũ có thể đã mất.
  const [seen, setSeen] = useState(groups)
  if (seen !== groups) {
    setSeen(groups)
    setChon(new Set())
  }

  const dat = (p: Record<string, string | null>) => {
    const s = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(p)) {
      if (v) s.set(k, v)
      else s.delete(k)
    }
    if (!('trang' in p)) s.delete('trang')
    const qs = s.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }
  const lat = (id: string) =>
    setChon((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const all = groups.flatMap((g) => g.rows)
  const daChon = all.filter((m) => chon.has(m.id))
  const soXoa = daChon.filter((m) => neuBo(soCua(m)) === 'xoa').length
  const dangLoc = qUrl.trim() !== '' || nhom !== ''
  const tabs = tabsVatTu({ ro: 'trung', counts, canRetire, soTrung: demTab })

  const dauTrang = (
    <DauTrang
      title="Danh mục vật tư"
      ctx={
        <>
          <b>{fmt(counts.all)}</b> mã · mã có thể trùng
        </>
      }
      actions={
        <ApNhom>
          <ApNut
            primary
            icon={<Ban size={15} aria-hidden />}
            onClick={canRetire && daChon.length > 0 ? () => setHop(daChon.map((m) => ({ id: m.id, code: m.code, name: m.name, is_active: true }))) : undefined}
            why={!canRetire ? 'Tài khoản này không ngừng dùng / xoá được mã' : daChon.length > 0 ? null : 'Tích những mã thừa trong nhóm trước'} // prettier-ignore
          >
            {daChon.length > 0 ? `Bỏ ${daChon.length} mã đã tích…` : 'Bỏ mã đã tích…'}
          </ApNut>
        </ApNhom>
      }
    />
  )

  if (!canRetire)
    return (
      <KhoKhung label="Vật tư có thể trùng">
        {dauTrang}
        <TabNgang label="Việc trên danh mục" tabs={tabs} />
        <Rong
          tieuDe="Tài khoản này không xem được mã trùng"
          lyDo="Chỉ người có quyền ngừng dùng / xoá mã vật tư (Kho, Cung ứng) dọn mã trùng."
        />
      </KhoKhung>
    )

  return (
    <KhoKhung label="Vật tư có thể trùng">
      {dauTrang}
      <TabNgang label="Việc trên danh mục" tabs={tabs} />

      <ThanhLoc>
        <div className="kh-seg" role="radiogroup" aria-label="Mức trùng">
          {(
            [
              ['ten', 'Trùng tên + quy cách'],
              ['co', 'Cùng loại, cùng cỡ'],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={tang === k}
              onClick={() => dat({ tang: k === 'ten' ? null : k })}
            >
              {t} · <span className="kh-num">{fmt(dem[k])}</span> nhóm
            </button>
          ))}
        </div>
        <select
          value={nhom}
          className={nhom ? 'on' : undefined}
          onChange={(e) => dat({ nhom: e.target.value || null })}
          aria-label="Nhóm vật tư"
        >
          <option value="">Mọi nhóm vật tư</option>
          {nhomOptions.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
        <form
          role="search"
          style={{ display: 'contents' }}
          onSubmit={(e) => {
            e.preventDefault()
            timNgay()
          }}
        >
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm mã hoặc tên trong các nhóm trùng"
            aria-label="Tìm mã hoặc tên trong các nhóm trùng"
            aria-busy={dangTim || undefined}
          />
        </form>
        {dangLoc && (
          <button
            type="button"
            className="clr"
            onClick={() => {
              setQ('')
              dat({ q: null, nhom: null })
            }}
          >
            Bỏ lọc
          </button>
        )}
        {bao && (
          <span className={bao.tone === 'ok' ? 'kh-ok' : 'kh-stop'} role="status">
            {bao.text}
          </span>
        )}
      </ThanhLoc>

      <div className="kh-note">
        <span className="tag">{tang === 'ten' ? 'Trùng tên' : 'Cùng cỡ'}</span>
        <span>
          {tang === 'ten'
            ? 'Tên và quy cách giống hệt khi bỏ dấu, hoa thường, khoảng trắng; “*” coi như “x”, 7M = 7 màu, XT = xi trắng. Khác quy cách thì không bày.'
            : 'Cùng chữ đầu (vít, bulông…) và cùng cỡ đầu tiên trong tên. Chỉ là gợi ý — xem kỹ tai, màu, chất liệu trước khi bỏ.'}{' '}
          Tích mã thừa, mã có nhãn <b className="kh-ok">nên giữ</b> thì để lại.
        </span>
      </div>

      {groups.length === 0 ? (
        <Rong
          tieuDe={
            dangLoc
              ? 'Không có nhóm trùng nào khớp bộ lọc'
              : tang === 'ten'
                ? 'Không còn nhóm trùng tên + quy cách'
                : 'Không còn nhóm cùng loại, cùng cỡ'
          }
          lyDo={
            dangLoc
              ? 'Bỏ lọc để xem lại mọi nhóm.'
              : 'Mọi mã đang dùng đều khác nhau ở mức này.'
          }
          tiep={
            dangLoc ? (
              <button
                type="button"
                className="kh-btn"
                onClick={() => dat({ q: null, nhom: null })}
              >
                Bỏ lọc
              </button>
            ) : tang === 'ten' && dem.co > 0 ? (
              <button
                type="button"
                className="kh-btn"
                onClick={() => dat({ tang: 'co' })}
              >
                {`Xem mức Cùng loại, cùng cỡ (${fmt(dem.co)} nhóm)`}
              </button>
            ) : undefined
          }
        />
      ) : (
        <div
          className="kh-grid"
          style={dangTim ? { opacity: 0.55, transition: 'opacity 0.15s' } : undefined}
          aria-busy={dangTim || undefined}
        >
          <table className="kh-tb" aria-label="Nhóm mã có thể trùng">
            <colgroup>
              <col style={{ width: 32 }} />
              <col style={{ width: 150 }} />
              <col />
              <col style={{ width: 100 }} />
              <col style={{ width: 64 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 64 }} />
              <col style={{ width: 80 }} />
              <col style={{ width: 76 }} />
              <col style={{ width: 118 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="c0" aria-label="Chọn" />
                <th>Mã</th>
                <th>Tên vật tư</th>
                <th>Quy cách</th>
                <th>ĐVT</th>
                <th>Nhóm</th>
                <th>Kệ</th>
                <th className="r">Tồn</th>
                <th className="r">Đơn mua</th>
                <th title="Cùng luật hộp Ngừng dùng / xoá: chưa dùng ở đâu thì xoá hẳn, đã dùng thì chỉ ngừng dùng">
                  Nếu bỏ
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const giu = nenGiu(g.rows, soCua)
                const canh = canhBaoNhom(g.rows, soCua)
                const ket = canh.some((c) => c.includes('còn tồn'))
                return (
                  <Fragment key={g.key}>
                    <tr className="nh">
                      <td colSpan={10}>
                        <b>{g.ten}</b>
                        {g.rows[0].spec && (
                          <span className="kh-num kh-mut"> · {g.rows[0].spec}</span>
                        )}
                        <span className="kh-mut"> · {g.rows.length} mã</span>
                        {canh.map((c) => (
                          <span
                            key={c}
                            className={c.includes('còn tồn') ? 'kh-stop' : 'kh-warn'}
                          >
                            {' · '}
                            {c}
                          </span>
                        ))}
                        {ket && (
                          <span className="kh-mut"> (chuyển tồn bằng phiếu kiểm kê)</span>
                        )}
                      </td>
                    </tr>
                    {g.rows.map((m) => {
                      const s = soCua(m)
                      const nb = NEU_BO[neuBo(s)]
                      const on = chon.has(m.id)
                      return (
                        <tr
                          key={m.id}
                          className={on ? 'd on' : 'd'}
                          onClick={() => lat(m.id)}
                        >
                          <td className="c0">
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => lat(m.id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Chọn ${m.code}`}
                            />
                          </td>
                          <td className="kh-ma">
                            {m.code}
                            {m.id === giu && (
                              <span
                                className="kh-pill kh-ok"
                                title="Tồn nhiều nhất → nhiều dòng đơn mua nhất → tạo sớm nhất"
                              >
                                nên giữ
                              </span>
                            )}
                          </td>
                          <td title={m.name}>{m.name}</td>
                          <td className="kh-num" title={m.spec ?? undefined}>
                            {m.spec || <span className="kh-empty">—</span>}
                          </td>
                          <td>{m.unit}</td>
                          <td title={m.group_name ?? undefined}>
                            {m.group_name ?? <span className="kh-empty">—</span>}
                          </td>
                          <td className="kh-num">
                            {m.shelf_location || <span className="kh-empty">—</span>}
                          </td>
                          <td className="r kh-num">
                            {s.ton == null ? (
                              <span className="kh-empty">?</span>
                            ) : s.ton === 0 ? (
                              <span className="kh-empty">·</span>
                            ) : (
                              fmt(s.ton)
                            )}
                          </td>
                          <td className="r kh-num">
                            {s.po === 0 ? <span className="kh-empty">·</span> : fmt(s.po)}
                          </td>
                          <td className={nb.cls}>{nb.t}</td>
                        </tr>
                      )
                    })}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <ThanhTT
        left={
          <>
            {total > 0 ? (
              <>
                Nhóm {fmt((trang - 1) * pageSize + 1)}–{fmt((trang - 1) * pageSize + groups.length)} /{' '}
                <b>{fmt(total)}</b> · {fmt(soMa)} mã
              </>
            ) : (
              '0 nhóm'
            )}
            {daChon.length > 0 && (
              <>
                {' · '}đã tích <b>{daChon.length}</b> mã: {soXoa} xoá hẳn ·{' '}
                {daChon.length - soXoa} ngừng dùng
              </>
            )}
          </>
        }
        right={
          <PhanTrang
            trang={trang}
            soTrang={soTrang}
            onDoi={(t) => dat({ trang: t > 1 ? String(t) : null })}
          />
        }
      />

      {hop && (
        <BoNhieuMaHop
          ds={hop}
          onClose={() => setHop(null)}
          onDone={(_xoa, cau, loi) => {
            setHop(null)
            setChon(new Set())
            setBao({ tone: loi ? 'stop' : 'ok', text: cau })
            router.refresh()
          }}
        />
      )}
    </KhoKhung>
  )
}
