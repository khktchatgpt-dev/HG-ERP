import type { User } from '@/modules/core/users/users.repo'
import { dungNxt, kyThang } from '@/lib/kho-nxt'
import { tuBanChot } from '@/lib/kho-kiem-ky'
import { ghepNxtMua, gomKiemKe, type DongNxtMua } from '@/lib/nxt-cung-ung'
import { nxtRepo } from '@/modules/dept/warehouse/nxt.repo'
import { supplyRepo } from './supply.repo'
import { assertXemTon } from './supply-stock.service'

export type NxtMua = {
  rows: DongNxtMua[]
  /** Tháng `YYYY-MM` của dòng sổ đầu tiên — mốc đầu của ô chọn kỳ. */
  thangDau: string | null
}

/**
 * NHẬP – XUẤT – TỒN của khu Cung ứng (28/12/2026). Chỉ đọc. Cùng sổ, cùng phép tính với
 * Báo cáo tháng của Kho — tháng Kho đã chốt thì đọc bản chốt, để hai phòng nhìn một số.
 */
export async function nxtCungUng(
  user: User,
  ky: { tu: string; den: string },
): Promise<NxtMua> {
  await assertXemTon(user)
  const [dong, daChot, ve] = await Promise.all([
    nxtRepo.dongSoDen(ky.den),
    nxtRepo.kyDaChot(),
    supplyRepo.openOrderInfoByMaterial(),
  ])
  const t = kyThang(ky.tu)
  const chot =
    t.tu === ky.tu && t.den === ky.den
      ? daChot.find((k) => k.thang === ky.tu.slice(0, 7))
      : undefined
  const so = chot
    ? (await nxtRepo.banChot(chot.id)).map(tuBanChot)
    : dungNxt(dong, ky.tu, ky.den)
  const vt = await nxtRepo.vatTu([...so.map((r) => r.material_id), ...ve.keys()])
  const dau = dong.reduce<string | null>((m, d) => (!m || d.ngay < m ? d.ngay : m), null)
  const kk = gomKiemKe(dong, ky.tu, ky.den)
  return { rows: ghepNxtMua(so, vt, ve, kk), thangDau: dau?.slice(0, 7) ?? null }
}
