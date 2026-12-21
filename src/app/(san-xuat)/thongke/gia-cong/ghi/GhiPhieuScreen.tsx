'use client'

import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import { SxKhung, ApNhomNhan, ApNut } from '@/app/(workspace)/production/_erp/khung'
import type { LoaiPhieu } from '@/lib/gia-cong-so'
import { cx } from '../gia-cong.shared'
import { LuoiGhi } from './luoi-ghi'
import { useGhiPhieu, type GhiPhieuProps } from './useGhiPhieu'

const LOAI: { k: LoaiPhieu; t: string }[] = [
  { k: 'nhan', t: 'Nhận về' },
  { k: 'giao', t: 'Giao đi' },
  { k: 'chuyen', t: 'Chuyển điểm' },
]

/** Nhảy tới ô bị chặn: câu chặn ở thanh chốt bấm được (khuôn F). */
function toi(o: string, key?: string) {
  const id = key ? `gc-q-${key}` : `gc-${o}`
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'center' })
  el?.focus()
}

/**
 * GHI PHIẾU GIA CÔNG — B2 Màn 2 (bản vẽ CqEaovg9cit5uZL1ZyqpsR). Khuôn F, MỘT nhịp:
 * lưu là vào sổ, sai thì sửa ở trang phiếu. Đầu phiếu co thành dải chip; lưới là
 * nhân vật chính; thanh chốt đáy nói vì sao chưa lưu được bằng câu bấm được.
 */
export function GhiPhieuScreen(props: GhiPhieuProps) {
  const d = useGhiPhieu(props)
  const { p } = d
  const chuyen = d.loai === 'chuyen'
  const tenA = d.tenGon(d.diem) ?? 'điểm đi'
  const tenB = d.tenGon(d.diemDen) ?? 'điểm đến'

  return (
    <SxKhung bare label="Ghi phiếu gia công">
      <div className="sx-body">
        <div className="tb3-ph">
          <div className="t">
            <span className="crumb">Gia công ngoài</span>
            <h1>Ghi phiếu gia công</h1>
          </div>
          <div className="tb3-ap" role="toolbar" aria-label="Thao tác">
            <ApNhomNhan lb="Liên quan">
              <ApNut href="/thongke/gia-cong">Sổ gia công</ApNut>
            </ApNhomNhan>
          </div>
        </div>

        <div className="sx-hc gc-chip">
          <div className="tb3-seg" role="group" aria-label="Loại phiếu">
            {LOAI.map((l) => (
              <button
                key={l.k}
                type="button"
                className={cx(d.loai === l.k && 'on')}
                onClick={() => d.setLoai(l.k)}
              >
                {l.t}
              </button>
            ))}
          </div>
          <label className="c">
            {chuyen ? 'Điểm đi' : 'Điểm'}
            <select
              id="gc-diem"
              value={d.diem}
              onChange={(e) => d.setDiem(e.target.value)}
              className={cx(!d.diem && 'warn')}
              style={{ maxWidth: 260 }}
              title={p.diem.find((x) => x.id === d.diem)?.label}
            >
              <option value="">— chọn —</option>
              {p.diem.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          {d.diem && (
            <span className="c gc-dang">
              Đang ở {tenA}
              <b className="num">{d.fmt(d.dangODiem)}</b>
              <span className="mut">· {d.khoanCon} khoản</span>
            </span>
          )}
          {chuyen && (
            <>
              <label className="c">
                Điểm đến
                <select
                  id="gc-diem_den"
                  value={d.diemDen}
                  onChange={(e) => d.setDiemDen(e.target.value)}
                  className={cx(!d.diemDen && 'warn')}
                >
                  <option value="">— chọn —</option>
                  {p.diem
                    .filter((x) => x.id !== d.diem)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                </select>
              </label>
              <div className="tb3-seg" role="group" aria-label="Kiểu chuyển">
                <button
                  type="button"
                  className={cx(d.kieu === 'lam_xong' && 'on')}
                  onClick={() => d.setKieu('lam_xong')}
                  title="A làm xong khoảng của mình, B làm công đoạn sau"
                >
                  Làm xong
                </button>
                <button
                  type="button"
                  className={cx(d.kieu === 'nguyen_trang' && 'on')}
                  onClick={() => d.setKieu('nguyen_trang')}
                  title="A chưa làm, chuyển nguyên cho B làm cùng khoảng"
                >
                  Nguyên trạng
                </button>
              </div>
            </>
          )}
          <label className="c">
            Ngày
            <ONgay
              id="gc-ngay"
              value={d.ngay}
              max={p.today}
              onChange={d.setNgay}
              label="Ngày phiếu"
            />
          </label>
          <label className="c">
            Người của điểm
            <input
              value={d.nguoi}
              onChange={(e) => d.setNguoi(e.target.value)}
              maxLength={100}
              placeholder="người mang / ký giấy"
              style={{ width: 140 }}
            />
          </label>
          <label className="c">
            Số giấy
            <input
              value={d.soGiay}
              onChange={(e) => d.setSoGiay(e.target.value)}
              maxLength={40}
              style={{ width: 80 }}
            />
          </label>
          <label className="c">
            Ghi chú
            <input
              value={d.ghiChu}
              onChange={(e) => d.setGhiChu(e.target.value)}
              maxLength={500}
              style={{ width: 180 }}
            />
          </label>
        </div>
        {chuyen && (
          <p className="gc-giai">
            <b>Làm xong</b> = {tenA} đã làm xong khoảng của mình: cộng sản lượng khoảng
            đó, {tenB} làm công đoạn sau. <b>Nguyên trạng</b> = chỉ dời hàng, {tenA} chưa
            làm, {tenB} làm cùng khoảng. Số nhận nhỏ hơn số giao thì phần chênh ghi là
            thiếu khi chuyển.
          </p>
        )}

        <LuoiGhi d={d} />

        <div className="sx-cb">
          <span className="sum">
            {d.daGo.length} dòng có số
            {d.daGo.length > 0 && (
              <>
                {' '}
                ·{' '}
                {d.loai === 'giao'
                  ? 'giao'
                  : d.loai === 'nhan'
                    ? 'đạt'
                    : `${tenA} giao`}{' '}
                <b>{d.fmt(d.tong.qty)}</b>
                {d.loai === 'nhan' && d.tong.defect > 0 && (
                  <>
                    {' '}
                    · lỗi về <b>{d.fmt(d.tong.defect)}</b>
                  </>
                )}
                {chuyen && d.tong.signed > 0 && (
                  <>
                    {' '}
                    · {tenB} nhận <b>{d.fmt(d.tong.signed)}</b>
                  </>
                )}{' '}
                · còn ở {d.loai === 'giao' ? 'điểm' : tenA} sau phiếu{' '}
                <b className={cx(d.tong.conSau < 0 && 'stop')}>{d.fmt(d.tong.conSau)}</b>
              </>
            )}
          </span>
          {d.chan.length > 0 ? (
            <span className="blk">
              Chưa lưu được:
              {d.chan.slice(0, 3).map((c, i) => (
                <button
                  key={i}
                  type="button"
                  className="lnk"
                  onClick={() => toi(c.o, 'key' in c ? c.key : undefined)}
                >
                  {c.cau}
                </button>
              ))}
              {d.chan.length > 3 && <span className="mut"> +{d.chan.length - 3}</span>}
            </span>
          ) : d.canhBao.length > 0 ? (
            <span className="warn">
              {d.canhBao.length} dòng vượt số đang ở điểm — vẫn lưu được (giấy của điểm có
              thể đi trước sổ), sổ sẽ hiện Lệch
            </span>
          ) : null}
          {d.loi && <span className="stop">{d.loi}</span>}
          <span className="sp">
            <button
              type="button"
              className="sx-btn p"
              disabled={d.chan.length > 0 || d.busy}
              onClick={d.luu}
            >
              {d.busy ? 'Đang lưu…' : 'Lưu phiếu'}
            </button>
          </span>
        </div>
      </div>
    </SxKhung>
  )
}
