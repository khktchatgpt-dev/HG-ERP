'use client'

import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'
import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { congTheoDv, nhanHan, soXem, tachLenh } from '@/lib/ton-btp'
import { cx, fmt, theoDv } from '../giao-nhan.shared'
import { BangMaTran, type CotDau } from './bang-ma-tran'
import { BangSp } from './bang-sp'
import { BangDauVaoCt, BangDauVaoSp, HopVi } from './bang-dau-vao'
import { useTonBtp, type TonBtpCtx, type TonBtpProps } from './useTonBtp'

/**
 * TỒN BÁN THÀNH PHẨM — BA TẦNG. Ba tầng duyệt Q1–Q6 (bản vẽ 69sM3sD119keYVSkNBLa7e
 * v1, 10/12/2026; chủ dự án: "nhiều lệnh, mỗi lệnh rất nhiều mã SP, bảng phẳng
 * rất khó dùng"), DÁNG dựng lại theo v2 cùng link (duyệt Q1–Q5 10/12/2026, sau
 * "thiết kế giao diện xấu quá"): đầu trang hai dòng + Action Pane chia nhóm có
 * nhãn (Dynamics), thanh tầng riêng, dải trường ngang thay FactBox (header fields
 * Dynamics), lưới kín bề ngang, ô số có vạch dữ liệu, lệnh kèm khách + hạn xuất.
 * KHÔNG kit. Mọi tầng cộng từ cùng `TonDong` (`gopTon`), nên chân cột tầng 1 =
 * bảng Tổng quan = tab Chờ giao.
 */
export function TonBtpScreen(props: TonBtpProps) {
  const d = useTonBtp(props)
  const sp = d.tang === 3 ? d.spLenh.get(d.spCode ?? '') : undefined
  const lenhGon = d.lenh ? tachLenh(d.lenh.code, d.lenh.customer_name) : null
  const excel = (lsx: string | null) => {
    const x = new URLSearchParams()
    if (lsx) x.set('lsx', lsx)
    if (d.xem === 'ton') x.set('xem', 'ton')
    return `/api/dept/production/giao-nhan/ton${x.size ? `?${x}` : ''}`
  }
  return (
    <SxKhung bare label="Tồn bán thành phẩm">
      <div className="sx-body">
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">
              Luân chuyển BTP
              {d.tang > 1 && ' · Tồn bán thành phẩm'}
              {d.tang === 3 && d.lenh && ` · ${d.lenh.code}`}
            </span>
            <h1>
              {d.tang === 1 ? (
                'Tồn bán thành phẩm'
              ) : d.tang === 2 ? (
                <>
                  <span className="ma">{lenhGon?.ma ?? 'lệnh'}</span>
                  {lenhGon?.khach && ` · ${lenhGon.khach}`}
                </>
              ) : (
                <>
                  <span className="ma">{d.spCode}</span>
                  {sp?.name && ` · ${sp.name}`}
                </>
              )}
            </h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            {d.tang === 1 && (
              <ApNhomNhan lb="Xem">
                <ApNut href="/thongke/giao-nhan/tong-quan">Tổng quan</ApNut>
              </ApNhomNhan>
            )}
            {d.tang > 1 && d.lenh && (
              <ApNhomNhan lb="Liên quan">
                <ApNut href={`/thongke/lsx/${d.lenh.id}`}>Hồ sơ lệnh</ApNut>
                {d.tang === 2 && (
                  <ApNut href={`/thongke/giao-nhan/lenh/${d.lenh.id}`}>
                    Phiếu của lệnh
                  </ApNut>
                )}
                <ApNut href={`/thongke/so-cong-doan/${d.lenh.id}`}>Sổ công đoạn</ApNut>
              </ApNhomNhan>
            )}
            {d.tang < 3 && (
              <ApNhomNhan lb="Xuất">
                <a
                  className="sx-btn"
                  href={excel(d.tang === 2 ? d.lsxId : null)}
                  download
                >
                  Excel
                </a>
              </ApNhomNhan>
            )}
            <ApNhomNhan lb="Tạo">
              <ApNut primary href={d.chanLap ? undefined : d.lapPhieu} why={d.chanLap}>
                ＋ Lập phiếu giao
                {d.tang === 3 && d.dongChon.length > 0
                  ? ` · ${d.dongChon.length} dòng`
                  : ''}
              </ApNut>
            </ApNhomNhan>
          </div>
        </div>
        {d.tang === 2 && <TruongLenh d={d} />}
        {d.tang === 3 && (d.dauVao ? <TruongDv d={d} /> : <TruongSp d={d} />)}
        <ThanhTang d={d} />
        {d.tang === 1 && <Tang1 d={d} />}
        {d.tang === 2 &&
          (d.dauVao ? (
            <div className="sx-grid">
              <BangDauVaoSp d={d} />
            </div>
          ) : (
            <Tang2 d={d} />
          ))}
        {d.tang === 3 && (
          <div className="sx-grid">
            {d.dauVao ? <BangDauVaoCt d={d} /> : <BangSp d={d} />}
          </div>
        )}
        {d.tang === 3 && d.dauVao && <HopVi d={d} />}
        <ThanhTT
          left={
            d.dauVao
              ? 'Ghi sổ vẫn được khi âm — hàng đi trước sổ là chuyện có thật · cùng hàm với Ghi sản lượng'
              : d.tang === 3
                ? 'Tổng con theo công đoạn, không có tổng chung (cái ≠ cụm) · vạch Chờ giao so trong nhóm'
                : d.tang === 2
                  ? 'Chân cột = đúng ô của lệnh này ở tầng 1 · không cộng ngang (cái ≠ cụm)'
                  : 'Chân cột cộng dọc được · không cộng ngang (cái ≠ cụm) · lệnh xếp theo hạn xuất'
          }
          right={
            d.dauVao
              ? 'Đã dùng = cụm / bộ đã ghi (đạt + phế) × ĐM'
              : d.xem === 'ton'
                ? 'Tồn = chờ giao + đang giao đi'
                : 'Chờ giao = làm xong − đã giao · khớp Tổng quan'
          }
        />
      </div>
    </SxKhung>
  )
}

/** Dải trường ngang đầu tầng (header fields) — một ô: nhãn nhỏ trên, giá trị đậm dưới. */
function Truong({ lb, children }: { lb: string; children: ReactNode }) {
  return (
    <div>
      <span>{lb}</span>
      <b>{children}</b>
    </div>
  )
}

function Han({ ship, today }: { ship: string | null | undefined; today: string }) {
  if (!ship) return <span className="mut">—</span>
  const n = nhanHan(ship, today)
  return (
    <>
      <span className="ma">{ship.split('-').reverse().join('/')}</span>
      {n && <small className={n.tre ? 'stop' : undefined}>{n.chu}</small>}
    </>
  )
}

function TruongLenh({ d }: { d: TonBtpCtx }) {
  const l = d.lenh
  const tongSp = d.spLenh.size
  const donTheoDv = new Map<string, number>()
  for (const s of d.spLenh.values())
    donTheoDv.set(s.unit, (donTheoDv.get(s.unit) ?? 0) + s.qty)
  const slDon = theoDv([...donTheoDv])
  const dangGiao = theoDv(congTheoDv(d.dongLenh, (r) => r.dang_giao).filter(([, q]) => q))
  const dangSua = theoDv(congTheoDv(d.dongLenh, (r) => r.dang_sua).filter(([, q]) => q))
  const pc = l ? (d.phieuCho[l.id] ?? 0) : 0
  return (
    <div className="tb3-nt" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
      <Truong lb="Khách">{l?.customer_name || '—'}</Truong>
      <Truong lb="Hạn xuất lệnh">
        <Han ship={l?.ship_date} today={d.today} />
      </Truong>
      <Truong lb="Mã SP còn hàng">
        <span className="ma">
          {d.t2All.length} / {tongSp || d.t2All.length}
        </span>
      </Truong>
      <Truong lb="SL SP đơn">
        <span className="ma">{slDon || '—'}</span>
      </Truong>
      <Truong lb="Đang giao đi">
        <span className="ma">{dangGiao || '0'}</span>
      </Truong>
      <Truong lb="Lỗi đang sửa">
        {dangSua ? (
          <Link className="lnk ma" href="/thongke/giao-nhan/chenh?tab=dang_sua">
            {dangSua}
          </Link>
        ) : (
          <span className="ma">0</span>
        )}
      </Truong>
      <Truong lb="Phiếu chờ nhận">
        {pc > 0 && l ? (
          <Link className="lnk ma" href={`/thongke/giao-nhan/lenh/${l.id}`}>
            {pc}
          </Link>
        ) : (
          <span className="ma">0</span>
        )}
      </Truong>
    </div>
  )
}

function TruongSp({ d }: { d: TonBtpCtx }) {
  const sp = d.spLenh.get(d.spCode ?? '')
  const conHang = d.nhom.reduce((a, n) => a + n.rows.length, 0)
  const cd = [...new Set(d.dongChon.map((r) => r.stage))]
  const chonQty = theoDv(congTheoDv(d.dongChon, (r) => soXem(r, d.xem)))
  return (
    <div className="tb3-nt" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
      <Truong lb="Lệnh">
        <span className="ma">{d.lenh?.code ?? '—'}</span>
      </Truong>
      <Truong lb="Mã khách">
        <span className="ma">{sp?.customer_code ?? d.spCode}</span>
      </Truong>
      <Truong lb="SL đơn">
        {sp ? (
          <>
            <span className="ma">{fmt(sp.qty)}</span>
            <small>{sp.unit}</small>
          </>
        ) : (
          '—'
        )}
      </Truong>
      <Truong lb="Chi tiết / cụm còn hàng">
        <span className="ma">{conHang}</span>
      </Truong>
      <Truong lb="Đang chọn">
        {d.dongChon.length ? (
          <span className={d.chanLap ? 'stop' : 'act'}>
            {d.dongChon.length} dòng · {cd.map(d.nhanCd).join(' + ')}
            <small>{chonQty}</small>
          </span>
        ) : (
          <span className="mut">chưa tick dòng nào</span>
        )}
      </Truong>
    </div>
  )
}

/** Dải trường tầng 3 ở chế độ Đầu vào chờ làm. */
function TruongDv({ d }: { d: TonBtpCtx }) {
  const sp = d.spLenh.get(d.spCode ?? '')
  const cds = [...new Set(d.dvNhom.map((n) => n.stage))]
  const thieu = d.dvNhom.reduce((a, n) => a + n.so_thieu, 0)
  const chua = d.dvNhom.reduce((a, n) => a + n.so_chua_ve, 0)
  const soCon = d.dvNhom.reduce((a, n) => a + n.cons.length, 0)
  return (
    <div className="tb3-nt" style={{ gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' }}>
      <Truong lb="Công đoạn ghép">{cds.map(d.nhanCd).join(' · ') || '—'}</Truong>
      <Truong lb="SL đơn">
        {sp ? (
          <>
            <span className="ma">{fmt(sp.qty)}</span>
            <small>{sp.unit}</small>
          </>
        ) : (
          '—'
        )}
      </Truong>
      <Truong lb="Cụm / bộ">
        <span className="ma">{d.dvNhom.length}</span>
        <small>{soCon} con</small>
      </Truong>
      <Truong lb="Thiếu theo ĐM">
        <span className={cx('ma', thieu > 0 && 'stop')}>{thieu}</span>
        <small>con</small>
      </Truong>
      <Truong lb="Chưa thấy về">
        <span className="ma">{chua}</span>
        <small>con · xám</small>
      </Truong>
      <Truong lb="Nhận tính từ">
        phiếu<small>+ số dư đầu</small>
      </Truong>
    </div>
  )
}

/** Thanh tầng: đường dẫn khoan sâu + ‹ › + ô tìm + Chờ giao / Tồn (Q2 v1). */
function ThanhTang({ d }: { d: TonBtpCtx }) {
  const di = (href: string) => (e: MouseEvent) => {
    e.preventDefault()
    d.di(href)
  }
  const nut = (key: string | null, truoc: boolean, href: (k: string) => string) =>
    key ? (
      <a href={href(key)} onClick={di(href(key))} aria-label={truoc ? 'Trước' : 'Sau'}>
        {truoc ? '‹' : '›'}
      </a>
    ) : (
      <span className="off" aria-hidden>
        {truoc ? '‹' : '›'}
      </span>
    )
  const buoc = (lv: number, nhan: ReactNode, href: string | null, kb?: ReactNode) => (
    <span className={cx('s', !href && 'cur')}>
      <small>TẦNG {lv}</small>
      {href ? (
        <a href={href} onClick={di(href)}>
          {nhan}
        </a>
      ) : (
        <b>{nhan}</b>
      )}
      {kb && <span className="tb3-kb">{kb}</span>}
    </span>
  )
  return (
    <div className="tb3-tang">
      <nav aria-label="Tầng">
        {buoc(1, 'Tất cả lệnh', d.tang === 1 ? null : d.url({}))}
        {d.tang > 1 &&
          buoc(
            2,
            d.lenh?.code ?? 'lệnh',
            d.tang === 2 ? null : d.url({ lsx: d.lsxId }),
            d.tang === 2 && (
              <>
                {nut(d.keBen(d.t1All, d.lsxId, -1), true, (k) => d.url({ lsx: k }))}
                {nut(d.keBen(d.t1All, d.lsxId, 1), false, (k) => d.url({ lsx: k }))}
              </>
            ),
          )}
        {d.tang === 3 &&
          buoc(
            3,
            d.spCode,
            null,
            <>
              {nut(d.keBen(d.t2All, d.spCode, -1), true, (k) =>
                d.url({ lsx: d.lsxId, sp: k }),
              )}
              {nut(d.keBen(d.t2All, d.spCode, 1), false, (k) =>
                d.url({ lsx: d.lsxId, sp: k }),
              )}
            </>,
          )}
      </nav>
      <div className="loc">
        <input
          className="tb3-in"
          value={d.tim}
          onChange={(e) => d.setTim(e.target.value)}
          placeholder={
            d.tang === 1
              ? 'Tìm lệnh, khách…'
              : d.tang === 2
                ? 'Tìm mã SP, tên…'
                : 'Tìm chi tiết, cụm…'
          }
          aria-label="Tìm"
        />
        <span className="tb3-seg" role="group" aria-label="Số trong ô">
          <button
            type="button"
            className={d.xem === 'cho_giao' && !d.dauVao ? 'on' : undefined}
            aria-pressed={d.xem === 'cho_giao' && !d.dauVao}
            onClick={() => d.doiXem('cho_giao')}
          >
            Chờ giao
          </button>
          <button
            type="button"
            className={d.xem === 'ton' ? 'on' : undefined}
            aria-pressed={d.xem === 'ton'}
            onClick={() => d.doiXem('ton')}
          >
            Tồn
          </button>
          {d.tang > 1 && (
            <button
              type="button"
              className={d.dauVao ? 'on' : undefined}
              aria-pressed={d.dauVao}
              onClick={() => d.doiXem('dau_vao')}
              title="Con đã về tổ ghép mà chưa ráp — trừ theo định mức"
            >
              Đầu vào chờ làm
            </button>
          )}
        </span>
      </div>
    </div>
  )
}

function Tang1({ d }: { d: TonBtpCtx }) {
  const het = d.lenhHet
  const dau: CotDau[] = [
    {
      key: 'lenh',
      th: 'Lệnh',
      w: 116,
      cls: () => 'ma',
      td: (h) => tachLenh(h.nhan, d.lenhOf.get(h.key)?.customer_name).ma,
      title: (h) => h.nhan,
      chan: `${d.t1.length} lệnh còn hàng`,
    },
    {
      key: 'kh',
      th: 'Khách',
      w: 96,
      td: (h) => tachLenh(h.nhan, d.lenhOf.get(h.key)?.customer_name).khach || '—',
      title: (h) => d.lenhOf.get(h.key)?.customer_name || undefined,
    },
    {
      key: 'han',
      th: 'Hạn xuất',
      w: 196,
      cls: () => 'han',
      td: (h) => <Han ship={d.lenhOf.get(h.key)?.ship_date} today={d.today} />,
    },
    {
      key: 'sp',
      th: 'Mã SP',
      w: 70,
      r: true,
      td: (h) => h.so_sp,
      chan: fmt(d.t1.reduce((a, h) => a + h.so_sp, 0)),
    },
  ]
  return (
    <div className="sx-grid">
      <BangMaTran
        d={d}
        hangs={d.t1}
        cols={d.cot1}
        dau={dau}
        dinh={d.dinh1}
        hrefHang={(h) => d.url({ lsx: h.key })}
        hrefO={(h, c) => d.url({ lsx: h.key, cd: c.stage })}
        rong={
          d.t1All.length === 0
            ? 'Chưa có lệnh nào làm xong mà chưa giao — ghi sản lượng ở Ghi sản lượng thì số hiện ở đây'
            : 'Không lệnh nào khớp ô tìm — xoá ô tìm để thấy đủ'
        }
        gap={
          het.length > 0 && !d.tim.trim() ? (
            <tr className="gap">
              <td colSpan={dau.length + d.cot1.length + 1}>
                ▸{' '}
                <b>
                  {het.length} lệnh đang chạy không còn hàng{' '}
                  {d.xem === 'ton' ? 'tồn' : 'chờ giao'}
                </b>
                {' — '}
                {het.map((l) => l.code).join(' · ')}
              </td>
            </tr>
          ) : null
        }
      />
    </div>
  )
}

function Tang2({ d }: { d: TonBtpCtx }) {
  const l = d.lenh
  const donVi = new Set([...d.spLenh.values()].map((s) => s.unit))
  const dau: CotDau[] = [
    {
      key: 'ma',
      th: 'Mã SP',
      w: 124,
      cls: () => 'ma',
      td: (h) => h.nhan,
      chan: `${d.t2.length} mã SP`,
    },
    {
      key: 'ten',
      th: 'Tên sản phẩm',
      td: (h) => {
        const s = d.spLenh.get(h.key)
        if (!s) return <span className="mut">—</span>
        return (
          <>
            {s.name}
            {s.customer_code && <span className="mut"> · KH {s.customer_code}</span>}
          </>
        )
      },
      title: (h) => d.spLenh.get(h.key)?.name,
    },
    {
      key: 'sl',
      th: 'SL đơn',
      w: 84,
      r: true,
      td: (h) => {
        const s = d.spLenh.get(h.key)
        return s ? fmt(s.qty) : '—'
      },
      // Chỉ cộng dọc khi mọi mã SP cùng một đơn vị (bộ / cái…).
      chan:
        donVi.size === 1
          ? fmt(d.t2.reduce((a, h) => a + (d.spLenh.get(h.key)?.qty ?? 0), 0))
          : undefined,
    },
  ]
  return (
    <div className="sx-grid">
      <BangMaTran
        d={d}
        hangs={d.t2}
        cols={d.cot2}
        dau={dau}
        dinh={d.dinh2}
        hrefHang={(h) => d.url({ lsx: d.lsxId, sp: h.key })}
        hrefO={(h) => d.url({ lsx: d.lsxId, sp: h.key })}
        rong={
          !l
            ? 'Không tìm thấy lệnh này trong các lệnh đang chạy — quay về Tất cả lệnh'
            : d.t2All.length === 0
              ? 'Lệnh này không còn hàng chờ giao ở công đoạn nào — quay về Tất cả lệnh'
              : 'Không mã SP nào khớp ô tìm — xoá ô tìm để thấy đủ'
        }
      />
    </div>
  )
}
