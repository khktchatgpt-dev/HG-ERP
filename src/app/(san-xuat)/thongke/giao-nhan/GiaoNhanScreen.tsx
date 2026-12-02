'use client'

import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { Chieu } from '@/lib/pgt-list'
import { TAB_LABEL, type Payload } from './giao-nhan.shared'
import { BangPhieu } from './bang-phieu'
import { useGiaoNhan } from './useGiaoNhan'

const ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * DANH SÁCH PHIẾU GIAO TỔ — B3 của bản vẽ C3CFrTWYecbksn1AP3WNSV (mục A, duyệt
 * 02/12/2026). KHÔNG kit — khung `_erp` của Sản xuất. Khuôn C: "trong mọi phiếu,
 * phiếu nào cần tôi động vào?" — mỗi phiếu một hàng, bấm hàng mở trang phiếu
 * (`/thongke/giao-nhan/[số]`: nhận, nhận hộ, huỷ, đảo, in). Gồm cả lệnh đã xong.
 */
export function GiaoNhanScreen({ data, gui }: { data: Payload; gui: string | null }) {
  const d = useGiaoNhan(data, gui)
  const { p } = d
  const choNhan = d.counts.cho_nhan
  const lsxChon = p.ky.lsx

  return (
    <SxKhung bare label="Giao nhận">
      <div className="sx-body">
        <DauTrang
          crumb="Ghi sổ"
          title="Giao nhận"
          ctx={
            d.team ? (
              <>
                đang xem: <b>{d.team.name}</b>
              </>
            ) : (
              'mọi tổ'
            )
          }
          actions={
            <>
              <ApNhom>
                <ApNut href="/thongke/ghi">Ghi sản lượng</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut
                  primary
                  href={
                    lsxChon
                      ? `/thongke/giao-nhan/moi?lsx=${lsxChon}`
                      : '/thongke/giao-nhan/moi'
                  }
                >
                  ＋ Lập phiếu giao
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <TabNgang
          label="Phiếu giao tổ"
          tabs={d.tabs.map((t) => ({
            key: t,
            label: TAB_LABEL[t],
            n: d.counts[t],
            on: d.tab === t,
            onClick: () => d.setTab(t),
          }))}
        />

        <div className="sx-hc">
          <label className="c">
            Tổ
            <select
              value={d.teamId}
              onChange={(e) => d.setTeamId(e.target.value)}
              aria-label="Tổ đang xem"
            >
              <option value="">mọi tổ</option>
              {p.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.id === p.me?.team_id ? ' (tổ tôi)' : ''}
                </option>
              ))}
            </select>
          </label>
          {d.teamId && (
            <label className="c">
              Chiều
              <select
                value={d.chieu}
                onChange={(e) => d.setChieu(e.target.value as Chieu)}
                aria-label="Chiều"
              >
                <option value="ca">nhận + giao</option>
                <option value="nhan">tổ nhận</option>
                <option value="giao">tổ giao</option>
              </select>
            </label>
          )}
          <label className="c">
            Lệnh
            <select
              value={lsxChon ?? ''}
              onChange={(e) => d.doiLoc({ lsx: e.target.value || null })}
              aria-label="Lọc lệnh"
            >
              <option value="">tất cả</option>
              {p.lsx.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                  {l.closed ? ' (đã xong)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="c">
            Từ
            <input
              type="date"
              value={p.ky.tu}
              max={p.ky.den}
              onChange={(e) =>
                ISO.test(e.target.value) && d.doiLoc({ tu: e.target.value })
              }
              aria-label="Từ ngày"
            />
          </label>
          <label className="c">
            đến
            <input
              type="date"
              value={p.ky.den}
              min={p.ky.tu}
              max={p.today}
              onChange={(e) =>
                ISO.test(e.target.value) && d.doiLoc({ den: e.target.value })
              }
              aria-label="Đến ngày"
            />
          </label>
          <input
            className="sx-in"
            value={d.tim}
            onChange={(e) => d.setTim(e.target.value)}
            placeholder="Tìm số phiếu, mã SP, cụm, người lập…"
            aria-label="Tìm phiếu"
            style={{ width: 240 }}
          />
        </div>

        {d.thongBao && (
          <div className="sx-note ok">
            <span>{d.thongBao}</span>
            <button type="button" className="lnk mut" onClick={() => d.setThongBao(null)}>
              Đóng
            </button>
          </div>
        )}

        <BangPhieu d={d} />

        <ThanhTT
          left={
            <>
              {d.team ? <>Chờ {d.team.name} nhận</> : 'Đang chờ nhận'} <b>{choNhan}</b>{' '}
              phiếu
              {d.team && (
                <>
                  {' '}
                  · {d.team.name} đã giao chờ tổ khác <b>{d.counts.da_giao}</b> phiếu
                </>
              )}
              {d.ngoaiKy > 0 && (
                <span className="mut">
                  {' '}
                  · {d.ngoaiKy} phiếu cũ hơn kỳ vẫn hiện vì còn chờ nhận
                </span>
              )}
            </>
          }
          right="Không bắt lập phiếu — ghi sổ vẫn được"
        />
      </div>
    </SxKhung>
  )
}
