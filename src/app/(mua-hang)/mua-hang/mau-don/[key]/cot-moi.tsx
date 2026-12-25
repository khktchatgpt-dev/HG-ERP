'use client'

import { useState } from 'react'
import { FORM_LABEL_MAX, tenSoSanh, type FormCol } from '@/lib/po-form'
import { HopThoai, INPUT, Nut, O } from '../../_erp/ui'

const khoaMoi = () => `u_${crypto.randomUUID().replaceAll('-', '').slice(0, 8)}`

/** HỘP TẠO CỘT MỚI (0334) — tên + kiểu. Kiểu chốt lúc tạo, tên đổi được về sau. */
export function CotMoi({
  dangCo,
  themDuoc,
  onThem,
  onClose,
}: {
  /** Tên các cột đang nằm trong mẫu. */
  dangCo: string[]
  /** Tên các cột có sẵn đang bày ở "Thêm cột" — trùng thì chỉ người dùng bấm nút đó. */
  themDuoc: string[]
  onThem: (c: FormCol) => void
  onClose: () => void
}) {
  const [ten, setTen] = useState('')
  const [kind, setKind] = useState<'text' | 'number'>('text')
  const trung = (ds: string[]) => ds.find((x) => tenSoSanh(x) === tenSoSanh(ten))
  const san = trung(themDuoc)
  const vuong = !ten.trim()
    ? 'Chưa có tên cột'
    : trung(dangCo)
      ? 'Mẫu đã có cột cùng tên'
      : san
        ? `Cột này đã có sẵn — đóng hộp rồi bấm “+ ${san}”`
        : undefined
  const xong = () => {
    if (vuong) return
    onThem({ key: khoaMoi(), label: ten.trim(), kind })
    onClose()
  }
  return (
    <HopThoai
      title="Tạo cột mới"
      onClose={onClose}
      footer={
        <>
          {ten.trim() && vuong && (
            <span role="alert" className="mr-auto text-[12px] text-[var(--stop)]">
              {vuong}
            </span>
          )}
          <Nut onClick={onClose}>Thôi</Nut>
          <Nut chinh khoa={vuong} onClick={xong}>
            Thêm vào mẫu
          </Nut>
        </>
      }
    >
      <O label="Tên cột">
        <input
          autoFocus
          aria-label="Tên cột mới"
          className={INPUT}
          value={ten}
          maxLength={FORM_LABEL_MAX}
          placeholder="Số PO"
          onChange={(e) => setTen(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && xong()}
        />
      </O>
      <O
        label="Kiểu dữ liệu"
        help="Cột mới chỉ để ghi và in trên phiếu, không tham gia tính tiền. Kiểu không đổi được về sau."
      >
        <select
          aria-label="Kiểu dữ liệu"
          className={INPUT}
          value={kind}
          onChange={(e) => setKind(e.target.value as 'text' | 'number')}
        >
          <option value="text">Chữ (số PO, mã màu, vị trí…)</option>
          <option value="number">Số (căn phải)</option>
        </select>
      </O>
    </HopThoai>
  )
}
