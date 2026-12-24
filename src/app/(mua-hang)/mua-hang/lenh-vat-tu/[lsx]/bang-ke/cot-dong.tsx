'use client'

import type { ReactNode } from 'react'
import type {
  MaNhap,
  ODong,
  OKey,
  OQuyDoi,
  TraMaKq,
  TruongDong,
} from '@/lib/bang-ke-mua-sua'
import { soVtl } from '@/lib/vat-tu-theo-lenh'
import { lop } from '../../vtl.shared'
import { OTraMa } from './o-tra-ma'

/**
 * HAI CỘT Ô NHẬP dùng chung của ngăn Sửa (`ngan-sua`) và ngăn Thêm vật tư (`ngan-them`)
 * trên trang Bảng kê mua — bản vẽ 4 (https://claude.ai/artifact/YCSJMgNZsrT3TeKCmXfFbg):
 *
 *   CotDong — "Dòng bảng kê": tên, quy cách, định mức + đơn vị, không so, ghi chú
 *   CotMa   — "Mã vật tư n": ô tra mã, danh sách mã của dòng, dòng quy đổi
 *
 * Hai ngăn chỉ khác ở chỗ lấy chữ đang gõ từ đâu và ghi về đâu (`ViecO`), nên ô nào cũng
 * mang `data-o` — câu chặn dưới thanh của ngăn bấm vào là nhảy tới đúng ô đó. Luật đọc ô
 * nằm ở `lib/bang-ke-mua-sua`; file này chỉ bày.
 */

/** Việc gõ vào các ô của MỘT dòng bảng kê — ngăn Sửa và ngăn Thêm mỗi bên một bộ. */
export type ViecO = {
  o: ODong
  /** Trường vừa đổi so với bản đang lưu: ô đó viền xanh. Ngăn Thêm để rỗng. */
  doi: Partial<TruongDong>
  /** Ô đang bị câu chặn chỉ tới. */
  saiO: OKey | null
  datO: <K extends keyof ODong>(k: K, val: ODong[K]) => void
  roiO: (k: OKey) => void
}

// Chuỗi, không phải chữ JSX nhiều dòng (bản dựng làm rơi dấu cách ở chỗ xuống dòng).
const CHUA_MA =
  'Chưa gắn mã. Dòng chưa có mã vẫn tính được số cần, chưa dò được đơn mua và tồn kho.'

export function CotDong({
  uid,
  viec,
  dsLyDo,
  dau,
  chan,
}: {
  /** Tiền tố id của các ô (`useId` của ngăn). */
  uid: string
  viec: ViecO
  /** Lý do "Không so" để chọn. */
  dsLyDo: readonly string[]
  /** Hàng đứng trước ô Vật tư — ô Nhóm của ngăn Thêm. */
  dau?: ReactNode
  /** Chân cột: dòng "Áp cho … ở mọi lệnh", nút Xoá dòng. */
  chan?: ReactNode
}) {
  const { o, doi, saiO, datO, roiO } = viec
  const lopO = (tk: keyof TruongDong, them?: string) =>
    lop('o', them, doi[tk] !== undefined && 'doi')
  const sai = (k: OKey) => (saiO === k ? true : undefined)
  return (
    <div>
      <div className="cap">Dòng bảng kê</div>
      <div className="v-f">
        {dau}
        <label htmlFor={`${uid}ten`}>Vật tư</label>
        <input
          id={`${uid}ten`}
          data-o="ten"
          className={lopO('ten')}
          value={o.ten}
          title={o.ten}
          placeholder="Tên vật tư"
          maxLength={200}
          autoComplete="off"
          aria-invalid={sai('ten')}
          onChange={(e) => datO('ten', e.target.value)}
          onBlur={() => roiO('ten')}
        />
        <label htmlFor={`${uid}qc`}>Quy cách</label>
        <input
          id={`${uid}qc`}
          data-o="quyCach"
          className={lopO('quyCach')}
          value={o.quyCach}
          title={o.quyCach}
          maxLength={120}
          autoComplete="off"
          onChange={(e) => datO('quyCach', e.target.value)}
          onBlur={() => roiO('quyCach')}
        />
        <label htmlFor={`${uid}dm`}>ĐM / SP</label>
        <div className="hai">
          <input
            id={`${uid}dm`}
            data-o="dm"
            className={lopO('dm', 'so')}
            value={o.dm}
            inputMode="decimal"
            autoComplete="off"
            aria-label="Định mức cho một sản phẩm"
            aria-invalid={sai('dm')}
            onChange={(e) => datO('dm', e.target.value)}
            onBlur={() => roiO('dm')}
          />
          <input
            data-o="dvt"
            className={lopO('dvt', 'dv')}
            value={o.dvt}
            placeholder="ĐVT"
            maxLength={30}
            autoComplete="off"
            aria-label="Đơn vị tính"
            aria-invalid={sai('dvt')}
            onChange={(e) => datO('dvt', e.target.value)}
            onBlur={() => roiO('dvt')}
          />
        </div>
        <span className="nh">Không so</span>
        <div className="hai ks">
          <label className="tk">
            <input
              type="checkbox"
              checked={o.khongSo}
              aria-label="Không so cần – đặt"
              onChange={(e) => datO('khongSo', e.target.checked)}
            />
            cần – đặt
          </label>
          {o.khongSo && (
            <select
              data-o="lyDo"
              className={lop('sel', doi.khongSo !== undefined && 'doi')}
              value={o.lyDo}
              title={o.lyDo}
              aria-label="Lý do không so cần – đặt"
              aria-invalid={sai('lyDo')}
              onChange={(e) => datO('lyDo', e.target.value)}
              onBlur={() => roiO('lyDo')}
            >
              <option value="">Chọn lý do…</option>
              {dsLyDo.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </div>
        <label htmlFor={`${uid}gc`}>Ghi chú</label>
        <input
          id={`${uid}gc`}
          data-o="ghiChu"
          className={lopO('ghiChu')}
          value={o.ghiChu}
          title={o.ghiChu}
          maxLength={500}
          autoComplete="off"
          onChange={(e) => datO('ghiChu', e.target.value)}
          onBlur={() => roiO('ghiChu')}
        />
      </div>
      {chan}
    </div>
  )
}

export function CotMa({
  uid,
  viec,
  ma,
  goiY,
  dat,
  qd,
  chuQd,
  onGan,
  onBo,
  children,
}: {
  uid: string
  viec: ViecO
  /** Mã của dòng theo bản nháp: mã đã lưu (trừ mã vừa gỡ) + mã vừa gắn. */
  ma: MaNhap[]
  /** Mã máy gợi ý cho dòng — ô tra xếp lên đầu. */
  goiY: ReadonlySet<string>
  /** Đã đặt cho lệnh theo id mã — ô tra xếp sau mã gợi ý. */
  dat: Record<string, number>
  /** Có bày dòng "Quy đổi" không, theo đơn vị nào. */
  qd: OQuyDoi | null
  /** Chữ trong ô quy đổi. */
  chuQd: string
  onGan: (m: TraMaKq) => void
  onBo: (id: string) => void
  /** Phần dưới danh sách mã — ô tick "áp cho cả vật tư" của ngăn Sửa. */
  children?: ReactNode
}) {
  const { o, doi, saiO, datO, roiO } = viec
  const maChon = ma.filter((m) => !m.goiY)
  const dvtDong = o.dvt.trim() || '?'
  return (
    <div>
      <div className="cap">
        Mã vật tư <span className="m">{maChon.length}</span>
      </div>
      <OTraMa
        goiY={goiY}
        dat={dat}
        daGan={new Set(maChon.map((m) => m.id))}
        onChon={onGan}
      />
      {ma.length === 0 ? (
        <div className="ghi2 l">{CHUA_MA}</div>
      ) : (
        <table className="mini dsma">
          <thead>
            <tr>
              <th>Mã</th>
              <th className="t">Tên trong danh mục</th>
              <th className="t">ĐVT</th>
              <th>Tồn kho</th>
              <th>Đặt cho lệnh</th>
              <th aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {ma.map((m) => (
              <tr key={m.id}>
                <td>
                  <span className="m">{(m.goiY ? '≈ ' : '') + m.code}</span>
                </td>
                <td className="ten" title={m.ten}>
                  {m.ten}
                  {m.spec && <span className="nhap">cỡ {m.spec}</span>}
                  {m.goiY && <span className="nhap">máy gợi ý</span>}
                </td>
                <td>{m.dvt ?? ''}</td>
                <td className={lop('n', 'm', m.ton === 0 && 'z')}>{soVtl(m.ton)}</td>
                <td className={lop('n', 'm', m.dat === 0 && 'z')}>
                  {m.dat > 0 ? soVtl(m.dat) : '—'}
                </td>
                <td className="n">
                  {m.goiY ? (
                    <button
                      type="button"
                      className="lk"
                      onClick={() =>
                        onGan({
                          id: m.id,
                          code: m.code,
                          ten: m.ten,
                          dvt: m.dvt ?? '',
                          ton: m.ton,
                        })
                      }
                    >
                      Chọn
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="lk bo"
                      aria-label={`Bỏ mã ${m.code}`}
                      title={`Bỏ mã ${m.code}`}
                      onClick={() => onBo(m.id)}
                    >
                      ✕
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {qd && (
        <div className="qd">
          <label className="l" htmlFor={`${uid}qd`}>
            Quy đổi
          </label>
          <span>{`1 ${qd.dvtMua} =`}</span>
          <input
            id={`${uid}qd`}
            data-o="quyDoi"
            className={lop('o', 'so', doi.quyDoi !== undefined && 'doi')}
            value={chuQd}
            inputMode="decimal"
            autoComplete="off"
            aria-label={`Số ${dvtDong} trong một ${qd.dvtMua}`}
            aria-invalid={saiO === 'quyDoi' ? true : undefined}
            onChange={(e) => datO('quyDoi', e.target.value)}
            onBlur={() => roiO('quyDoi')}
          />
          <span>{dvtDong}</span>
        </div>
      )}
      {children}
    </div>
  )
}
