'use client'

import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { LapPhieuPayload } from '@/modules/dept/production/transfer-docs.service'
import { dmy, fmt } from '../giao-nhan.shared'
import { LuoiLapPhieu } from './luoi-lap-phieu'
import { useLapPhieu } from './useLapPhieu'

/**
 * LẬP PHIẾU GIAO TỔ — trang riêng (B1, bản vẽ
 * https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV mục B, duyệt Q1–Q7 02/12/2026).
 * Khuôn F (bảng nhập liệu), lối ERP không kit — khung `production/_erp`.
 *
 * Tầng: đầu trang · hai dải chip (tổ giao → tổ nhận · lệnh, ngày, người) · dải
 * lọc · lưới dòng của lệnh · cảnh báo · thanh chốt đáy (câu chặn bấm được).
 */
export function LapPhieuScreen({ data }: { data: LapPhieuPayload }) {
  const d = useLapPhieu(data)
  const { p } = d
  const lenh = p.lsx.find((l) => l.id === d.lsxId) ?? null
  const tuTeam = d.team(d.tuTo)
  const denTeam = d.team(d.denTo)

  return (
    <SxKhung bare label="Lập phiếu giao">
      <div className="sx-body">
        <DauTrang
          crumb="Giao nhận"
          title="Lập phiếu giao"
          ctx="số phiếu cấp khi gửi"
          actions={
            <ApNhom>
              <ApNut
                href={
                  d.lsxId ? `/thongke/giao-nhan?lsx=${d.lsxId}` : '/thongke/giao-nhan'
                }
              >
                Huỷ, về danh sách
              </ApNut>
            </ApNhom>
          }
        />

        {/* Dải 1 — TỪ tổ nào SANG tổ nào: chọn trước mọi thứ */}
        <div className="sx-hc">
          <label className="c">
            Tổ giao
            <select
              id="pg-tu"
              value={d.tuTo}
              onChange={(e) => d.chonTuTo(e.target.value)}
            >
              <option value="">— chọn tổ —</option>
              {p.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.id === p.me?.team_id ? ' (tổ tôi)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="c">
            công đoạn
            <select
              id="pg-tu-cd"
              value={d.tuCd}
              onChange={(e) => d.chonTuCd(e.target.value)}
              aria-label="Công đoạn giao"
            >
              <option value="">—</option>
              {p.stages.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <span className="pg-mui" aria-hidden>
            →
          </span>
          <label className={d.tuTo && !d.denTo ? 'c on' : 'c'}>
            Tổ nhận
            <select
              id="pg-den"
              value={d.denTo}
              onChange={(e) => d.chonDenTo(e.target.value)}
            >
              <option value="">— chọn tổ nhận —</option>
              {p.teams
                .filter((t) => t.id !== d.tuTo)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.stage_code === d.keTiep ? ' · kế tiếp' : ''}
                  </option>
                ))}
            </select>
          </label>
          <label className="c">
            công đoạn
            <select
              id="pg-den-cd"
              value={d.denCd}
              onChange={(e) => d.setDenCd(e.target.value)}
              aria-label="Công đoạn nhận"
            >
              <option value="">—</option>
              {p.stages.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {d.keTiep && (
            <span className="sp mut">
              Lộ trình: sau {d.stageLabel(d.tuCd)} là <b>{d.stageLabel(d.keTiep)}</b>
              {d.toKeTiep.length > 1 && (
                <> ({d.toKeTiep.map((t) => t.name).join(' · ')})</>
              )}
            </span>
          )}
        </div>

        {/* Dải 2 — lệnh, ngày, người đứng ra giao / nhận (in lên phiếu) */}
        <div className="sx-hc">
          <label className="c">
            Lệnh
            <select
              id="pg-lenh"
              value={d.lsxId}
              onChange={(e) => d.chonLenh(e.target.value)}
              style={{ maxWidth: 230 }}
            >
              <option value="">— chọn lệnh —</option>
              {p.lsx.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} · {l.customer_name}
                </option>
              ))}
            </select>
          </label>
          {lenh?.ship_date && <span className="mut">xuất {dmy(lenh.ship_date)}</span>}
          <label className="c">
            Ngày giao
            <input
              id="pg-ngay"
              type="date"
              value={d.ngay}
              max={p.today}
              onChange={(e) => d.setNgay(e.target.value)}
            />
          </label>
          <label className="c">
            Người giao
            <input
              value={d.nguoiGiao}
              onChange={(e) => d.setNguoiGiao(e.target.value)}
              placeholder={tuTeam ? `người của ${tuTeam.name}` : 'họ tên'}
              maxLength={100}
              style={{ width: 140 }}
            />
          </label>
          <label className="c">
            Người nhận
            <input
              value={d.nguoiNhan}
              onChange={(e) => d.setNguoiNhan(e.target.value)}
              placeholder={denTeam ? `người của ${denTeam.name}` : 'họ tên'}
              maxLength={100}
              style={{ width: 140 }}
            />
          </label>
          <label className="c" style={{ flex: 1, minWidth: 160 }}>
            Ghi chú
            <input
              value={d.note}
              onChange={(e) => d.setNote(e.target.value)}
              placeholder="ghi chú phiếu"
              maxLength={500}
              style={{ flex: 1 }}
            />
          </label>
        </div>

        <LuoiLapPhieu d={d} />

        {d.ngoaiLoTrinh.length > 0 && (
          <div className="sx-note">
            <b>{fmt(d.ngoaiLoTrinh.length)} dòng</b> không đi tiếp sang{' '}
            {d.stageLabel(d.denCd)} ngay sau {d.stageLabel(d.tuCd)} (ngoài lộ trình) — vẫn
            gửi được, kiểm lại tổ nhận.
          </div>
        )}
        {d.vuotTon.length > 0 && (
          <div className="sx-note">
            <b>{fmt(d.vuotTon.length)} dòng giao vượt tồn</b> ở {d.stageLabel(d.tuCd)}
            {d.vuotTon.length <= 3 && (
              <>
                {' '}
                ({d.vuotTon.map((r) => `${r.name}: tồn ${fmt(r.on_hand)}`).join(' · ')})
              </>
            )}{' '}
            — vẫn gửi được, kiểm lại số.
          </div>
        )}
        {d.loi && <div className="sx-err">{d.loi}</div>}

        <div className="sx-cb">
          <span className="sum">
            <b>{fmt(d.dongGiao.length)}</b> dòng
            {d.tongTheoDv.map(([dv, n]) => (
              <span key={dv}>
                {' '}
                · <b>{fmt(n)}</b> {dv}
              </span>
            ))}
            {denTeam && <> → {denTeam.name} thấy ở “Chờ tổ nhận”</>}
          </span>
          {d.chan && (
            <span className="blk">
              <button type="button" className="lnk" onClick={() => d.diToi(d.chan!.o)}>
                {d.chan.msg} ›
              </button>
            </span>
          )}
          <span className="sp">
            <button
              type="button"
              className="sx-btn p"
              onClick={d.gui}
              disabled={!!d.chan || d.busy}
              aria-busy={d.busy || undefined}
            >
              {d.busy ? 'Đang gửi…' : 'Gửi phiếu'}
            </button>
          </span>
        </div>

        <ThanhTT
          left={
            <>
              Gửi rồi chưa nhận thì tổ giao huỷ được · đã nhận thì chỉ đảo bằng phiếu
              ngược
            </>
          }
          right="Không bắt lập phiếu — ghi sổ vẫn được"
        />
      </div>
    </SxKhung>
  )
}
