'use client'

import { ctKeyOf } from '@/lib/pgt-nhom'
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
 * Tầng: đầu trang · dải Từ → Đến + người · dải lệnh, ngày · dải lọc · lưới gom
 * SP → cụm → đợt · thanh gửi một hàng (cảnh báo + câu chặn bấm được).
 * v2: bản vẽ https://claude.ai/artifact/CS3hYfLiUC4cRT3DyRWD7c (duyệt Q1–Q5 03/12/2026).
 */
export function LapPhieuScreen({
  data,
  chon,
}: {
  data: LapPhieuPayload
  chon?: { tu?: string; cd?: string }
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

        {/* Dải 1 — TỪ (tổ · công đoạn) SANG (tổ · công đoạn).
            Q5 v2: công đoạn đi theo tổ, chỉ mở ô đổi khi bấm "khác" hoặc tổ chưa gắn. */}
        <div className="sx-hc">
          <label className="c">
            Từ
            <select
              id="pg-tu"
              style={{ width: 210 }}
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
          </label>
          {d.tuDoiCd ? (
            <CdChon
              d={d}
              id="pg-tu-cd"
              value={d.tuCd}
              set={d.chonTuCd}
              nhan="Công đoạn giao"
            />
          ) : (
            d.tuTo && (
              <button
                type="button"
                className="lnk mut"
                onClick={() => d.setTuDoiCd(true)}
              >
                công đoạn khác
              </button>
            )
          )}
          <span className="pg-mui" aria-hidden>
            →
          </span>
          <label className={d.tuTo && !d.denTo ? 'c on' : 'c'}>
            Đến
            <select
              id="pg-den"
              style={{ width: 210 }}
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
          </label>
          {d.denDoiCd ? (
            <CdChon
              d={d}
              id="pg-den-cd"
              value={d.denCd}
              set={d.setDenCd}
              nhan="Công đoạn nhận"
            />
          ) : (
            d.denTo && (
              <button
                type="button"
                className="lnk mut"
                onClick={() => d.setDenDoiCd(true)}
              >
                công đoạn khác
              </button>
            )
          )}
          {d.keTiep && (
            <span className="mut">
              lộ trình: sau {d.stageLabel(d.tuCd)} là <b>{d.stageLabel(d.keTiep)}</b>
              {d.toKeTiep.length > 1 && (
                <> ({d.toKeTiep.map((t) => t.name).join(' · ')})</>
              )}
            </span>
          )}
        </div>

        {/* Dải 2 — lệnh, ngày giao, người đứng ra giao / nhận (in lên phiếu) */}
        <div className="sx-hc">
          <label className="c">
            Lệnh
            <select
              id="pg-lenh"
              value={d.lsxId}
              onChange={(e) => d.chonLenh(e.target.value)}
              style={{ maxWidth: 210 }}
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
          <span className="sp" />
          <label className="c">
            Người giao
            <input
              value={d.nguoiGiao}
              onChange={(e) => d.setNguoiGiao(e.target.value)}
              placeholder={tuTeam ? `người của ${tuTeam.name}` : 'họ tên'}
              maxLength={100}
              style={{ width: 125 }}
            />
          </label>
          <label className="c">
            Người nhận
            <input
              value={d.nguoiNhan}
              onChange={(e) => d.setNguoiNhan(e.target.value)}
              placeholder={denTeam ? `người của ${denTeam.name}` : 'họ tên'}
              maxLength={100}
              style={{ width: 125 }}
            />
          </label>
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
            {denTeam && <> → {denTeam.name} thấy ở “Chờ tổ nhận”</>}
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
              className="sx-btn"
              onClick={d.xemTruoc}
              disabled={!!d.chanXem}
              title="Mở tờ phiếu in ở tab mới — chưa gửi, chưa cấp số"
            >
              Xem trước phiếu in
            </button>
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
              Gửi rồi chưa nhận thì Thống kê sửa số / huỷ được · đã nhận thì chỉ đảo bằng
              phiếu ngược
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
    <label className="c">
      công đoạn
      <select
        id={id}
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
    </label>
  )
}
