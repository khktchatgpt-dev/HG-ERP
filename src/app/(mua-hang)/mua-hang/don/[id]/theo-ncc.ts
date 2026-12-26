import type { PoHeader } from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import { templateDefaults } from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import type { PoForm } from '@/lib/po-form'
import { chuanThue, khoaThue, type KieuThue } from '@/lib/po-thue'
import type { PoTemplate } from '@/lib/po-template'
import { doiTienTe } from './ty-gia-don'

/**
 * ĐỔI NHÀ CUNG CẤP THÌ TIỀN TỆ, THUẾ, MẪU ĐI THEO NCC MỚI (27/12/2026) — phần thuần.
 *
 * Bản trước chỉ ghi khi NCC mới CÓ khai: chọn nhầm một NCC USD rồi đổi sang NCC chưa
 * khai gì là đơn kẹt "USD" + "Không VAT". Nay NCC chưa khai thì về mặc định (VND, thuế
 * của mẫu); chỉ ô người soạn đã tự chỉnh mới giữ.
 */

/** Tiền tệ của NCC — chưa khai thì VND. */
export const tienCua = (s: { currency: string | null } | undefined) =>
  s?.currency?.trim().toUpperCase() || 'VND'

type Dirty = { vat: boolean; currency: boolean }

const thueMau = (t: PoTemplate): KieuThue => {
  const d = templateDefaults(t)
  return { rate: d.vat === '' ? 0 : Number(d.vat), incl: d.inclVat }
}

/** Đầu đơn sau khi chọn NCC. `thue` = kiểu thuế của NCC, null = chưa biết. */
export function theoNcc(
  h: PoHeader,
  ncc: { id: string; currency: string },
  thue: KieuThue | null,
  dirty: Dirty,
): PoHeader {
  const t = thue ?? thueMau(h.template)
  return {
    ...doiTienTe(h, dirty.currency ? h.currency : ncc.currency),
    supplierId: ncc.id,
    ...(dirty.vat ? {} : { vat: t.rate, inclVat: t.incl }),
  }
}

/** Đơn đã lưu / nhân bản / bản gõ dở: ô nào KHÁC số mặc định của NCC là ô người soạn đã tự chỉnh. */
export function daTuChinh(h: PoHeader, tienNcc: string, thue: KieuThue | null): Dirty {
  const now = chuanThue(h.vat === '' ? 0 : Number(h.vat), h.inclVat)
  const md = thue ?? thueMau(h.template)
  return {
    vat: khoaThue(now) !== khoaThue(chuanThue(md.rate, md.incl)),
    currency: h.currency !== tienNcc,
  }
}

/** Một mẫu NCC từng dùng: cách tính tiền + mẫu phòng tự đặt (nếu có). */
export type MauTungDung = { t: PoTemplate; form_id: string | null }

/**
 * NCC trước giờ chỉ dùng MỘT mẫu thì trả mẫu đó để chọn sẵn; dùng nhiều mẫu thì null —
 * người soạn tự chọn (chốt 12/10/2026: Hiệp Hưng giao cả thùng lẫn tem, máy đoán là sai).
 */
export function mauDuyNhat(
  ds: readonly MauTungDung[] | undefined,
  forms: readonly PoForm[] = [],
): { t: PoTemplate; id: string | null } | null {
  const by = new Map<string, { t: PoTemplate; id: string | null }>()
  for (const x of ds ?? []) {
    const f = x.form_id ? forms.find((y) => y.id === x.form_id) : undefined
    // Mẫu tự đặt đã bỏ — không còn để chọn.
    if (x.form_id && !f) return null
    const id = f && !f.is_base ? f.id : null
    by.set(`${x.t}:${id}`, { t: x.t, id })
  }
  return by.size === 1 ? [...by.values()][0] : null
}

/**
 * NCC đang khoá / hạng mục đã đóng — máy chủ từ chối nên nhãn đầu đơn không được nói "Đủ
 * thông tin". Đơn cũ giữ nguyên NCC, hạng mục của nó thì vẫn lưu được (luật ở pos.service).
 */
export function chanViecNcc(
  p: {
    po: { supplier_id: string; project_id?: string | null } | null
    suppliers: readonly { id: string; can_order?: boolean; is_marketplace?: boolean }[]
    hangMuc?: readonly { id: string; status: string }[]
  },
  h: Pick<PoHeader, 'poType' | 'supplierId' | 'projectId'>,
) {
  const s = p.suppliers.find((x) => x.id === h.supplierId)
  const hm = h.poType === 'standalone' ? p.hangMuc?.find((x) => x.id === h.projectId) : undefined // prettier-ignore
  const nccKhoa: 'luu' | 'gui' | null =
    s?.can_order !== false ? null : p.po?.supplier_id === h.supplierId ? 'gui' : 'luu'
  return {
    san: !!s?.is_marketplace,
    nccKhoa,
    hangMucDong: !!hm && hm.status !== 'open' && p.po?.project_id !== hm.id,
  }
}
