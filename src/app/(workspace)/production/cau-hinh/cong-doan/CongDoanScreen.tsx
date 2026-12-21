'use client'

import type { KeyboardEvent } from 'react'
import type { StageConfigPayload } from '@/modules/dept/production/stage-config.service'
import { COUNT_LEVEL_LABEL, apChoCua } from '@/lib/stage-config'
import { partGroupLabel } from '@/lib/part-groups'
import { ApNhom, ApNut, DauTrang, SxKhung, ThanhTT } from '../../_erp/khung'
import { useCongDoan } from './useCongDoan'
import { BangCauHinh } from './bang-cau-hinh'
import { ThemCongDoan } from './them-cong-doan'

/** Ghép lớp — không template string có khoảng trắng đầu (hook format lột mất, bẫy 03/11). */
const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

/**
 * CẤU HÌNH CÔNG ĐOẠN — màn C1 của bản vẽ 03/11/2026 (không kit).
 *
 * Trái: lưới công đoạn (thứ tự ↑ ↓ · mã · tên · đếm bằng · áp cho · tổ · số ô
 * riêng · số mã lỗi · ghi chú suy ra). Phải: bảng cấu hình của công đoạn đang chọn.
 * Lưu ở Action Pane góc phải; bị chặn thì nói vì sao ngay cạnh nút.
 *
 * Bước 2 bản vẽ Lộ trình 21/12/2026 (khung 3, Q4–Q5): thứ tự ở đây = thứ tự cột ở
 * Lộ trình và Ghi sản lượng, nên đổi được bằng ↑ ↓ (ghi ngay) và chọn chỗ đứng khi
 * thêm; luật thứ tự ở `lib/thu-tu-cong-doan` — máy chủ kiểm lại bằng cùng hàm.
 */
export function CongDoanScreen({ data }: { data: StageConfigPayload }) {
  const d = useCongDoan(data)
  const { stages, chon, nhap, dirty, busy, loi, thongBao, them } = d
  const teamName = new Map(d.data.teams.map((t) => [t.id, t.name]))
  const { counting } = d.data
  const labelOf = (c: string) => stages.find((s) => s.code === c)?.label ?? c

  const active = stages.filter((s) => s.is_active)
  const coTo = active.filter((s) => s.team_ids.length > 0)
  const chuaTo = active.filter((s) => s.team_ids.length === 0)
  const soORieng = active.reduce((n, s) => n + s.fields.length, 0)
  const soMaLoi = active.reduce((n, s) => n + s.defect_codes.length, 0)

  const luuWhy = !nhap
    ? 'Chọn một công đoạn'
    : !dirty
      ? 'Chưa đổi gì'
      : nhap.label.trim() === ''
        ? 'Tên công đoạn đang trống'
        : nhap.fields.some((f) => !f.field_key || !f.label)
          ? 'Có ô riêng chưa có khoá hoặc tên'
          : nhap.defect_codes.some((x) => !x.code || !x.label)
            ? 'Có mã lỗi chưa có mã hoặc tên'
            : null

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, code: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      d.chonCongDoan(code)
    }
  }

  /** Ghi chú suy từ mốc đếm — [chữ ngắn trong ô 100px, câu đủ ở title]. */
  const ghiChu = (code: string): [string, string] => {
    if (code === counting.join)
      return ['ghép: ct → cụm', 'công đoạn ghép — đổi đơn vị: chi tiết → cụm']
    if (counting.finish[0] === code)
      return ['đầu thành phẩm', 'bắt đầu chặng thành phẩm — đếm theo bộ']
    if (counting.finish.includes(code)) return ['thành phẩm', 'chặng thành phẩm']
    return ['', '']
  }

  /** Cột Áp cho (Q4): đếm chi tiết → nhóm vật tư; cụm / bộ → phạm vi theo bậc đếm. */
  const apCho = (s: (typeof stages)[number]): { txt: string; mo: boolean } => {
    if (!s.is_active) return { txt: '—', mo: true }
    if (s.meta.count_level === 'unit') return { txt: 'cả SP', mo: true }
    if (s.meta.count_level === 'cluster') return { txt: 'mọi cụm của SP', mo: true }
    const g = apChoCua(s)
    return g.length
      ? { txt: g.map((x) => partGroupLabel(x)).join(' · '), mo: false }
      : { txt: 'chi tiết đang gia công', mo: true }
  }

  /** Nút ↑ ↓ (Q5). Bị chặn thì khoá mềm: title nói vì sao, bấm thì câu đỏ trên đầu bảng. */
  const nutNhich = (code: string, label: string, huong: -1 | 1) => {
    const why = d.lyDoNhich(code, huong)
    return (
      <button
        type="button"
        className="cd-mv"
        aria-label={`Đưa ${label} ${huong < 0 ? 'lên' : 'xuống'}`}
        aria-disabled={!!why || busy || undefined}
        title={why ?? `Đưa ${label} ${huong < 0 ? 'lên' : 'xuống'} một bậc`}
        onClick={(e) => {
          e.stopPropagation()
          void d.nhich(code, huong)
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {huong < 0 ? '↑' : '↓'}
      </button>
    )
  }

  return (
    <SxKhung label="Cấu hình công đoạn">
      <DauTrang
        crumb="Cấu hình"
        title="Công đoạn"
        ctx={
          <>
            danh mục dùng chung mọi SP · <b>{active.length}</b> mã
          </>
        }
        actions={
          <>
            <ApNhom>
              <ApNut onClick={d.moThem} why={them ? 'Đang thêm' : null}>
                ＋ Thêm công đoạn
              </ApNut>
            </ApNhom>
            <ApNhom>
              {dirty && <ApNut onClick={d.huy}>Huỷ</ApNut>}
              <ApNut primary onClick={d.luu} why={luuWhy} busy={busy}>
                Lưu {nhap ? nhap.label : ''}
              </ApNut>
            </ApNhom>
          </>
        }
      />
      {them && <ThemCongDoan d={d} />}
      {loi && (
        <div className="sx-note stop" role="alert">
          <b>Chưa lưu được:</b> {loi}
        </div>
      )}
      {!loi && thongBao && (
        <div className="sx-note ok" role="status">
          {thongBao}
        </div>
      )}
      <div className="sx-two">
        <div className="sx-grid">
          <table className="sx-tb" aria-label="Danh mục công đoạn">
            <colgroup>
              {/* Đo 21/12 ở 1280 (lưới 828px): nội dung dài nhất mỗi cột + đệm 16. */}
              <col style={{ width: 64 }} />
              <col style={{ width: 94 }} />
              <col style={{ width: 108 }} />
              <col style={{ width: 62 }} />
              <col style={{ width: 146 }} />
              <col style={{ width: 128 }} />
              <col style={{ width: 66 }} />
              <col style={{ width: 60 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Thứ tự</th>
                <th>Mã</th>
                <th>Tên</th>
                <th title="Đếm bằng">Đếm</th>
                <th title="Tick ở Lộ trình công đoạn thì gắn vào đâu">Áp cho</th>
                <th>Tổ phụ trách</th>
                <th className="r">Ô riêng</th>
                <th className="r">Mã lỗi</th>
                <th>Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {stages.map((s) => {
                const on = s.code === chon?.code
                const tos = s.team_ids.map((id) => teamName.get(id) ?? '?')
                const ap = apCho(s)
                const [ghiNgan, ghiDu] = s.is_active
                  ? ghiChu(s.code)
                  : ['ngừng dùng', 'đã ngừng dùng']
                return (
                  <tr
                    key={s.code}
                    className={cx('d', on && 'on', !s.is_active && 'off')}
                    tabIndex={0}
                    aria-selected={on}
                    onClick={() => d.chonCongDoan(s.code)}
                    onKeyDown={(e) => onRowKey(e, s.code)}
                  >
                    <td className="cd-tt">
                      {s.is_active && (
                        <>
                          {nutNhich(s.code, s.label, -1)}
                          {nutNhich(s.code, s.label, 1)}
                        </>
                      )}
                    </td>
                    <td className="ma">{s.code}</td>
                    <td title={s.label}>{s.label}</td>
                    <td>{COUNT_LEVEL_LABEL[s.meta.count_level].replace(' (cái)', '')}</td>
                    <td className={ap.mo ? 'mut' : undefined} title={ap.txt}>
                      {ap.txt}
                    </td>
                    <td
                      className={s.is_active && tos.length === 0 ? 'warn' : undefined}
                      style={{ whiteSpace: 'normal', lineHeight: 1.25 }}
                      title={tos.join(' · ')}
                    >
                      {tos.length
                        ? tos.join(' · ')
                        : s.is_active
                          ? 'chưa tổ nào nhận'
                          : '—'}
                    </td>
                    <td className={cx('r num', !s.fields.length && 'empty')}>
                      {s.fields.length}
                    </td>
                    <td className={cx('r num', !s.defect_codes.length && 'empty')}>
                      {s.defect_codes.length}
                    </td>
                    <td
                      className="mut"
                      style={{ whiteSpace: 'normal', lineHeight: 1.25 }}
                      title={ghiDu}
                    >
                      {ghiNgan}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>
                  {active.length} công đoạn · {coTo.length} có tổ · thứ tự ở đây = thứ tự
                  cột ở Lộ trình và Ghi sản lượng
                </td>
                <td className={chuaTo.length ? 'warn' : undefined}>
                  {chuaTo.length ? `${chuaTo.length} chưa tổ nào nhận` : 'tổ đủ'}
                </td>
                <td className="r num">{soORieng}</td>
                <td className="r num">{soMaLoi}</td>
                <td className="mut">
                  +{d.data.shared_defect_codes.length} mã lỗi dùng chung
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div>
          <BangCauHinh d={d} />
        </div>
      </div>
      <ThanhTT
        left={
          <>
            Ghép ở <b>{counting.join ? labelOf(counting.join) : '—'}</b> · thành phẩm:{' '}
            <b>
              {counting.finish.length ? counting.finish.map(labelOf).join(' → ') : '—'}
            </b>
          </>
        }
        right={
          dirty ? (
            <span className="warn">Đang sửa {nhap?.label} — chưa lưu</span>
          ) : (
            'Danh mục dùng chung mọi SP'
          )
        }
      />
    </SxKhung>
  )
}
