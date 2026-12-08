'use client'

import Link from 'next/link'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { tenNgan } from '@/lib/phieu-da-ghi'
import type { PhieuPayload } from '@/modules/dept/production/phieu.service'
import { cx, fmt } from '../../dinh-dang'
import { BienBan } from './bien-ban'
import { DauPhieu } from './dau-phieu'
import { LichSu } from './lich-su'
import { LuoiDong } from './luoi-dong'
import { usePhieu, type PhieuCtx } from './usePhieu'

/**
 * TRANG PHIẾU `/thongke/phieu/<số>` — khuôn D (chứng từ) với lưới sửa tại chỗ, KHÔNG kit
 * (bản vẽ duyệt 08/12/2026 https://claude.ai/artifact/WufCimq4WxjUSDFPrzMqUX, Artboard C,
 * Bước 4). Thay màn "Sổ theo ngày".
 *
 * Trả lời: "phiếu này ghi gì, ai ghi, sai chỗ nào thì sửa ngay". Một phiếu một trang có
 * URL; sửa đầu phiếu (ngày · tổ · giờ công · ghi chú) và từng dòng tới khi LỆNH ĐÓNG,
 * không bắt lý do; mỗi lượt lưu vào tab Lịch sử sửa. Chép SAP CO14 "Display / Change
 * confirmation" + Dynamics journal đã đăng: sửa tại chỗ, có vết.
 *
 * Lệch bản vẽ có chủ ý: (1) nút Xoá dòng là chữ hai nhịp "Xoá → Xoá? → Bỏ xoá" (lối sẵn
 * có của khu, thay dấu ×); (2) "Ghi thêm dòng" mở màn Ghi sản lượng đúng ngày · tổ · ca
 * của phiếu, dòng ghi ở đó cộng vào chính phiếu này (Bước 5, `lib/phieu-cong`) — phiếu
 * nhập bù / chưa ghi ca không nhận thì nút đổi tên "Ghi phiếu khác cùng ngày"; (3) lệnh
 * đã đóng thì ẩn Ghi thêm / Xoá phiếu, dải dưới đầu trang nói vì sao.
 */
export function PhieuScreen({ p }: { p: PhieuPayload }) {
  const d = usePhieu(p)
  const { doc } = d
  const nLs = p.lich_su?.length

  return (
    <SxKhung label={`Phiếu ${doc.doc_no}`}>
      <div className="sx-body">
        <DauTrang
          crumb={
            <>
              Thống kê sản xuất ›{' '}
              <Link href={d.dsHref} className="lnk">
                Phiếu đã ghi
              </Link>
            </>
          }
          title={<span className="num">{doc.doc_no}</span>}
          ctx={
            <>
              {doc.stage_label} ·{' '}
              <Link href={d.lsxHref} className="lnk" title="Mở Hồ sơ lệnh">
                {doc.lsx_code}
              </Link>
            </>
          }
          actions={<ThaoTac d={d} />}
        />

        {p.closed ? (
          <div className="sx-note ok">
            <span>
              <b>Lệnh đã hoàn thành</b> — phiếu không sửa được nữa.{' '}
              <Link href={d.lsxHref} className="lnk">
                Mở Hồ sơ lệnh ›
              </Link>
            </span>
          </div>
        ) : (
          !d.suaDuoc && (
            <div className="sx-note">
              <span>
                Bạn đang xem phiếu — sửa phiếu là việc của Thống kê (người được ghi sản
                lượng) và quản lý.
              </span>
            </div>
          )
        )}
        {d.loi && (
          <div className="sx-note stop" role="alert">
            <span>{d.loi}</span>
          </div>
        )}
        {d.thongBao && (
          <div className="sx-note ok" role="status">
            <span>
              {d.thongBao}
              {d.taiLai && ' — đang tải số mới…'}
            </span>
          </div>
        )}

        <DauPhieu d={d} />
        <BienBan d={d} />

        <TabNgang
          label="Nội dung phiếu"
          tabs={[
            {
              key: 'dong',
              label: 'Dòng',
              n: p.lines.length,
              on: d.tab === 'dong',
              onClick: () => d.setTab('dong'),
            },
            {
              key: 'lich_su',
              label: 'Lịch sử sửa',
              n: nLs,
              on: d.tab === 'lich_su',
              onClick: () => d.setTab('lich_su'),
              off:
                p.lich_su == null
                  ? 'Lịch sử sửa chưa bật trên máy chủ — sửa phiếu vẫn lưu bình thường'
                  : undefined,
            },
          ]}
        />

        {d.tab === 'dong' && d.tong.vuot.length > 0 && (
          <div className="sx-note">
            <span>
              <b>Vượt phải làm</b> (không chặn): {d.tong.vuot[0]}
              {d.tong.vuot.length > 1 && ` · và ${fmt(d.tong.vuot.length - 1)} dòng khác`}
            </span>
          </div>
        )}

        {d.tab === 'dong' ? <LuoiDong d={d} /> : <LichSu d={d} />}

        {d.dirty && <ThanhLuu d={d} />}

        <ThanhTT
          left={
            <>
              {doc.created_by_name ? tenNgan(doc.created_by_name) : '—'} ghi{' '}
              <span className="num">{lucVn(doc.created_at)}</span>
              {doc.nhap_bu && ' · nhập bù từ sổ Excel'}
              {d.suaDuoc ? ' · ô vàng sửa được tới khi lệnh hoàn thành' : ' · chỉ xem'}
            </>
          }
          right={
            d.suaDuoc
              ? 'Lệnh và công đoạn không đổi được — ghi nhầm lệnh thì xoá phiếu, ghi lại'
              : undefined
          }
        />
      </div>

      <datalist id="tp-ly-do">
        {p.ly_do.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
    </SxKhung>
  )
}

/** "07/12/2026 15:38" theo giờ VN — tự cộng 7 giờ, không đọc múi giờ của máy xem. */
const lucVn = (ts: string) => {
  const s = new Date(Date.parse(ts) + 7 * 3_600_000).toISOString()
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}`
}

/** Action Pane: ‹ › · In · Ghi thêm · (Lập biên bản lỗi) · Xoá phiếu. */
function ThaoTac({ d }: { d: PhieuCtx }) {
  const { p, doc } = d
  const ke = (href: string | null, dau: string, ten: string, so: string | null) =>
    href ? (
      <Link href={href} className="sx-btn" aria-label={`${ten}: ${so}`} title={so ?? ''}>
        {dau}
      </Link>
    ) : (
      <span
        className="sx-btn"
        aria-disabled="true"
        role="link"
        aria-label={`Không có ${ten.toLowerCase()}`}
      >
        {dau}
      </span>
    )
  return (
    <>
      <ApNhom>
        {ke(d.keHref.truoc, '‹', 'Phiếu trước', p.ke.truoc)}
        {ke(d.keHref.sau, '›', 'Phiếu sau', p.ke.sau)}
      </ApNhom>
      <ApNhom>
        <a className="sx-btn" href={d.inHref} target="_blank" rel="noreferrer">
          In
        </a>
        {/* Bước 5 (08/12/2026): cùng ngày · lệnh · công đoạn · tổ · ca → dòng ghi thêm
            vào CHÍNH phiếu này. Phiếu không nhận (nhập bù, chưa ghi ca) thì nút nói rõ. */}
        {d.suaDuoc &&
          (d.ghiThemRieng ? (
            <Link href={d.ghiThemHref} className="sx-btn" title={d.ghiThemRieng}>
              Ghi phiếu khác cùng ngày
            </Link>
          ) : (
            <Link
              href={d.ghiThemHref}
              className="sx-btn"
              title="Mở Ghi sản lượng đúng ngày · tổ · ca của phiếu — dòng ghi thêm cộng vào phiếu này"
            >
              Ghi thêm dòng
            </Link>
          ))}
        {d.coLoiDong && !d.ncrHieuLuc && (
          <ApNut onClick={d.moLap} why={d.lapVi}>
            Lập biên bản lỗi
          </ApNut>
        )}
      </ApNhom>
      {!p.closed && (
        <ApNhom>
          {d.xoaVi ? (
            <ApNut why={d.xoaVi}>Xoá phiếu</ApNut>
          ) : (
            <button
              type="button"
              className={cx('sx-btn', d.xoaPhieuCho && 'hoi')}
              onClick={() => void d.xoaPhieu()}
              onBlur={d.boXoaPhieuCho}
              disabled={d.khoa}
            >
              {d.xoaPhieuCho
                ? `Bấm lần nữa để xoá ${fmt(p.lines.length)} dòng`
                : 'Xoá phiếu'}
            </button>
          )}
        </ApNhom>
      )}
      <span className="sr-only" aria-live="polite">
        {d.xoaPhieuCho ? `Bấm lần nữa để xoá phiếu ${doc.doc_no}` : ''}
      </span>
    </>
  )
}

/** Thanh chốt đáy — chỉ hiện khi có thay đổi chưa lưu. */
function ThanhLuu({ d }: { d: PhieuCtx }) {
  const dau = d.doi[0]
  return (
    <div className="sx-cb tp-cb" role="region" aria-label="Thay đổi chưa lưu">
      {d.chan ? (
        <span className="blk">
          Chưa lưu được: {d.chan.msg}
          {d.chan.id && (
            <>
              {' · '}
              <button type="button" onClick={() => d.toiO(d.chan!.id)}>
                Tới ô
              </button>
            </>
          )}
        </span>
      ) : (
        <span
          className="cnt"
          title={d.doi.map((c) => `${c.nhan}: ${c.truoc} → ${c.sau}`).join('\n')}
        >
          {/* Nhãn giữ NGUYÊN chữ hoa / thường: tên chi tiết hay mang mã ("2723876-A"),
              hạ chữ là đổi tên người ta đang soát (thử lệnh TEST 08/12/2026). */}
          Đã đổi <b>{fmt(d.doi.length)}</b> chỗ: {dau.nhan}{' '}
          <span className="num">
            {dau.truoc} → {dau.sau}
          </span>
          {d.doi.length > 1 && ` · và ${fmt(d.doi.length - 1)} chỗ khác`}
        </span>
      )}
      <span className="r">
        <input
          className="tp-ly-do"
          value={d.lyDoSua}
          maxLength={300}
          onChange={(e) => d.setLyDoSua(e.target.value)}
          placeholder="lý do sửa (không bắt buộc)"
          aria-label="Lý do sửa (không bắt buộc)"
          disabled={d.khoa}
        />
        <button type="button" className="sx-btn" onClick={d.boSua} disabled={d.khoa}>
          Bỏ thay đổi
        </button>
        <button
          type="button"
          className="sx-btn p"
          onClick={() => void d.luu()}
          disabled={d.khoa}
          aria-busy={d.busy || undefined}
        >
          {d.busy ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </span>
    </div>
  )
}

/** Số phiếu không có (đã xoá / gõ sai) — nói lý do + lối về danh sách. */
export function KhongCoPhieu({ docNo }: { docNo: string }) {
  return (
    <SxKhung label="Phiếu không còn">
      <div className="sx-body">
        <DauTrang
          crumb={
            <>
              Thống kê sản xuất ›{' '}
              <Link href="/thongke/phieu" className="lnk">
                Phiếu đã ghi
              </Link>
            </>
          }
          title={<span className="num">{docNo}</span>}
        />
        <Rong
          tieuDe={`Không có phiếu số ${docNo}`}
          lyDo="Phiếu đã bị xoá, hoặc số phiếu gõ chưa đúng. Phiếu xoá rồi thì số của nó không dùng lại."
          tiep={
            <Link href="/thongke/phieu" className="lnk">
              Về danh sách Phiếu đã ghi ›
            </Link>
          }
        />
      </div>
    </SxKhung>
  )
}
