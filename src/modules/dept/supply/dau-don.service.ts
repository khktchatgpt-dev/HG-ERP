import {
  cauDaDung,
  donMoCua,
  nccHayDat,
  tomTatSp,
  tomTatNcc,
  type DauDonInfo,
} from '@/lib/dau-don-mua'
import { todayVn } from '@/lib/date-vn'
import type { User } from '@/modules/core/users/users.repo'
import { Forbidden } from '@/server/http'
import { dauDonRepo } from './dau-don.repo'
import type { DauDonQuery } from './dau-don.schema'
import { posRepo } from './pos.repo'
import { isSupplyStaff } from './suppliers.service'

/** Số liệu kèm đầu đơn mua — chỉ người soạn được đơn mới đọc (có giá trị đơn đang mở). */
export const dauDonService = {
  async info(user: User, q: DauDonQuery): Promise<DauDonInfo> {
    if (user.role !== 'admin' && !(await isSupplyStaff(user)))
      throw Forbidden('Chỉ phòng Cung ứng xem được số liệu soạn đơn mua')
    const [rows, lenh, sapXuat] = await Promise.all([
      // Đơn đang sửa không phải "đơn trước" của chính nó.
      dauDonRepo.donCu().then((ds) => ds.filter((r) => r.id !== q.tru)),
      dauDonRepo.lenh(q.lsx ?? []),
      q.lsx?.length ? Promise.resolve([]) : dauDonRepo.sapXuat(todayVn()),
    ])
    const tien = q.ncc
      ? await posRepo.totalsByPoIds(donMoCua(rows, q.ncc).map((r) => r.id))
      : {}
    return {
      ncc: q.ncc ? tomTatNcc(rows, q.ncc, tien) : null,
      cau: cauDaDung(rows, q.ncc ?? null, q.mau ?? null),
      hayDat: q.ncc ? [] : nccHayDat(rows),
      lenh: lenh.length
        ? {
            khach: [...new Set(lenh.map((l) => l.khach).filter(Boolean))].join(', '),
            sp: tomTatSp(lenh.flatMap((l) => l.sp)),
            xuat: lenh.map((l) => l.xuat).filter((x) => x != null).sort()[0] ?? null, // prettier-ignore
          }
        : null,
      sapXuat,
    }
  },
}
