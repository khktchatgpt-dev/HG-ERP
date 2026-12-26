import type { TonKhiMua } from '@/lib/ton-khi-mua'
import { reservedByCommittedLsx } from '@/modules/dept/warehouse/stock.service'
import { supplyRepo } from './supply.repo'

/** Số kèm ô tìm vật tư lúc soạn đơn — dùng lại đúng hai nguồn của màn Kho & tồn. */
export async function tonKhiMua(lsxIds: string[], truPo?: string): Promise<TonKhiMua> {
  const [giu, don] = await Promise.all([
    reservedByCommittedLsx(lsxIds),
    supplyRepo.openOrderInfoByMaterial(undefined, truPo),
  ])
  const ve: TonKhiMua['ve'] = {}
  for (const [id, o] of don)
    if (o.ordered > 0) ve[id] = { qty: o.ordered, eta: o.eta, don: o.po_code, soDon: o.po_count } // prettier-ignore
  return { giu: Object.fromEntries(giu), ve }
}
