'use client'

import Link from 'next/link'
import { useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import type { StageProductsPayload } from '@/modules/dept/production/stage-products.service'
import { FtDau } from './phan-chung'
import type { CtCtx } from './useCongDoanCt'

const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

/** id ô chọn mã — nút "＋ Thêm mã đi qua…" ở Action Pane focus vào đây. */
export const O_THEM_SP = 'cd-them-sp'

/**
 * SẢN PHẨM ĐI QUA — FastTab của hồ sơ công đoạn (B3 bản vẽ EQefhMcfPqMFK5B7L6AdUe,
 * duyệt Q3 22/12/2026). "Công đoạn này áp cho mã nào, lệnh đang chạy đã theo chưa?"
 *
 * Thêm / bỏ ghi NGAY vào lộ trình cụm ở hồ sơ SP (không qua nút Lưu của cấu hình — đó
 * là hai thứ khác nhau: cấu hình công đoạn và lộ trình của sản phẩm). Lệnh MỚI theo;
 * lệnh đang chạy giữ bản chụp riêng nên cột "Lệnh đang chạy" nói lệnh nào còn thiếu.
 * Danh sách đếm bằng `lib/sp-di-qua` — cùng hàm cột SP ở danh sách công đoạn.
 */
export function SanPhamQua({
  d,
  sp,
  setSp,
}: {
  d: CtCtx
  sp: StageProductsPayload
  setSp: (p: StageProductsPayload) => void
}) {
  const { stage } = d
  const ten = d.nhap.label.trim() || stage.label
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [xong, setXong] = useState<string | null>(null)
  const [hoiBo, setHoiBo] = useState<string | null>(null)
  const tinh = sp.cap === 'unit'
  const thieu = sp.di_qua.filter((p) => p.lenh.some((l) => l.co === false))

  async function dat(productId: string, ma: string, them: boolean) {
    setBusy(true)
    setLoi(null)
    setXong(null)
    try {
      const r = await api<StageProductsPayload>(
        `/api/dept/production/cau-hinh/cong-doan/${stage.code}/san-pham`,
        { method: 'POST', body: { product_id: productId, them } },
      )
      setSp(r)
      setHoiBo(null)
      setXong(
        them
          ? `Đã thêm ${ten} vào lộ trình hồ sơ ${ma} — lệnh mới theo.`
          : `Đã bỏ ${ten} khỏi lộ trình hồ sơ ${ma}.`,
      )
    } catch (e) {
      setLoi(apiErrorText(e, 'Không ghi được — thử lại.'))
    } finally {
      setBusy(false)
    }
  }

  const tom = tinh ? (
    'mọi SP'
  ) : (
    <>
      {sp.di_qua.length} mã
      {thieu.length > 0 && (
        <span className="warn"> · {thieu.length} mã lệnh chưa theo</span>
      )}
    </>
  )

  return (
    <section aria-label="Sản phẩm đi qua">
      <FtDau d={d} p="sp" ten="Sản phẩm đi qua" tom={tom} />
      {d.mo.sp && (
        <div id="cd-phan-sp">
          {tinh ? (
            <p className="cd-p" style={{ paddingTop: 9 }}>
              {ten} đếm theo <b>bộ</b> — mọi sản phẩm của lệnh đều qua, không khai theo
              mã.
            </p>
          ) : (
            <>
              <table className="sx-tb cd-op" aria-label={`Sản phẩm đi qua ${ten}`}>
                <colgroup>
                  <col style={{ width: '17%' }} />
                  <col style={{ width: 'auto' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '24%' }} />
                  <col style={{ width: '40px' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Mã SP</th>
                    <th scope="col">Tên sản phẩm</th>
                    <th scope="col">Khách</th>
                    <th scope="col" className="r" title="Cụm khai qua / tổng cụm của mã">
                      Cụm qua
                    </th>
                    <th scope="col">Lệnh đang chạy</th>
                    <th scope="col">
                      <span className="sr-only">Bỏ</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sp.di_qua.length === 0 && (
                    <tr>
                      <td colSpan={6} className="cd-rong">
                        Chưa hồ sơ SP nào khai {ten}. Chọn mã ở ô dưới để thêm — cụm chưa
                        khai vẫn đi theo nhóm vật tư.
                      </td>
                    </tr>
                  )}
                  {sp.di_qua.map((p) => (
                    <tr key={p.product_id} className={cx(hoiBo === p.product_id && 'on')}>
                      <th scope="row" className="num">
                        {p.code}
                      </th>
                      <td title={p.name}>{p.name}</td>
                      <td className="mut">{p.customer_name ?? '—'}</td>
                      <td
                        className={cx('r num', p.cum_qua < p.cum_tong && 'mut')}
                        title={
                          p.cum_qua < p.cum_tong
                            ? 'Cụm còn lại chưa khai hoặc không qua (vd cụm nệm)'
                            : undefined
                        }
                      >
                        {p.cum_qua} / {p.cum_tong}
                      </td>
                      <td>
                        {p.lenh.length === 0 && (
                          <span className="mut">không lệnh nào</span>
                        )}
                        {p.lenh.map((l, i) => (
                          <span key={l.lsx_id}>
                            {i > 0 && ', '}
                            <Link
                              href={`/thiet-lap/lo-trinh?lsx=${l.lsx_id}`}
                              className={cx('lnk', l.co === false && 'warn')}
                              title={
                                l.co === false
                                  ? `Lệnh ${l.lsx_code} chưa có ${ten} cho mã này — mở lộ trình lệnh để áp`
                                  : l.co === null
                                    ? `Lệnh ${l.lsx_code} chưa có bảng chi tiết`
                                    : `Lệnh ${l.lsx_code} đã có ${ten}`
                              }
                            >
                              {l.lsx_code}
                              {l.co === false
                                ? ' · thiếu'
                                : l.co === null
                                  ? ' · chưa bảng'
                                  : ''}
                            </Link>
                          </span>
                        ))}
                      </td>
                      <td className="c">
                        <button
                          type="button"
                          className="lnk mut"
                          aria-label={`Bỏ ${p.code} khỏi ${ten}`}
                          title={`Bỏ ${ten} khỏi lộ trình hồ sơ ${p.code}`}
                          disabled={busy}
                          onClick={() => setHoiBo(p.product_id)}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {hoiBo && (
                <div className="sx-note stop" role="alert">
                  <span>
                    Bỏ <b>{ten}</b> khỏi lộ trình hồ sơ{' '}
                    <b>{sp.di_qua.find((p) => p.product_id === hoiBo)?.code}</b>? Lệnh mới
                    của mã này sẽ không qua {ten}; lệnh đang chạy giữ nguyên.
                  </span>
                  <button
                    type="button"
                    className="lnk"
                    disabled={busy}
                    onClick={() =>
                      dat(
                        hoiBo,
                        sp.di_qua.find((p) => p.product_id === hoiBo)?.code ?? '',
                        false,
                      )
                    }
                  >
                    Bỏ
                  </button>
                  <button
                    type="button"
                    className="lnk mut"
                    onClick={() => setHoiBo(null)}
                  >
                    Thôi
                  </button>
                </div>
              )}
              <div className="cd-add">
                <label htmlFor={O_THEM_SP} className="mut">
                  ＋ Thêm mã đi qua
                </label>
                <select
                  id={O_THEM_SP}
                  className="sx-sel"
                  style={{ width: 320 }}
                  value=""
                  disabled={busy || !stage.is_active || sp.ung_vien.length === 0}
                  onChange={(e) => {
                    const u = sp.ung_vien.find((x) => x.product_id === e.target.value)
                    if (u) void dat(u.product_id, u.code, true)
                  }}
                >
                  <option value="">
                    {!stage.is_active
                      ? 'Công đoạn ngừng dùng'
                      : sp.ung_vien.length
                        ? `Chọn mã… (${sp.ung_vien.length} mã đã chia cụm)`
                        : 'Mọi mã đã chia cụm đều qua'}
                  </option>
                  {sp.ung_vien.map((u) => (
                    <option key={u.product_id} value={u.product_id} disabled={u.khoa}>
                      {u.code} — {u.name}
                      {u.khoa ? ' (hồ sơ khoá)' : ''}
                    </option>
                  ))}
                </select>
                {busy && <span className="mut">Đang ghi…</span>}
              </div>
              {loi && (
                <p className="cd-p">
                  <span className="cd-hint stop">Chưa được: {loi}</span>
                </p>
              )}
              {!loi && xong && (
                <p className="cd-p" role="status">
                  {xong}
                </p>
              )}
              <p className="cd-p">
                Thêm / bỏ ở đây ghi vào <b>lộ trình cụm ở hồ sơ SP</b> — lệnh MỚI tự theo.
                Lệnh đang chạy giữ bản lộ trình riêng
                {thieu.length > 0 ? (
                  <>
                    :{' '}
                    <span className="warn">
                      {thieu.length} mã có lệnh chưa có {ten}
                    </span>{' '}
                    — bấm mã lệnh để áp ở Lộ trình.
                  </>
                ) : (
                  '.'
                )}{' '}
                Chỉ hiện mã có ít nhất một cụm; mã chưa chia cụm khai ở Bảng chi tiết
                trước.
              </p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
