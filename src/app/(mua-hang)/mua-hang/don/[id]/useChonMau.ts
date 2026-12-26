import { useState } from 'react'
import { ganMau, type MauGan, type PoForm } from '@/lib/po-form'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'

/**
 * ĐƠN MỚI PHẢI TỰ CHỌN MẪU trước khi thêm dòng (12/10/2026, phòng Cung ứng).
 *
 * Bản 29/09 tự đổi mẫu theo NHÓM của vật tư đầu tiên, còn chọn NCC thì đổi theo
 * đơn gần nhất của NCC. Cả hai đoán sai ở chỗ một nhóm / một NCC có nhiều loại
 * hàng: nhóm "Bao bì - đóng gói - tem nhãn" gán carton nên đơn tem nhãn mở ra cột
 * Cách mở / Lọt lòng; Hiệp Hưng giao cả thùng lẫn tem. Nay thanh lưới bày ô chọn
 * mẫu tại chỗ (`thanh-luoi.tsx`), còn `chuaChonMau` là chốt chặn cho MỌI đường
 * thêm dòng (ô tìm, dán Excel, dòng tự do, nhu cầu lệnh, mồi từ URL).
 *
 * Đơn đã lưu / nhân bản từ đơn nguồn / khôi phục nháp coi như đã chọn.
 */
export function useChonMau(i: {
  daChon: boolean
  /** Mẫu đang có là do máy chọn sẵn theo NCC (NCC chỉ dùng một mẫu) — đổi NCC thì chọn lại. */
  tuDong: boolean
  template: PoTemplate
  changeTemplate: (t: PoTemplate) => void
  bao: () => void
  /** Mẫu phòng tự sửa / tự đặt (0333). */
  forms?: readonly PoForm[]
  gan: (m: MauGan) => void
  supplierId: string
  lastTemplates?: Readonly<Record<string, PoTemplate>>
}) {
  const [mauDaChon, setMauDaChon] = useState(i.daChon)
  const [mauTuDong, setMauTuDong] = useState(i.tuDong)
  const chuaChonMau = (): boolean => {
    if (mauDaChon) return false
    i.bao()
    return true
  }
  /** `id` = mẫu phòng tự đặt; null = mẫu có sẵn. */
  const chonMau = (t: PoTemplate, id: string | null = null, tuDong = false) => {
    setMauTuDong(tuDong)
    setMauDaChon(true)
    if (t !== i.template) i.changeTemplate(t)
    i.gan(ganMau(t, poTemplateMeta(t).label, i.forms ?? [], id))
  }
  /**
   * Vừa đổi NCC (27/12/2026): NCC chỉ dùng một mẫu thì chọn sẵn; NCC nhiều mẫu thì để
   * trống cho người soạn chọn. Không đụng mẫu người soạn đã tự chọn, cũng không đổi khi
   * lưới đã có dòng (đổi mẫu là xoá ô riêng của mẫu cũ trên từng dòng).
   */
  const mauTheoNcc = (
    duy: { t: PoTemplate; id: string | null } | null,
    coDong: boolean,
  ) => {
    if (coDong || (mauDaChon && !mauTuDong)) return
    if (duy) chonMau(duy.t, duy.id, true)
    else {
      setMauDaChon(false)
      setMauTuDong(false)
    }
  }
  // Mẫu NCC này hay dùng — đứng đầu danh sách chọn.
  const mauGoiY: PoTemplate | null =
    (i.supplierId && i.lastTemplates?.[i.supplierId]) || null
  return {
    mauDaChon,
    mauTuDong,
    mauTheoNcc,
    setMauDaChon,
    chuaChonMau,
    chonMau,
    mauGoiY,
  } as const
}
