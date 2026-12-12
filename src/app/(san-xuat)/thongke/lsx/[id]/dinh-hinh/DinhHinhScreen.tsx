'use client'

import { useState } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { DinhHinhProps } from './dinh-hinh.shared'
import { nhanKhoa } from './phieu-khoa'
import { LuoiChiTiet } from './luoi-chi-tiet'
import { useDinhHinh, type DinhHinhCtx } from './useDinhHinh'

/**
 * BẢNG CHI TIẾT CỦA LỆNH — dựng lại không kit theo bản vẽ duyệt 03/11/2026
 * (https://claude.ai/artifact/DUtMtTWekhhBUUzh54XM9L). Khuôn F: lưới là nhân
 * vật chính; một nút Lưu (ghép theo dòng từ 30/11/2026 — lib/ghep-bang-chi-tiet); thanh chốt đáy nói đúng dòng nào hỏng
 * và bấm tới. 04/11/2026: tab Lộ trình theo cụm RỜI sang màn gộp
 * `/thongke/lo-trinh?lsx=` (việc của Kế hoạch) — màn này là của thống kê, chỉ
 * còn lưới chi tiết (định mức Kỹ thuật chụp sang lệnh, tự nạp lúc duyệt).
 *
 * Khoá khi lệnh đã có phiếu sản lượng: ô không gõ, không thêm / xoá dòng, thanh
 * chốt ẩn, nút Lưu nói cách gỡ. Định hình lại khi đã có số = xoá phiếu trước,
 * cố ý không đi tắt.
 */
export function DinhHinhScreen(props: DinhHinhProps) {
  const d = useDinhHinh(props)
  const { p, editable } = d
  // Đếm theo MÃ HÀNG, không theo dòng lệnh (bản vẽ 15/11 SNZSog1E… Q3): LAURA 26 mã
  // từng bày thành danh sách 87 dòng lệnh, chiếm 168px đầu màn + 177px thanh lưu.
  const maCua = (ls: { product_code: string }[]) => [
    ...new Set(ls.map((l) => l.product_code)),
  ]
  const tatCaMa = maCua(p.orderLines)
  const maChuaDinhHinh = maCua(
    d.linesHien.filter((l) => (d.byLine.get(l.id) ?? []).length === 0),
  )
  const maCoDinhMuc = new Set(maCua(p.orderLines.filter((l) => l.has_profile)))
  const nChuaDm = maChuaDinhHinh.filter((m) => !maCoDinhMuc.has(m)).length
  const nChuaNap = maChuaDinhHinh.length - nChuaDm
  const maSeed = maCua(d.chuaDinhMuc)
  const khaiRieng = d.rowsHien.filter((r) => r.stages != null).length
  const soBiXoa = d.boCoSo.reduce((a, x) => a + x.soDong, 0)

  return (
    <SxKhung bare label={`Bảng chi tiết ${p.lsx.code}`}>
      <div className="sx-body">
        <DauTrang
          crumb={`Lệnh sản xuất › ${p.lsx.code}`}
          title="Bảng chi tiết (BOM Kỹ thuật)"
          ctx={
            <>
              {p.lsx.customer_name} · <b>{tatCaMa.length}</b> mã ·{' '}
              <b>{d.rowsHien.length}</b> dòng ·{' '}
              {p.lsxClosed ? (
                <span className="pill m">lệnh đã kết thúc</span>
              ) : p.lockedByEntries ? (
                <>
                  đã có {nhanKhoa(p.pbsCount, p.pgtNos?.length ?? 0)} — vẫn thêm / sửa
                  được
                </>
              ) : (
                'chưa có sổ — sửa được'
              )}
            </>
          }
          actions={
            <>
              <ApNhom>
                <ApNut
                  primary={d.rows.length === 0 && editable}
                  onClick={() => d.suggest('bom')}
                  why={editable ? null : d.luuWhy}
                  busy={d.busy}
                >
                  Nạp từ BOM kỹ thuật
                </ApNut>
                {editable && (
                  <ApNut onClick={() => d.suggest('previous')} busy={d.busy}>
                    Chép từ lệnh trước
                  </ApNut>
                )}
                {editable && (
                  <ApNut
                    onClick={() => d.lineThem && d.addRow(d.lineThem)}
                    why={d.lineThem ? null : 'chọn SP ở ô lọc'}
                  >
                    + Thêm dòng
                  </ApNut>
                )}
              </ApNhom>
              <ApNhom>
                <ApNut onClick={d.toggleMore}>
                  {d.more ? 'Ẩn cột quy cách' : 'Cột quy cách'}
                </ApNut>
                <ApNut href={`/thongke/lo-trinh?lsx=${p.lsx.id}`}>
                  Khai lộ trình công đoạn
                </ApNut>
                <ApNut href={`/thongke/lsx/${p.lsx.id}`}>Hồ sơ lệnh</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut primary onClick={d.save} why={d.luuWhy} busy={d.busy}>
                  Lưu bảng định hình
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <div className="sx-hc">
          <label className="c">
            SP
            <select
              value={d.spLoc}
              onChange={(e) => d.setSpLoc(e.target.value)}
              aria-label="Lọc SP"
            >
              <option value="">tất cả</option>
              {d.linesHien.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.product_code}
                </option>
              ))}
            </select>
          </label>
          <span className="sx-leg" style={{ padding: 0, border: 0 }}>
            <span>
              <i className="r" /> thiếu bắt buộc / sai số (chặn)
            </span>
            <span>
              <i className="w" /> ĐM kg trống ở nhóm khung (nghi ngờ)
            </span>
          </span>
          <span className="sp mut">
            Ô vàng gõ được · số lẻ gõ phẩy (1,25), chấm là nghìn (1.390 = 1390) · Ctrl+V
            dán vùng từ Excel · Enter xuống dòng · Xoá hỏi lại một lần
          </span>
        </div>

        {d.boVua && (
          <div className="sx-note">
            <span>
              Đã bỏ dòng <b>{d.boVua.row.name || '(chưa tên)'}</b> khỏi bản nháp — chưa
              mất hẳn, bấm <b>Lưu bảng định hình</b> mới ghi vào lệnh.
            </span>
            <button type="button" className="lnk" onClick={d.hoanTac}>
              Hoàn tác
            </button>
          </div>
        )}
        {d.boCoSo.length > 0 && (
          <div className="sx-note">
            <span>
              <b>Lưu sẽ xoá luôn số đã ghi</b> của {d.boCoSo.length} dòng đã bỏ
              {soBiXoa > 0 && (
                <>
                  {' '}
                  — <b>{soBiXoa.toLocaleString('vi-VN')}</b> dòng sổ
                </>
              )}
              :{' '}
              {d.boCoSo
                .slice(0, 4)
                .map(
                  (x) => `${x.name}${x.stages.length ? ` (${x.stages.join(', ')})` : ''}`,
                )
                .join('; ')}
              {d.boCoSo.length > 4 ? '…' : ''} — số này biến khỏi sổ theo ngày, giao nhận
              và báo cáo, không khôi phục được sau khi Lưu.
            </span>
          </div>
        )}
        {p.lsxClosed && (
          <div className="sx-note">
            <b>Lệnh đã kết thúc</b> — bảng chỉ để tra cứu.
          </div>
        )}
        {editable && maChuaDinhHinh.length > 0 && (
          <div className="sx-note">
            <b>
              {nChuaDm > 0
                ? `${nChuaDm}/${tatCaMa.length} mã chưa có định mức`
                : `${nChuaNap}/${tatCaMa.length} mã chưa có bảng`}
            </b>
            <span>
              {nChuaNap > 0 &&
                `· ${nChuaDm > 0 ? `${nChuaNap} mã ` : ''}có định mức — bấm Nạp từ BOM kỹ thuật `}
              {/* 08/12/2026: người định hình được khởi tạo hồ sơ → không còn "chờ Kỹ thuật". */}
              {nChuaDm > 0 &&
                (p.canSeedProfile
                  ? '· khai ở đây, tick "Khởi tạo hồ sơ SP" lúc Lưu — bảng thành định mức của mã, lệnh sau tự nạp'
                  : '· khai phần khung ở đây để ghi sổ được; định mức đầy đủ vẫn chờ Kỹ thuật')}
            </span>
            {nChuaDm > 0 && !p.canSeedProfile && (
              <a href="/phan-cong-viec?muc=giao" className="lnk">
                Nhắc Kỹ thuật ›
              </a>
            )}
          </div>
        )}
        {d.loi && <div className="sx-err">{d.loi}</div>}
        {d.thongBao && !d.loi && (
          <div className="sx-note ok">
            <span>
              {d.thongBao}
              {d.taiLai && <span className="mut"> · đang cập nhật bảng…</span>}
            </span>
            <button type="button" className="lnk mut" onClick={() => d.setThongBao(null)}>
              Đóng
            </button>
          </div>
        )}

        {editable && d.chon.size > 0 && <GanCum d={d} />}

        <LuoiChiTiet d={d} />

        {editable && (
          <div className="sx-cb">
            <span className="sum">
              Sắp lưu <b>{d.rowsHien.length}</b> dòng
              {d.biNhap.size > 0 && (
                <>
                  {' '}
                  · nhập <b>{d.biNhap.size}</b> dòng trùng tên làm một
                </>
              )}{' '}
              · cập nhật theo dòng (dòng có sổ giữ nguyên số)
              {/* Q6: nói trước — định mức Kỹ thuật khai sau dùng cho lệnh sau. Người
                  khởi tạo được hồ sơ thì ô tick bên phải đã nói thay. */}
              {nChuaDm > 0 && !p.canSeedProfile && (
                <span className="mut">
                  {' '}
                  · định mức Kỹ thuật khai sau dùng cho lệnh sau
                </span>
              )}
              {khaiRieng > 0 && (
                <>
                  {' '}
                  · <b>{khaiRieng}</b> dòng khai lộ trình riêng lệnh
                </>
              )}
            </span>
            {/* Máy chủ từ chối lượt Lưu → nói NGAY cạnh nút (07/12/2026): dải đỏ đầu trang
                nằm xa nút, thống kê bấm Lưu xong tưởng đã ghi. */}
            {d.loi ? (
              <span className="blk" role="alert">
                Chưa lưu được — bảng trên màn CHƯA ghi vào lệnh: {d.loi}
              </span>
            ) : d.luuWhy && d.luuWhy !== 'Chưa đổi gì' ? (
              <span className="blk">
                Chưa lưu được: {d.luuWhy}
                {d.first ? (
                  <button type="button" className="lnk" onClick={d.goFirst}>
                    Tới dòng
                  </button>
                ) : (
                  d.cumThieu.length > 0 &&
                  d.maVuongMn.length === 0 && (
                    <button type="button" className="lnk" onClick={d.goFirst}>
                      Tạo dòng cụm
                    </button>
                  )
                )}
              </span>
            ) : (
              <span className="mut">
                {d.dirty
                  ? 'Có thay đổi chưa lưu'
                  : d.seedOn
                    ? 'Bảng không đổi — Lưu để khởi tạo hồ sơ SP'
                    : 'Chưa đổi gì'}
              </span>
            )}
            <span className="sp">
              {(khaiRieng > 0 || d.coCumMoi) && (
                <label
                  className="sx-ck"
                  title="Kế hoạch định hình trên lệnh là đường chính — hồ sơ SP nhận cụm mới (gán chi tiết cùng tên đang rời), lộ trình cụm và số cụm / SP theo bản này (khớp tên cụm). Hồ sơ khoá thì bỏ qua. Bỏ tick khi lệnh là ngoại lệ một lần."
                >
                  <input
                    type="checkbox"
                    checked={d.syncProfile}
                    onChange={(e) => d.setSyncProfile(e.target.checked)}
                  />
                  Cập nhật cụm + lộ trình cụm vào hồ sơ SP
                </label>
              )}
              {/* Ai thấy ô này: `canSeedProfile` (perms.ts). Q5 (15/11) từng ẩn với
                  thống kê; chủ dự án mở lại 08/12/2026 — chưa có Kỹ thuật khai hồ sơ. */}
              {p.canSeedProfile && maSeed.length > 0 && (
                <label
                  className="sx-ck"
                  title={`Chỉ SP chưa có định mức ở hồ sơ mới được khởi tạo: ${maSeed.join(', ')}`}
                >
                  <input
                    type="checkbox"
                    checked={d.seedProfile}
                    onChange={(e) => d.setSeedProfile(e.target.checked)}
                  />
                  Khởi tạo hồ sơ SP ({maSeed.length} mã chưa có định mức)
                </label>
              )}
              <button
                type="button"
                className="sx-btn p"
                onClick={d.save}
                disabled={!!d.luuWhy || d.busy}
                aria-busy={d.busy || undefined}
              >
                {d.taiLai
                  ? 'Đang cập nhật…'
                  : d.busy
                    ? 'Đang lưu…'
                    : 'Lưu bảng định hình'}
              </button>
            </span>
          </div>
        )}

        <ThanhTT
          left={
            p.lsxClosed
              ? 'Lệnh đã kết thúc'
              : p.lockedByEntries
                ? `Đã có ${nhanKhoa(p.pbsCount, p.pgtNos?.length ?? 0)} — dòng "Xoá + số" sẽ xoá luôn số đã ghi khi Lưu`
                : 'Lệnh chưa có sổ'
          }
          right="Lưu cập nhật theo dòng · lộ trình công đoạn khai ở màn Lộ trình công đoạn"
        />
      </div>
    </SxKhung>
  )
}

/** Q2: thanh "Gán cụm…" khi đang tick chi tiết — gõ tên một lần cho cả nhóm. */
function GanCum({ d }: { d: DinhHinhCtx }) {
  const [ten, setTen] = useState('')
  const goi = d.cumThieu.map((c) => c.cluster)
  const daCo = d.rowsHien
    .filter((r) => r.kind === 'assembly')
    .map((r) => r.cluster || r.name)
  const goiY = [...new Set([...daCo, ...goi])]
  return (
    <form
      className="sx-note sx-gancum"
      onSubmit={(e) => {
        e.preventDefault()
        d.ganCum(ten)
        setTen('')
      }}
    >
      <b>Đã chọn {d.chon.size} dòng</b>
      <label>
        Gán vào cụm{' '}
        <input
          value={ten}
          onChange={(e) => setTen(e.target.value)}
          list="dh-cum-goi-y"
          placeholder="vd Cụm chân"
          aria-label="Tên cụm"
          autoFocus
        />
      </label>
      <datalist id="dh-cum-goi-y">
        {goiY.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <button type="submit" className="sx-btn sm p" disabled={!ten.trim()}>
        Gán
      </button>
      <button type="button" className="sx-btn sm vien" onClick={() => d.ganCum('')}>
        Đưa về rời
      </button>
      <button type="button" className="lnk mut" onClick={d.boChon}>
        Bỏ chọn
      </button>
      <span className="mut">ngũ kim / bao bì / gỗ chưa khai lộ trình không vào cụm</span>
    </form>
  )
}
