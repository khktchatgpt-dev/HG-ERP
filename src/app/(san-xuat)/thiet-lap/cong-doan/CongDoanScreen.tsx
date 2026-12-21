'use client'

import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import type { KeyboardEvent } from 'react'
import type {
  StageConfigPayload,
  StageConfigView,
} from '@/modules/dept/production/stage-config.service'
import { apChoCua } from '@/lib/stage-config'
import { partGroupLabel } from '@/lib/part-groups'
import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { hrefCongDoan, hrefThem, useCongDoan } from './useCongDoan'
import { DEM_TEN, TABS, TAB_LABEL, demOPhieu, trongTab } from './cong-doan.shared'

/** Ghép lớp — không template string có khoảng trắng đầu (hook format lột mất, bẫy 03/11). */
const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')
const so = (n: number) => n.toLocaleString('vi-VN')

/**
 * CẤU HÌNH CÔNG ĐOẠN · DANH SÁCH — B2 bản vẽ dựng lại 21/12/2026
 * (https://claude.ai/artifact/BYe1dvDsa2fqu72nBHnyNW, khung 1, duyệt Q1–Q7).
 *
 * "Công đoạn nào đang thiếu gì?" — một bảng đọc, mỗi công đoạn một hàng: đếm bằng ·
 * mốc đếm · áp cho · tổ · số ô trên phiếu · mã lỗi · phiếu đã ghi. Sửa ở TRANG
 * RIÊNG từng công đoạn (Q3 — bỏ khung sửa 400px bên phải); mã ẩn khỏi bảng (Q7).
 * Thứ tự ở đây = thứ tự cột ở Lộ trình và Ghi sản lượng: ↑ ↓ trên Action Pane nhích
 * dòng đang chọn, luật ở `lib/thu-tu-cong-doan` (máy chủ kiểm lại bằng cùng hàm).
 */
export function CongDoanScreen({
  data,
  crumb,
}: {
  data: StageConfigPayload
  /** "Thống kê › Thiết lập" / "Sản xuất › Thiết lập" — theo khu đang đứng. */
  crumb: string
}) {
  const d = useCongDoan(data)
  const router = useRouterBao()
  const { stages, chon, busy, loi, thongBao, tab } = d
  const teamName = new Map(d.data.teams.map((t) => [t.id, t.name]))
  const { counting } = d.data

  const dangDung = stages.filter((s) => s.is_active)
  const viTri = new Map(dangDung.map((s, i) => [s.code, i + 1]))
  const hang = stages.filter((s) => trongTab(s, tab))
  const coTo = hang.filter((s) => s.team_ids.length > 0).length
  const tongLoi = hang.reduce((n, s) => n + s.defect_codes.length, 0)
  const tongPhieu = hang.reduce((n, s) => n + s.doc_count, 0)
  const chungLoi = d.data.shared_defect_codes.length

  /** Mốc đếm — suy từ cấu hình (`countingOf`), không khai tay. */
  const mocDem = (code: string) =>
    code === counting.join
      ? 'Ghép chi tiết → cụm'
      : counting.finish[0] === code
        ? 'Bắt đầu đếm bộ'
        : ''

  /** Áp cho: đếm chi tiết → nhóm vật tư; cụm / bộ → phạm vi do bậc đếm quyết (chữ xám). */
  const apCho = (s: StageConfigView): { txt: string; mo: boolean } => {
    if (s.meta.count_level === 'unit') return { txt: 'cả SP', mo: true }
    if (s.meta.count_level === 'cluster') return { txt: 'mọi cụm', mo: true }
    const g = apChoCua(s)
    return g.length
      ? { txt: g.map((x) => partGroupLabel(x)).join(', '), mo: false }
      : { txt: 'chi tiết đang gia công', mo: true }
  }

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, code: string) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'Enter') {
      e.preventDefault()
      router.push(hrefCongDoan(code))
    } else if (e.key === ' ') {
      e.preventDefault()
      d.chonCongDoan(code)
    }
  }

  /** ↑ ↓ của dòng đang chọn. Bị chặn: mờ, tooltip nói vì sao, bấm thì câu đỏ dưới đầu trang. */
  const nutNhich = (huong: -1 | 1) => {
    const why = !chon
      ? 'Chọn một dòng'
      : !chon.is_active
        ? 'Công đoạn ngừng dùng không xếp chỗ'
        : d.lyDoNhich(chon.code, huong)
    return (
      <button
        type="button"
        className="sx-btn"
        aria-disabled={!!why || busy || undefined}
        title={why ?? `Đưa ${chon?.label} ${huong < 0 ? 'lên' : 'xuống'} một bậc`}
        onClick={() => {
          if (chon?.is_active) void d.nhich(chon.code, huong)
        }}
      >
        {huong < 0 ? '↑ Lên' : '↓ Xuống'}
      </button>
    )
  }

  return (
    <SxKhung bare label="Công đoạn">
      <div className="tb3-ph">
        <div className="t">
          <span className="crumb">{crumb}</span>
          <h1>
            Công đoạn{' '}
            <span className="mut" style={{ fontWeight: 400, fontSize: 13 }}>
              · dùng chung mọi sản phẩm
            </span>
          </h1>
        </div>
        <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
          <ApNhomNhan lb="Công đoạn">
            {/* Q6 (B3): trang Thêm riêng; đứng sau + đếm như công đoạn đang chọn. */}
            <ApNut primary href={hrefThem(chon?.is_active ? chon.code : null)}>
              ＋ Thêm công đoạn
            </ApNut>
            {chon ? (
              <ApNut href={hrefCongDoan(chon.code)}>Mở {chon.label}</ApNut>
            ) : (
              <span className="sx-btn" aria-disabled="true">
                Mở
              </span>
            )}
          </ApNhomNhan>
          <ApNhomNhan lb="Thứ tự">
            {nutNhich(-1)}
            {nutNhich(1)}
          </ApNhomNhan>
          <ApNhomNhan lb="Xem">
            <ApNut href="/thiet-lap/lo-trinh">Lộ trình theo SP ›</ApNut>
          </ApNhomNhan>
        </div>
      </div>
      <TabNgang
        label="Lọc công đoạn"
        tabs={TABS.map((t) => ({
          key: t,
          label: TAB_LABEL[t],
          n: stages.filter((s) => trongTab(s, t)).length,
          on: tab === t,
          onClick: () => d.setTab(t),
        }))}
      />
      {loi && (
        <div className="sx-note stop" role="alert">
          <b>Chưa được:</b> {loi}
        </div>
      )}
      {!loi && thongBao && (
        <div className="sx-note ok" role="status">
          {thongBao}
        </div>
      )}
      <div className="sx-grid">
        <table className="sx-tb cd-ds" aria-label="Danh mục công đoạn">
          <colgroup>
            <col style={{ width: '4%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '11%' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="r">
                #
              </th>
              <th scope="col">Công đoạn</th>
              <th scope="col">Đếm bằng</th>
              <th scope="col">Mốc đếm</th>
              <th scope="col" title="Tick ở Lộ trình công đoạn thì gắn vào đâu">
                Áp cho
              </th>
              <th scope="col">Tổ phụ trách</th>
              <th scope="col" className="r" title="Gồm SL đạt">
                Ô phiếu
              </th>
              <th scope="col" className="r" title="Chưa gồm mã dùng chung">
                Mã lỗi
              </th>
              <th scope="col" className="r">
                Phiếu đã ghi
              </th>
            </tr>
          </thead>
          <tbody>
            {hang.length === 0 && (
              <tr>
                <td colSpan={9} className="cd-rong">
                  {tab === 'ngung'
                    ? 'Không có công đoạn nào ngừng dùng. Ngừng dùng ở trang từng công đoạn (Khác › Ngừng dùng…) — chỉ được khi chưa ghi phiếu nào.'
                    : tab === 'chua_to'
                      ? 'Công đoạn nào cũng đã có tổ phụ trách.'
                      : tab === 'chua_phieu'
                        ? 'Công đoạn nào cũng đã có phiếu ghi sổ.'
                        : 'Chưa có công đoạn nào — bấm ＋ Thêm công đoạn.'}
                </td>
              </tr>
            )}
            {hang.map((s) => {
              const on = s.code === chon?.code
              const tos = s.team_ids.map((id) => teamName.get(id) ?? '?')
              const ap = apCho(s)
              const o = demOPhieu(s.meta.core, s.fields)
              return (
                <tr
                  key={s.code}
                  className={cx('d', on && 'on', !s.is_active && 'off')}
                  tabIndex={0}
                  aria-selected={on}
                  onClick={() => d.chonCongDoan(s.code)}
                  onKeyDown={(e) => onRowKey(e, s.code)}
                >
                  <td className="r num mut">{viTri.get(s.code) ?? '—'}</td>
                  <th scope="row">
                    <Link
                      href={hrefCongDoan(s.code)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {s.label}
                    </Link>
                  </th>
                  <td>{DEM_TEN[s.meta.count_level]}</td>
                  <td>
                    {s.is_active ? (
                      mocDem(s.code)
                    ) : (
                      <span className="mut">ngừng dùng</span>
                    )}
                  </td>
                  <td className={ap.mo ? 'mut' : undefined} title={ap.txt}>
                    {ap.txt}
                  </td>
                  <td
                    className={s.is_active && !tos.length ? 'warn' : undefined}
                    title={tos.join(', ')}
                  >
                    {tos.length ? tos.join(', ') : 'chưa có tổ'}
                  </td>
                  <td className="r num">{o.hien}</td>
                  <td className={cx('r num', !s.defect_codes.length && 'empty')}>
                    {s.defect_codes.length}
                  </td>
                  <td className={cx('r num', !s.doc_count && 'empty')}>
                    {so(s.doc_count)}
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td>{hang.length} công đoạn</td>
              <td />
              <td />
              <td />
              <td className={coTo < hang.length && tab !== 'ngung' ? 'warn' : undefined}>
                {coTo} có tổ
              </td>
              <td />
              <td className="r num">{so(tongLoi)}</td>
              <td className="r num">{so(tongPhieu)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <ThanhTT
        left="Thứ tự ở đây = thứ tự cột ở Lộ trình và Ghi sản lượng"
        right={`Mã lỗi: chưa gồm ${chungLoi} mã dùng chung · Ô phiếu: gồm SL đạt`}
      />
    </SxKhung>
  )
}
