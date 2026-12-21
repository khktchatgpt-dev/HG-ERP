'use client'

import { useEffect, useState } from 'react'
import { Merge } from 'lucide-react'
import { api, apiErrorText } from '@/lib/api'
import {
  GOP_TOI_DA,
  cauDaGop,
  khongGiuDuoc,
  soDongChuyen,
  tenLuaChon,
  type GopChuyen,
  type GopKetQua,
  type GopXem,
} from '@/lib/gop-ma'
import { HopThoai } from '../_erp/o-nhap'
import { ApNut } from '../_erp/khung'

type Ma = { id: string; code: string }

/** Vì sao chưa mở hộp gộp được với các mã đang tích (null = mở được). */
export function viChuaGop(ds: readonly Ma[]): string | null {
  if (ds.length === 0) return 'Tích từ 2 mã cùng một món để gộp'
  if (ds.length === 1)
    return `Gộp cần từ 2 mã — đang tích 1 (${ds[0].code}). Tích thêm mã cùng món rồi bấm lại.`
  if (ds.length > GOP_TOI_DA)
    return `Gộp tối đa ${GOP_TOI_DA} mã một lượt — đang tích ${ds.length}`
  return null
}

/**
 * Nút “Gộp n mã…” của Action Pane + hộp của nó — gói chung để màn Danh mục không
 * vượt trần 800 dòng. Tích dưới 2 mã thì nút xám, bấm vào là màn nói lý do TẠI CHỖ
 * (`onWhy`), không mở hộp. Màn chỉ dựng nút cho người có quyền ngừng dùng / xoá (Q6).
 */
export function NutGopMa({
  ds,
  onWhy,
  onDone,
}: {
  ds: Ma[]
  onWhy: (why: string) => void
  onDone: (bo: string[], cau: string) => void
}) {
  const [mo, setMo] = useState<Ma[] | null>(null)
  return (
    <>
      <ApNut
        icon={<Merge size={15} aria-hidden />}
        onClick={() => setMo(ds)}
        why={viChuaGop(ds)}
        onWhy={onWhy}
      >
        {ds.length > 1 ? `Gộp ${ds.length} mã…` : 'Gộp mã…'}
      </ApNut>
      {mo && (
        <GopMaHop
          ds={mo}
          onClose={() => setMo(null)}
          onDone={(bo, cau) => {
            setMo(null)
            onDone(bo, cau)
          }}
        />
      )}
    </>
  )
}

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
const dm = (iso: string) => iso.slice(5, 10).split('-').reverse().join('/')
const TT_DOT: Record<string, string> = { approved: 'đã duyệt', cancelled: 'đã huỷ' }
const nhan = (t: string) => (
  <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--kh-ink2)' }}>{t}</span>
) // prettier-ignore
const vaiMa = (ds: string[], toi = 6) =>
  ds.length <= toi
    ? ds.join(' · ')
    : `${ds.slice(0, toi).join(' · ')} · +${ds.length - toi}`

/** Số dòng nhiều hơn số mã cha (một lệnh hai SP…) thì nói số cha, kẻo đọc như thiếu. */
const dem = (x: { n: number; ma: string[] }, cha: string) =>
  x.ma.length < x.n ? `${x.ma.length} ${cha} · ${vaiMa(x.ma)}` : vaiMa(x.ma)

/** Dòng bảng "Sẽ chuyển sang" — chỉ thứ khác 0. */
function dongChuyen(c: GopChuyen, giu: string): [string, number, string][] {
  const k = c.khac
  const khac = [
    [k.gia_ncc, 'giá NCC'],
    [k.de_nghi, 'đề nghị mua'],
    [k.lenh, 'kế hoạch mua lệnh'],
    [k.dinh_muc_khac, 'định mức / khuôn / công đoạn'],
    [k.lich_su_gia, 'lịch sử giá'],
    [k.dvt_phu, 'đơn vị phụ'],
  ].filter(([n]) => (n as number) > 0) as [number, string][]
  const ds: [string, number, string][] = [
    ['Đơn mua', c.don_mua.n, vaiMa(c.don_mua.ma)],
    ['Phiếu kho', c.so_kho.n, c.so_kho.ma.slice(0, 3).map((x) => `${x.ma} · ${x.chieu === 'in' ? 'nhập' : 'xuất'} ${so(x.sl)} · ${dm(x.ngay)}`).join('; ') + (c.so_kho.n > 3 ? ` · +${c.so_kho.n - 3}` : '')], // prettier-ignore
    ['Đợt kiểm kho', c.dot_kiem.n, c.dot_kiem.ma.map((x) => `${x.ma} (${TT_DOT[x.tt] ?? x.tt}${x.cong ? ` · cộng vào dòng của ${giu}` : ''})`).join('; ')], // prettier-ignore
    ['Định mức hồ sơ SP', c.dinh_muc_sp.n, dem(c.dinh_muc_sp, 'SP')],
    ['BOM chụp của lệnh', c.bom_lenh.n, dem(c.bom_lenh, 'lệnh')],
    ['Khác', khac.reduce((s, [n]) => s + n, 0), khac.map(([n, t]) => `${so(n)} ${t}`).join(' · ')], // prettier-ignore
  ]
  return ds.filter(([, n]) => n > 0)
}

/**
 * HỘP GỘP MÃ (B1 bản vẽ Tu9K1Epu63Qn5F1nerD22P, duyệt Q1–Q8 21/12/2026).
 *
 * 1 chọn mã giữ (chọn sẵn "nên giữ") · 2 tên sau gộp (chọn sẵn tên trên đơn mua gần
 * nhất — Q1) · 3 máy kiểm trước (CÙNG danh sách hàm DB chặn) · 4 thứ sẽ chuyển.
 * Vướng điều kiện thì nút khoá, câu vướng + cách gỡ nằm ngay trong hộp. Đổi mã giữ là
 * hỏi lại máy chủ (điều kiện ĐVT, đợt kiểm phụ thuộc mã giữ).
 */
export function GopMaHop({
  ds,
  onClose,
  onDone,
}: {
  ds: Ma[]
  onClose: () => void
  /** `bo` = id mã đã xoá khỏi danh mục; `cau` = câu báo kết quả. */
  onDone: (bo: string[], cau: string) => void
}) {
  const ids = ds.map((m) => m.id)
  const [giu, setGiu] = useState<string | null>(null)
  const [xem, setXem] = useState<GopXem | null>(null)
  const [loiXem, setLoiXem] = useState<string | null>(null)
  const [tenKey, setTenKey] = useState<string | null>(null)
  const [tenKhac, setTenKhac] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const khoa = ids.join(',')

  useEffect(() => {
    let live = true
    api<GopXem>(
      `/api/dept/warehouse/materials/merge?ids=${khoa}${giu ? `&keep=${giu}` : ''}`,
    )
      .then((x) => live && (setXem(x), setLoiXem(null)))
      .catch((e) => live && setLoiXem(apiErrorText(e)))
    return () => {
      live = false
    }
  }, [khoa, giu])

  const dangXem = xem != null && (giu == null || xem.keep === giu)
  const keep = xem?.ma.find((m) => m.id === xem.keep) ?? null
  const bo = xem ? xem.ma.filter((m) => m.id !== xem.keep) : []
  const tenDs = xem ? tenLuaChon(xem) : []
  const tenChon = tenKey === 'khac' ? 'khac' : (tenDs.find((t) => t.key === tenKey) ?? tenDs[0])?.key // prettier-ignore
  const ten = tenChon === 'khac' ? tenKhac.trim() : (tenDs.find((t) => t.key === tenChon)?.ten ?? '') // prettier-ignore
  const vuong = xem ? xem.checks.filter((c) => !c.ok) : []
  const tong = (f: (m: GopXem['ma'][number]) => number) => (xem ? xem.ma.reduce((s, m) => s + f(m), 0) : 0) // prettier-ignore
  const soDong = xem ? soDongChuyen(xem.chuyen) : 0
  const chan = !dangXem
    ? loiXem
      ? `Không kiểm được: ${loiXem}`
      : 'Đang kiểm…'
    : vuong.length > 0
      ? `Chưa gộp được: ${vuong.length} điều kiện chưa qua (xem mục 3)`
      : ten === ''
        ? 'Gõ tên sau gộp'
        : null
  const nhanNut = !xem ? `Gộp ${ds.length} mã…` : bo.length === 1 ? `Gộp ${bo[0].code} vào ${keep?.code ?? '…'}` : `Gộp ${bo.length} mã vào ${keep?.code ?? '…'}` // prettier-ignore

  async function gop() {
    if (chan || busy || !xem || !keep) return
    setBusy(true)
    setLoi(null)
    try {
      const kq = await api<GopKetQua>('/api/dept/warehouse/materials/merge', {
        method: 'POST',
        body: { keep: keep.id, drops: bo.map((m) => m.id), name: ten },
      })
      onDone(
        bo.map((m) => m.id),
        cauDaGop(
          kq,
          tong((m) => m.ton),
          keep.unit,
        ),
      )
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title={`Gộp ${ds.length} mã thành một`}
      subtitle="Mọi phiếu kho, đơn mua, định mức của mã bỏ chuyển sang mã giữ. Mã bỏ bị xoá khỏi danh mục."
      onClose={busy ? () => {} : onClose}
      width={880}
      footer={
        <>
          <span className="chua" role={loi || (dangXem && chan) ? 'alert' : undefined}>
            {loi ? (
              <span className="kh-stop">Không gộp được — {loi}</span>
            ) : chan ? (
              <span className={dangXem || loiXem ? 'kh-stop' : 'kh-mut'}>{chan}</span>
            ) : keep ? (
              <span>
                Gộp {bo.length} mã vào <b className="kh-num">{keep.code}</b> · tồn sau gộp{' '}
                <b className="kh-num">{so(tong((m) => m.ton))}</b> {keep.unit} ·{' '}
                <b className="kh-num">{so(soDong)}</b> dòng chuyển sang
              </span>
            ) : null}
          </span>
          <button type="button" className="kh-btn" onClick={onClose} disabled={busy}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={chan != null || busy || undefined}
            onClick={() => void gop()}
          >
            {busy ? 'Đang gộp…' : nhanNut}
          </button>
        </>
      } // prettier-ignore
    >
      {!xem ? (
        <p className={loiXem ? 'kh-stop' : 'kh-mut'}>{loiXem ? `Không kiểm được: ${loiXem}` : `Đang đếm chỗ dùng của ${ds.length} mã…`}</p> // prettier-ignore
      ) : (
        <>
          {nhan('1 · Giữ mã nào')}
          <table className="kh-tb" aria-label="Chọn mã giữ">
            <thead>
              <tr>
                <th style={{ width: 44 }}>Giữ</th>
                <th style={{ width: 140 }}>Mã</th>
                <th>Tên vật tư</th>
                <th style={{ width: 52 }}>ĐVT</th>
                <th className="r" style={{ width: 70 }}>Tồn</th>
                <th className="r" style={{ width: 80 }} title="Dòng đơn mua">Đơn mua</th>
                <th className="r" style={{ width: 72 }} title="Dòng nhập / xuất + dòng kiểm kê">Sổ kho</th>
                <th className="r" style={{ width: 106 }} title="Dòng định mức hồ sơ SP ghi mã">Định mức SP</th>
                <th className="r" style={{ width: 88 }} title="Dòng BOM chụp của lệnh ghi mã">BOM lệnh</th>
              </tr>
            </thead>
            <tbody>
              {xem.ma.map((m) => {
                const vi = khongGiuDuoc(xem.ma, m.id)
                const on = m.id === (giu ?? xem.keep)
                const o = (n: number) => <td className={n ? 'r kh-num' : 'r kh-num kh-mut'}>{so(n)}</td> // prettier-ignore
                return (
                  <tr key={m.id} className={on ? 'd f on' : 'd f'} title={vi ? `Không giữ được: ${vi}` : undefined}>
                    <td>
                      <input type="radio" name="gop-giu" checked={on} disabled={(!!vi && !on) || busy} onChange={() => setGiu(m.id)} aria-label={`Giữ ${m.code}`} />
                    </td>
                    <td>
                      <span className="kh-ma">{m.code}</span>{' '}
                      {m.id === xem.goi_y && <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--kh-done)', border: '1px solid var(--kh-done)', padding: '0 4px' }}>nên giữ</span>}
                    </td>
                    <td title={m.name}>{m.name}</td>
                    <td className={keep && m.unit.trim().toLowerCase() !== keep.unit.trim().toLowerCase() ? 'kh-warn' : undefined}>{m.unit}</td>
                    {o(m.ton)}
                    {o(m.usage.po)}
                    {o(m.usage.stock)}
                    {o(m.refs.parts)}
                    {o(m.refs.boms)}
                  </tr>
                ) // prettier-ignore
              })}
            </tbody>
            {keep && (
              <tfoot>
                <tr>
                  <td />
                  <td className="kh-ma">{keep.code}</td>
                  <td className="kh-mut">sau gộp</td>
                  <td>{keep.unit}</td>
                  <td className="r kh-num"><b>{so(tong((m) => m.ton))}</b></td>
                  <td className="r kh-num">{so(tong((m) => m.usage.po))}</td>
                  <td className="r kh-num">{so(tong((m) => m.usage.stock))}</td>
                  <td className="r kh-num">{so(tong((m) => m.refs.parts))}</td>
                  <td className="r kh-num">{so(tong((m) => m.refs.boms))}</td>
                </tr>
              </tfoot>
            )}
          </table>
          <p style={{ fontSize: 12 }} className="kh-mut">
            Chọn sẵn mã có nhãn <b style={{ color: 'var(--kh-done)' }}>nên giữ</b> — cùng luật tab Có thể trùng: tồn nhiều nhất → nhiều dòng đơn mua nhất → tạo sớm nhất.
            {xem.ma.some((m) => khongGiuDuoc(xem.ma, m.id)) && <> Mã có nút chọn mờ không làm mã giữ được — rê chuột lên dòng để xem vì sao.</>}
          </p>

          <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <legend style={{ padding: 0, marginBottom: 6 }}>{nhan('2 · Tên sau gộp')}</legend>
            {tenDs.map((t) => (
              <label key={t.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="radio" name="gop-ten" checked={tenChon === t.key} onChange={() => setTenKey(t.key)} disabled={busy} />
                <span style={{ fontWeight: tenChon === t.key ? 600 : 400 }}>{t.ten}</span>
                <span className="kh-mut" style={{ fontSize: 12 }}>— {t.ghi}</span>
              </label>
            ))}
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input type="radio" name="gop-ten" checked={tenChon === 'khac'} onChange={() => setTenKey('khac')} disabled={busy} />
              <span>Gõ tên khác</span>
              <input className={tenChon === 'khac' && !tenKhac.trim() ? 'kh-o need' : 'kh-o'} style={{ width: 340 }} value={tenKhac} maxLength={200} placeholder={tenDs[0] ? `vd. ${tenDs[0].ten}` : undefined} onFocus={() => setTenKey('khac')} onChange={(e) => setTenKhac(e.target.value)} disabled={busy} aria-label="Tên sau gộp" />
            </label>
          </fieldset>
          {xem.ten_don && (
            <div className="kh-hau" style={{ borderLeftColor: 'var(--kh-act)', background: 'var(--kh-act-wash)' }}>
              Đơn mua in tên của danh mục (dòng đơn không ghi tên riêng) — sau gộp, đơn của các mã này in tên sau gộp. {xem.ten_don.don} ({xem.ten_don.ma}) đang in “{xem.ten_don.ten}”{ten && ten !== xem.ten_don.ten ? <>, sẽ in ra “<b>{ten}</b>”</> : ', giữ nguyên'}.
            </div>
          )}

          {nhan('3 · Máy kiểm trước khi gộp')}
          {vuong.map((c) => (
            <div key={c.key} className="kh-hau" style={{ borderLeftColor: 'var(--kh-stop)', background: 'var(--kh-stop-wash)' }}>
              <b className="kh-stop">✗</b> {c.cau}
              {c.cach && <div style={{ fontSize: 12, marginTop: 2 }}>Cách gỡ: {c.cach}</div>}
            </div>
          ))}
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '3px 16px' }}>
            {xem.checks.filter((c) => c.ok).map((c) => (
              <li key={c.key}><b className="kh-ok">✓</b> {c.cau}</li>
            ))}
          </ul>

          {nhan(`4 · Sẽ chuyển sang ${keep?.code ?? ''}`)}
          {soDong === 0 ? (
            <p className="kh-mut">Mã bỏ chưa dùng ở đâu — gộp xong chỉ còn dòng lịch sử ghi mã cũ.</p>
          ) : (
            <table className="kh-tb" aria-label="Sẽ chuyển sang mã giữ">
              <thead>
                <tr>
                  <th style={{ width: 170 }}>Thứ</th>
                  <th className="r" style={{ width: 86 }}>Số dòng</th>
                  <th>Ở đâu</th>
                </tr>
              </thead>
              <tbody>
                {dongChuyen(xem.chuyen, keep?.code ?? '').map(([t, n, o]) => (
                  <tr key={t} className="d f">
                    <td>{t}</td>
                    <td className="r kh-num">{so(n)}</td>
                    <td className="kh-num" style={{ whiteSpace: 'normal' }}>{o}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="kh-hau" style={{ borderLeftColor: 'var(--kh-warn)', background: 'var(--kh-warn-wash)' }}>
            <b>Không hoàn tác.</b> {bo.map((m) => m.code).join(', ')} bị xoá khỏi danh mục. Lịch sử của {keep?.code} ghi “gộp từ {bo.map((m) => `${m.code} · ${m.name}`).join('; ')}”.
          </div>
        </>
      )}
    </HopThoai>
  ) // prettier-ignore
}
