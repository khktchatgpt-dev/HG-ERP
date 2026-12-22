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
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { hrefCongDoan, hrefThem, useCongDoan } from './useCongDoan'
import { DEM_TEN, TABS, TAB_LABEL, khopTim, trongTab } from './cong-doan.shared'
import { FactBoxDs } from './fact-box-ds'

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
  maTren,
}: {
  data: StageConfigPayload
  /** Mã × lệnh đang chạy đi qua từng công đoạn (`soMaQua`, cùng lưới Lộ trình). */
  maTren: { theo: Record<string, number>; tong: number }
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
  const hang = stages.filter((s) => trongTab(s, tab) && khopTim(s, d.tim))
  const coTo = hang.filter((s) => s.team_ids.length > 0).length
  const diQua = (code: string) => d.data.di_qua[code] ?? []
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
          <ApNhomNhan lb="Liên quan">
            <ApNut href="/thiet-lap/lo-trinh">Lộ trình theo SP</ApNut>
          </ApNhomNhan>
        </div>
      </div>
      <div className="sx-hc" role="tablist" aria-label="Khung nhìn công đoạn">
        <label className="c srch">
          <input
            type="search"
            value={d.tim}
            onChange={(e) => d.setTim(e.target.value)}
            placeholder="Lọc theo tên công đoạn"
            aria-label="Lọc công đoạn theo tên"
          />
        </label>
        {TABS.map((t) => {
          const n = stages.filter((s) => trongTab(s, t)).length
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={cx('c', tab === t && 'on', n === 0 && 'z')}
              onClick={() => d.setTab(t)}
            >
              {TAB_LABEL[t]} <b>{n}</b>
            </button>
          )
        })}
      </div>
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
      <div className="cd-ct">
        <div className="m sx-grid">
          <table className="sx-tb cd-ds" aria-label="Danh mục công đoạn">
            <colgroup>
              <col style={{ width: '4%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '16%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '10%' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="r">
                  #
                </th>
                <th scope="col">Công đoạn</th>
                <th scope="col">Đếm bằng</th>
                <th scope="col" title="Tick ở Lộ trình theo SP thì gắn vào đâu">
                  Áp cho
                </th>
                <th scope="col">Tổ phụ trách</th>
                <th
                  scope="col"
                  className="r"
                  title="Số mã trên lệnh đang chạy đi qua công đoạn — cùng số lưới Lộ trình theo SP"
                >
                  Mã trên lệnh
                </th>
                <th scope="col" className="r" title="Phiếu đã ghi, gồm nhập bù">
                  Phiếu
                </th>
              </tr>
            </thead>
            <tbody>
              {hang.length === 0 && (
                <tr>
                  <td colSpan={7} className="cd-rong">
                    {d.tim.trim()
                      ? `Không công đoạn nào khớp “${d.tim.trim()}” trong khung nhìn ${TAB_LABEL[tab]}.`
                      : tab === 'ngung'
                        ? 'Không có công đoạn nào ngừng dùng. Ngừng dùng ở hồ sơ từng công đoạn — chỉ được khi chưa ghi phiếu nào.'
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
                const moc = s.is_active ? mocDem(s.code) : ''
                const nMa = maTren.theo[s.code]
                const nKhai = diQua(s.code).length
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
                    <td title={moc || undefined}>
                      {DEM_TEN[s.meta.count_level]}
                      {moc && <span className="mut"> · {moc}</span>}
                      {!s.is_active && <span className="mut"> · ngừng dùng</span>}
                    </td>
                    {/* D3 vòng 2: mặc định (mọi cụm / cả SP) để trống; FactBox vẫn nói. */}
                    <td title={ap.txt}>{ap.mo ? '' : ap.txt}</td>
                    <td
                      className={s.is_active && !tos.length ? 'warn' : undefined}
                      title={tos.join(', ')}
                    >
                      {tos.length ? tos.join(', ') : 'chưa có tổ'}
                    </td>
                    <td
                      className={cx('r num', !nMa && 'empty')}
                      title={
                        s.meta.count_level === 'unit'
                          ? 'Đếm theo bộ — mọi mã trên lệnh đều qua'
                          : `Hồ sơ SP khai riêng: ${nKhai} mã`
                      }
                    >
                      {nMa === undefined ? (
                        '—'
                      ) : nMa > 0 && s.meta.count_level !== 'unit' ? (
                        <Link
                          href={`/thiet-lap/lo-trinh?cd=${encodeURIComponent(s.code)}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {so(nMa)}
                        </Link>
                      ) : (
                        so(nMa)
                      )}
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
                <td
                  className={coTo < hang.length && tab !== 'ngung' ? 'warn' : undefined}
                >
                  {coTo} có tổ · {hang.length - coTo} chưa
                </td>
                <td className="r num" title="Mã × lệnh đang chạy — không cộng dọc">
                  / {so(maTren.tong)}
                </td>
                <td className="r num">{so(tongPhieu)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {chon && (
          <FactBoxDs
            s={chon}
            moc={chon.is_active ? mocDem(chon.code) : ''}
            apCho={apCho(chon).txt}
            tos={chon.team_ids.map((id) => teamName.get(id) ?? '?')}
            diQua={diQua(chon.code)}
            chungLoi={chungLoi}
            maTren={maTren.theo[chon.code]}
          />
        )}
      </div>
      <ThanhTT
        left={`${hang.length} dòng${chon ? ` · chọn: ${chon.label}` : ''} · thứ tự ở đây = thứ tự cột ở Lộ trình và Ghi sản lượng`}
        right="Mã trên lệnh: mã × lệnh đang chạy đi qua · Phiếu gồm nhập bù"
      />
    </SxKhung>
  )
}
