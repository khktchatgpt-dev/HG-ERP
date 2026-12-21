'use client'

import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import { ctKeyOf } from '@/lib/pgt-nhom'
import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { tachLenh } from '@/lib/ton-btp'
import type { LapPhieuPayload } from '@/modules/dept/production/transfer-docs.service'
import { cx, dmy, fmt } from '../giao-nhan.shared'
import { LuoiLapPhieu } from './luoi-lap-phieu'
import { useLapPhieu, type ChonLap } from './useLapPhieu'

/**
 * LẬP PHIẾU GIAO TỔ — trang riêng (B1, bản vẽ
 * https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV mục B, duyệt Q1–Q7 02/12/2026).
 * Khuôn F (bảng nhập liệu), lối ERP không kit — khung `production/_erp`.
 *
 * Tầng: đầu trang · dải Từ → Đến + người · dải lệnh, ngày · dải lọc · lưới gom
 * SP → cụm → đợt · thanh gửi một hàng (cảnh báo + câu chặn bấm được).
 * v2: bản vẽ https://claude.ai/artifact/CS3hYfLiUC4cRT3DyRWD7c (duyệt Q1–Q5 03/12/2026).
 */
export function LapPhieuScreen({
  data,
  chon,
  noiHong = false,
}: {
  data: LapPhieuPayload
  chon?: ChonLap
  /** Mở từ "Giao bù" / "Giao lại" nhưng dòng chênh / phiếu trả đã xử lý xong. */
  noiHong?: boolean
}) {
  const d = useLapPhieu(data, chon)
  const { p } = d
  const lenh = p.lsx.find((l) => l.id === d.lsxId) ?? null
  const tuTeam = d.team(d.tuTo)
  const denTeam = d.team(d.denTo)
  // stage_code null === keTiep null không phải "kế tiếp" (tổ chưa gắn công đoạn).
  const laKeTiep = (t: { stage_code: string | null }) =>
    d.keTiep != null && t.stage_code === d.keTiep

  return (
    <SxKhung bare label="Lập phiếu giao">
      <div className="sx-body">
        {/* Đầu trang hai dòng + Action Pane chia nhóm (bản vẽ RZL2DquF…, Q1–Q6 10/12/2026). */}
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">Luân chuyển BTP · Chờ giao</span>
            <h1>
              Phiếu giao mới{' '}
              <span className="ma mut" style={{ fontWeight: 400, fontSize: 12.5 }}>
                · số phiếu cấp khi lưu
              </span>
            </h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            <ApNhomNhan lb="Xem">
              <button
                type="button"
                className="sx-btn"
                onClick={d.xemTruoc}
                disabled={!!d.chanXem}
                title={
                  d.chanXem
                    ? `Chưa xem được: ${d.chanXem.msg}`
                    : 'Mở tờ phiếu in ở tab mới — chưa gửi, chưa cấp số'
                }
              >
                Xem trước bản in
              </button>
              {d.lsxId && (
                <ApNut href={`/thongke/giao-nhan/ton?lsx=${d.lsxId}`}>
                  Tồn BTP của lệnh
                </ApNut>
              )}
            </ApNhomNhan>
            <ApNhomNhan lb="Đóng">
              <ApNut
                href={
                  d.lsxId ? `/thongke/giao-nhan?lsx=${d.lsxId}` : '/thongke/giao-nhan'
                }
              >
                Huỷ, về danh sách
              </ApNut>
            </ApNhomNhan>
          </div>
        </div>

        {chon?.noi && (
          <div className="sx-note">
            <b>
              {chon.noi.loai === 'giao_bu'
                ? 'Phiếu giao bù'
                : 'Phiếu giao lại hàng đã sửa'}
            </b>
            {' — '}
            {chon.noi.nhan}. Tổ, công đoạn và số đã điền sẵn; nhận xong thì{' '}
            {chon.noi.loai === 'giao_bu'
              ? 'dòng chênh tự đóng'
              : '"Lỗi đang sửa" giảm theo'}
            .
          </div>
        )}
        {noiHong && (
          <div className="sx-note stop">
            Dòng chênh / phiếu trả này đã xử lý xong hoặc không còn — phiếu dưới đây là
            phiếu giao thường.
          </div>
        )}

        {/* Q1: MỘT dải trường đầu phiếu — Lệnh · Từ → Đến · Ngày · Người giao · Người
            nhận · Nhận luôn (Dynamics transfer order header). Công đoạn đi theo tổ,
            chỉ mở ô đổi khi bấm "khác" hoặc tổ chưa gắn công đoạn. */}
        <div className="pg-nt">
          <div>
            <span className="l">
              Lệnh{lenh?.ship_date && <small>xuất {dmy(lenh.ship_date)}</small>}
            </span>
            <select
              id="pg-lenh"
              className={cx('f', !d.lsxId && 'on')}
              value={d.lsxId}
              onChange={(e) => d.chonLenh(e.target.value)}
            >
              <option value="">— chọn lệnh —</option>
              {p.lsx.map((l) => {
                const t = tachLenh(l.code, l.customer_name)
                return (
                  <option key={l.id} value={l.id}>
                    {t.ma} · {t.khach}
                  </option>
                )
              })}
            </select>
          </div>
          <div>
            <span className="l">
              Từ tổ · công đoạn
              {!d.tuDoiCd && d.tuTo && (
                <button type="button" className="lnk" onClick={() => d.setTuDoiCd(true)}>
                  khác
                </button>
              )}
            </span>
            <span className="row">
              <select
                id="pg-tu"
                className={cx('f', d.lsxId && !d.tuTo && 'on')}
                value={d.tuTo}
                onChange={(e) => d.chonTuTo(e.target.value)}
              >
                <option value="">— chọn tổ giao —</option>
                {p.teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ·{' '}
                    {t.stage_code ? d.stageLabel(t.stage_code) : 'chưa gắn công đoạn'}
                    {t.id === p.me?.team_id ? ' (tổ tôi)' : ''}
                  </option>
                ))}
              </select>
              {d.tuDoiCd && (
                <CdChon
                  d={d}
                  id="pg-tu-cd"
                  value={d.tuCd}
                  set={d.chonTuCd}
                  nhan="Công đoạn giao"
                />
              )}
            </span>
          </div>
          <div className="arw" aria-hidden>
            →
          </div>
          <div>
            <span
              className="l"
              title={
                d.toKeTiep.length > 1
                  ? d.toKeTiep.map((t) => t.name).join(' · ')
                  : undefined
              }
            >
              Đến tổ · công đoạn
              {d.keTiep && <small>kế tiếp: {d.stageLabel(d.keTiep)}</small>}
              {!d.denDoiCd && d.denTo && (
                <button type="button" className="lnk" onClick={() => d.setDenDoiCd(true)}>
                  khác
                </button>
              )}
            </span>
            <span className="row">
              <select
                id="pg-den"
                className={cx('f', d.tuTo && !d.denTo && 'on')}
                value={d.denTo}
                onChange={(e) => d.chonDenTo(e.target.value)}
              >
                <option value="">— chọn tổ nhận —</option>
                {[...p.teams]
                  .filter((t) => t.id !== d.tuTo)
                  .sort((x, y) => Number(laKeTiep(y)) - Number(laKeTiep(x)))
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ·{' '}
                      {t.stage_code ? d.stageLabel(t.stage_code) : 'chưa gắn công đoạn'}
                      {laKeTiep(t) ? ' · kế tiếp' : ''}
                    </option>
                  ))}
              </select>
              {d.denDoiCd && (
                <CdChon
                  d={d}
                  id="pg-den-cd"
                  value={d.denCd}
                  set={d.setDenCd}
                  nhan="Công đoạn nhận"
                />
              )}
            </span>
          </div>
          <div>
            <span className="l">Ngày giao</span>
            <ONgay
              id="pg-ngay"
              className="f ma"
              value={d.ngay}
              max={p.today}
              onChange={d.setNgay}
              label="Ngày giao"
            />
          </div>
          <div>
            <span className="l">Người giao</span>
            <input
              className="f"
              value={d.nguoiGiao}
              onChange={(e) => d.setNguoiGiao(e.target.value)}
              placeholder={tuTeam ? `người của ${tuTeam.name}` : 'tự điền theo tổ'}
              maxLength={100}
            />
          </div>
          <div>
            <span className="l">Người nhận</span>
            <input
              id="pg-nguoi-nhan"
              className="f"
              value={d.nguoiNhan}
              onChange={(e) => d.setNguoiNhan(e.target.value)}
              placeholder={denTeam ? `người của ${denTeam.name}` : 'họ tên'}
              maxLength={100}
            />
          </div>
          <div>
            <span className="l">Nhận luôn</span>
            <label
              className="ck"
              title="Thống kê ghi hộ: phiếu lưu là ĐÃ NHẬN ĐỦ số giao. Nhận lệch thì bỏ tick, gửi phiếu rồi nhận ở trang phiếu."
            >
              <input
                type="checkbox"
                checked={d.nhanLuon}
                onChange={(e) => d.setNhanLuon(e.target.checked)}
              />
              đủ số
            </label>
          </div>
        </div>

        <LuoiLapPhieu d={d} />

        {d.loi && <div className="sx-err">{d.loi}</div>}

        {/* Thanh gửi MỘT hàng (v2): tổng · cảnh báo bấm được · câu chặn · ghi chú · Gửi */}
        <div className="sx-cb">
          <span className="sum">
            <b>{fmt(d.soMuc)}</b> mục
            {d.tongTheoDv.map(([dv, n]) => (
              <span key={dv}>
                {' '}
                · <b>{fmt(n)}</b> {dv}
              </span>
            ))}
            {denTeam &&
              (d.nhanLuon ? (
                <> → vào tồn {denTeam.name} ngay</>
              ) : (
                <> → {denTeam.name} thấy ở “Chờ tổ nhận”</>
              ))}
          </span>
          {d.ngoaiLoTrinh.length > 0 && (
            <button
              type="button"
              className="lnk pg-canh"
              onClick={() => d.moToi(d.ngoaiLoTrinh[0])}
              title={`Không đi tiếp sang ${d.stageLabel(d.denCd)} ngay sau ${d.stageLabel(d.tuCd)} — vẫn gửi được`}
            >
              {fmt(new Set(d.ngoaiLoTrinh.map(ctKeyOf)).size)} mục ngoài lộ trình ›
            </button>
          )}
          {d.vuotTon.length > 0 && (
            <button
              type="button"
              className="lnk pg-canh"
              onClick={() => d.moToi(d.vuotTon[0])}
              title={d.vuotTon
                .slice(0, 5)
                .map((r) => `${r.name} ${r.dot ?? ''}: tồn ${fmt(r.on_hand)}`)
                .join(' · ')}
            >
              {fmt(new Set(d.vuotTon.map(ctKeyOf)).size)} mục vượt tồn ›
            </button>
          )}
          {d.chan && (
            <span className="blk">
              <button type="button" className="lnk" onClick={() => d.diToi(d.chan!.o)}>
                {d.chan.msg} ›
              </button>
            </span>
          )}
          <span className="sp">
            <label className="pg-gc">
              Ghi chú phiếu
              <input
                value={d.note}
                onChange={(e) => d.setNote(e.target.value)}
                maxLength={500}
              />
            </label>
            <button
              type="button"
              className="sx-btn p"
              onClick={d.gui}
              disabled={!!d.chan || d.busy}
              aria-busy={d.busy || undefined}
            >
              {d.busy ? 'Đang gửi…' : d.nhanLuon ? 'Giao và nhận' : 'Gửi phiếu'}
            </button>
          </span>
        </div>

        <ThanhTT
          left={
            <>
              {d.nhanLuon
                ? 'Nhận luôn: phiếu lưu là đã nhận đủ · sai thì đảo bằng phiếu ngược'
                : 'Gửi rồi chưa nhận thì Thống kê sửa số / huỷ được · đã nhận thì chỉ đảo bằng phiếu ngược'}
            </>
          }
          right="Không bắt lập phiếu — ghi sổ vẫn được"
        />
      </div>
    </SxKhung>
  )
}

/** Ô đổi công đoạn — chỉ hiện khi tổ chưa gắn công đoạn hoặc người dùng bấm "khác". */
function CdChon({
  d,
  id,
  value,
  set,
  nhan,
}: {
  d: ReturnType<typeof useLapPhieu>
  id: string
  value: string
  set: (v: string) => void
  nhan: string
}) {
  return (
    <select
      id={id}
      className="f cd"
      value={value}
      onChange={(e) => set(e.target.value)}
      aria-label={nhan}
    >
      <option value="">—</option>
      {d.p.stages.map((s) => (
        <option key={s.code} value={s.code}>
          {s.label}
        </option>
      ))}
    </select>
  )
}
