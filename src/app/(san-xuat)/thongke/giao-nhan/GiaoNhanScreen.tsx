'use client'

import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { Chieu } from '@/lib/pgt-list'
import { CHIP_TL, type ChipTL } from '@/lib/pgt-theo-lenh'
import { cx, TAB_LABEL, type Payload, type Tab } from './giao-nhan.shared'
import { BangChoGiao } from './bang-cho-giao'
import { BangPhieu } from './bang-phieu'
import { BangTheoLenh } from './bang-theo-lenh'
import { useGiaoNhan } from './useGiaoNhan'

const CHIP_LABEL: Record<ChipTL, string> = {
  vuong: 'Đang vướng',
  deu: 'Chạy đều',
  chua_phieu: 'Chưa có phiếu',
  tat_ca: 'Tất cả',
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * DANH SÁCH PHIẾU GIAO TỔ — B3 của bản vẽ C3CFrTWYecbksn1AP3WNSV (mục A, duyệt
 * 02/12/2026). KHÔNG kit — khung `_erp` của Sản xuất. Khuôn C: "trong mọi phiếu,
 * phiếu nào cần tôi động vào?" — mỗi phiếu một hàng, bấm hàng mở trang phiếu
 * (`/thongke/giao-nhan/[số]`: nhận, nhận hộ, huỷ, đảo, in). Gồm cả lệnh đã xong.
 */
export function GiaoNhanScreen({
  data,
  gui,
  tabDau = null,
}: {
  data: Payload
  gui: string | null
  tabDau?: Tab | null
}) {
  const d = useGiaoNhan(data, gui, tabDau)
  const { p } = d
  const choNhan = d.counts.cho_nhan
  const lsxChon = p.ky.lsx
  const cg = d.tab === 'cho_giao'
  const tl = d.tab === 'theo_lenh'

  return (
    <SxKhung bare label="Giao nhận">
      <div className="sx-body">
        {/* Đầu trang hai dòng + Action Pane chia nhóm (Q5 bản vẽ RZL2DquF…, 10/12/2026). */}
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">Luân chuyển BTP</span>
            <h1>
              Giao nhận{' '}
              <span className="mut" style={{ fontWeight: 400, fontSize: 12.5 }}>
                · {d.team ? <>đang xem {d.team.name}</> : 'mọi tổ'}
              </span>
            </h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            <ApNhomNhan lb="Liên quan">
              <ApNut href="/thongke/ghi">Ghi sản lượng</ApNut>
              <ApNut
                href={
                  lsxChon
                    ? `/thongke/giao-nhan/ton?lsx=${lsxChon}`
                    : '/thongke/giao-nhan/ton'
                }
              >
                Tồn BTP
              </ApNut>
            </ApNhomNhan>
            <ApNhomNhan lb="In · Xuất">
              <ApNut onClick={() => window.open(d.inHomNay, '_blank')}>
                Phiếu hôm nay
              </ApNut>
            </ApNhomNhan>
            <ApNhomNhan lb="Tạo">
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
            </ApNhomNhan>
          </div>
        </div>

        <TabNgang
          label="Phiếu giao tổ"
          tabs={d.tabs.map((t) => ({
            key: t,
            label: TAB_LABEL[t],
            n: t === 'theo_lenh' ? d.chipN.vuong : d.counts[t],
            on: d.tab === t,
            onClick: () => d.setTab(t),
          }))}
        />

        <div className="sx-hc">
          {!tl && (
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
          )}
          {d.teamId && !cg && !tl && (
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
              style={tl ? { width: 120 } : undefined}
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
          {!cg && (
            <>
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
            </>
          )}
          {tl &&
            CHIP_TL.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={d.chipTL === c}
                className={cx('c', d.chipTL === c && 'on', d.chipN[c] === 0 && 'z')}
                onClick={() => d.setChipTL(c)}
              >
                {CHIP_LABEL[c]} <b>{d.chipN[c]}</b>
              </button>
            ))}
          <input
            className="sx-in"
            value={d.tim}
            onChange={(e) => d.setTim(e.target.value)}
            placeholder={
              tl
                ? 'Tìm lệnh, khách…'
                : cg
                  ? 'Tìm mã lệnh, khách…'
                  : 'Tìm số phiếu, mã SP, cụm, người lập…'
            }
            aria-label="Tìm phiếu"
            style={{ width: tl ? 110 : 240 }}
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

        {d.coChon && d.chonDuoc.length > 0 && (
          <div className={d.loiNhan ? 'sx-note stop' : 'sx-note ok'}>
            <span>
              Đã chọn <b>{d.daChon.length}</b> / {d.chonDuoc.length} phiếu
            </span>
            <input
              className="sx-in"
              value={d.tenNhan}
              onChange={(e) => d.setTenNhan(e.target.value)}
              placeholder="người nhận (khi nhận hộ)"
              aria-label="Người nhận hàng khi nhận hộ"
              style={{ width: 180 }}
            />
            <button
              type="button"
              className="sx-btn p"
              disabled={!d.daChon.length || d.busy}
              onClick={d.nhanDu}
            >
              {d.busy ? 'Đang nhận…' : `Nhận đủ ${d.daChon.length || ''} phiếu`}
            </button>
            <span className="mut">
              {d.loiNhan ??
                (d.thieuTen > 0 && !d.tenNhan
                  ? `${d.thieuTen} phiếu chưa ghi người nhận — nhận hộ thì ghi tên ở ô bên`
                  : 'Nhận đủ = số nhận bằng số giao mọi dòng; nhận lệch thì mở từng phiếu')}
            </span>
          </div>
        )}

        {cg ? <BangChoGiao d={d} /> : tl ? <BangTheoLenh d={d} /> : <BangPhieu d={d} />}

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
          right={
            tl
              ? 'Số gom từ tab Chờ giao + phiếu · bấm mã lệnh mở Hồ sơ lệnh, Xem › mở mọi phiếu của lệnh'
              : cg
                ? 'Tồn = làm xong chưa giao, cùng số lưới Lập phiếu · vàng = nằm quá 2 ngày'
                : 'Không bắt lập phiếu — ghi sổ vẫn được'
          }
        />
      </div>
    </SxKhung>
  )
}
