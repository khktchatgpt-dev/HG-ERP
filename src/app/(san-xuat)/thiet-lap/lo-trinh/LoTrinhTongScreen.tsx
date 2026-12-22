'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import {
  ApNhomNhan,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { shortStageLabel } from '@/lib/stage-config'
import { diQua } from '@/lib/lo-trinh-sp'
import { lechHoSo, soLech, type HangTong } from '@/lib/lo-trinh-tong'
import type { LoTrinhTong } from '@/modules/dept/production/lo-trinh-tong.service'

const fmt = (n: number) => n.toLocaleString('vi-VN')
const ddmm = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—'
const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')
/** Bỏ dấu + chữ thường — ô Tìm gõ "dan giay" vẫn ra. */
const bo = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

type Xem = 'tat_ca' | 'lech' | 'chua_bang'

const DAU = (
  <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
    <path
      d="M2.5 6.2l2.3 2.3 4.7-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
)

/**
 * LỘ TRÌNH GỘP MỌI LỆNH ĐANG CHẠY (B4 bản vẽ EQefhMcfPqMFK5B7L6AdUe, duyệt Q4
 * 22/12/2026): "mã nào đi qua công đoạn nào" cho cả xưởng trên một lưới, nhóm theo
 * lệnh; ◐ = hồ sơ SP có công đoạn mà lệnh chưa. Lưới này CHỈ ĐỌC — sửa ô và "Áp theo
 * hồ sơ SP" ở lưới một lệnh (`?lsx=`), qua đường Lưu định hình sẵn có.
 */
export function LoTrinhTongScreen({
  data,
  crumb,
  cdDau = '',
}: {
  data: LoTrinhTong
  crumb: string
  /** `?cd=` — tới từ cột "Mã trên lệnh" ở danh sách Công đoạn. */
  cdDau?: string
}) {
  const router = useRouterBao()
  const { cfg, lenhs } = data
  const [xem, setXem] = useState<Xem>('tat_ca')
  const [cd, setCd] = useState(cdDau)
  const [tim, setTim] = useState('')
  const [chon, setChon] = useState<{ lsx: string; ma: string } | null>(null)

  const iCd = cfg.findIndex((s) => s.code === cd)
  const q = bo(tim.trim())
  const hop = (h: HangTong) =>
    (xem === 'tat_ca' || (xem === 'lech' ? soLech(h) > 0 : h.chuaBang)) &&
    // Cùng vị từ `soMaQua` (cột "Mã trên lệnh" ở Công đoạn): ◐ không tính là qua.
    (iCd < 0 || diQua(h.o[iCd])) &&
    (!q || bo(`${h.ma} ${h.ten}`).includes(q))
  const gap = xem !== 'chua_bang'
  const nhom = lenhs
    .map((l) => {
      const hien = l.hangs.filter(hop)
      return {
        ...l,
        hien,
        dong: gap ? hien.filter((h) => !h.chuaBang) : hien,
        chua: gap ? hien.filter((h) => h.chuaBang) : [],
      }
    })
    .filter((l) => l.hien.length > 0)
  const dem = (f: (h: HangTong) => boolean) =>
    lenhs.reduce((n, l) => n + l.hangs.filter(f).length, 0)
  const soMa = dem(() => true)
  const soLechMa = dem((h) => soLech(h) > 0)
  const soChua = dem((h) => h.chuaBang)
  const hienMa = nhom.reduce((n, l) => n + l.hien.length, 0)
  const chan = cfg.map((_, i) =>
    nhom.reduce((n, l) => n + l.hien.filter((h) => diQua(h.o[i])).length, 0),
  )

  const lenhChon = chon ? lenhs.find((l) => l.id === chon.lsx) : undefined
  const hangChon = lenhChon?.hangs.find((h) => h.ma === chon?.ma)

  const xemTab = (k: Xem, nhan: string, n: number) => (
    <button
      key={k}
      type="button"
      role="tab"
      aria-selected={xem === k}
      className={cx('c', xem === k && 'on', n === 0 && 'z')}
      onClick={() => setXem(k)}
    >
      {nhan} <b>{fmt(n)}</b>
    </button>
  )

  return (
    <SxKhung bare label="Lộ trình theo sản phẩm">
      <div className="sx-body">
        <DauTrang
          crumb={crumb}
          title="Lộ trình theo sản phẩm"
          ctx="mã nào đi qua công đoạn nào · mọi lệnh đang chạy"
          actions={
            <ApNhomNhan lb="Liên quan">
              <ApNut href="/thiet-lap/cong-doan">Công đoạn</ApNut>
            </ApNhomNhan>
          }
        />

        <div className="sx-hc" role="tablist" aria-label="Chế độ xem">
          {xemTab('tat_ca', `Mọi mã · ${lenhs.length} lệnh`, soMa)}
          {xemTab('lech', 'Khác hồ sơ SP', soLechMa)}
          {xemTab('chua_bang', 'Chưa có bảng', soChua)}
          <label htmlFor="lt-lenh" className="mut" style={{ marginLeft: 12 }}>
            Lệnh
          </label>
          <span className="c">
            <select
              id="lt-lenh"
              value=""
              onChange={(e) =>
                e.target.value && router.push(`/thiet-lap/lo-trinh?lsx=${e.target.value}`)
              }
              style={{ width: 130 }}
            >
              <option value="">Tất cả</option>
              {lenhs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>
          </span>
          <label htmlFor="lt-cd" className="mut">
            Qua công đoạn
          </label>
          <span className="c">
            <select
              id="lt-cd"
              value={cd}
              onChange={(e) => setCd(e.target.value)}
              style={{ width: 130 }}
            >
              <option value="">Mọi công đoạn</option>
              {cfg
                .filter((s) => s.meta.count_level !== 'unit')
                .map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
            </select>
          </span>
          <span className="c">
            <input
              type="search"
              aria-label="Tìm mã hoặc tên SP"
              value={tim}
              onChange={(e) => setTim(e.target.value)}
              placeholder="Mã hoặc tên SP"
              style={{ width: 130 }}
            />
          </span>
        </div>

        {lenhs.length === 0 ? (
          <Rong
            tieuDe="Không có lệnh nào đang chạy"
            lyDo="Chỉ lệnh đã duyệt hoặc đang chạy mới cần khai lộ trình."
            tiep={
              <Link href="/thongke/lenh" className="lnk">
                Xem Lệnh sản xuất
              </Link>
            }
          />
        ) : nhom.length === 0 ? (
          <Rong
            tieuDe="Không mã nào khớp bộ lọc"
            lyDo={
              xem === 'lech'
                ? 'Không lệnh nào đang chạy lệch hồ sơ SP — số trên chip là 0 nên bảng trống đúng.'
                : 'Bộ lọc công đoạn / ô tìm đang hẹp.'
            }
            tiep={
              <button
                type="button"
                className="sx-btn"
                onClick={() => {
                  setXem('tat_ca')
                  setCd('')
                  setTim('')
                }}
              >
                Xem tất cả
              </button>
            }
          />
        ) : (
          <div className="lt-gop">
            <div className="m sx-grid">
              <table
                className="sx-tb sx-lt gon"
                style={{ ['--lt-n' as string]: cfg.length }}
                aria-label="Mã đi qua công đoạn nào — mọi lệnh đang chạy"
              >
                <colgroup>
                  <col style={{ width: 112 }} />
                  <col />
                  <col style={{ width: 52 }} />
                  {cfg.map((s) => (
                    <col key={s.code} style={{ width: 42 }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Mã SP</th>
                    <th scope="col">Tên sản phẩm</th>
                    <th scope="col" className="r">
                      SL
                    </th>
                    {cfg.map((s) => (
                      <th
                        key={s.code}
                        scope="col"
                        className={cx(
                          's',
                          s.meta.count_level === 'unit' && 'f',
                          s.code === cd && 'qua',
                        )}
                        title={s.label}
                      >
                        {shortStageLabel(s.label)}
                      </th>
                    ))}
                  </tr>
                </thead>
                {nhom.map((l) => {
                  const lech = l.hien.filter((h) => soLech(h) > 0).length
                  return (
                    <tbody key={l.id}>
                      <tr className="nh">
                        <td colSpan={3 + cfg.length}>
                          <div className="lt-nh">
                            <span>
                              <Link
                                href={`/thiet-lap/lo-trinh?lsx=${l.id}`}
                                className="lnk"
                              >
                                {l.code}
                              </Link>{' '}
                              <span className="mut">
                                · {l.customer_name} · xuất {ddmm(l.ship_date)} ·{' '}
                                {l.hien.length} mã
                              </span>
                              {lech > 0 && (
                                <span className="warn"> · {lech} mã khác hồ sơ SP</span>
                              )}
                            </span>
                            <Link
                              href={`/thiet-lap/lo-trinh?lsx=${l.id}`}
                              className="lnk"
                              aria-label={`Sửa lộ trình lệnh ${l.code}`}
                            >
                              Sửa ›
                            </Link>
                          </div>
                        </td>
                      </tr>
                      {l.dong.map((h) => {
                        const on = chon?.lsx === l.id && chon.ma === h.ma
                        return (
                          <tr
                            key={h.ma}
                            className={cx('d', on && 'on')}
                            tabIndex={0}
                            aria-selected={on}
                            onClick={() => setChon({ lsx: l.id, ma: h.ma })}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                setChon({ lsx: l.id, ma: h.ma })
                              }
                            }}
                          >
                            <th scope="row">{h.ma}</th>
                            <td title={h.ten}>
                              <div className="nm">
                                <span>{h.ten}</span>
                                {h.chuaBang && <span className="warn">chưa bảng</span>}
                              </div>
                            </td>
                            <td className="r num">{fmt(h.sl)}</td>
                            {cfg.map((s, i) => {
                              const t = h.o[i]
                              const lc = lechHoSo(t, h.hs[i])
                              const ten = `${s.label} · ${h.ma}`
                              if (lc)
                                return (
                                  <td
                                    key={s.code}
                                    className="s lc"
                                    title={`${ten}: hồ sơ SP có, lệnh ${t === 'mot_phan' ? 'mới một phần' : 'chưa'}`}
                                  >
                                    <span
                                      className="lt-lc"
                                      role="img"
                                      aria-label={`${ten}: hồ sơ có, lệnh chưa`}
                                    >
                                      ◐
                                    </span>
                                  </td>
                                )
                              if (t === 'khong_ap')
                                return (
                                  <td
                                    key={s.code}
                                    className="s na"
                                    title={`${ten}: không áp`}
                                  >
                                    <span className="lt-na">–</span>
                                  </td>
                                )
                              return (
                                <td key={s.code} className={cx('s', t === 'khoa' && 'f')}>
                                  {t !== 'khong' && (
                                    <span
                                      className={cx(
                                        'lt-ck',
                                        t === 'co' && 'co',
                                        t === 'mot_phan' && 'mp',
                                        t === 'khoa' && 'lk',
                                      )}
                                      role="img"
                                      aria-label={`${ten}: ${t === 'mot_phan' ? 'một phần' : 'có'}`}
                                    >
                                      <span className="b">{DAU}</span>
                                    </span>
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                      {l.chua.length > 0 && (
                        <tr className="cb">
                          <td
                            colSpan={3 + cfg.length}
                            title={l.chua.map((h) => h.ma).join(' · ')}
                          >
                            <span className="warn">
                              {l.chua.length} mã chưa có bảng chi tiết
                            </span>{' '}
                            <span className="mut">— chưa có lộ trình để xem ·</span>{' '}
                            <Link href={`/thongke/lsx/${l.id}/dinh-hinh`} className="lnk">
                              Mở bảng chi tiết ›
                            </Link>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  )
                })}
                <tfoot>
                  <tr>
                    <td>{fmt(hienMa)} mã</td>
                    <td className="mut" style={{ fontWeight: 400 }}>
                      Số mã đi qua
                    </td>
                    <td />
                    {cfg.map((s, i) => (
                      <td key={s.code} className="s">
                        {chan[i]}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
            <DaiChon lenh={lenhChon} hang={hangChon} cfg={cfg} />
          </div>
        )}

        <ThanhTT
          left={`${fmt(hienMa)} / ${fmt(soMa)} mã · ${nhom.length} lệnh${cd ? ` · lọc qua ${cfg[iCd]?.label}` : ''} · chỉ xem — sửa ở từng lệnh`}
          right="✓ qua · ▪ một phần · ◐ hồ sơ có, lệnh chưa · – không áp · xám = mọi mã qua"
        />
      </div>
    </SxKhung>
  )
}

/**
 * Dải "đang chọn" dưới lưới (vòng 2 Q3 22/12/2026): thay FactBox phải 240px để cột tên
 * SP rộng ra. Một dòng: mã · lệnh · lộ trình trên lệnh · chỗ khác hồ sơ SP · lối sang.
 */
function DaiChon({
  lenh,
  hang,
  cfg,
}: {
  lenh: LoTrinhTong['lenhs'][number] | undefined
  hang: HangTong | undefined
  cfg: LoTrinhTong['cfg']
}) {
  if (!lenh || !hang)
    return (
      <div className="lt-dai mut" aria-live="polite">
        Bấm một dòng để xem lộ trình trên lệnh và chỗ khác hồ sơ SP.
      </div>
    )
  const qua = cfg.filter((_, i) => diQua(hang.o[i]))
  const lech = cfg.filter((_, i) => lechHoSo(hang.o[i], hang.hs[i]))
  return (
    <div className="lt-dai" aria-live="polite" aria-label={`Đang chọn ${hang.ma}`}>
      <span className="co" title={`${hang.ma} · ${hang.ten}`}>
        <b className="num">{hang.ma}</b> {hang.ten}
        <span className="mut">
          {' '}
          · {lenh.code} · SL <span className="num">{fmt(hang.sl)}</span>
        </span>
      </span>
      <span
        className="co"
        title={hang.chuaBang ? undefined : qua.map((s) => s.label).join(' → ')}
      >
        <span className="mut">Lộ trình: </span>
        {hang.chuaBang ? (
          <span className="warn">chưa có bảng chi tiết</span>
        ) : (
          qua.map((s) => shortStageLabel(s.label)).join(' → ') || '—'
        )}
      </span>
      {lech.length > 0 && (
        <span>
          <span className="warn">
            ◐ Hồ sơ có {lech.map((s) => s.label).join(', ')}, lệnh chưa
          </span>{' '}
          <Link
            className="lnk"
            href={`/thiet-lap/lo-trinh?lsx=${lenh.id}&ap=${encodeURIComponent(hang.ma)}`}
          >
            Áp theo hồ sơ SP ›
          </Link>
        </span>
      )}
      <span className="r">
        <Link className="lnk" href={`/thongke/lsx/${lenh.id}/dinh-hinh`}>
          Bảng chi tiết ›
        </Link>
        <Link className="lnk" href={`/thiet-lap/lo-trinh?lsx=${lenh.id}`}>
          Sửa lệnh {lenh.code} ›
        </Link>
      </span>
    </div>
  )
}
