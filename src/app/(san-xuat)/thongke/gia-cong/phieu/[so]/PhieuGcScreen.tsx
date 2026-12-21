'use client'

import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import Link from 'next/link'
import {
  ApNhomNhan,
  ApNut,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { PhieuChiTiet } from '@/modules/dept/production/gia-cong.service'
import {
  KIEU_CHUYEN,
  LOAI_PHIEU,
  cx,
  dmy,
  fmt,
  khoangChu,
  soNhap,
  type StageLite,
} from '../../gia-cong.shared'
import { usePhieuGc, type PhieuGcCtx } from './usePhieuGc'
import { LY_DO_TRA, nhanLyDoTra } from '@/lib/gia-cong-so'

/**
 * TRANG PHIẾU GIA CÔNG — B2 Màn 3 (khuôn D). Sửa tại chỗ (đầu phiếu + số từng dòng)
 * rồi MỘT lượt "Lưu thay đổi"; lý do không bắt buộc. Đạt của phiếu nhận cộng vào
 * mọi công đoạn trong khoảng của phương án — KHÔNG vào Năng suất tổ (Q7).
 */
export function PhieuGcScreen({ ct, stages }: { ct: PhieuChiTiet; stages: StageLite[] }) {
  const d = usePhieuGc(ct)
  const { dau } = d
  const dangSua = d.doi.length > 0

  return (
    <SxKhung bare label={`Phiếu ${dau.doc_no}`}>
      <div className="sx-body">
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">
              <Link href="/thongke/gia-cong?tab=phieu">Gia công ngoài</Link>
            </span>
            <h1>
              <span className="ma">{dau.doc_no}</span>{' '}
              <span className="mut" style={{ fontWeight: 400, fontSize: 12.5 }}>
                · {LOAI_PHIEU[dau.kind]}
                {dau.move_kind && <> · {KIEU_CHUYEN[dau.move_kind]}</>} ·{' '}
                {dau.supplier_name}
                {dau.to_supplier_name && <> → {dau.to_supplier_name}</>}
              </span>
            </h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            <ApNhomNhan lb="In">
              <ApNut onClick={() => window.print()}>In phiếu</ApNut>
            </ApNhomNhan>
            {ct.can_delete && (
              <ApNhomNhan lb="Khác">
                <button
                  type="button"
                  className={cx('sx-btn', d.xoaCho && 'hoi')}
                  onClick={() => void d.xoa()}
                  onBlur={d.boXoaCho}
                  disabled={d.busy}
                  title="Số của phiếu rút khỏi sổ gia công"
                >
                  {d.busy && d.xoaCho
                    ? 'Đang xoá…'
                    : d.xoaCho
                      ? `Bấm lần nữa để xoá ${dau.doc_no}`
                      : 'Xoá phiếu'}
                </button>
                <span className="sr-only" aria-live="polite">
                  {d.xoaCho
                    ? `Bấm lần nữa để xoá phiếu ${dau.doc_no} — số của phiếu rút khỏi sổ gia công`
                    : ''}
                </span>
              </ApNhomNhan>
            )}
          </div>
        </div>

        {ct.chi_xem && <div className="sx-note">{ct.chi_xem}</div>}

        <div className="sx-hc">
          <label className="c">
            Ngày
            <ONgay
              value={d.dauPhieu.ngay}
              disabled={!d.sua}
              onChange={(v) => d.goDau('ngay', v)}
              label="Ngày phiếu"
            />
          </label>
          <label className="c">
            Người của điểm
            <input
              value={d.dauPhieu.nguoi}
              disabled={!d.sua}
              maxLength={100}
              style={{ width: 140 }}
              onChange={(e) => d.goDau('nguoi', e.target.value)}
            />
          </label>
          <label className="c">
            Số giấy
            <input
              value={d.dauPhieu.soGiay}
              disabled={!d.sua}
              maxLength={40}
              style={{ width: 80 }}
              onChange={(e) => d.goDau('soGiay', e.target.value)}
            />
          </label>
          <label className="c">
            Ghi chú
            <input
              value={d.dauPhieu.ghiChu}
              disabled={!d.sua}
              maxLength={500}
              style={{ width: 220 }}
              onChange={(e) => d.goDau('ghiChu', e.target.value)}
            />
          </label>
          <span className="mut">
            Ghi bởi {dau.created_by_name ?? '—'} · {dmy(dau.created_at.slice(0, 10))}
          </span>
        </div>

        <TabNgang
          label="Phiếu gia công"
          tabs={[
            {
              key: 'dong',
              label: 'Dòng',
              n: ct.lines.length,
              on: d.tab === 'dong',
              onClick: () => d.setTab('dong'),
            },
            {
              key: 'lich_su',
              label: 'Lịch sử sửa',
              n: ct.lich_su?.length ?? undefined,
              on: d.tab === 'lich_su',
              onClick: () => d.setTab('lich_su'),
              off: ct.lich_su ? undefined : 'Không đọc được lịch sử sửa',
            },
          ]}
        />

        {d.tab === 'dong' ? <BangDong d={d} stages={stages} /> : <LichSu d={d} />}

        {dangSua ? (
          <div className="sx-cb">
            <span className="sum">Đã đổi: {d.doi.join(', ')}</span>
            {d.chan.length > 0 && <span className="blk">{d.chan[0]}</span>}
            {d.loi && <span className="stop">{d.loi}</span>}
            <input
              className="sx-in"
              value={d.lyDo}
              maxLength={300}
              onChange={(e) => d.setLyDo(e.target.value)}
              placeholder="lý do sửa (không bắt buộc)"
              aria-label="Lý do sửa"
              style={{ width: 220 }}
            />
            <span className="sp">
              <button type="button" className="sx-btn" onClick={d.boSua}>
                Bỏ thay đổi
              </button>
              <button
                type="button"
                className="sx-btn p"
                disabled={d.chan.length > 0 || d.busy}
                onClick={d.luu}
              >
                {d.busy ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </span>
          </div>
        ) : (
          <ThanhTT
            left={
              <>
                {ct.lines.length} dòng · {d.loi && <span className="stop">{d.loi}</span>}
              </>
            }
            right="Đạt cộng vào mọi công đoạn trong khoảng — không vào Năng suất tổ (Q7)"
          />
        )}
      </div>
    </SxKhung>
  )
}

function BangDong({ d, stages }: { d: PhieuGcCtx; stages: StageLite[] }) {
  const { dau, ct } = d
  const cot =
    dau.kind === 'nhan'
      ? [
          { f: 'qty' as const, t: 'Đạt' },
          { f: 'defect' as const, t: 'Lỗi về' },
          { f: 'tra' as const, t: 'Trả nguyên' },
        ]
      : dau.kind === 'giao'
        ? [{ f: 'qty' as const, t: 'Giao' }]
        : [
            { f: 'qty' as const, t: 'A báo giao' },
            { f: 'signed' as const, t: 'B ký nhận' },
          ]
  const nhan = dau.kind === 'nhan'
  const nCot = 5 + cot.length + (dau.kind === 'chuyen' || nhan ? 1 : 0)
  const tong = (f: 'qty' | 'defect' | 'tra' | 'signed') =>
    ct.lines
      .filter((l) => !d.dong[l.id].bo)
      .reduce((a, l) => a + (soNhap(d.dong[l.id][f]) || 0), 0)

  return (
    <div className="sx-grid">
      <table className="sx-tb" style={{ minWidth: 960 }}>
        <colgroup>
          <col style={{ width: 112 }} />
          <col style={{ width: 120 }} />
          <col />
          <col style={{ width: 170 }} />
          {dau.kind === 'chuyen' && <col style={{ width: 150 }} />}
          {cot.map((c) => (
            <col key={c.f} style={{ width: nhan ? 84 : 92 }} />
          ))}
          {nhan && <col style={{ width: 140 }} />}
          <col style={{ width: 190 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lệnh</th>
            <th>Mã SP</th>
            <th>Cụm / SP</th>
            <th>{dau.kind === 'nhan' ? 'Cộng sản lượng' : 'Khoảng'}</th>
            {dau.kind === 'chuyen' && <th>Sang điểm đến</th>}
            {cot.map((c) => (
              <th key={c.f} className="r">
                {c.t}
              </th>
            ))}
            {nhan && <th>Lý do trả</th>}
            <th>Ghi chú dòng</th>
          </tr>
        </thead>
        <tbody>
          {ct.lines.map((l) => {
            const v = d.dong[l.id]
            const sua = d.sua && !l.dong
            return (
              <tr key={l.id} className={cx('d', v.bo && 'gc-bo')}>
                <td>
                  {l.plan ? (
                    <Link
                      className="lnk ma"
                      href={`/thongke/lsx/${l.production_order_id}?tab=lam_ngoai`}
                    >
                      {l.plan.lsx_code}
                    </Link>
                  ) : (
                    '?'
                  )}
                </td>
                <td className="ma">{l.plan?.product_code}</td>
                <td>{l.plan?.cluster_name ?? 'Cả SP'}</td>
                <td>
                  {l.plan ? khoangChu(stages, l.plan.stage_from, l.plan.stage_to) : ''}
                </td>
                {dau.kind === 'chuyen' && (
                  <td>
                    {l.to_plan
                      ? khoangChu(stages, l.to_plan.stage_from, l.to_plan.stage_to)
                      : '—'}
                  </td>
                )}
                {cot.map((c) => (
                  <td key={c.f} className={cx('r', sua && !v.bo ? 'ed' : 'num')}>
                    {sua && !v.bo ? (
                      <input
                        className="sx-cell num"
                        inputMode="decimal"
                        value={v[c.f]}
                        aria-label={`${c.t} — ${l.plan?.product_code ?? ''}`}
                        aria-invalid={Number.isNaN(soNhap(v[c.f])) || undefined}
                        onChange={(e) => d.go(l.id, c.f, e.target.value)}
                      />
                    ) : v[c.f] ? (
                      fmt(soNhap(v[c.f]))
                    ) : (
                      <span className="empty">—</span>
                    )}
                  </td>
                ))}
                {nhan && (
                  <td className={cx(sua && !v.bo && 'ed')}>
                    {sua && !v.bo ? (
                      <select
                        className="sx-cell"
                        value={v.lyDo}
                        aria-label={`Lý do trả — ${l.plan?.product_code ?? ''}`}
                        aria-invalid={(soNhap(v.tra) > 0 && !v.lyDo) || undefined}
                        onChange={(e) => d.go(l.id, 'lyDo', e.target.value)}
                      >
                        <option value="">
                          {soNhap(v.tra) > 0 ? 'Chọn lý do…' : '—'}
                        </option>
                        {LY_DO_TRA.map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      nhanLyDoTra(v.lyDo) || <span className="empty">—</span>
                    )}
                  </td>
                )}
                <td className={cx(sua && !v.bo && 'ed')}>
                  {sua ? (
                    <span className="gc-note">
                      {!v.bo && (
                        <input
                          className="sx-cell"
                          value={v.note}
                          maxLength={300}
                          aria-label="Ghi chú dòng"
                          onChange={(e) => d.go(l.id, 'note', e.target.value)}
                        />
                      )}
                      <button
                        type="button"
                        className="lnk mut"
                        onClick={() => d.go(l.id, 'bo', !v.bo)}
                      >
                        {v.bo ? 'giữ lại' : 'bỏ dòng'}
                      </button>
                    </span>
                  ) : (
                    (l.note ?? '')
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={nCot - cot.length - 1 - (nhan ? 1 : 0)}>
              {ct.lines.length} dòng{' '}
              <span className="mut">· không cộng dọc khác đơn vị (cụm / bộ)</span>
            </td>
            {cot.map((c) => (
              <td key={c.f} className="r num">
                {fmt(tong(c.f))}
              </td>
            ))}
            {nhan && <td></td>}
            <td></td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function LichSu({ d }: { d: PhieuGcCtx }) {
  const ls = d.ct.lich_su ?? []
  return (
    <div className="sx-grid">
      <table className="sx-tb" style={{ minWidth: 760 }}>
        <colgroup>
          <col style={{ width: 140 }} />
          <col style={{ width: 160 }} />
          <col />
          <col style={{ width: 220 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Lúc</th>
            <th>Ai sửa</th>
            <th>Đã đổi gì</th>
            <th>Lý do</th>
          </tr>
        </thead>
        <tbody>
          {ls.length === 0 && (
            <tr>
              <td colSpan={4} className="mut o-rong">
                <b>Phiếu chưa sửa lần nào.</b> Sửa ngay trên tab Dòng rồi bấm &ldquo;Lưu
                thay đổi&rdquo; — mỗi lượt lưu thành một dòng ở đây.
              </td>
            </tr>
          )}
          {ls.map((x, i) => (
            <tr key={i} className="d">
              <td className="num">
                {dmy(x.at.slice(0, 10))} {x.at.slice(11, 16)}
              </td>
              <td>{x.who ?? '—'}</td>
              <td>{x.changes.join(' · ')}</td>
              <td>{x.reason ?? <span className="empty">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
