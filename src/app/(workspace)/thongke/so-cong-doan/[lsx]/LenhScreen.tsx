'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { doiThang } from '@/lib/so-cong-doan'
import {
  demNgay,
  dsDot,
  dsMaHang,
  dungLuoi,
  gomTheoMa,
  mucMacDinh,
  type SlnMuc,
} from '@/lib/so-lenh-ngay'
import type { SoCongDoanLenhPayload } from '@/modules/dept/production/so-cong-doan-lenh.service'
import { cx } from '../../dinh-dang'
import { CachXem } from '../cach-xem'
import { LuoiLenh, type OChon } from './luoi-lenh'
import { NganSua } from './ngan-sua'

/**
 * SỔ CÔNG ĐOẠN · MỘT LỆNH — khuôn C/F, KHÔNG kit (bản vẽ 01/12/2026
 * https://claude.ai/artifact/GDwpPjrfSVPL8xo8UUo93t artboard B bản 2 + C).
 *
 * Trả lời: "lệnh này mỗi ngày làm ra bao nhiêu, của sản phẩm nào, cụm / chi tiết
 * nào?" — lưới tháng như tờ Excel, lọc công đoạn (hoặc Tất cả), sản phẩm, mức
 * Cụm / Chi tiết / Cụm + chi tiết, chỉ dòng có ghi. Bấm ô ngày mở ngăn sửa nhanh
 * bên phải (gọi đúng API "Lưu thay đổi" của trang phiếu).
 *
 * MÃ HÀNG và ĐỢT GIAO là hai ô lọc riêng (09/12/2026): ô "Sản phẩm" mỗi mã một dòng,
 * lưới gom các đợt của cùng mã; muốn soi một đợt thì chọn ở ô "Đợt giao".
 */
const MUC: { key: SlnMuc; label: string }[] = [
  { key: 'cum', label: 'Cụm' },
  { key: 'ct', label: 'Chi tiết' },
  { key: 'ca', label: 'Cụm + chi tiết' },
]

export function LenhScreen({
  p,
  dau,
}: {
  p: SoCongDoanLenhPayload
  dau: {
    cd: string | null
    muc: string | null
    sp: string | null
    dot: string | null
    ghi: boolean
  }
}) {
  const router = useRouterBao()
  const [dangTai, startTai] = useTransition()
  const bacCt = useMemo(
    () => new Set(p.stages.filter((s) => s.bac === 'part').map((s) => s.code)),
    [p.stages],
  )
  const cdHopLe = (c: string | null) =>
    c === 'all' ? null : c && p.stages.some((s) => s.code === c) ? c : undefined
  const cdDau = cdHopLe(dau.cd)
  const [cd, setCd] = useState<string | null>(
    cdDau === undefined
      ? (p.stages.find((s) => s.bac !== 'part')?.code ?? p.stages[0]?.code ?? null)
      : cdDau,
  )
  const [muc, setMuc] = useState<SlnMuc>(
    dau.muc === 'cum' || dau.muc === 'ct' || dau.muc === 'ca'
      ? dau.muc
      : mucMacDinh(cd, bacCt),
  )
  // `sp` = MÃ HÀNG. Đường dẫn cũ mang id dòng lệnh → về mã hàng của dòng đó.
  const spDau = !dau.sp
    ? null
    : p.lines.some((l) => l.code === dau.sp)
      ? dau.sp
      : (p.lines.find((l) => l.id === dau.sp)?.code ?? null)
  const [sp, setSp] = useState<string | null>(spDau)
  const [dotChon, setDotChon] = useState<string | null>(dau.dot)
  const [ghi, setGhi] = useState(dau.ghi)
  const [tim, setTim] = useState('')
  const [chon, setChon] = useState<OChon | null>(null)

  const nhan = (c: string) => p.stages.find((s) => s.code === c)?.label ?? c
  const thuTu = p.stages.map((s) => s.code)
  const maHang = useMemo(() => dsMaHang(p.lines), [p.lines])
  /** Đợt của cả lệnh (đếm ở đầu trang) và đợt của mã đang lọc (ô chọn). */
  const dotLenh = useMemo(() => dsDot(p.lines, null), [p.lines])
  const dotSp = useMemo(() => dsDot(p.lines, sp), [p.lines, sp])
  // Đợt đang lọc chỉ có hiệu lực khi mã đang xem có đợt đó.
  const dot = dotChon && dotSp.includes(dotChon) ? dotChon : null
  // Gom các đợt của cùng mã thành một dòng (hoặc chỉ lấy một đợt khi đang lọc đợt).
  const xem = useMemo(() => {
    const g = gomTheoMa(p.lines, p.o, p.dong, dot)
    return { ...p, lines: g.lines, o: g.o, dong: g.dong }
  }, [p, dot])

  // Lọc đổi phía client; ghi lại URL (state null — Next bỏ qua, xem CLAUDE.md B2 giao việc).
  const ghiUrl = (o: {
    cd?: string | null
    muc?: SlnMuc
    sp?: string | null
    dot?: string | null
    ghi?: boolean
  }) => {
    const q = new URLSearchParams()
    if (p.thang !== (p.ghi_cuoi ?? p.today).slice(0, 7)) q.set('thang', p.thang)
    const c = o.cd === undefined ? cd : o.cd
    q.set('cd', c ?? 'all')
    q.set('muc', o.muc ?? muc)
    const s = o.sp === undefined ? sp : o.sp
    if (s) q.set('sp', s)
    const d = o.dot === undefined ? dot : o.dot
    if (d) q.set('dot', d)
    if (o.ghi ?? ghi) q.set('ghi', '1')
    window.history.replaceState(null, '', `/thongke/so-cong-doan/${p.lsx.id}?${q}`)
  }
  const doiCd = (c: string | null) => {
    const m = mucMacDinh(c, bacCt)
    setCd(c)
    setMuc(m)
    setChon(null)
    ghiUrl({ cd: c, muc: m })
  }
  const hrefThang = (thang: string) => {
    const q = new URLSearchParams({ thang, cd: cd ?? 'all', muc })
    if (sp) q.set('sp', sp)
    if (dot) q.set('dot', dot)
    if (ghi) q.set('ghi', '1')
    return `/thongke/so-cong-doan/${p.lsx.id}?${q}`
  }

  const nhom = useMemo(() => {
    const ds = dungLuoi(xem.lines, xem.o, { cd, muc, sp, chiCoGhi: ghi, thuTu, nhan })
    const q = tim.trim().toLowerCase()
    if (!q) return ds
    return ds
      .map((n) =>
        [n.code, n.name].some((s) => s.toLowerCase().includes(q))
          ? n
          : { ...n, hang: n.hang.filter((h) => h.ten.toLowerCase().includes(q)) },
      )
      .filter((n) => n.hang.length > 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nhan/thuTu suy từ p.stages
  }, [xem, cd, muc, sp, ghi, tim, p.stages])
  const dem = useMemo(() => demNgay(nhom, p.ngay), [nhom, p.ngay])
  const soHang = nhom.reduce(
    (a, n) => a + n.hang.filter((h) => h.cap !== 'nhom').length,
    0,
  )

  const [y, m] = p.thang.split('-')
  const cdHien = cd ? nhan(cd) : 'Tất cả công đoạn'
  const ghiHref = `/thongke/ghi?lsx=${p.lsx.id}${cd ? `&stage=${cd}` : ''}`

  return (
    <SxKhung label="Sổ công đoạn · một lệnh">
      <div className="sx-body">
        <DauTrang
          crumb={<Link href="/thongke/so-cong-doan">Sổ công đoạn</Link>}
          title={p.lsx.code}
          ctx={
            <>
              {p.lsx.customer && <>{p.lsx.customer} · </>}
              {maHang.length} mã hàng ·{' '}
              {dot ? (
                <>đợt {dot} · </>
              ) : (
                dotLenh.length > 1 && <>gộp {dotLenh.length} đợt giao · </>
              )}
              <b>{cdHien}</b> tháng {Number(m)}/{y}
              {dangTai && <span className="mut"> · đang tải…</span>}
            </>
          }
          actions={
            <>
              <ApNhom>
                <ApNut href="/thongke/so-cong-doan">‹ Tổng quan</ApNut>
                <ApNut href={`/thongke/lsx/${p.lsx.id}`}>Hồ sơ lệnh</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut primary href={ghiHref} why={p.closed ? 'Lệnh đã kết thúc' : null}>
                  {cd ? `Ghi ${nhan(cd)}` : 'Ghi sản lượng'}
                </ApNut>
              </ApNhom>
            </>
          }
        />
        <CachXem on="ngay" />

        <TabNgang
          label="Công đoạn"
          tabs={[
            ...p.stages.map((s) => ({
              key: s.code,
              label: s.label,
              on: cd === s.code,
              onClick: () => doiCd(s.code),
            })),
            {
              key: 'all',
              label: 'Tất cả công đoạn',
              on: cd === null,
              onClick: () => doiCd(null),
            },
          ]}
        />

        <div className="sx-hc">
          <label className="c">
            Lệnh
            <select
              value={p.lsx.id}
              onChange={(e) =>
                startTai(() =>
                  router.push(
                    `/thongke/so-cong-doan/${e.target.value}?cd=${cd ?? 'all'}&muc=${muc}`,
                  ),
                )
              }
              aria-label="Đổi lệnh"
            >
              {!p.lenh_khac.some((l) => l.id === p.lsx.id) && (
                <option value={p.lsx.id}>{p.lsx.code}</option>
              )}
              {p.lenh_khac.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code}
                </option>
              ))}
            </select>
          </label>
          <label className="c">
            Sản phẩm
            <select
              value={sp ?? ''}
              onChange={(e) => {
                const v = e.target.value || null
                // Mã mới không có đợt đang lọc thì bỏ lọc đợt.
                const d = dot && dsDot(p.lines, v).includes(dot) ? dot : null
                setSp(v)
                setDotChon(d)
                setChon(null)
                ghiUrl({ sp: v, dot: d })
              }}
              aria-label="Lọc sản phẩm"
              style={{ maxWidth: 280 }}
            >
              <option value="">tất cả {maHang.length} mã</option>
              {maHang.map((x) => (
                <option key={x.code} value={x.code}>
                  {x.code} · {x.name}
                </option>
              ))}
            </select>
          </label>
          {dotLenh.length > 1 && (
            <label className="c">
              Đợt giao
              <select
                value={dot ?? ''}
                onChange={(e) => {
                  const v = e.target.value || null
                  setDotChon(v)
                  setChon(null)
                  ghiUrl({ dot: v })
                }}
                aria-label="Lọc đợt giao"
                style={{ maxWidth: 200 }}
              >
                <option value="">gộp {dotSp.length} đợt</option>
                {dotSp.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className="sep" />
          <span role="group" aria-label="Mức" style={{ display: 'contents' }}>
            {MUC.map((x) => (
              <button
                key={x.key}
                type="button"
                className={cx('c', muc === x.key && 'on')}
                aria-pressed={muc === x.key}
                onClick={() => {
                  setMuc(x.key)
                  setChon(null)
                  ghiUrl({ muc: x.key })
                }}
              >
                {x.label}
              </button>
            ))}
          </span>
          <span className="sep" />
          <Link href={hrefThang(doiThang(p.thang, -1))} className="c">
            ‹
          </Link>
          <span className="c on">
            <b>
              Tháng {Number(m)}/{y}
            </b>
          </span>
          {p.thang < p.today.slice(0, 7) ? (
            <Link href={hrefThang(doiThang(p.thang, 1))} className="c">
              ›
            </Link>
          ) : (
            <span className="c" style={{ color: 'var(--sx-empty)' }}>
              ›
            </span>
          )}
          <button
            type="button"
            className={cx('c', ghi && 'on')}
            aria-pressed={ghi}
            onClick={() => {
              setGhi(!ghi)
              ghiUrl({ ghi: !ghi })
            }}
          >
            Chỉ dòng có ghi
          </button>
          <input
            className="sx-in"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
            placeholder="Tìm sản phẩm, cụm, chi tiết"
            aria-label="Tìm sản phẩm, cụm, chi tiết"
            style={{ width: 200, marginLeft: 'auto' }}
          />
        </div>

        {p.lines.every((l) => l.rows.length === 0) ? (
          <Rong
            tieuDe="Lệnh chưa có bảng chi tiết"
            lyDo="Chưa có cụm / chi tiết nào để bày số — bảng chi tiết của lệnh còn trống."
            tiep={
              <Link href={`/thongke/lsx/${p.lsx.id}/dinh-hinh`} className="sx-btn p">
                Mở Bảng chi tiết
              </Link>
            }
          />
        ) : nhom.length === 0 ? (
          <Rong
            tieuDe={`Không dòng nào ${ghi ? `có ghi tháng ${Number(m)}/${y}` : 'khớp lọc'}`}
            lyDo={
              tim.trim()
                ? `Không sản phẩm, cụm hay chi tiết nào có “${tim.trim()}”.`
                : ghi
                  ? `${cdHien} của lệnh chưa có sổ chính thức trong tháng này.`
                  : `Không dòng nào đi qua ${cdHien.toLowerCase()} ở mức đang chọn.`
            }
            tiep={
              <span style={{ display: 'inline-flex', gap: 6 }}>
                {ghi && (
                  <button
                    type="button"
                    className="sx-btn"
                    onClick={() => {
                      setGhi(false)
                      ghiUrl({ ghi: false })
                    }}
                  >
                    Bày cả dòng chưa ghi
                  </button>
                )}
                {tim.trim() && (
                  <button type="button" className="sx-btn" onClick={() => setTim('')}>
                    Bỏ tìm
                  </button>
                )}
                {p.ghi_cuoi && p.ghi_cuoi.slice(0, 7) !== p.thang && (
                  <Link href={hrefThang(p.ghi_cuoi.slice(0, 7))} className="sx-btn">
                    Tháng ghi gần nhất
                  </Link>
                )}
              </span>
            }
          />
        ) : (
          <div className="sx-scl-wrap">
            <LuoiLenh
              p={xem}
              nhom={nhom}
              dem={dem}
              soHang={soHang}
              coDu={cd !== null && !bacCt.has(cd) && muc !== 'ct'}
              chon={chon}
              moO={(o) => setChon(o)}
              mo={dangTai}
            />
            {chon && (
              <NganSua
                key={`${chon.row_id}|${chon.stage}|${chon.ngay}`}
                p={xem}
                o={chon}
                nhan={nhan}
                dong={() => setChon(null)}
              />
            )}
          </div>
        )}

        <ThanhTT
          left="Ô ngày = Σ đạt chính thức của dòng trong ngày · bấm ô để xem / sửa dòng sổ"
          right={
            !dot && dotLenh.length > 1
              ? 'Cần · Đã làm = ô Hồ sơ lệnh, cộng các đợt của cùng mã · không cộng dọc khác dòng'
              : 'Cần · Đã làm lấy đúng ô Hồ sơ lệnh · không cộng dọc khác dòng'
          }
        />
      </div>
    </SxKhung>
  )
}
