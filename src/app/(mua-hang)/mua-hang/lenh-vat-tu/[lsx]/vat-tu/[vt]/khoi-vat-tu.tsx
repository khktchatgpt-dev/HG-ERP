'use client'

import Link from 'next/link'
import { chuNguon, gioGonVn, laChuThem, type LichSuDong } from '@/lib/bang-ke-mua-sua'
import { tenNccGon } from '@/lib/che-do-vat-tu'
import { fmtMoney } from '@/lib/po-line'
import { poStatusLabel } from '@/lib/po-status'
import { chuaVeVtl, chuHenDon, donChoVe } from '@/lib/vat-tu-san-pham'
import { dmVtl, NGUON_HO_SO, soVtl, type VtlDong } from '@/lib/vat-tu-theo-lenh'
import { duongBangKe, duongHoSoSp, duongTo, dvtGon, lop } from '../../../vtl.shared'
import { DaiHenLai, NutHenLai, type HenLaiCtx } from '../hen-lai'
import { KhoiGhiLenh } from './ghi-lenh'
import type { MotVatTuProps } from './MotVatTuScreen'
import { OThongTin } from './o-thong-tin'
import type { GhiLenhCtx } from './useGhiLenh'

/**
 * Ba phần của trang MỘT VẬT TƯ (bản vẽ 7 màn ③): Tổng quan, Ghi chú, Lịch sử. Mỗi bảng dò
 * lại một con số của dải sáu số ở đầu trang — hàng "Cộng" lấy đúng số của dải, không tự
 * cộng lại.
 *
 * Tab Tổng quan HAI CỘT (bản rà 8 bước 7, duyệt 25/12/2026): cột trái Đơn mua (lên đầu —
 * việc đôn hàng làm ở đây, mỗi đơn đang chờ có nút "Ghi hẹn lại", bước 5) → Nhập kho →
 * Dùng ở; cột phải là ô thông tin (`o-thong-tin.tsx`). Khung hẹp (điện thoại, khổ 1280 có
 * menu mà cửa sổ nhỏ) thì hai cột xếp chồng. Cột Trạng thái của bảng Đơn mua bỏ: trạng
 * thái đơn ở title của mã đơn, đơn nháp / đã về đủ ghi ngay ở cột cuối.
 */

const ngayDu = (iso: string) =>
  iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso

// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const RONG_DON_MA = 'Lệnh này chưa có đơn nào đặt mã trên.'
const RONG_DON_CHUA_MA = 'Chưa gắn mã kho nên chưa dò được đơn mua.'
const RONG_PHIEU = 'Chưa có phiếu nhập nào theo các đơn trên.'
const RONG_PHIEU_KHONG_DON = 'Chưa có đơn mua nên chưa có phiếu nhập.'
const NHAP_GOI =
  'Đơn nháp — chưa tính vào Đã đặt; ngày giao sửa ngay trên đơn, chưa cần ghi hẹn lại'
const LS_HO_SO =
  'Số cần lấy từ định mức hồ sơ sản phẩm — lịch sử sửa nằm ở hồ sơ sản phẩm.'

export function KhoiTongQuan({
  p,
  h,
  g,
  moGhiChu,
}: {
  p: MotVatTuProps
  h: HenLaiCtx
  g: GhiLenhCtx
  moGhiChu: () => void
}) {
  const { v, lenh } = p
  const dv = dvtGon(v)
  const chuaVe = chuaVeVtl(v)
  const coNhap = v.don.some((d) => d.nhap)
  return (
    <div className="v-hai">
      <div className="trai">
        <section className="v-muc">
          <div className="cap">
            Đơn mua <span className="m">{v.don.length}</span>
          </div>
          {v.don.length === 0 ? (
            <div className="v-trong">
              {v.ma.length > 0 ? RONG_DON_MA : RONG_DON_CHUA_MA}
            </div>
          ) : (
            <div className="cuonx">
              <table className="v-g tinh" style={{ minWidth: 720 }}>
                <colgroup>
                  <col style={{ width: 108 }} />
                  <col />
                  <col style={{ width: 52 }} />
                  <col style={{ width: 76 }} />
                  <col style={{ width: 64 }} />
                  <col style={{ width: 64 }} />
                  <col style={{ width: 72 }} />
                  <col style={{ width: 124 }} />
                  <col style={{ width: 84 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Đơn</th>
                    <th>Nhà cung cấp</th>
                    <th title="Ngày đặt">Ngày</th>
                    <th>{`Đặt (${dv})`}</th>
                    <th>Đã về</th>
                    <th>Chưa về</th>
                    <th title="Đơn giá của vật tư trên đơn; để trống khi đơn ghi nhiều giá">
                      Đơn giá
                    </th>
                    <th>Hẹn về</th>
                    <th
                      className="hl"
                      title="Ghi ngày hẹn mới nhà cung cấp vừa báo, kèm lý do"
                    >
                      Hẹn lại
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {v.don.map((d) => {
                    const hen = chuHenDon(d, p.homNay)
                    const con = Math.max(d.qty - d.ve, 0)
                    return (
                      <tr
                        key={d.po_id}
                        className={lop(
                          d.nhap && 'nhapd',
                          h.laDangMo(v.key, d.po_id) && 'dc',
                        )}
                      >
                        <th title={d.nhap ? 'Đơn nháp' : poStatusLabel(d.status)}>
                          <Link href={`/mua-hang/don/${d.po_id}`}>{d.po_code}</Link>
                        </th>
                        <td title={d.ncc ?? undefined}>
                          {d.ncc ? tenNccGon(d.ncc) : ''}
                        </td>
                        <td className="c m" title={d.ngay ? ngayDu(d.ngay) : undefined}>
                          {d.ngay ? ngayDu(d.ngay).slice(0, 5) : ''}
                        </td>
                        <td className="n m">{soVtl(d.qty)}</td>
                        <td className={lop('n', 'm', (d.nhap || d.ve === 0) && 'z')}>
                          {d.nhap ? '' : d.ve > 0 ? soVtl(d.ve) : '—'}
                        </td>
                        <td className="n m k">{d.nhap || con === 0 ? '' : soVtl(con)}</td>
                        <td className={lop('n', 'm', d.gia == null && 'z')}>
                          {d.gia == null ? '—' : fmtMoney(d.gia)}
                        </td>
                        <td className={lop('hv', hen.loai)}>
                          {d.nhap ? (d.hen ? ngayDu(d.hen).slice(0, 5) : '') : hen.chu}
                        </td>
                        <td className="hl">
                          {d.nhap ? (
                            <span title={NHAP_GOI}>Nháp</span>
                          ) : donChoVe(d) ? (
                            <NutHenLai h={h} v={v} don={d} />
                          ) : (
                            <span className="l">Đã về đủ</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>
                      <b>Cộng</b>
                      {coNhap ? ' · đơn nháp không tính' : ''}
                    </td>
                    <td className="n m">
                      <b>{soVtl(v.dat)}</b>
                    </td>
                    <td className="n m">
                      <b>{soVtl(v.ve)}</b>
                    </td>
                    <td className="n m">
                      <b>{soVtl(chuaVe)}</b>
                    </td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <DaiHenLai h={h} />
          {v.tenDon.length > 0 && (
            <div className="ghi2 l">{`Tên trên đơn: ${v.tenDon.join(' · ')}`}</div>
          )}
        </section>

        <section className="v-muc">
          <div className="cap">
            Nhập kho <span className="m">{v.phieu.length}</span> phiếu
          </div>
          {v.phieu.length === 0 ? (
            <div className="v-trong">
              {v.don.some((d) => !d.nhap) ? RONG_PHIEU : RONG_PHIEU_KHONG_DON}
            </div>
          ) : (
            <div className="cuonx">
              <table className="v-g tinh" style={{ width: 520 }}>
                <colgroup>
                  <col style={{ width: 140 }} />
                  <col style={{ width: 140 }} />
                  <col style={{ width: 110 }} />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th>Phiếu nhập</th>
                    <th>Theo đơn</th>
                    <th>Ngày nhập</th>
                    <th>{`Số lượng (${dv})`}</th>
                  </tr>
                </thead>
                <tbody>
                  {v.phieu.map((x) => (
                    <tr key={`${x.code ?? x.ngay}|${x.po_id}`}>
                      <th className={lop(!x.code && 'z')}>{x.code ?? '—'}</th>
                      <td className="m">
                        <Link href={`/mua-hang/don/${x.po_id}`}>{x.po_code}</Link>
                      </td>
                      <td className="c m">{ngayDu(x.ngay)}</td>
                      <td className="n m">{soVtl(x.qty)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>
                      <b>Cộng</b>
                    </td>
                    <td className="n m">
                      <b>{soVtl(v.ve)}</b>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="v-muc">
          <div className="cap">
            Dùng ở <span className="m">{v.soSp}</span> sản phẩm
          </div>
          <div className="cuonx">
            <table className="v-g tinh" style={{ minWidth: 600, maxWidth: 760 }}>
              <colgroup>
                <col />
                <col style={{ width: 100 }} />
                <col style={{ width: 80 }} />
                <col style={{ width: 100 }} />
                <col style={{ width: 150 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Sản phẩm</th>
                  <th>Phải làm</th>
                  <th>ĐM/SP</th>
                  <th>{`Cần (${v.dvt})`}</th>
                  <th>Phép tính</th>
                </tr>
              </thead>
              <tbody>
                {v.phepTinh.map((x) => {
                  const sp = p.spTheoId[x.sp_id]
                  return (
                    <tr key={x.need_id} className={lop(x.sp_id === p.spDang && 'dc')}>
                      <td title={x.sp_ten}>
                        <Link href={duongTo(lenh.id, { sp: x.sp_id })}>
                          {sp?.gon ?? x.sp_ten}
                        </Link>
                      </td>
                      <td className="n m">
                        {soVtl(x.sl)}
                        {sp?.dvt && <span className="dv">{sp.dvt.toLowerCase()}</span>}
                      </td>
                      <td className={lop('n', 'm', x.dm == null && 'z')}>
                        {dmVtl(x.dm)}
                      </td>
                      <td className={lop('n', 'm', 'k', x.can == null && 'z')}>
                        {soVtl(x.can)}
                      </td>
                      <td className="pt m">
                        {`${soVtl(x.sl)} × ${x.dm == null ? '?' : dmVtl(x.dm)}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                {v.quyDoi != null && v.can != null && (
                  <tr>
                    <td colSpan={3}>{`Cộng ${v.soSp} sản phẩm`}</td>
                    <td className="n m">{soVtl(v.tongGoc)}</td>
                    <td className="pt">{v.dvt}</td>
                  </tr>
                )}
                <tr>
                  <td colSpan={3}>
                    <b>Cần cả lệnh</b>
                    {v.quyDoi != null && v.can != null && ` · đổi ra ${dv}`}
                  </td>
                  <td className="n m">
                    <b>{v.can == null ? 'không so' : soVtl(v.can)}</b>
                  </td>
                  <td className="pt">
                    {v.can == null
                      ? (v.khongSo ?? '')
                      : v.quyDoi != null
                        ? `÷ ${soVtl(v.quyDoi)}, tròn lên · ${dv}`
                        : v.dvt}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>
      <OThongTin p={p} g={g} moGhiChu={moGhiChu} />
    </div>
  )
}

export function KhoiGhiChu({ p, g }: { p: MotVatTuProps; g: GhiLenhCtx }) {
  const { v, lenh } = p
  const bk = p.dong.filter((d) => d.nguonLoai !== NGUON_HO_SO)
  return (
    <>
      <KhoiGhiLenh v={v} maLenh={lenh.code} g={g} duocSua={p.duocSua} toi={p.toi} />
      {v.hoi.length > 0 && (
        <section className="v-muc">
          <div className="cap">
            Cần hỏi <span className="m">{v.hoi.length}</span>
          </div>
          <ul className="v-ds">
            {v.hoi.map((h) => (
              <li key={h.cau}>
                {h.cau}
                {h.ai && <span className="l">{` — hỏi ${h.ai}`}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {v.ghiChu.length > 0 && (
        <section className="v-muc">
          <div className="cap">
            Ghi chú trên bảng kê <span className="m">{v.ghiChu.length}</span>
          </div>
          <ul className="v-ds">
            {v.ghiChu.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </section>
      )}
      {v.khongSo && (
        <section className="v-muc">
          <div className="cap">Không so cần – đặt</div>
          <ul className="v-ds">
            <li>{v.khongSo}</li>
          </ul>
        </section>
      )}
      <section className="v-muc">
        <div className="cap">
          Dòng đứng sau số cần <span className="m">{p.dong.length}</span>
        </div>
        <div className="cuonx">
          <table className="v-g tinh" style={{ width: 900 }}>
            <colgroup>
              <col style={{ width: 170 }} />
              <col />
              <col style={{ width: 190 }} />
              <col style={{ width: 190 }} />
              <col style={{ width: 96 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Sản phẩm</th>
                <th>Tên trên bảng kê</th>
                <th>Nguồn</th>
                <th>Rà</th>
                <th>Sửa</th>
              </tr>
            </thead>
            <tbody>
              {p.dong.map((d) => {
                const hs = d.nguonLoai === NGUON_HO_SO
                const ten = [d.ten, d.quyCach].filter(Boolean).join(' · ')
                return (
                  <tr key={d.id}>
                    <td title={p.spTheoId[d.sp_id]?.ten}>
                      {p.spTheoId[d.sp_id]?.gon ?? ''}
                    </td>
                    <td title={ten}>{ten}</td>
                    <td title={d.nguon ?? undefined}>
                      {hs ? 'Định mức hồ sơ' : (d.nguon ?? chuNguon(d.nguonLoai))}
                    </td>
                    <td className={lop(!hs && !d.daRa && 'z')}>
                      {hs
                        ? '—'
                        : d.daRa
                          ? ['✓', d.raBoi, d.raLuc ? gioGonVn(d.raLuc) : null]
                              .filter(Boolean)
                              .join(' · ')
                          : 'chưa rà'}
                    </td>
                    <td>
                      {hs ? (
                        <Link href={duongHoSoSp(d.sp_id)}>Hồ sơ ›</Link>
                      ) : (
                        <Link href={duongBangKe(lenh.id, { sp: d.sp_id, dong: d.id })}>
                          Bảng kê ›
                        </Link>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {bk.length > 0 && (
          <div className="ghi2 l">
            Bảng kê mua là của sản phẩm, dùng chung cho mọi lệnh có sản phẩm đó.
          </div>
        )}
      </section>
    </>
  )
}

type DongLs = { luc: string; ai: string; sp: string; doi: string }

/** Mọi lượt sửa của các dòng bảng kê làm nên vật tư, mới trước — kèm dòng "tạo ra thế nào". */
function dongLichSu(p: Pick<MotVatTuProps, 'dong' | 'lichSu' | 'spTheoId'>): DongLs[] {
  const out: DongLs[] = []
  for (const d of p.dong) {
    if (d.nguonLoai === NGUON_HO_SO) continue
    const ls: LichSuDong[] = p.lichSu?.[d.id] ?? []
    const sp = p.spTheoId[d.sp_id]?.gon ?? ''
    for (const x of ls)
      out.push({ luc: x.luc, ai: x.ai ?? '—', sp, doi: x.doi.join(' · ') })
    if (!ls.some((x) => laChuThem(x.doi)))
      out.push({
        luc: d.taoLuc,
        ai: d.nguonLoai === 'manual' ? '—' : 'Máy',
        sp,
        doi: chuNguon(d.nguonLoai),
      })
  }
  return out.sort((a, b) => b.luc.localeCompare(a.luc))
}

export const soDongLichSu = (dong: VtlDong[], lichSu: MotVatTuProps['lichSu']): number =>
  dongLichSu({ dong, lichSu, spTheoId: {} }).length

export function KhoiLichSu({ p }: { p: MotVatTuProps }) {
  const ds = dongLichSu(p)
  const coHs = p.dong.some((d) => d.nguonLoai === NGUON_HO_SO)
  return (
    <section className="v-muc">
      <div className="cap">
        Lịch sử sửa định mức, mã kho <span className="m">{ds.length}</span>
      </div>
      {p.lichSu == null && (
        <div className="v-trong">Không đọc được nhật ký sửa của bảng kê mua.</div>
      )}
      {ds.length > 0 && (
        <div className="cuonx">
          <table className="v-g tinh ls" style={{ width: 900 }}>
            <colgroup>
              <col style={{ width: 104 }} />
              <col style={{ width: 150 }} />
              <col style={{ width: 170 }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>Lúc</th>
                <th>Ai</th>
                <th>Sản phẩm</th>
                <th>Đổi gì</th>
              </tr>
            </thead>
            <tbody>
              {ds.map((x, i) => (
                <tr key={`${x.luc}-${i}`}>
                  <td className="m">{gioGonVn(x.luc)}</td>
                  <td>{x.ai}</td>
                  <td>{x.sp}</td>
                  <td className="wrapc" title={x.doi}>
                    {x.doi}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {coHs && <div className="ghi2 l">{LS_HO_SO}</div>}
    </section>
  )
}
