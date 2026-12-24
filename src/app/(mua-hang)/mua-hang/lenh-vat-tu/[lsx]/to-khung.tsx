'use client'

import { Fragment } from 'react'
import { LY_DO_THIEU } from '@/lib/khung-quy-cach'
import { soVtl } from '@/lib/vat-tu-theo-lenh'
import { HangRong, OSo, OTim } from '../o-luoi'
import { lop } from '../vtl.shared'
import type { LenhCtx } from './useLenh'

// Chuỗi, không phải chữ JSX: bản dựng của Next làm rơi dấu cách đầu của khối chữ JSX
// nhiều dòng đứng sau một thẻ.
const BAO =
  'Lấy từ bảng chi tiết của Thống kê, để tham khảo khi đặt sắt, nhôm. Không so với đơn.'
const CHAN_QUY_CACH = ' · mét chưa gồm hao hụt, đầu thừa · không cộng dọc vì khác quy cách'
const CHAN_DON =
  ' mã thuộc nhóm Sắt thép, Nhôm, Inox của danh mục · đơn nháp không tính vào Đã đặt'
const MUC_DON = 'Đơn sắt, nhôm, inox của lệnh'
const LOI_XUONG_DON = 'Đơn sắt, nhôm'
const TIM = 'Tìm quy cách, sản phẩm, mã'
const NHAC_DAI = 'Dòng quy cách: chi tiết dài nhất. Dòng chi tiết: dài cắt.'

/**
 * TỜ KHUNG (24/12/2026) — hai lưới trong MỘT khung cuộn: trên là tổng khung theo quy
 * cách (số từ bảng chi tiết của lệnh, `lib/khung-quy-cach`), dưới là sắt, nhôm, inox đã
 * đặt cho lệnh (cùng hàm gom đơn với tờ "Đơn ngoài bảng kê").
 *
 * CHỈ ĐỂ NHÌN: không ghép quy cách với dòng đơn, không báo thiếu / đủ (chủ dự án
 * 21/11/2026: khung không đặt theo BOM). Bấm một quy cách thì bung các chi tiết làm nên
 * số mét đó. Dòng chưa ghi tiết diện / chiều dài nằm ở nhóm cuối, không cộng vào mét.
 */
export function ToKhung({ d }: { d: LenhCtx }) {
  const tong = d.khung.tong
  const coKhung = tong.dong > 0
  const chuaCo = d.khung.sps.filter((s) => !s.coKhung)
  const maSp = (k: string) => d.spKhung.get(k)?.code ?? '—'
  const tenSp = (k: string) => d.spKhung.get(k)?.ten ?? ''
  const dangTim = d.qKhung.trim() !== ''
  const soLoc = d.locKhung.reduce((s, n) => s + n.quyCach.length, 0)
  const rongQuyCach = soLoc === 0 && d.locThieu.length === 0
  const nhomDon = [...new Set(d.locDonKhung.map((n) => n.nhom))]

  return (
    <>
      <div className="v-bao">
        {BAO}
        {coKhung && chuaCo.length > 0 && (
          <span title={chuaCo.map((s) => `${s.code} · ${s.ten}`).join('\n')}>
            {` Chưa gồm ${chuaCo.length}/${d.khung.sps.length} sản phẩm chưa có khung trong bảng chi tiết: ${chuaCo
              .slice(0, 4)
              .map((s) => s.code)
              .join(', ')}${chuaCo.length > 4 ? '…' : ''}.`}
          </span>
        )}
      </div>
      <div className="v-fb">
        <OTim q={d.qKhung} setQ={d.setQKhung} nhan={TIM} />
        <span className="day" />
        <button
          type="button"
          className="lk xuong"
          title={MUC_DON}
          onClick={() =>
            document.getElementById('vtl-khung-don')?.scrollIntoView({ block: 'start' })
          }
        >
          {`${LOI_XUONG_DON} · ${d.donKhung.length} mã ↓`}
        </button>
      </div>
      <div className="v-luoi">
        <table className="v-g kh">
          <colgroup>
            <col style={{ width: 250 }} />
            <col />
            <col style={{ width: 84 }} />
            <col style={{ width: 96 }} />
            <col style={{ width: 104 }} />
            <col style={{ width: 84 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Quy cách</th>
              <th>Sản phẩm</th>
              <th title={NHAC_DAI}>Dài (mm)</th>
              <th>Số chi tiết</th>
              <th title="Số chi tiết × dài cắt">Tổng mét</th>
              <th title="Chỉ có ở la, tấm: mét × bề rộng">m²</th>
            </tr>
          </thead>
          <tbody>
            {rongQuyCach &&
              (!coKhung ? (
                <HangRong
                  cot={6}
                  lyDo="Bảng chi tiết của lệnh này chưa có chi tiết khung."
                >
                  Thống kê lập bảng chi tiết của lệnh xong thì tổng khung hiện ở đây.
                </HangRong>
              ) : (
                <HangRong cot={6} lyDo="Không có quy cách nào khớp ô tìm.">
                  <button type="button" className="lk" onClick={() => d.setQKhung('')}>
                    Bỏ ô tìm
                  </button>
                </HangRong>
              ))}
            {d.locKhung.map((n) => (
              <Fragment key={n.vatLieu ?? ''}>
                <tr className="nh">
                  <td colSpan={6}>
                    <span className="dinh">
                      {n.nhan}
                      <span className="sl">{`${n.quyCach.length} quy cách`}</span>
                    </span>
                  </td>
                </tr>
                {n.quyCach.map((q) => {
                  const mo = d.moKhung.has(q.key)
                  return (
                    <Fragment key={q.key}>
                      <tr className="bam" onClick={() => d.batMoKhung(q.key)}>
                        <th>
                          <button type="button" className="mo" aria-expanded={mo}>
                            <span className="mui" aria-hidden>
                              {mo ? '▾' : '▸'}
                            </span>
                            {q.quyCach}
                          </button>
                        </th>
                        <td
                          className="m"
                          title={q.sp.map((k) => `${maSp(k)} · ${tenSp(k)}`).join('\n')}
                        >
                          {q.sp.map(maSp).join(', ')}
                        </td>
                        <OSo x={q.daiMax} />
                        <OSo x={q.soLuong} />
                        <OSo x={q.met} dam />
                        {q.m2 == null ? <td className="n" /> : <OSo x={q.m2} />}
                      </tr>
                      {mo &&
                        q.chiTiet.map((c, i) => (
                          <tr key={i} className="ct">
                            <td title={c.cum ? `${c.ten} · ${c.cum}` : c.ten}>
                              {c.ten}
                              {c.cum && <span className="l">{` · ${c.cum}`}</span>}
                            </td>
                            <td className="m" title={tenSp(c.sp)}>
                              {maSp(c.sp)}
                            </td>
                            <OSo x={c.dai} />
                            <OSo x={c.soLuong} />
                            <OSo x={Math.round((c.soLuong * c.dai) / 100) / 10} />
                            <td className="n" />
                          </tr>
                        ))}
                    </Fragment>
                  )
                })}
              </Fragment>
            ))}
            {d.locThieu.length > 0 && (
              <>
                <tr className="nh">
                  <td colSpan={6}>
                    <span className="dinh">
                      Chưa cộng được vào mét
                      <span className="sl">
                        {dangTim
                          ? `${d.locThieu.length} chi tiết khớp ô tìm`
                          : `${tong.thieu.length} chi tiết · ${tong.dongThieu} dòng bảng chi tiết`}
                      </span>
                    </span>
                  </td>
                </tr>
                {d.locThieu.map((t, i) => (
                  <tr key={i} className="ct">
                    <td title={t.cum ? `${t.ten} · ${t.cum}` : t.ten}>
                      {t.ten}
                      {t.cum && <span className="l">{` · ${t.cum}`}</span>}
                    </td>
                    <td className="m" title={tenSp(t.sp)}>
                      {maSp(t.sp)}
                    </td>
                    <td className="n" />
                    <OSo x={t.soLuong} />
                    <td colSpan={2} className="l">
                      {LY_DO_THIEU[t.lyDo]}
                    </td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
          {coKhung && (
            <tfoot>
              <tr>
                <td colSpan={6}>
                  <span className="dinh">
                    <b>{soLoc}</b>
                    {soLoc !== d.soQuyCach && ` / ${d.soQuyCach}`}
                    {` quy cách từ ${tong.dong - tong.dongThieu} dòng chi tiết${CHAN_QUY_CACH}`}
                  </span>
                </td>
              </tr>
            </tfoot>
          )}
        </table>

        <div className="v-muc" id="vtl-khung-don">
          <span className="dinh">{MUC_DON}</span>
        </div>
        <table className="v-g kh-don">
          <colgroup>
            <col style={{ width: 128 }} />
            <col />
            <col style={{ width: 60 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 200 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Vật tư</th>
              <th>ĐVT</th>
              <th>Đã đặt</th>
              <th>Đơn nháp</th>
              <th>Đã về</th>
              <th>Tồn kho</th>
              <th>Đơn</th>
            </tr>
          </thead>
          <tbody>
            {d.locDonKhung.length === 0 &&
              (d.donKhung.length === 0 ? (
                <HangRong cot={8} lyDo="Lệnh này chưa có đơn sắt, nhôm, inox nào.">
                  Đơn gắn lệnh có mã thuộc nhóm Sắt thép, Nhôm, Inox sẽ hiện ở đây.
                </HangRong>
              ) : (
                <HangRong cot={8} lyDo="Không có mã nào khớp ô tìm.">
                  <button type="button" className="lk" onClick={() => d.setQKhung('')}>
                    Bỏ ô tìm
                  </button>
                </HangRong>
              ))}
            {nhomDon.map((nhom) => {
              const ds = d.locDonKhung.filter((n) => n.nhom === nhom)
              return (
                <Fragment key={nhom}>
                  <tr className="nh">
                    <td colSpan={8}>
                      <span className="dinh">
                        {nhom}
                        <span className="sl">{`${ds.length} mã`}</span>
                      </span>
                    </td>
                  </tr>
                  {ds.map((n) => (
                    <tr key={n.key}>
                      <th title={n.ma ?? undefined}>
                        {n.ma ?? <span className="z">—</span>}
                      </th>
                      <td title={n.ten}>{n.ten}</td>
                      <td className="c">{n.dvt}</td>
                      <OSo x={n.dat} />
                      <OSo x={n.nhap} />
                      <OSo x={n.ve} />
                      <OSo x={n.ton} />
                      <td className={lop('m', 'don')} title={n.don.join(' · ')}>
                        {n.don.join(' · ')}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
          {d.donKhung.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={8}>
                  <span className="dinh">
                    <b>{d.locDonKhung.length}</b>
                    {d.locDonKhung.length !== d.donKhung.length &&
                      ` / ${d.donKhung.length}`}
                    {CHAN_DON}
                  </span>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  )
}
