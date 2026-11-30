import { authService } from '@/modules/core/auth/auth.service'
import { posService } from '@/modules/dept/supply/pos.service'
import { enrichPoList } from '@/modules/dept/supply/po-list.enrich'
import { usersRepo } from '@/modules/core/users/users.repo'
import { suppliersService, isSupplyStaff } from '@/modules/dept/supply/suppliers.service'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { todayIso } from '@/app/(mua-hang)/mua-hang/_data/watch'
import { DonScreen } from './DonScreen'
import { ALL_VIEW, DEFAULT_VIEW, PARAM_KEYS, decodeView } from './views'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { defaultScope, parseScope } from '@/lib/supply-scope'
import { poReviewService } from '@/modules/dept/supply/po-review.service'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Mua hàng · Đơn mua' }

/**
 * KHUÔN C — PHIẾU MUA. Bản dựng lại của `/planning/pos`.
 *
 * Phân tích + quyết định thiết kế nằm ở `docs/mua-hang-phieu-mua.md` — đối
 * chiếu SAP Fiori / Dynamics 365 / Odoo / NetSuite, tám lối mòn đo được của màn
 * cũ, và bản đồ tính năng cũ → mới để kiểm không sót. Đọc file đó trước khi sửa
 * file này.
 *
 * TẦNG SERVER NÀY NẠP Y HỆT MÀN CŨ — cùng truy vấn, cùng trần 1.000, cùng ba
 * lượt gộp (tiền / dòng đã về / lệnh phụ). Không có nguồn số thứ hai: hai màn
 * phải đếm ra cùng một con số, không thì người dùng bỏ cả hai.
 *
 * Khung nhìn giải mã từ URL ở đây để HTML đầu tiên đã đúng — không nháy từ
 * "Tất cả" sang "Đơn của tôi" sau khi hydrate.
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const sp = await searchParams
  const user = await authService.requirePageUser()
  const supplyStaff = await isSupplyStaff(user)
  const canEdit = user.role === 'admin' || supplyStaff
  const canApprove = user.role === 'admin' || (await canAction(user, 'supply.po.approve'))

  const PAGE_CAP = 1000
  const [{ rows: pos }, { rows: suppliers }, lsxs, users] = await Promise.all([
    posService.list(user, { page: 1, page_size: PAGE_CAP }),
    suppliersService.list(user, { active_only: true, page: 1, page_size: 500 }),
    productionRepo.listActive(),
    usersRepo.list(),
  ])
  const manageAny =
    user.role === 'admin' || (await canAction(user, 'supply.po.manage_any'))
  /*
    THANH CHỌN NHIỀU ĐƠN (bản vẽ 5VRuDBQE…, 30/11/2026): bước trưởng phòng xem
    — cùng nguồn trang đơn dùng (`truongPhongCho`). Admin đi đường cũ, không áp.
  */
  const canReassign = manageAny || canApprove
  const [rows, tp, nhanIds] = await Promise.all([
    enrichPoList(pos),
    canEdit && user.role !== 'admin'
      ? poReviewService.truongPhongCho(
          pos.filter((p) => p.status === 'pending_approval').map((p) => p.id),
        )
      : Promise.resolve(null),
    // Người NHẬN bàn giao: nhân sự có quyền làm đơn mua (cùng hàng rào server).
    canReassign
      ? rbacRepo.userIdsWithPermission('supply.member') // action supply.po.manage = perm này
      : Promise.resolve([] as string[]),
  ])
  // Người CẦM đơn (phụ trách, chưa giao ai thì người lập) — cho hàng chip
  // "Người phụ trách". Chỉ người đang cầm ít nhất một đơn trong sổ.
  const ownerIds = new Set(
    pos.map((p) => p.assigned_to ?? p.created_by).filter((x): x is string => !!x),
  )
  const people = users
    .filter((u) => ownerIds.has(u.id))
    .map((u) => ({ id: u.id, name: u.name ?? u.email }))

  /**
   * `?mo=<id>` (và `?view=<id>` cho tương thích với form soạn đơn cũ, vốn
   * redirect về đây sau khi lưu nháp): CUỘN TỚI và TÔ SÁNG đúng dòng đó. Màn
   * cũ đẩy thẳng sang trang chi tiết — người soạn vừa lưu xong đã bị lôi khỏi
   * danh sách; ở đây họ giữ chỗ đứng và thấy đơn mình vừa lưu nằm đâu.
   *
   * Đơn vừa lưu thường là nháp của mình nên nằm trong bộ lọc mặc định; nếu
   * URL không mang bộ lọc nào thì mở CẢ SỔ cho chắc — dòng bị bộ lọc giấu đi
   * thì người dùng tưởng đơn mất.
   */
  const openId = sp.mo ?? sp.view ?? null
  /*
    DANH SÁCH THAM SỐ LẤY TỪ CHÍNH BỘ MÃ HOÁ, không gõ tay.

    Trước 15/09/2026 đây là một mảng gõ cứng, và nó đã lỗi thời hai lần trong
    hai ngày: thiếu `lsx` (thêm 14/09) rồi thiếu `tu`/`den` (thêm 15/09). Hậu
    quả im lặng và khó thấy: bấm chip thì lọc chạy (đổi state, `replaceState`
    không tải lại), nhưng DÁN LINK cho đồng nghiệp hoặc F5 thì tham số bị coi
    là "không có gì lạ" và màn rớt về bộ lọc mặc định — đúng thứ bộ-lọc-trên-
    URL sinh ra để tránh.

    `PARAM_KEYS` suy từ `encodeView` nên thêm bộ lọc mới là tự có mặt ở đây.
  */
  const hasCustom = Object.keys(sp).some((k) => PARAM_KEYS.has(k))
  const initial = hasCustom ? decodeView(sp) : openId ? ALL_VIEW : DEFAULT_VIEW
  /*
    PHẠM VI TỪ ĐỊA CHỈ (27/09/2026). Link ghi rõ ?pham_vi= thì theo; ?toi=1 cũ
    = của tôi. Link mở THẲNG một đơn (?mo=) hoặc mang bộ lọc từ màn khác (NCC,
    lệnh…) thì mở CẢ PHÒNG: người gửi link muốn người nhận thấy đủ — lọc 'của
    tôi' lên trên là giấu đúng đơn họ được chỉ tới.
  */
  const urlScope =
    parseScope(sp.pham_vi) ??
    (sp.toi === '1' ? 'toi' : openId || hasCustom ? 'phong' : null)

  return (
    <DonScreen
      today={todayIso()}
      pos={rows}
      people={people}
      suppliers={suppliers.map((s) => ({ id: s.id, name: s.name }))}
      lsxs={lsxs.map((l) => ({
        id: l.id,
        code: l.code,
        order_codes: l.order_codes,
        customer_name: l.customer_name,
        materials_due_at: l.materials_due_at,
      }))}
      meId={user.id}
      canEdit={!!canEdit}
      truncatedAt={pos.length >= PAGE_CAP ? PAGE_CAP : null}
      initial={initial}
      openId={openId}
      defaultScope={defaultScope({ canApprove })}
      urlScope={urlScope}
      chonPerm={
        canEdit
          ? {
              manageAny,
              approve: canApprove,
              tpToi: tp ? tp.ids.includes(user.id) : undefined,
              daXem: tp ? [...tp.marks.keys()] : [],
              reassign: canReassign,
              nhan: users
                .filter(
                  (u) => u.is_active && u.role !== 'admin' && nhanIds.includes(u.id),
                )
                .map((u) => ({ id: u.id, name: u.name ?? u.email })),
            }
          : undefined
      }
    />
  )
}
