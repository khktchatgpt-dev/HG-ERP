'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { ngayVn } from '@/lib/nhan-su/bien-dong'
import { chuanSo } from '@/lib/cham-cong/tim-ma-may'
import type { MaTimThayNv } from '@/modules/dept/hr/cham-cong/cham-cong.service'
import type { HoSoCtx } from './useHoSoNv'

/**
 * MÃ TRÊN MÁY — GHÉP TẠI CHỖ (15/12/2026, vụ mã 7049 của chị Ý Phương). Trước đó hồ sơ chỉ có
 * link sang Chấm công › Mã trên máy, nơi phải bấm đúng ô lọc mới thấy mã chưa ghép. Nay: mở hồ
 * sơ là tự gợi ý mã chưa ghép có tên máy khớp họ tên; gõ số là ra mã trên mọi máy (cả mã đang
 * của người khác — nút đổi thành "Chuyển sang"). Người "không chấm công" thì ghép kèm chuyển
 * sang quẹt máy (mặc định bật), không thì lượt quẹt vẫn không vào bảng công.
 */
export function GhepMa({ d }: { d: HoSoCtx }) {
  const { n } = d
  const sua = d.quyen.cv
  const [so, setSo] = useState('')
  const [kq, setKq] = useState<{ so: string; ds: MaTimThayNv[] } | null>(null)
  const [dangTim, setDangTim] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [quetMay, setQuetMay] = useState(true)

  async function tim(soTim: string) {
    setDangTim(true)
    setLoi(null)
    try {
      const q = new URLSearchParams({ nv: n.id })
      if (soTim) q.set('so', soTim)
      const ds = await api<MaTimThayNv[]>(`/api/dept/hr/cham-cong/ma-may/tim?${q}`)
      setKq({ so: soTim, ds })
    } catch (e) {
      setLoi(`Không tìm được: ${apiErrorText(e)}`)
    } finally {
      setDangTim(false)
    }
  }

  // Mở hồ sơ là tự gợi ý theo tên — chỉ người sửa được mới cần.
  const maDaGhep = n.ma.map((m) => m.id).join(',')
  useEffect(() => {
    if (!sua) return
    let bo = false
    api<MaTimThayNv[]>(`/api/dept/hr/cham-cong/ma-may/tim?nv=${n.id}`)
      .then((ds) => !bo && setKq({ so: '', ds }))
      .catch(() => {}) // gợi ý hỏng thì thôi — ô gõ số vẫn dùng được
    return () => {
      bo = true
    }
  }, [sua, n.id, maDaGhep])

  const soGo = chuanSo(so)
  const goSai = so.trim() !== '' && !soGo
  const kccChuyen = n.khongChamCong && quetMay

  async function ghep(m: MaTimThayNv) {
    const ok = await d.ghepMa(
      m.id,
      n.id,
      n.khongChamCong && quetMay,
      `Đã ghép mã ${m.may} ${m.ma} vào ${n.hoTen}${kccChuyen ? ' · chuyển sang quẹt máy' : ''}`,
    )
    if (ok) {
      setSo('')
      setKq(null)
    }
  }

  return (
    <div className="hs-ma">
      {n.ma.length > 0 ? (
        <ul>
          {n.ma.map((m) => (
            <li key={m.id}>
              <span className="num">
                {m.may} {m.ma}
              </span>
              {m.ten && <span className="mut">{m.ten}</span>}
              {sua && (
                <button
                  type="button"
                  className="lk"
                  disabled={d.busy}
                  onClick={() =>
                    d.ghepMa(m.id, null, false, `Đã gỡ mã ${m.may} ${m.ma} khỏi ${n.hoTen}`)
                  }
                >
                  Gỡ
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <span className={n.khongChamCong ? 'mut' : 'warn'}>chưa ghép mã nào</span>
      )}

      {sua && (
        <>
          <form
            className="tim"
            onSubmit={(e) => {
              e.preventDefault()
              if (soGo) void tim(soGo)
            }}
          >
            <input
              className="m"
              inputMode="numeric"
              aria-label="Số trên máy chấm công"
              placeholder="Gõ số trên máy, VD 7049"
              value={so}
              onChange={(e) => setSo(e.target.value)}
              aria-invalid={goSai || undefined}
            />
            <button type="submit" className="ns-btn" aria-disabled={!soGo || dangTim}>
              {dangTim ? 'Đang tìm…' : 'Tìm'}
            </button>
            {goSai && <span className="loi">Chỉ gõ chữ số</span>}
          </form>

          {loi && <span className="loi">{loi}</span>}

          {kq && kq.ds.length > 0 && (
            <>
              {n.khongChamCong && (
                <label className="kcc">
                  <input
                    type="checkbox"
                    checked={quetMay}
                    onChange={(e) => setQuetMay(e.target.checked)}
                  />
                  Ghép xong chuyển sang <b>Quẹt máy</b> — đang là không chấm công, lượt
                  quẹt chưa vào bảng công
                </label>
              )}
              <table>
                <caption>
                  {kq.so ? `Mã ${kq.so} trên máy` : 'Gợi ý: tên trên máy khớp họ tên'}
                </caption>
                <tbody>
                  {kq.ds.map((m) => (
                    <tr key={m.id}>
                      <td className="num">{m.may}</td>
                      <td className="num">
                        <b>{m.ma}</b>
                      </td>
                      <td>{m.ten || <span className="mut">(trống)</span>}</td>
                      <td className="num mut">
                        {m.luot ? `${m.luot} lượt · cuối ${ngayVn(m.lanCuoi!)}` : '0 lượt 45 ngày'}
                      </td>
                      <td>
                        {m.chu ? (
                          <span className="warn">
                            đang của{' '}
                            <Link className="lk" href={`/hr/nhan-vien/${encodeURIComponent(m.chu.code)}`}>
                              {m.chu.code} · {m.chu.hoTen}
                            </Link>
                          </span>
                        ) : m.vi === 'ten' ? (
                          <span className="mut">chưa ghép · tên khớp</span>
                        ) : (
                          <span className="mut">chưa ghép</span>
                        )}
                      </td>
                      <td className="r">
                        <button
                          type="button"
                          className="ns-btn p"
                          aria-disabled={d.busy}
                          onClick={() => !d.busy && ghep(m)}
                        >
                          {m.chu ? 'Chuyển sang người này' : 'Ghép'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {kq && kq.ds.length === 0 && kq.so && (
            <span className="mut">
              Không có mã {kq.so} trên máy nào. Kiểm lại số; người mới thêm vào máy thì{' '}
              <Link className="lk" href="/hr/cham-cong/lay-du-lieu">
                lấy dữ liệu từ máy
              </Link>{' '}
              trước.
            </span>
          )}
        </>
      )}
    </div>
  )
}
