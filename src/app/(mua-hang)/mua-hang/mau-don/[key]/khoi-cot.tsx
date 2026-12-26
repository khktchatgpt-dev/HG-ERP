'use client'

import { laCotTuTao } from '@/lib/po-fields'
import { FORM_LABEL_MAX, nhanGoc, type FormCol } from '@/lib/po-form'
import type { PoTemplate } from '@/lib/po-template'
import { INPUT, Nut } from '../../_erp/ui'

const NHAN = 'text-[12px] font-semibold text-[var(--ink-2)]'

/** CỘT ĐANG CHỌN — đổi tên, sang trái / phải, bỏ. Một chỗ, đứng ngay dưới bảng phiếu. */
export function CotDangChon({
  template,
  cot,
  viTri,
  tong,
  batBuoc,
  vuong,
  onTen,
  onDoi,
  onBo,
}: {
  template: PoTemplate
  cot: FormCol
  viTri: number
  tong: number
  batBuoc: boolean
  /** Vì sao lần đổi chỗ vừa rồi không được. */
  vuong: string | null
  onTen: (label: string | undefined) => void
  onDoi: (buoc: -1 | 1) => void
  onBo: () => void
}) {
  const tuTao = laCotTuTao(cot.key)
  const goc = tuTao ? 'cột mới' : nhanGoc(template, cot.key)
  const daDoi = !tuTao && cot.label != null && cot.label.trim() !== goc
  return (
    <section aria-label="Cột đang chọn" className="grid gap-1.5 px-4 py-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid w-full gap-1 sm:w-[300px]">
          <span className={NHAN}>
            Tên cột đang chọn ({viTri + 1}/{tong})
          </span>
          <input
            aria-label="Tên cột đang chọn"
            className={INPUT}
            maxLength={FORM_LABEL_MAX}
            placeholder={goc}
            value={cot.label ?? goc}
            onChange={(e) => onTen(e.target.value)}
          />
        </label>
        <Nut
          khoa={viTri === 0 ? 'Cột đang ở đầu bảng' : undefined}
          onClick={() => onDoi(-1)}
        >
          ← Sang trái
        </Nut>
        <Nut
          khoa={viTri === tong - 1 ? 'Cột đang ở cuối bảng' : undefined}
          onClick={() => onDoi(1)}
        >
          Sang phải →
        </Nut>
        <Nut
          khoa={batBuoc ? 'Phiếu cần cột này để ra số tiền nên không bỏ được' : undefined}
          onClick={onBo}
        >
          Bỏ cột
        </Nut>
      </div>
      {vuong ? (
        <p role="alert" className="text-[12.5px] text-[var(--warn)]">
          Chưa đổi chỗ được: {vuong}
        </p>
      ) : (
        <p className="text-[12.5px] text-[var(--ink-2)]">
          {tuTao
            ? `Cột phòng tự tạo, kiểu ${cot.kind === 'number' ? 'số' : 'chữ'}. Chỉ để ghi và in, không tính tiền.`
            : batBuoc
              ? 'Cột bắt buộc: đổi tên và đổi chỗ được, không bỏ được.'
              : 'Bỏ cột thì phiếu không in cột này nữa. Thêm lại được ở dưới.'}
          {daDoi && (
            <>
              {' '}
              Tên gốc: {goc}.{' '}
              <button
                type="button"
                className="font-semibold text-[var(--act-text)] hover:underline"
                onClick={() => onTen(undefined)}
              >
                Dùng lại tên gốc
              </button>
            </>
          )}
        </p>
      )}
    </section>
  )
}

/** THÊM CỘT — cột vào ngay bên phải cột đang chọn. */
export function ThemCot({
  conLai,
  tenCua,
  sau,
  onThem,
  onTao,
}: {
  conLai: FormCol[]
  tenCua: (c: FormCol) => string
  sau: string
  onThem: (c: FormCol) => void
  onTao: () => void
}) {
  return (
    <section aria-label="Thêm cột" className="border-t border-[var(--hair)] px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-2">
        <span className={NHAN}>Thêm cột vào bên phải “{sau}”</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Nut onClick={onTao}>Tạo cột mới…</Nut>
        {conLai.map((k) => (
          <Nut key={k.key} onClick={() => onThem(k)}>
            + {tenCua(k)}
          </Nut>
        ))}
      </div>
    </section>
  )
}
