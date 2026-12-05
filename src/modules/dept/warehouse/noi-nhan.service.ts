import type { User } from '@/modules/core/users/users.repo'
import { BadRequest, Forbidden } from '@/server/http'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import {
  doanNhom,
  tongSoXuat,
  type DongSoXuat,
  type NhomNoiNhan,
  type NoiNhan,
} from '@/lib/kho-noi-nhan'
import { todayVn } from '@/lib/date-vn'
import { canViewWarehouse } from './warehouse.service'
import { giaTriTonService } from './gia-tri-ton.service'
import { noiNhanRepo } from './noi-nhan.repo'

export type NoiNhanCoSo = NoiNhan & { so_dong: number }

export type SoXuatNoiNhan = {
  noi_nhan: NoiNhan
  tu: string
  den: string
  rows: DongSoXuat[]
}

/**
 * NƠI NHẬN + SỔ XUẤT THEO NƠI NHẬN (0311, 05/12/2026). Chỉ phòng Kho truy cập; giá
 * là giá bình quân HIỆN TẠI của mã (xuất không ghi giá — `giaTriTonService.bangGia`,
 * cùng nguồn màn Giá trị tồn), nên sổ cũ đổi theo bình quân, không đóng băng.
 */
async function canView(user: User) {
  if (!(await canViewWarehouse(user))) throw Forbidden('Chỉ phòng Kho truy cập được')
}

export const noiNhanService = {
  /** Mọi nơi nhận đang dùng + id các nơi dùng gần đây (hàng "Hay dùng"). */
  async list(user: User): Promise<{ rows: NoiNhan[]; gan: string[] }> {
    await canView(user)
    const [rows, gan] = await Promise.all([noiNhanRepo.list(), noiNhanRepo.gan()])
    return { rows, gan }
  },

  /** Thêm nơi nhận từ ô chọn khi gặp nơi mới. Trùng tên (không phân biệt hoa thường) thì trả bản cũ. */
  async create(user: User, input: { name: string; grp?: NhomNoiNhan }): Promise<NoiNhan> {
    await assertAction(user, 'warehouse.stock.write')
    const name = input.name.trim().replace(/\s+/g, ' ')
    if (name.length < 2) throw BadRequest('Tên nơi nhận quá ngắn')
    const cu = await noiNhanRepo.findByName(name)
    if (cu) return cu
    return noiNhanRepo.insert({
      name,
      grp: input.grp ?? doanNhom(name),
      created_by: user.id,
    })
  },

  /** Danh sách bên trái của sổ: mỗi nơi kèm số dòng trong kỳ. */
  async dem(user: User, tu: string, den: string): Promise<NoiNhanCoSo[]> {
    await canView(user)
    const [ds, phieu] = await Promise.all([
      noiNhanRepo.list(),
      noiNhanRepo.phieuTrongKy(tu, den),
    ])
    const daDao = await noiNhanRepo.docIdsDaDao(phieu.map((p) => p.id))
    const dong = await noiNhanRepo.dongCuaPhieu(
      phieu.filter((p) => !daDao.has(p.id)),
      daDao,
    )
    const phieuNoi = new Map(phieu.map((p) => [p.id, p.recipient_id]))
    const dem = new Map<string, number>()
    for (const d of dong) {
      const n = phieuNoi.get(d.doc_id)
      if (n) dem.set(n, (dem.get(n) ?? 0) + 1)
    }
    return ds.map((n) => ({ ...n, so_dong: dem.get(n.id) ?? 0 }))
  },

  async so(
    user: User,
    p: { recipient_id: string; tu?: string; den?: string },
  ): Promise<SoXuatNoiNhan> {
    await canView(user)
    const den = p.den ?? todayVn()
    const tu = p.tu ?? `${den.slice(0, 4)}-01-01`
    if (tu > den) throw BadRequest('Kỳ không hợp lệ: từ ngày sau đến ngày')
    const nn = await noiNhanRepo.findById(p.recipient_id)
    if (!nn) throw BadRequest('Nơi nhận không tồn tại')
    const phieu = await noiNhanRepo.phieuTrongKy(tu, den, p.recipient_id)
    const daDao = await noiNhanRepo.docIdsDaDao(phieu.map((x) => x.id))
    const [rows, bang] = await Promise.all([
      noiNhanRepo.dongCuaPhieu(phieu, daDao),
      giaTriTonService.bangGia(user),
    ])
    for (const r of rows) r.don_gia = bang.gia.get(r.material_id)?.don_gia ?? null
    return { noi_nhan: nn, tu, den, rows }
  },
}

export { tongSoXuat }
