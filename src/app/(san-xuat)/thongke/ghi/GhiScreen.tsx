'use client'

import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import Link from 'next/link'
import { Fragment } from 'react'
import { phieuHref } from '@/lib/phieu-da-ghi'
import { COUNT_LEVEL_LABEL } from '@/lib/stage-config'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  TabNgang,
} from '@/app/(workspace)/production/_erp/khung'
import { dmy, fmt } from './ghi.shared'
import { LuoiGhi } from './luoi-ghi'
import { BaoTru } from './bao-tru'
import { ThanhMaHang } from './thanh-ma-hang'
import { ChonLenh, DaiLenhKhongChay, DaiMaChuaGhi } from './ma-chua-ghi'
import { useGhi, type GhiCtx, type GhiProps } from './useGhi'

/** Số của phiếu bày trong ô khoá — dấu phẩy thập phân như người dùng gõ. */
const soO = (n: number) => String(n).replace('.', ',')

/**
 * GHI SẢN LƯỢNG — màn S4 của bản vẽ 03/11/2026
 * (https://claude.ai/artifact/4VNmsX9hoLFmgic9AGrCci), B3 của
 * docs/san-xuat-cau-hinh-thiet-ke.md. KHÔNG kit — khung `_erp` của Sản xuất.
 *
 * Thống kê tổ — "hôm nay tổ tôi làm được bao nhiêu?". Lưới là nhân vật chính;
 * đầu phiếu co thành MỘT dải chip (ngày · lệnh · công đoạn · tổ · đếm bằng);
 * cột lõi + ô riêng + mã lỗi đổi theo CẤU HÌNH công đoạn (C1, 0287) chứ không
 * theo mã; thanh chốt đáy nói đúng dòng nào thiếu gì và bấm được tới ô —
 * ngoại lệ duy nhất cho thanh đáy (khuôn nhập liệu).
 *
 * MỘT LỆNH MỘT LƯỢT (22/09): không gộp nhiều lệnh vào một lưới (208 dòng / 8
 * lệnh ở Phôi, bị chê rối) — nhưng cũng không có màn "chọn lệnh" chặn trước
 * (bị chê 21/09): đổi lệnh ngay ở chip.
 */
export function GhiScreen(p: GhiProps) {
  const d = useGhi(p)
  const { sheet } = d
  const can = sheet.can_record
  const go = d.goBlocked()
  const crewOk = d.gioCong != null
  const gcp = d.gioCongPhieu
  /** Lượt này có phiếu đã có để cộng vào — null = lập phiếu mới / màn không biết. */
  const vaoPhieu = d.phieuDich?.co.length ? d.phieuDich : null
  const core = sheet.stage_cfg.core
  const goiY = sheet.suggested.filter((s) => s.team_id === d.teamId).length
  // Khoảng ngày xuất của các đợt trong lưới — đầu trang nói một lần (bản gọn 12/11).
  const ngayXuat = [
    ...new Set(
      sheet.groups
        .flatMap((g) => g.lines.flatMap((l) => l.parts.map((p) => p.ship_date)))
        .filter((x): x is string => !!x),
    ),
  ].sort()

  return (
    <SxKhung bare label="Ghi sản lượng">
      <div
        className="sx-body"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault()
            void d.save()
          }
        }}
      >
        {/* Bản vẽ 15/11 Q5: `?lsx=` của lệnh không còn chạy — nói thẳng, không lặng lẽ đổi. */}
        {p.lenhKhongChay && <DaiLenhKhongChay {...p.lenhKhongChay} />}
        <DauTrang
          crumb="Ghi sổ"
          title="Ghi sản lượng"
          ctx={
            sheet.lsx ? (
              <>
                <b>{sheet.lsx.code}</b>
                {ngayXuat.length > 0 ? (
                  <>
                    {' '}
                    · xuất {dmy(ngayXuat[0])}
                    {ngayXuat.length > 1 && <> → {dmy(ngayXuat[ngayXuat.length - 1])}</>}
                  </>
                ) : (
                  sheet.lsx.ship_date && <> · xuất {dmy(sheet.lsx.ship_date)}</>
                )}
              </>
            ) : (
              'mọi lệnh đang chạy'
            )
          }
          actions={
            <>
              {/* Q6: nút gợi ý chỉ hiện khi CÓ gợi ý — "Dòng gợi ý 0" là chữ thừa. */}
              {(goiY > 0 || d.chiGoiY) && (
                <ApNhom>
                  <ApNut onClick={() => d.setChiGoiY(!d.chiGoiY)}>
                    {d.chiGoiY ? 'Mọi dòng' : 'Dòng gợi ý'} <b className="num">{goiY}</b>
                  </ApNut>
                </ApNhom>
              )}
              {/* Q6 bản vẽ 14/11: xem lại / sửa phiếu đã ghi — đúng ngày + tổ đang chọn. */}
              <ApNhom>
                <ApNut href={d.phieuNgayHref}>Phiếu đã ghi</ApNut>
                {/* 15/11/2026: sửa bảng chi tiết đi từ đây. Từ 30/11/2026 lệnh có sổ vẫn
                    thêm / sửa được (lưu theo dòng) — bỏ nhãn "khoá". */}
                {d.bangChiTietHref && (
                  <ApNut href={d.bangChiTietHref}>Bảng chi tiết</ApNut>
                )}
              </ApNhom>
              {/* "Lưu nháp" đã gỡ 08/12/2026: ghi là vào sổ, sai thì sửa phiếu. */}
              <ApNhom>
                <ApNut onClick={d.toggleMore}>
                  {d.more ? 'Ẩn cột chi tiết' : 'Cột chi tiết'}
                </ApNut>
              </ApNhom>
            </>
          }
        />

        {/* DẢI CHIP ĐẦU PHIẾU — một hàng, mỗi hàng đầu trang thừa là một hàng lưới mất */}
        <div className="sx-hc">
          <label className="c">
            Ngày
            <ONgay
              value={d.date}
              max={sheet.today}
              onChange={d.setDate}
              label="Ngày ghi sổ"
            />
          </label>
          <label className="c">
            Lệnh
            <ChonLenh
              options={d.lsxOptions}
              value={sheet.lsx?.id ?? ''}
              onChange={d.doiLenh}
            />
          </label>
          {/* Công đoạn + bậc đếm gộp một chip (12/11): dải tab ngay dưới đã nói
              công đoạn nào đang mở — hai chip là một hàng đầu phiếu bị mất. */}
          <span className="c on">
            <b>{sheet.stage_label}</b> · đếm{' '}
            <b>{COUNT_LEVEL_LABEL[sheet.stage_cfg.count_level]}</b>
          </span>
          <label className="c" htmlFor="sheet-team">
            Tổ
            <select
              id="sheet-team"
              value={d.teamId}
              onChange={(e) => d.setTeamId(e.target.value)}
              aria-label="Tổ"
              className={!d.teamId ? 'warn' : undefined}
            >
              <option value="">
                {sheet.teams.length ? '— chọn tổ —' : 'chưa có tổ nào'}
              </option>
              {sheet.teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.stage_code === sheet.stage ? ' ★' : ''}
                </option>
              ))}
            </select>
          </label>
          {/* Q9: chỉ tiêu ngày giao theo TỔ × công đoạn (0168), nên nói ở đầu phiếu
              cạnh ô Tổ chứ không thành cột trên từng chi tiết. */}
          {d.chiTieu != null && (
            <span
              className="c"
              title="Chỉ tiêu hôm nay Kế hoạch giao cho tổ này ở công đoạn này"
            >
              Chỉ tiêu hôm nay <b className="num">{fmt(d.chiTieu)}</b>
            </span>
          )}
          {/* GIỜ CÔNG đầu phiếu (0296) — một lần cho cả phiếu, không phải mỗi dòng */}
          <span className="sep" aria-hidden="true" />
          <label className="c" htmlFor="crew-shift">
            Ca
            <select
              id="crew-shift"
              value={d.crew.shift}
              onChange={(e) => d.setCrew('shift', e.target.value)}
              disabled={!can}
            >
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
          </label>
          <label
            className={d.crewRed('workers') ? 'c bad' : 'c'}
            htmlFor="crew-workers"
            title="Số công nhân làm phiếu này"
          >
            CN
            <input
              id="crew-workers"
              className="so"
              inputMode="numeric"
              value={gcp ? soO(gcp.workers) : d.crew.workers}
              onChange={(e) => d.setCrew('workers', e.target.value)}
              disabled={!can || !!gcp}
              aria-label="Số công nhân"
            />
          </label>
          <label
            className={d.crewRed('hours') ? 'c bad' : 'c'}
            htmlFor="crew-hours"
            title="Giờ mỗi người làm cho phiếu này — làm nhiều lệnh trong ca thì chia giờ theo lệnh"
          >
            Giờ
            <input
              id="crew-hours"
              className="so"
              inputMode="decimal"
              value={gcp ? soO(gcp.hours) : d.crew.hours}
              onChange={(e) => d.setCrew('hours', e.target.value)}
              disabled={!can || !!gcp}
              aria-label="Giờ mỗi người"
            />
          </label>
          {gcp ? (
            // Giờ công là của PHIẾU, ghi một chỗ (bản vẽ 08/12/2026 Q2): lượt này cộng
            // vào phiếu đã có giờ công → bày số của phiếu, không gõ lại ở đây.
            <span className="gc">
              = <b className="num">{fmt(gcp.gio)}</b> giờ công của phiếu{' '}
              <Link href={phieuHref(gcp.doc_no)} className="lnk">
                {gcp.doc_no}
              </Link>{' '}
              · sửa ở phiếu
            </span>
          ) : (
            <span className="gc">
              = <b className="num">{crewOk ? fmt(d.gioCong!) : '?'}</b> giờ công
              {!crewOk && ' · không bắt buộc'}
            </span>
          )}
        </div>

        <TabNgang
          label="Công đoạn"
          tabs={sheet.stages.map((s) => ({
            key: s.code,
            label: s.label,
            // Q12: đang chọn MỘT mã hàng thì số = số dòng của mã đó ở công đoạn này.
            n: d.motMa ? (s.n_by_sp[d.spChon] ?? 0) : s.n,
            on: s.code === sheet.stage,
            onClick: () => d.doiCongDoan(s.code),
          }))}
        />

        {/* Bản vẽ 15/11 Q3: mã hàng của lệnh chưa có bảng chi tiết — nói ra, không giấu. */}
        {p.chuaGhi && <DaiMaChuaGhi lenh={p.chuaGhi} canKhai={p.canKhai} />}

        <ThanhMaHang d={d} />

        {d.saved && !d.draftHidden && d.typed.length === 0 && (
          <div className="sx-note">
            <b>Bản gõ dở</b> Lần trước bạn gõ dở {fmt(Object.keys(d.saved.lines).length)}{' '}
            dòng ở đây (
            {new Date(d.saved.at).toLocaleString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })}
            ) mà chưa ghi sổ — khôi phục sẽ đặt lại cả ngày và tổ của lúc đó.
            <button type="button" className="lnk" onClick={d.khoiPhuc}>
              Khôi phục
            </button>
            <button type="button" className="lnk mut" onClick={d.boNhap}>
              Bỏ
            </button>
          </div>
        )}
        {d.dateFuture && (
          <div className="sx-note stop">
            <b>Ngày chưa tới</b> {dmy(d.date)} chưa tới nên không ghi sổ được.
            <button type="button" className="lnk" onClick={() => d.setDate(sheet.today)}>
              Về hôm nay
            </button>
          </div>
        )}
        {d.datePast && !d.dateFuture && (
          <div className="sx-note">
            <b>Ghi lùi ngày</b> Phiếu sẽ mang ngày {dmy(d.date)}. Sổ cộng dồn — ngày đó đã
            ghi rồi thì gõ thêm là cộng vào, không thay thế.
          </div>
        )}
        {sheet.truncated > 0 && (
          <div className="sx-note">
            <b>Chưa bày hết</b> còn {fmt(sheet.truncated)} dòng — ghi xong phần này rồi
            tải lại.
          </div>
        )}
        {d.warnings.length > 0 && (
          <div className="sx-note">
            <b>Đã ghi, nhưng đọc cái này</b> {d.warnings.join(' · ')}
            <button type="button" className="lnk" onClick={() => d.setWarnings([])}>
              Đã xem
            </button>
          </div>
        )}
        {d.loi && <div className="sx-err">{d.loi}</div>}
        {d.thongBao && !d.loi && (
          <div className="sx-note ok">
            {d.thongBao}
            {d.taiLai && <span className="mut"> · đang cập nhật Đã làm / Còn lại…</span>}
            {d.vuaGhi && (
              <Link href={d.vuaGhi} className="lnk">
                Mở phiếu ›
              </Link>
            )}
            {/* Lối tắt biên bản lỗi (bản vẽ 3vDLL5jp… artboard 4, Q8): sang trang
                phiếu, dòng lập mở sẵn — không dựng hộp lập thứ hai ở đây. */}
            {d.vuaGhiLoi.map((x) => (
              <span key={x.doc_no} className="sx-ncr-tat">
                {d.vuaGhiLoi.length > 1 && <b className="ma">{x.doc_no}: </b>}
                <span className="sx-ncr-loi" style={{ marginLeft: 0 }}>
                  {[
                    x.defect ? `${fmt(x.defect)} lỗi` : null,
                    x.rework ? `${fmt(x.rework)} sửa` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>{' '}
                —{' '}
                <Link href={`${phieuHref(x.doc_no)}?lap=1`} className="lnk">
                  <b>Lập biên bản ›</b>
                </Link>
              </span>
            ))}
            <button type="button" className="lnk mut" onClick={() => d.setThongBao(null)}>
              Đóng
            </button>
          </div>
        )}
        {/* Q6 bản vẽ 14/11: tổ này đã ghi gì ở ngày đang chọn — chống ghi đúp,
            và là lối sang Phiếu đã ghi để soát. Chỉ hiện khi đã có.
            08/12/2026 (Q2): nói luôn lượt này CỘNG VÀO phiếu nào — cùng hàm chọn với
            máy chủ. Lập phiếu mới là mặc định, không cần nói. Đặt ở đây chứ không ở
            thanh chốt: thêm câu này là thanh chốt xuống hai dòng ở 1280 (đo 08/12). */}
        {(d.daGhiNay || vaoPhieu) && !d.thongBao && (
          <div className="sx-note ok">
            <span>
              {d.daGhiNay && (
                <>
                  {d.date === sheet.today ? 'Hôm nay' : `Ngày ${dmy(d.date)}`}{' '}
                  {d.teamName} đã ghi <b>{fmt(d.daGhiNay.lines)}</b> dòng ở{' '}
                  <b>{fmt(d.daGhiNay.docs)}</b> phiếu
                  {d.daGhiNay.drafts > 0 && ` (${fmt(d.daGhiNay.drafts)} nháp)`}
                </>
              )}
              {vaoPhieu && (
                <>
                  {d.daGhiNay ? ' — lượt' : 'Lượt'} này <b>cộng vào</b>{' '}
                  <VaoPhieu pd={vaoPhieu} />
                </>
              )}
            </span>
            <Link href={d.phieuNgayHref} className="lnk">
              Xem ở Phiếu đã ghi ›
            </Link>
          </div>
        )}

        <LuoiGhi d={d} />
        <BaoTru d={d} />

        {/* THANH CHỐT — ngoại lệ thanh đáy của khuôn nhập liệu */}
        <div className="sx-cb">
          <span className="sum">
            Sắp ghi <b>{d.typed.length}</b> dòng · <b>{fmt(d.typedQty)}</b> đạt
            {core.defect !== 'off' && (
              <>
                {' '}
                · <b>{fmt(d.typedDefect)}</b> lỗi
              </>
            )}
            {core.rework !== 'off' && (
              <>
                {' '}
                · <b>{fmt(d.typedRework)}</b> sửa lại
              </>
            )}
            {d.typedKg.kg > 0 && (
              <>
                {' '}
                · <b>{fmt(d.typedKg.kg)}</b> kg
              </>
            )}
            {d.typedKg.missing > 0 && (
              <span className="warn"> ({d.typedKg.missing} dòng thiếu ĐM kg)</span>
            )}
            {d.teamName && <> · {d.teamName}</>}
            {/* Ngày của phiếu nói ngay cạnh nút ghi (07/12/2026): ô Ngày ở tận đầu
                trang, phiếu định ghi cho 05/12 đã rơi vào hôm nay mà không ai thấy. */}
            {' · '}
            {d.datePast ? (
              <span className="warn">
                ghi lùi ngày <b>{dmy(d.date)}</b>
              </span>
            ) : (
              <>
                ngày <b>{dmy(d.date)}</b>
              </>
            )}
          </span>
          {crewOk && (
            <span className="sum">
              <b>{fmt(d.gioCong!)}</b> giờ công
              {d.nangSuat != null && (
                <>
                  {' '}
                  → <b>{fmt(d.nangSuat)}</b> kg/giờ-người
                </>
              )}
            </span>
          )}
          {d.blockedGhi && d.daBam ? (
            <span className="blk">
              Chưa ghi sổ được: {d.blockedGhi}
              {go && (
                <button type="button" className="lnk" onClick={go.run}>
                  {go.label}
                </button>
              )}
            </span>
          ) : d.blockedGhi ? null : crewOk || gcp ? (
            <span className="mut">Ctrl+Enter ghi sổ</span>
          ) : (
            // Thiếu giờ công không chặn (08/12/2026) — chỉ nói ra để người ghi biết.
            <span className="mut">giờ công: chưa có · Ctrl+Enter ghi sổ</span>
          )}
          <span className="sp">
            <input
              className="sx-in"
              value={d.docNote}
              onChange={(e) => d.setDocNote(e.target.value)}
              placeholder="ghi chú chung cả phiếu"
              aria-label="Ghi chú phiếu"
              disabled={!can}
              style={{ width: 240 }}
            />
            <button
              type="button"
              className="sx-btn"
              onClick={d.huy}
              disabled={d.typed.length === 0 || d.busy}
            >
              Huỷ
            </button>
            {/* 27/08: không cần tổ trưởng xác nhận. 08/12: không còn nháp — ghi là vào sổ. */}
            {/* Bị chặn vẫn bấm được: bấm thì câu đỏ hiện + nhảy tới chỗ phải sửa
                (docs/erp-khong-kit.md — không giấu lý do sau nút xám). */}
            <button
              type="button"
              className="sx-btn p"
              onClick={() => {
                if (d.blockedGhi) {
                  d.setDaBam(true)
                  go?.run()
                  return
                }
                void d.save()
              }}
              aria-disabled={d.blockedGhi ? true : undefined}
              disabled={d.busy || d.taiLai}
              aria-busy={d.busy || undefined}
            >
              {d.busy ? 'Đang ghi…' : d.taiLai ? 'Đang cập nhật…' : 'Ghi sổ'}
            </button>
          </span>
        </div>
      </div>
    </SxKhung>
  )
}

/**
 * Lượt ghi này cộng vào phiếu nào — nói TRƯỚC khi bấm (bản vẽ WufCimq4… Q2,
 * 08/12/2026): cùng ngày · lệnh · công đoạn · tổ · ca đã có phiếu thì dòng vào phiếu
 * đó. Đổi ca là sang phiếu khác.
 */
function VaoPhieu({ pd }: { pd: NonNullable<GhiCtx['phieuDich']> }) {
  return (
    <>
      {pd.co.map((x, i) => (
        <Fragment key={x.id}>
          {i > 0 && ', '}
          <Link
            href={phieuHref(x.doc_no)}
            className="lnk"
            title="Phiếu đã có của ngày · lệnh · công đoạn · tổ · ca này"
          >
            <b>{x.doc_no}</b>
          </Link>
          {x.lines ? ` (đã có ${fmt(x.lines)} dòng)` : ''}
        </Fragment>
      ))}
      {pd.moi > 0 ? ` + ${pd.moi} phiếu mới` : ', không lập phiếu mới'}
    </>
  )
}
