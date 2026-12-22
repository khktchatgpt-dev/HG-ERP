'use client'

import Link from 'next/link'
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
 * Vòng 2 (D4/Q2 22/12): thêm / bỏ vào BẢN NHÁP của trang (`d.datSp`), ghi cùng nút
 * Lưu — trước đó mục này ghi ngay trong khi mọi mục khác chờ Lưu. Dòng thêm mới viền
 * xanh, dòng sắp bỏ gạch ngang, cả hai có "Hoàn tác". Ghi vào lộ trình cụm ở hồ sơ SP;
 * lệnh MỚI theo, lệnh đang chạy giữ bản riêng (cột "Lệnh đang chạy").
 */
export function SanPhamQua({ d }: { d: CtCtx }) {
  const { stage, sp, spDoi } = d
  const ten = d.nhap.label.trim() || stage.label
  const tinh = sp.cap === 'unit'
  const thieu = sp.di_qua.filter((p) => p.lenh.some((l) => l.co === false))
  const moi = sp.ung_vien.filter((u) => spDoi.get(u.product_id) === true)
  const nBo = sp.di_qua.filter((p) => spDoi.get(p.product_id) === false).length
  const conLai = sp.ung_vien.filter((u) => !spDoi.has(u.product_id))
  const tong = sp.di_qua.length - nBo + moi.length

  const tom = tinh ? (
    'mọi SP'
  ) : (
    <>
      {tong} mã
      {spDoi.size > 0 && <span className="warn"> · {spDoi.size} chưa lưu</span>}
      {thieu.length > 0 && (
        <span className="warn"> · {thieu.length} mã lệnh chưa theo</span>
      )}
    </>
  )

  const nutBo = (id: string, ma: string, hoanTac: boolean) => (
    <button
      type="button"
      className="lnk cd-bo"
      aria-label={hoanTac ? `Hoàn tác ${ma}` : `Bỏ ${ma} khỏi ${ten}`}
      disabled={d.busy}
      onClick={() => d.datSp(id, hoanTac ? !spDoi.get(id) : false)}
    >
      {hoanTac ? 'Hoàn tác' : 'Bỏ'}
    </button>
  )

  return (
    <section aria-label="Sản phẩm đi qua">
      <FtDau d={d} p="sp" ten="Sản phẩm đi qua" tom={tom} />
      {d.mo.sp && (
        <div id="cd-phan-sp">
          {tinh ? (
            <p className="cd-p" style={{ paddingTop: 9 }}>
              Đếm theo <b>bộ</b> — mọi sản phẩm của lệnh đều qua.
            </p>
          ) : (
            <>
              <table className="sx-tb cd-op" aria-label={`Sản phẩm đi qua ${ten}`}>
                <colgroup>
                  <col style={{ width: '17%' }} />
                  <col style={{ width: 'auto' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '22%' }} />
                  <col style={{ width: 76 }} />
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
                  {tong === 0 && nBo === 0 && (
                    <tr>
                      <td colSpan={6} className="cd-rong">
                        Chưa mã nào khai {ten} — chọn mã ở ô dưới.
                      </td>
                    </tr>
                  )}
                  {sp.di_qua.map((p) => {
                    const bo = spDoi.get(p.product_id) === false
                    return (
                      <tr key={p.product_id} className={cx(bo && 'cd-bo-hang')}>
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
                          {bo ? (
                            <span className="warn">sẽ bỏ khi Lưu</span>
                          ) : (
                            <>
                              {p.lenh.length === 0 && <span className="mut">—</span>}
                              {p.lenh.map((l, i) => (
                                <span key={l.lsx_id}>
                                  {i > 0 && ', '}
                                  <Link
                                    href={`/thiet-lap/lo-trinh?lsx=${l.lsx_id}`}
                                    className={cx('lnk', l.co === false && 'warn')}
                                    title={
                                      l.co === false
                                        ? `Lệnh ${l.lsx_code} chưa có ${ten} cho mã này — mở để áp`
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
                            </>
                          )}
                        </td>
                        <td className="c">{nutBo(p.product_id, p.code, bo)}</td>
                      </tr>
                    )
                  })}
                  {moi.map((u) => (
                    <tr key={u.product_id} className="cd-moi-hang">
                      <th scope="row" className="num">
                        {u.code}
                      </th>
                      <td title={u.name}>{u.name}</td>
                      <td className="mut">—</td>
                      <td className="r mut">—</td>
                      <td className="mut">thêm khi Lưu</td>
                      <td className="c">{nutBo(u.product_id, u.code, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="cd-add">
                <label htmlFor={O_THEM_SP} className="mut">
                  ＋ Thêm mã
                </label>
                <select
                  id={O_THEM_SP}
                  className="sx-sel"
                  style={{ width: 320 }}
                  value=""
                  disabled={d.busy || !stage.is_active || conLai.length === 0}
                  onChange={(e) => e.target.value && d.datSp(e.target.value, true)}
                >
                  <option value="">
                    {!stage.is_active
                      ? 'Công đoạn ngừng dùng'
                      : conLai.length
                        ? `Chọn mã… (${conLai.length} mã đã chia cụm)`
                        : 'Mọi mã đã chia cụm đều qua'}
                  </option>
                  {conLai.map((u) => (
                    <option key={u.product_id} value={u.product_id} disabled={u.khoa}>
                      {u.code} — {u.name}
                      {u.khoa ? ' (hồ sơ khoá)' : ''}
                    </option>
                  ))}
                </select>
                <span
                  className="mut"
                  title="Ghi vào lộ trình cụm ở hồ sơ SP: lệnh MỚI tự theo, lệnh đang chạy giữ bản riêng (áp ở Lộ trình). Chỉ hiện mã đã chia cụm — mã chưa chia cụm khai ở Bảng chi tiết trước."
                >
                  ⓘ lệnh mới tự theo
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
