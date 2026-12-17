import { authService } from '@/modules/core/auth/auth.service'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { materialsService } from '@/modules/dept/warehouse/warehouse.service'
import { materialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import { TrungScreen, type TrungNhom } from './TrungScreen'

export const metadata = { title: 'Kho · Vật tư có thể trùng' }
export const dynamic = 'force-dynamic'

/** Số nhóm một trang — đếm chỗ dùng (11 bảng) chỉ cho mã của trang này. */
const PAGE_SIZE = 25

/**
 * TAB "CÓ THỂ TRÙNG" của Danh mục vật tư Kho (17/12/2026, bản vẽ
 * https://claude.ai/artifact/GRHDLPDJdwrGHUiM9t7C3o, duyệt Q1–Q5). Trang riêng,
 * chung dải tab với màn danh mục (`tab-vat-tu.ts`).
 *
 * Vì sao: 13–17/12 anh Hào (Kho) xoá tay 257 mã trùng, gõ tìm từng cỡ ("6x25",
 * "6x30") rồi dò bằng mắt. Trang này gom sẵn các mã có thể trùng thành nhóm;
 * tích mã thừa rồi bỏ một lượt qua hộp Ngừng dùng / xoá nhiều mã đang có.
 */
export default async function TrungPage({
  searchParams,
}: {
  searchParams: Promise<{ tang?: string; q?: string; nhom?: string; trang?: string }>
}) {
  const user = await authService.requirePageUser()
  const sp = await searchParams
  const tang = sp.tang === 'co' ? 'co' : 'ten'
  const q = sp.q?.trim() || undefined
  const nhom = sp.nhom?.trim() || undefined

  const canRetire =
    user.role === 'admin' || (await canAction(user, 'warehouse.material.retire'))
  const [res, counts, taxonomy] = await Promise.all([
    canRetire
      ? materialsService.dupGroups(user, {
          tang,
          q,
          nhom,
          trang: Math.max(1, Number(sp.trang) || 1),
          pageSize: PAGE_SIZE,
        })
      : null,
    materialsService.counts(user, { active_only: true }),
    materialTaxonomy(),
  ])

  // Tồn của mã trên trang (cùng view với Tồn kho). Hỏng thì cột để "?".
  const ids = res?.groups.flatMap((g) => g.rows.map((m) => m.id)) ?? []
  const tonRows = ids.length
    ? await stockService.tonCuaMa(user, ids).catch(() => null)
    : []
  const ton = tonRows ? new Map(tonRows.map((t) => [t.material_id, t.on_hand])) : null

  const groups: TrungNhom[] =
    res?.groups.map((g) => ({
      key: g.key,
      ten: g.ten,
      rows: g.rows.map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        spec: m.spec,
        unit: m.unit,
        group_name: m.group_name,
        shelf_location: m.shelf_location,
        created_at: m.created_at,
        usage: m.usage,
        ton: ton ? (ton.get(m.id) ?? 0) : null,
      })),
    })) ?? []

  return (
    <TrungScreen
      canRetire={canRetire}
      groups={groups}
      total={res?.total ?? 0}
      soMa={res?.soMa ?? 0}
      dem={res?.dem ?? { ten: 0, co: 0 }}
      demTab={res?.demTab ?? 0}
      trang={res?.trang ?? 1}
      soTrang={res?.soTrang ?? 1}
      pageSize={PAGE_SIZE}
      tang={tang}
      q={sp.q ?? ''}
      nhom={nhom ?? ''}
      nhomOptions={taxonomy.groups.map((g) => g.name)}
      counts={{
        no_min: counts.noMinStock,
        no_shelf: counts.noShelf,
        all: counts.total,
        off: counts.inactive,
      }}
    />
  )
}
