'use client'

import { CORE_FIELDS, CORE_FIELD_LABEL } from '@/lib/stage-config'
import { demOPhieu, type ORieng } from '../cong-doan.shared'
import { FtDau } from './phan-chung'
import type { CtCtx } from './useCongDoanCt'

const cx = (...xs: (string | false | null | undefined | 0)[]) =>
  xs.filter(Boolean).join(' ')

const KIEU: Record<ORieng['kind'], string> = { text: 'Chữ', number: 'Số', select: 'Chọn' }

/**
 * Ô TRÊN PHIẾU GHI SỔ (Q4 bản vẽ dựng lại 21/12/2026) — MỘT lưới cho ô lõi và ô riêng,
 * "Hiện" / "Bắt buộc" là hai ô tick (thay ba nút tròn Ẩn/Hiện/Bắt buộc + bảng ô riêng
 * tách rời). Ô lõi: Hiện ↔ `off`, Bắt buộc ↔ `required` (`doiHien` / `doiBatBuoc`).
 * Ô riêng luôn hiện — muốn ẩn thì bỏ ô. Ô vừa đổi tô nền (`.chg`).
 */
export function OTrenPhieu({ d }: { d: CtCtx }) {
  const { nhap, goc, doiKeys } = d
  const o = demOPhieu(nhap.meta.core, nhap.fields)
  return (
    <section aria-label="Ô trên phiếu ghi sổ">
      <FtDau
        d={d}
        p="o"
        ten="Ô trên phiếu ghi sổ"
        tom={`${o.hien} ô hiện · ${o.batBuoc} bắt buộc`}
      />
      {d.mo.o && (
        <div id="cd-phan-o">
          <table className="sx-tb cd-op" aria-label="Ô trên phiếu ghi sổ">
            <colgroup>
              <col style={{ width: '34%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Ô</th>
                <th scope="col">Loại</th>
                <th scope="col">Kiểu</th>
                <th scope="col" className="c">
                  Hiện
                </th>
                <th scope="col" className="c">
                  Bắt buộc
                </th>
                <th scope="col">Bỏ</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">SL đạt</th>
                <td className="mut">Lõi</td>
                <td>Số</td>
                <td className="c">
                  <input type="checkbox" checked disabled aria-label="SL đạt luôn hiện" />
                </td>
                <td className="c">
                  <input
                    type="checkbox"
                    checked
                    disabled
                    aria-label="SL đạt luôn bắt buộc"
                  />
                </td>
                <td className="mut">luôn có</td>
              </tr>
              {CORE_FIELDS.map((f) => {
                const m = nhap.meta.core[f]
                const ten = CORE_FIELD_LABEL[f]
                return (
                  <tr key={f}>
                    <th scope="row">{ten}</th>
                    <td className="mut">Lõi</td>
                    <td>{f === 'worker' ? 'Người' : 'Số'}</td>
                    <td className={cx('c', doiKeys.has(`core:${f}:hien`) && 'chg')}>
                      <input
                        type="checkbox"
                        checked={m !== 'off'}
                        aria-label={`Hiện ô ${ten}`}
                        onChange={(e) => d.tickCore(f, 'hien', e.target.checked)}
                      />
                    </td>
                    <td
                      className={cx(
                        'c',
                        (doiKeys.has(`core:${f}:bb`) ||
                          (doiKeys.has(`core:${f}:hien`) &&
                            (m === 'required') !== (goc.meta.core[f] === 'required'))) &&
                          'chg',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={m === 'required'}
                        aria-label={`Bắt buộc ô ${ten}`}
                        onChange={(e) => d.tickCore(f, 'bb', e.target.checked)}
                      />
                    </td>
                    <td />
                  </tr>
                )
              })}
              {nhap.fields.map((f, i) => (
                <ORiengHang key={f.id ?? `moi-${i}`} d={d} f={f} i={i} />
              ))}
            </tbody>
          </table>
          <div className="cd-add">
            <button type="button" className="lnk" onClick={d.themORieng}>
              ＋ Thêm ô riêng
            </button>
            <span className="cd-hint">
              Có Lỗi hoặc Sửa lại thì Lý do lỗi tự bắt buộc — không khai ở đây
            </span>
          </div>
        </div>
      )}
    </section>
  )
}

/** Một ô riêng: hàng chính + (kiểu Chọn / Số) hàng phụ khai lựa chọn hoặc dải hợp lệ. */
function ORiengHang({ d, f, i }: { d: CtCtx; f: ORieng; i: number }) {
  const moi = f.id === null
  const k = moi ? `fnew:${i}` : `f:${f.id}`
  const sua = d.doiKeys.has(k)
  const bb = moi || d.doiKeys.has(`f:${f.id}:bb`)
  const ten = f.label || `ô ${i + 1}`
  return (
    <>
      <tr>
        <th scope="row" className={cx(sua && 'chg')}>
          <input
            className="sx-in"
            value={f.label}
            placeholder="Tên ô, vd. Màu sơn"
            title={f.field_key ? `Khoá trong sổ: ${f.field_key}` : undefined}
            aria-label={`Tên ô riêng ${i + 1}`}
            aria-invalid={f.label.trim() === '' || undefined}
            // Ô vừa thêm: đặt con trỏ vào luôn (mount một lần, không giật khi gõ).
            autoFocus={moi && f.label === ''}
            onChange={(e) => d.suaORieng(i, { label: e.target.value })}
          />
        </th>
        <td className={cx(moi && 'chg')}>Riêng</td>
        <td className={cx(sua && 'chg')}>
          <select
            className="sx-sel"
            value={f.kind}
            aria-label={`Kiểu ô ${ten}`}
            onChange={(e) => d.suaORieng(i, { kind: e.target.value as ORieng['kind'] })}
          >
            {(Object.keys(KIEU) as ORieng['kind'][]).map((x) => (
              <option key={x} value={x}>
                {KIEU[x]}
              </option>
            ))}
          </select>
        </td>
        <td className={cx('c', moi && 'chg')}>
          <input
            type="checkbox"
            checked
            disabled
            aria-label={`Ô ${ten} luôn hiện — bỏ ô để ẩn`}
          />
        </td>
        <td className={cx('c', bb && 'chg')}>
          <input
            type="checkbox"
            checked={f.required}
            aria-label={`Bắt buộc ô ${ten}`}
            onChange={(e) => d.suaORieng(i, { required: e.target.checked })}
          />
        </td>
        <td>
          <button type="button" className="lnk" onClick={() => d.boORieng(i)}>
            Bỏ ô
          </button>
        </td>
      </tr>
      {f.kind !== 'text' && (
        <tr className="sub">
          <td colSpan={6}>
            {f.kind === 'select' ? (
              <label className="cd-sub">
                Lựa chọn của {ten}
                <input
                  className="sx-in"
                  value={f.options_text}
                  placeholder="Hàng trần, Đang mây — cách nhau dấu phẩy"
                  aria-invalid={f.options_text.trim() === '' || undefined}
                  onChange={(e) => d.suaORieng(i, { options_text: e.target.value })}
                />
              </label>
            ) : (
              <span className="cd-sub">
                Dải hợp lệ của {ten}
                <input
                  className="sx-in num"
                  value={f.min_value}
                  placeholder="từ"
                  inputMode="decimal"
                  aria-label={`Tối thiểu ô ${ten}`}
                  onChange={(e) => d.suaORieng(i, { min_value: e.target.value })}
                />
                –
                <input
                  className="sx-in num"
                  value={f.max_value}
                  placeholder="đến"
                  inputMode="decimal"
                  aria-label={`Tối đa ô ${ten}`}
                  onChange={(e) => d.suaORieng(i, { max_value: e.target.value })}
                />
                <span className="mut">
                  ngoài dải thì cảnh báo lúc gõ, trống = không kiểm
                </span>
              </span>
            )}
          </td>
        </tr>
      )}
    </>
  )
}

/** MÃ LỖI riêng của công đoạn — gập sẵn; mã máy tự sinh từ tên (Q7), xem ở tooltip. */
export function PhanMaLoi({ d }: { d: CtCtx }) {
  const { nhap } = d
  const chung = d.data.shared_defect_codes
  const n = nhap.defect_codes.length
  const tom = `${n} riêng${
    n ? `: ${nhap.defect_codes.map((x) => x.label || 'mới').join(' · ')}` : ''
  } · cùng ${chung.length} mã chung`
  return (
    <section aria-label="Mã lỗi">
      <FtDau d={d} p="loi" ten="Mã lỗi" tom={tom} />
      {d.mo.loi && (
        <div id="cd-phan-loi">
          {n > 0 && (
            <table className="sx-tb cd-op" aria-label="Mã lỗi riêng">
              <colgroup>
                <col style={{ width: '74%' }} />
                <col style={{ width: '26%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Tên lỗi</th>
                  <th scope="col">Bỏ</th>
                </tr>
              </thead>
              <tbody>
                {nhap.defect_codes.map((x, i) => {
                  const moi = x.id === null
                  return (
                    <tr key={x.id ?? `moi-${i}`}>
                      <th
                        scope="row"
                        className={cx((moi || d.doiKeys.has(`loi:${x.id}`)) && 'chg')}
                      >
                        <input
                          className="sx-in"
                          value={x.label}
                          placeholder="Tên lỗi, vd. Bong tróc"
                          title={x.code ? `Mã trong sổ: ${x.code}` : undefined}
                          aria-label={`Tên lỗi ${i + 1}`}
                          aria-invalid={x.label.trim() === '' || undefined}
                          autoFocus={moi && x.label === ''}
                          onChange={(e) => d.suaMaLoi(i, e.target.value)}
                        />
                      </th>
                      <td>
                        <button
                          type="button"
                          className="lnk"
                          onClick={() => d.boMaLoi(i)}
                        >
                          Bỏ mã
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          <div className="cd-add">
            <button type="button" className="lnk" onClick={d.themMaLoi}>
              ＋ Thêm mã lỗi
            </button>
            <span className="cd-hint">
              {n === 0 ? 'Chưa có mã riêng · ' : ''}Cùng {chung.length} mã dùng chung mọi
              công đoạn: {chung.map((x) => x.label).join(' · ')}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}
