import type { User } from '@/modules/core/users/users.repo'
import { phamViCuaToi } from '@/modules/dept/warehouse/phu-trach.service'
import { RO_TON, type RoTon } from './ro-ton'

/**
 * Đọc bộ lọc Tồn kho · Theo mã từ URL — MỘT chỗ cho màn (`page.tsx`) và file
 * Excel giá trị tồn (`api/dept/warehouse/stock/gia-tri`), để Excel ra đúng tập
 * màn đang bày. Chỉ dùng ở server.
 */
export async function docBoLocTon(
  user: User,
  sp: { ro?: string; q?: string; nhom?: string },
) {
  const q = sp.q?.trim() || undefined
  /*
    ĐANG TÌM THÌ TÌM CẢ DANH MỤC (30/11/2026, chủ dự án: "tra tìm là ra thì bị dính
    phần lọc"): mặc định "Đang có tồn" + "Nhóm của tôi" làm mã tồn 0 hay mã nhóm
    khác tìm không ra. Chỉ MẶC ĐỊNH nới ra — lọc người dùng tự chọn (có trên URL)
    vẫn giữ.
  */
  const roMacDinh: RoTon = q ? 'all' : 'has'
  const ro: RoTon = (RO_TON as readonly string[]).includes(sp.ro ?? '')
    ? (sp.ro as RoTon)
    : roMacDinh
  /*
    NHÓM CỦA TÔI (bước 2 phụ trách nhóm, 24/11/2026): `nhom=toi` = nhóm được gán cho
    người xem; `nhom=tat-ca` = mọi nhóm; không có tham số → nhân viên đã được gán mở
    sẵn "của tôi", người khác mở mọi nhóm (Q3). Còn lại = đúng một nhóm như cũ.
  */
  const pv = await phamViCuaToi(user)
  const nhomUrl = sp.nhom?.trim() || ''
  const nhomMacDinh: 'toi' | '' = pv.macDinh && !q ? 'toi' : ''
  const nhomHieuLuc = nhomUrl || nhomMacDinh
  const nhom =
    nhomHieuLuc === 'toi'
      ? (pv.nhom ?? undefined)
      : nhomHieuLuc && nhomHieuLuc !== 'tat-ca'
        ? nhomHieuLuc
        : undefined
  return { q, ro, roMacDinh, pv, nhomMacDinh, nhomHieuLuc, nhom }
}
