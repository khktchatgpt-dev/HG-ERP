/**
 * SỔ TAY THAO TÁC (action registry) — mô tả TƯỜNG MINH luật authz của từng thao
 * tác được bảo vệ, để /admin/permissions hiển thị "permission khoá việc gì" và
 * "ai làm được gì". Ma trận vai×quyền chỉ nói VAI CÓ PERMISSION NÀO; file này bổ
 * sung 3 tầng vô hình trên ma trận: đọc-mở, tổ hợp AND/OR, và guard theo vai
 * toàn cục.
 *
 * Hiện là NGUỒN MÔ TẢ (Phase A): phải khớp guard trong service. Phase B sẽ để
 * guard đọc thẳng từ đây (assertAction) → hết drift. `actions.test.ts` chặn gõ
 * sai key permission.
 *
 * Điều kiện ROW-LEVEL (chủ sở hữu/tổ/đơn của mình) KHÔNG biểu diễn bằng công
 * thức permission được — ghi ở `rowLevel` để người đọc biết còn ràng buộc dữ liệu.
 */

export type GlobalRole = 'admin' | 'manager' | 'employee'

export type Rule =
  | { kind: 'public' } // mọi nhân viên đã đăng nhập (đọc mở, không gác quyền)
  | { kind: 'perm'; key: string } // hasPermission(key)
  | { kind: 'role'; of: GlobalRole[] } // vai toàn cục users.role (vd admin/manager)
  | { kind: 'allOf'; of: Rule[] } // VÀ
  | { kind: 'anyOf'; of: Rule[] } // HOẶC

export type Action = {
  key: string
  label: string
  domain: string
  rule: Rule
  /** Ràng buộc dữ liệu bổ sung ngoài permission (chủ sở hữu, tổ, đơn của mình…). */
  rowLevel?: string
  /**
   * QUYỀN MẬT (lương, 20/10/2026: "lương chỉ một người là Phụng quản lý, trong phòng kế
   * toán cũng như nhân sự lương là bảo mật"). Quản trị viên KHÔNG tự có — phải được cấp
   * như mọi người; quyền chỉ nằm trên vai `payroll_officer`, không thêm được vào vai khác
   * và vai này không gán qua màn phân quyền (rbac.service).
   */
  mat?: boolean
}

// Builder gọn cho dễ đọc.
const PUBLIC: Rule = { kind: 'public' }
const perm = (key: string): Rule => ({ kind: 'perm', key })
const role = (...of: GlobalRole[]): Rule => ({ kind: 'role', of })
const allOf = (...of: Rule[]): Rule => ({ kind: 'allOf', of })
const anyOf = (...of: Rule[]): Rule => ({ kind: 'anyOf', of })

// Tổ hợp hay lặp: "thành viên phòng X VÀ quyền sửa".
const memberEdit = (member: string, edit: string) => allOf(perm(member), perm(edit))

export const ACTIONS: Action[] = [
  /*
   * ── Góp ý hệ thống (0253) ───────────────────────────────────────────────
   *
   * Viết / xem / trao đổi là PUBLIC (mọi người đăng nhập — luật riêng tư và
   * luật tự sửa kiểm ở feedback.rules). Xử lý (đổi trạng thái, trả lời, tóm
   * tắt tuần, xuất cho AI) = admin hoặc ai có `feedback.manage` (seed: director).
   * Đổi người xác nhận chỉ admin hệ thống.
   */
  {
    key: 'feedback.manage',
    label: 'Xử lý góp ý hệ thống (trạng thái, trả lời, tóm tắt tuần, xuất cho AI)',
    domain: 'feedback',
    rule: anyOf(role('admin'), perm('feedback.manage')),
  },
  {
    key: 'feedback.reviewers.manage',
    label: 'Đổi người xác nhận góp ý',
    domain: 'feedback',
    rule: role('admin'),
  },
  /*
   * ── Máy móc & bảo trì (0270) ────────────────────────────────────────────
   *
   * Xem mọi trang /may-moc và BÁO HỎNG là PUBLIC: tem QR dán trên máy, ai quét
   * cũng phải mở được hồ sơ và báo được. Làm việc của thợ (nhận việc, ghi bảo
   * trì, giờ chạy, hạng mục) = Tổ Cơ điện. Thêm / sửa danh mục máy = Cơ điện
   * hoặc Giám đốc (như bản demo MOCA). Seed: vai `maintenance` (manage, cost),
   * director (approve, cost, tools), warehouse_staff (tools), accounting_staff (cost).
   */
  {
    key: 'assets.asset.edit',
    label: 'Thêm / sửa máy, dụng cụ, nhập từ Excel',
    domain: 'assets',
    rule: anyOf(role('admin'), perm('assets.manage'), perm('assets.approve')),
  },
  {
    key: 'assets.work',
    label: 'Nhận việc sửa, ghi bảo trì, cập nhật giờ chạy, sửa lịch bảo trì',
    domain: 'assets',
    rule: anyOf(role('admin'), perm('assets.manage')),
  },
  {
    key: 'assets.approve',
    label: 'Duyệt sửa chữa vượt hạn mức',
    domain: 'assets',
    rule: anyOf(role('admin'), perm('assets.approve')),
  },
  {
    key: 'assets.tools',
    label: 'Giao / thu hồi dụng cụ cầm tay',
    domain: 'assets',
    rule: anyOf(role('admin'), perm('assets.tools')),
  },
  {
    key: 'assets.cost.view',
    label: 'Xem chi phí bảo trì theo tháng',
    domain: 'assets',
    rule: anyOf(role('admin'), perm('assets.cost')),
  },
  /*
   * ── Kỹ thuật (thư viện SP + BOM) ────────────────────────────────────────
   *
   * HỒ SƠ SẢN PHẨM LÀ KHU DÙNG CHUNG (user chốt 07/08/2026): trang ở `/products`
   * (`src/app/(shared)`), MỌI phòng xem được — hai action `*.view` dưới đây để
   * PUBLIC là vì thế. Quyền SỬA chỉ ba nhóm: Kỹ thuật, Bán hàng, Giám đốc.
   *
   * Cách gác: một permission cho mỗi tầng, KHÔNG kèm `technical.member` nữa.
   *   `technical.edit`     → sửa hồ sơ SP (mã/tên/thông số/đóng gói/tài liệu)
   *   `technical.bom.edit` → sửa định mức (BOM)
   * Trước đây luật là `technical.member AND technical.edit` nên Giám đốc (có
   * technical.edit, không có technical.member) và Bán hàng (có bom.edit, không
   * có technical.edit) đều bị chặn — đúng ý cũ "chỉ phòng Kỹ thuật", sai ý mới.
   * Bỏ `technical.member` KHÔNG mở cửa cho ai khác: chỉ technical_staff,
   * sales_staff và director được seed hai quyền này (0118), phòng khác chỉ xem.
   * Riêng showroom (`technical.sample.*`) vẫn giữ `technical.member` — mẫu vật
   * lý do Kỹ thuật giữ, không nằm trong hồ sơ SP.
   */
  {
    key: 'technical.product.view',
    label: 'Xem thư viện sản phẩm',
    domain: 'technical',
    rule: PUBLIC,
  },
  {
    key: 'technical.bom.view',
    label: 'Xem BOM / định mức',
    domain: 'technical',
    rule: PUBLIC,
  },
  {
    key: 'technical.product.create',
    label: 'Tạo sản phẩm (đầy đủ)',
    domain: 'technical',
    rule: perm('technical.edit'),
  },
  {
    key: 'technical.product.quick_create',
    label: 'Tạo nhanh sản phẩm (từ báo giá/đơn)',
    domain: 'technical',
    // `sales.member` giữ lại làm nhánh riêng: sale tạo nhanh SP ngay trong báo
    // giá/đơn được kể cả khi admin thu hồi `technical.edit` của Bán hàng.
    rule: anyOf(perm('sales.member'), perm('technical.edit')),
  },
  {
    key: 'technical.product.set_image',
    label: 'Đặt ảnh đại diện sản phẩm',
    domain: 'technical',
    rule: anyOf(perm('sales.member'), perm('technical.edit')),
  },
  {
    key: 'technical.product.fill_specs',
    label: 'Bổ sung quy cách SP còn thiếu (từ báo giá)',
    domain: 'technical',
    // Cùng tầm với quick_create: sale khai được các trường này lúc tạo nhanh SP,
    // thì cũng phải điền được cho SP cũ còn trống — nếu không tờ báo giá in ra
    // thiếu quy cách và phải chờ Kỹ thuật. KHÔNG bao gồm mã/tên/BOM.
    rule: anyOf(perm('sales.member'), perm('technical.edit')),
  },
  /*
   * GIÁ THÀNH KẾ HOẠCH (0220) là SỐ RIÊNG của Bán hàng — bí mật công ty (chủ dự
   * án 02/10/2026). KHÔNG đi theo quyền xem SP: chỉ Bán hàng và Ban Giám đốc
   * (đọc ở Tiền theo lệnh) thấy; các cột plan_* không nằm trong `Product` của
   * hồ sơ dùng chung nên API hồ sơ không trả ra.
   *
   * 18/11/2026 chủ dự án thấy cột "Giá bán KH" ở Thư viện SP (mới) của Kỹ thuật:
   * "giá chỉ bên sale thôi" → BỎ nhánh `technical.edit` khỏi cả xem lẫn nạp/sửa
   * (trước đó Kỹ thuật được thấy vì là người lập bảng tính). Kỹ thuật hết thấy
   * cột giá, chip "Chưa giá bán KH", ô giá trên hồ sơ mới và /sales/gia-thanh.
   */
  {
    key: 'technical.plan_cost.view',
    label: 'Xem giá thành kế hoạch của SP',
    domain: 'technical',
    rule: anyOf(perm('sales.member'), perm('exec.tower.view')),
  },
  {
    key: 'technical.plan_cost.manage',
    label: 'Nạp / sửa giá thành kế hoạch của SP',
    domain: 'technical',
    rule: perm('sales.member'),
  },
  {
    key: 'technical.product.update',
    label: 'Sửa sản phẩm',
    domain: 'technical',
    rule: perm('technical.edit'),
  },
  {
    key: 'technical.product.clone',
    label: 'Nhân bản sản phẩm',
    domain: 'technical',
    rule: perm('technical.edit'),
  },
  {
    key: 'technical.product.remove',
    label: 'Xoá sản phẩm',
    domain: 'technical',
    rule: perm('technical.edit'),
    rowLevel: 'Chặn nếu SP đang nằm trong báo giá/đơn/mẫu — dùng "Ngừng dùng".',
  },

  /*
   * KHUÔN NHÔM (0190) — danh mục DÙNG CHUNG ở `/khuon`.
   *
   * XEM mở cho mọi người đã đăng nhập, không gắn `technical.member`: Cung ứng
   * tra để đặt hàng, Sản xuất tra để nhận dạng cây nhôm. Nhốt quyền xem vào
   * phòng Kỹ thuật là hai phòng kia quay lại hỏi qua Zalo — đúng thứ danh mục
   * này sinh ra để thay.
   *
   * THÊM / SỬA (kể cả ảnh mặt cắt, nhật ký): Kỹ thuật + Giám đốc (qua
   * `technical.edit`) VÀ Cung ứng (`supply.member`, user chốt 29/09/2026).
   * Khuôn nằm ở xưởng đùn của NCC — Cung ứng là người mở khuôn mới, trả tiền
   * khuôn, biết khuôn đang ở nhà nào và hư lúc nào; bắt họ nhắn Kỹ thuật sửa hộ
   * là danh mục chậm hơn thực tế đúng một vòng Zalo.
   *
   * XOÁ vẫn chỉ Kỹ thuật: xoá mất cả nhật ký đời khuôn, còn Cung ứng cần gỡ một
   * khuôn thì đổi tình trạng sang "Đã bỏ" là đủ.
   */
  {
    key: 'technical.die.view',
    label: 'Xem danh mục khuôn nhôm',
    domain: 'technical',
    rule: role('admin', 'manager', 'employee'),
  },
  {
    key: 'technical.die.create',
    label: 'Thêm khuôn nhôm',
    domain: 'technical',
    rule: anyOf(perm('technical.edit'), perm('supply.member')),
  },
  {
    key: 'technical.die.update',
    label: 'Sửa hồ sơ khuôn nhôm (thông số, ảnh mặt cắt, nhật ký)',
    domain: 'technical',
    rule: anyOf(perm('technical.edit'), perm('supply.member')),
  },
  {
    key: 'technical.die.remove',
    label: 'Xoá khuôn nhôm',
    domain: 'technical',
    rule: perm('technical.edit'),
    rowLevel:
      'Chặn nếu còn dòng đơn mua / dòng định mức ghi mã này — dùng tình trạng "Đã bỏ".',
  },
  {
    key: 'technical.product.attach_file',
    label: 'Đính tài liệu vào sản phẩm (bản vẽ / BOM / hướng dẫn)',
    domain: 'technical',
    // Cùng tầng với sửa hồ sơ. Gác ở `files.service.assertCanWriteParent`
    // (nhánh parent.kind='product') — trước đây nhánh đó rơi vào mặc định
    // "any signed-in user", tức ai cũng đính được file vào SP.
    rule: perm('technical.edit'),
  },
  {
    key: 'technical.bom.save',
    label: 'Bóc tách / sửa BOM',
    domain: 'technical',
    rule: perm('technical.bom.edit'),
  },
  {
    /*
     * Cung ứng cập nhật định mức VẬT TƯ MUA vào hồ sơ SP (0331 — chủ dự án 24/12/2026:
     * "không có định mức hồ sơ thì cung ứng lên bảng kê cho từng loại và có thể cập
     * nhật vào hồ sơ sản phẩm"). Hẹp hơn `technical.bom.save`, mở đúng hai đường:
     *   · "cập nhật một loại của bảng kê mua vào hồ sơ" (`bangKeVeHoSoService`);
     *   · thêm / sửa / xoá TỪNG DÒNG của nhóm vật tư mua ở tab Định mức hồ sơ SP
     *     (`productsService.addPart / updatePart / removePart` → `gacDongMua`).
     * Khung, gỗ, cụm, lộ trình và các công cụ ghi cả lô (đọc file BOM, dán từ Excel,
     * chép từ SP khác) vẫn cần `technical.bom.save`. Ai sửa được BOM thì sẵn có.
     */
    key: 'technical.bom.save_mua',
    label: 'Sửa định mức vật tư mua ở hồ sơ SP',
    domain: 'technical',
    rule: anyOf(perm('technical.bom.edit'), perm('technical.bom.edit_mua')),
  },
  {
    /*
     * KHOÁ / MỞ KHOÁ hồ sơ SP (0140 — user chốt 13/08/2026). Khoá là tuyên bố
     * "bản này dùng được, đừng sửa nữa"; mở khoá là chuyện có thật khi phát
     * sinh, nên CÙNG một quyền chứ không tách — người khoá được thì cũng chịu
     * trách nhiệm mở.
     *
     * `technical.edit` phủ ĐÚNG hai vai user chốt: phòng Kỹ thuật và Giám đốc
     * (seed 0073 gán `technical.edit` cho cả role `director`). Không thêm perm
     * mới cho một thao tác — actions.test khoá đúng chuyện đó lại.
     */
    key: 'technical.product.lock',
    label: 'Khoá / mở khoá hồ sơ sản phẩm',
    domain: 'technical',
    rule: perm('technical.edit'),
  },
  {
    /*
     * CẬP NHẬT TRẠNG THÁI hồ sơ SP (0145 — Nháp → Rà soát → Duyệt mẫu → Sản
     * xuất → Ngừng dùng). Thay quyền `confirm_sample` của 0141: mốc "đã duyệt
     * mẫu" nay là một chặng của trạng thái chứ không còn nút riêng.
     *
     * Rộng hơn quyền khoá một bậc — khách duyệt mẫu đi qua Bán hàng, nhưng Kỹ
     * thuật mới là bên cầm mẫu, nên cả hai đều chuyển được (`sales.member` HOẶC
     * `technical.edit`, cùng công thức với set_image/fill_specs; Giám đốc có
     * technical.edit nên cũng vào). Lùi chặng bắt ghi lý do — chặn ở service.
     */
    key: 'technical.product.lifecycle',
    label: 'Cập nhật trạng thái hồ sơ sản phẩm',
    domain: 'technical',
    rule: anyOf(perm('sales.member'), perm('technical.edit')),
  },
  {
    key: 'technical.sample.manage',
    label: 'Quản lý mẫu showroom',
    domain: 'technical',
    rule: perm('technical.member'),
  },
  {
    key: 'technical.sample.loan',
    label: 'Ghi sổ mượn mẫu',
    domain: 'technical',
    rule: perm('technical.member'),
  },

  // ── Bán hàng (khách hàng, báo giá, đơn) ──────────────────────────────────
  { key: 'sales.customer.view', label: 'Xem khách hàng', domain: 'sales', rule: PUBLIC },
  {
    key: 'sales.customer.create',
    label: 'Tạo khách hàng',
    domain: 'sales',
    rule: perm('sales.member'),
  },
  {
    key: 'sales.customer.update',
    label: 'Sửa khách hàng',
    domain: 'sales',
    rule: perm('sales.member'),
    rowLevel: 'Sale chỉ sửa KH của mình; GĐ/QL sửa mọi KH.',
  },
  {
    key: 'sales.customer.remove',
    label: 'Xoá khách hàng',
    domain: 'sales',
    rule: perm('sales.member'),
    rowLevel: 'Sale chỉ xoá KH của mình; GĐ/QL mọi KH.',
  },
  { key: 'sales.quote.view', label: 'Xem báo giá', domain: 'sales', rule: PUBLIC },
  {
    key: 'sales.quote.approve',
    label: 'Duyệt / từ chối báo giá',
    domain: 'sales',
    rule: perm('sales.quote.approve'),
  },
  {
    key: 'sales.quote.manage',
    label: 'Lập / chốt / sửa báo giá',
    domain: 'sales',
    rule: perm('sales.member'),
  },
  { key: 'sales.order.view', label: 'Xem đơn hàng', domain: 'sales', rule: PUBLIC },
  {
    key: 'sales.order.manage',
    label: 'Tạo / sửa / huỷ đơn hàng',
    domain: 'sales',
    rule: perm('sales.member'),
  },
  {
    key: 'sales.order.confirm_delivery',
    label: 'Xác nhận giao hàng',
    domain: 'sales',
    rule: anyOf(role('admin', 'manager'), perm('sales.member')),
  },
  {
    /*
     * GHI / GỠ ĐỢT XUẤT (0120). Tách khỏi `sales.order.manage` + chủ đơn
     * (07/10/2026): trước đó chỉ NGƯỜI TẠO đơn ghi được, đơn nạp bằng script
     * (created_by null) thì không nhân viên nào ghi → 0 đợt xuất dù 5 lệnh đã
     * xong. Xuất hàng là việc của phòng, không của riêng người lập đơn.
     */
    key: 'sales.order.ship',
    label: 'Ghi xuất hàng theo đơn',
    domain: 'sales',
    rule: anyOf(role('admin', 'manager'), perm('sales.member')),
  },

  // ── Cung ứng (NCC, bảng giá, PO) ─────────────────────────────────────────
  {
    key: 'supply.supplier.view',
    label: 'Xem nhà cung cấp',
    domain: 'supply',
    rule: PUBLIC,
  },
  {
    key: 'supply.supplier.manage',
    label: 'Quản lý NCC / nhóm hàng',
    domain: 'supply',
    rule: perm('supply.member'),
  },
  {
    key: 'supply.cert.manage',
    label: 'Quản lý chứng chỉ NCC',
    domain: 'supply',
    rule: perm('supply.member'),
  },
  {
    key: 'supply.price.manage',
    label: 'Nhập / sửa bảng giá NCC',
    domain: 'supply',
    rule: perm('supply.member'),
  },
  {
    key: 'supply.po.view',
    label: 'Xem đơn đặt vật tư (PO)',
    domain: 'supply',
    rule: PUBLIC,
  },
  {
    key: 'supply.po.manage',
    label: 'Tạo / sửa / gửi PO',
    domain: 'supply',
    rule: perm('supply.member'),
    rowLevel:
      'Chỉ NGƯỜI PHỤ TRÁCH đơn (assigned_to) sửa/gửi/xoá được — trừ trưởng phòng (supply.lead) và admin. Service enforce.',
  },
  {
    key: 'supply.po.manage_any',
    label: 'Thao tác mọi PO + bàn giao đơn (trưởng phòng)',
    domain: 'supply',
    rule: perm('supply.lead'),
  },
  {
    key: 'supply.po.approve',
    label: 'Duyệt / từ chối PO',
    domain: 'supply',
    rule: perm('supply.po.approve'),
  },
  {
    // 0211 — phí vận chuyển / bốc xếp của đơn mua. Mở cho cả Kế toán như hoá
    // đơn NCC: hoá đơn nhà xe hay tới tay Kế toán trước.
    key: 'supply.po_cost.manage',
    label: 'Ghi / huỷ phiếu chi phí mua hàng (vận chuyển, bốc xếp)',
    domain: 'supply',
    rule: anyOf(perm('supply.member'), perm('accounting.member')),
  },

  {
    // 0213 — sổ sự cố giao hàng của đơn mua. Kho thấy hàng sai trước, Cung
    // ứng là người đi nói với NCC — cả hai ghi / đóng được.
    key: 'supply.po_issue.manage',
    label: 'Ghi / đóng sự cố giao hàng của đơn mua',
    domain: 'supply',
    rule: anyOf(perm('supply.member'), memberEdit('warehouse.member', 'warehouse.edit')),
  },

  // ── Kho (vật tư, tồn, nhập/xuất) ─────────────────────────────────────────
  {
    key: 'warehouse.material.view',
    label: 'Xem vật tư / tồn kho',
    domain: 'warehouse',
    rule: PUBLIC,
  },
  {
    key: 'warehouse.material.create',
    label: 'Tạo vật tư mới',
    domain: 'warehouse',
    // Cả phòng Cung ứng thêm được mã (05/10/2026, chủ dự án duyệt) — không chỉ
    // người được gán lẻ quyền `warehouse.material.create` như trước.
    rule: anyOf(perm('warehouse.material.create'), perm('supply.member')),
  },
  {
    key: 'warehouse.material.update',
    label: 'Sửa mọi trường danh mục vật tư (kể cả trường của Kho)',
    domain: 'warehouse',
    rule: memberEdit('warehouse.member', 'warehouse.edit'),
  },
  {
    // Chia chủ quyền danh mục vật tư (1 danh mục chung, 2 nhóm trường):
    // Cung ứng sửa trường MUA HÀNG (NCC mặc định, VAT, profile giá…) + trường nền;
    // trường TỒN TRỮ (min/max, kệ, barcode, ngừng dùng) vẫn của Kho — service enforce.
    key: 'warehouse.material.update_purchasing',
    label: 'Sửa trường mua hàng của vật tư (Cung ứng)',
    domain: 'warehouse',
    rule: anyOf(perm('supply.member'), memberEdit('warehouse.member', 'warehouse.edit')),
  },
  {
    // NGỪNG DÙNG / DÙNG LẠI / XOÁ MÃ CHƯA DÙNG (05/10/2026, chủ dự án duyệt bản
    // vẽ Bản 11): mở cho cả phòng Cung ứng cạnh Kho. Trước đó Cung ứng xoá được
    // chỉ nhờ vai Kho gán TẠM 01/10 — gỡ vai là mất quyền. Mã ĐÃ dùng thì không
    // ai xoá được (service chặn theo `materialsRepo.usage`), chỉ ngừng dùng.
    key: 'warehouse.material.retire',
    label: 'Ngừng dùng / dùng lại / xoá mã vật tư chưa dùng',
    domain: 'warehouse',
    rule: anyOf(perm('supply.member'), memberEdit('warehouse.member', 'warehouse.edit')),
  },
  {
    // NHÓM / NHÓM PHỤ VẬT TƯ là công cụ làm việc hằng ngày của Cung ứng (user chốt
    // 03/09/2026: "không để admin quản lí phần này"). Trước đó nhóm chính chỉ
    // thêm được ở /admin/catalogs (role admin) nên 14 nhóm đứng im từ 07/2026
    // trong khi 107 nhóm phụ gõ tự do mục dần. Mở cho Cung ứng + Kho; admin vẫn
    // sửa được ở khu admin như cũ.
    key: 'warehouse.material.group_manage',
    label: 'Thêm / đổi tên / gộp / xoá nhóm và nhóm phụ vật tư',
    domain: 'warehouse',
    rule: anyOf(perm('supply.member'), memberEdit('warehouse.member', 'warehouse.edit')),
  },
  {
    key: 'warehouse.stock.write',
    label: 'Ghi phiếu nhập / xuất tồn',
    domain: 'warehouse',
    rule: memberEdit('warehouse.member', 'warehouse.edit'),
  },
  {
    // Kiểm kê có duyệt (0157): quản lý Kho duyệt chênh lệch mới áp sổ. Rule
    // trùng stock.write NHƯNG là action riêng — service còn chặn TỰ DUYỆT
    // biên bản mình lập (trừ admin), và sau này siết người duyệt không phải sửa
    // chỗ gọi.
    key: 'warehouse.stocktake.approve',
    label: 'Duyệt biên bản kiểm kê (áp chênh lệch vào tồn)',
    domain: 'warehouse',
    rule: memberEdit('warehouse.member', 'warehouse.edit'),
  },
  {
    // 0305 — PHỤ TRÁCH NHÓM VẬT TƯ (24/11/2026, chủ dự án: "thủ kho phân bổ").
    // Thủ kho = thành viên Kho có vai `manager`; nhân viên Kho chỉ xem. Không cần
    // seed quyền mới: anh Hào (wh1) đã là manager + warehouse.member.
    key: 'warehouse.keeper.manage',
    label: 'Phân nhóm vật tư cho nhân viên Kho',
    domain: 'warehouse',
    rule: anyOf(role('admin'), allOf(perm('warehouse.member'), role('manager'))),
  },
  {
    // 0297 — chốt kỳ sổ kho (B2, Q2 duyệt 13/11/2026): Kế toán trưởng (vai
    // `chief_accountant`). Ai vào khu Kho cũng XEM được danh sách kiểm (B1); chỉ
    // người có quyền này thấy ô tích + nút Chốt.
    key: 'warehouse.period.close',
    label: 'Chốt kỳ sổ kho',
    domain: 'warehouse',
    rule: perm('warehouse.period.close'),
  },
  {
    // 0236 — "Giấy đề nghị mua vật tư" của Kho: lập, sửa nháp, gửi / rút / huỷ.
    // Duyệt là việc của lãnh đạo (Đ2, action riêng).
    key: 'warehouse.request.manage',
    label: 'Lập / gửi đề nghị mua vật tư',
    domain: 'warehouse',
    rule: memberEdit('warehouse.member', 'warehouse.edit'),
  },
  {
    // 0236 · Đ2 (Q1 duyệt 13/10/2026): người duyệt đề nghị mua = người đang duyệt
    // ĐƠN MUA (ban giám đốc) — một người duyệt là đủ. Service còn chặn tự duyệt
    // phiếu mình đề nghị (trừ admin).
    key: 'warehouse.request.approve',
    label: 'Duyệt / từ chối đề nghị mua vật tư',
    domain: 'warehouse',
    rule: perm('supply.po.approve'),
  },

  // ── Sản xuất (thiết kế lại theo VAI 0084: KH / thống kê / tổ trưởng / QĐ) ─
  {
    key: 'production.lsx.view',
    label: 'Xem LSX / bảng tiến độ',
    domain: 'production',
    rule: PUBLIC,
  },
  {
    key: 'production.lsx.issue',
    label: 'Phát / gửi lại LSX',
    domain: 'production',
    rule: perm('production.lsx.issue'),
  },
  {
    key: 'production.lsx.approve',
    label: 'Duyệt / từ chối LSX',
    domain: 'production',
    rule: perm('production.lsx.approve'),
  },
  {
    /*
     * CHỐT LẠI ĐỊNH MỨC của lệnh (0142). Định mức được chụp tự động lúc duyệt
     * lệnh và từ đó đứng yên; thao tác này là đường DUY NHẤT để lệnh đang chạy
     * ăn theo BOM mới sau khi Kỹ thuật sửa hồ sơ — nên phải có người bấm, có
     * ghi vết, không tự động.
     *
     * Gác bằng `production.plan.manage` chứ không phải `lsx.issue`: người quyết
     * "lệnh này mua theo định mức nào" là Kế hoạch/Cung ứng + Giám đốc, không
     * phải người soạn tờ lệnh bên Sales.
     */
    key: 'production.lsx.bom_resnap',
    label: 'Chốt lại định mức cho lệnh (theo BOM mới)',
    domain: 'production',
    rule: perm('production.plan.manage'),
  },
  {
    key: 'production.plan.manage',
    label: 'Kế hoạch SX: lộ trình + giao tổ + hạn + ưu tiên',
    domain: 'production',
    // manager = quản đốc điều phối tại xưởng (0086 siết director theo phòng
    // BGĐ nên không đi qua vai director nữa).
    rule: anyOf(role('admin', 'manager'), perm('production.plan.manage')),
  },
  {
    key: 'production.shaping.manage',
    label: 'Định hình bảng chi tiết (thống kê, từ BOM Kỹ thuật)',
    domain: 'production',
    rule: perm('production.components.edit'),
  },
  {
    key: 'production.entries.record',
    label: 'Nhập sổ số liệu sản xuất',
    domain: 'production',
    rule: perm('production.output.record'),
    rowLevel: 'Xoá dòng đã ghi: người tạo hoặc GĐ/QL; lệnh đã đóng thì khoá.',
  },
  {
    key: 'production.progress.track',
    label: 'Báo hoàn thành LSX / xác nhận nhận vật tư',
    // 0175: thêm lối GĐ/QL vì quyền này vừa được gỡ khỏi vai nền xưởng (thống
    // kê không được tự hoàn thành lệnh) — quản đốc là vai toàn cục `manager`,
    // không mang vai `director` nên phải mở tường minh.
    domain: 'production',
    rule: anyOf(role('admin', 'manager'), perm('production.progress.track')),
  },
  {
    key: 'production.outsource.record',
    label: 'Ghi giao / nhận gia công ngoài',
    domain: 'production',
    rule: perm('production.outsource.record'),
    rowLevel: 'Xoá dòng đã ghi: người tạo hoặc GĐ/QL.',
  },
  {
    // Bàn giao NỘI BỘ vào tổ (0090) — cùng người ghi sổ sản lượng nên dùng lại
    // permission production.output.record, không thêm quyền mới.
    key: 'production.transfers.record',
    label: 'Ghi bàn giao phôi/WIP vào tổ',
    domain: 'production',
    rule: perm('production.output.record'),
    rowLevel: 'Xoá dòng đã ghi: người tạo hoặc GĐ/QL.',
  },
  // Hai thao tác chốt / mở sổ ngày (production.daylock.*) đã gỡ 08/12/2026 cùng màn
  // "Sổ ngày & chốt sổ" — ghi là vào sổ, sai thì sửa phiếu. Dòng quyền trong DB (0073,
  // 0175, 0205) còn nguyên, chỉ không còn thao tác nào đọc tới.
  {
    // CẤU HÌNH CÔNG ĐOẠN (B1, 0287 — docs/san-xuat-cau-hinh-thiet-ke.md): bậc
    // đếm chi tiết/cụm/bộ, ô lõi, tổ phụ trách, ô riêng, mã lỗi. Là bàn điều
    // khiển của xưởng nên trao cho quản đốc (production.progress.track) cùng
    // manager/admin — không mượn system.catalogs.manage (admin-only) kẻo mỗi
    // lần thêm một ô lại phải gọi quản trị viên.
    // 21/12/2026 (Q1 bản vẽ dựng lại Cấu hình công đoạn, chủ dự án duyệt): THỐNG KÊ
    // cũng sửa được — người ghi sổ (`production.output.record`) là người gặp hàng mới
    // cần công đoạn mới (dán giấy hàng GIGA); hai tài khoản quản lý SX chưa đăng nhập
    // lần nào nên trước đó chỉ quản trị làm được. Đổi "Đếm bằng" của công đoạn đã có
    // phiếu thì KHÔNG AI làm được (Q2, `lyDoKhoaDem`) — đó mới là chỗ chạm sổ cũ.
    key: 'production.stage.configure',
    label: 'Cấu hình công đoạn (đếm bằng gì, tổ, ô nhập, mã lỗi)',
    domain: 'production',
    rule: anyOf(
      role('admin', 'manager'),
      perm('production.progress.track'),
      perm('production.output.record'),
    ),
  },
  {
    key: 'production.team.board',
    label: 'Xem bảng việc của tổ',
    domain: 'production',
    rule: perm('production.team.manage'),
  },

  // ── Nhân sự (nghỉ phép) ──────────────────────────────────────────────────
  {
    key: 'hr.leave.create',
    label: 'Tạo đơn nghỉ phép',
    domain: 'hr',
    rule: PUBLIC,
    rowLevel: 'Chỉ tạo đơn cho chính mình.',
  },
  {
    key: 'hr.leave.list_all',
    label: 'Xem tất cả đơn nghỉ',
    domain: 'hr',
    rule: perm('hr.member'),
  },
  {
    key: 'hr.leave.decide',
    label: 'Duyệt / từ chối đơn nghỉ',
    domain: 'hr',
    rule: perm('hr.leave.decide'),
  },
  {
    key: 'hr.leave.cancel',
    label: 'Huỷ đơn nghỉ',
    domain: 'hr',
    rule: PUBLIC,
    rowLevel: 'Chỉ huỷ đơn của mình (admin huỷ mọi đơn).',
  },

  // ── Nhân sự (chấm công) ──────────────────────────────────────────────────
  {
    key: 'hr.attendance.view',
    label: 'Xem bảng công',
    domain: 'hr',
    rule: perm('hr.member'),
  },
  {
    key: 'hr.attendance.pull',
    label: 'Kéo lượt quẹt từ máy chấm công',
    domain: 'hr',
    rule: perm('hr.member'),
  },
  {
    key: 'hr.attendance.employee_edit',
    label: 'Sửa danh sách nhân viên chấm công (họ tên, bộ phận, ca, ghép mã máy)',
    domain: 'hr',
    rule: perm('hr.member'),
  },
  {
    key: 'hr.attendance.adjust',
    label: 'Gửi điều chỉnh chấm công (bổ sung lượt, nghỉ có lý do, bỏ qua lượt)',
    domain: 'hr',
    rule: perm('hr.member'),
  },
  {
    key: 'hr.attendance.adjust_decide',
    label: 'Duyệt / từ chối điều chỉnh chấm công',
    domain: 'hr',
    rule: perm('hr.attendance.adjust_decide'),
  },
  {
    // Cách tính công B2 (0243): Kế toán sửa hệ số lương; director được seed thêm.
    key: 'hr.calc.rates_edit',
    label: 'Sửa hệ số lương trong Cách tính công',
    domain: 'hr',
    rule: anyOf(perm('accounting.member'), perm('hr.calc.rates_edit')),
  },
  {
    key: 'hr.calc.rules_edit',
    label: 'Sửa khung giờ và quy tắc tính công',
    domain: 'hr',
    rule: anyOf(perm('hr.member'), perm('hr.calc.rules_edit')),
  },
  {
    // Kỳ công B3 (0244): chốt kỳ — director seed; admin gán thêm cho Trưởng phòng Nhân sự.
    key: 'hr.period.close',
    label: 'Chốt kỳ công',
    domain: 'hr',
    rule: perm('hr.period.close'),
  },
  {
    key: 'hr.period.reopen_decide',
    label: 'Duyệt mở lại kỳ công đã chốt',
    domain: 'hr',
    rule: perm('hr.period.reopen_decide'),
  },
  {
    // Thông tin cá nhân trên hồ sơ nhân viên B2b (0249): Nhân sự có sẵn; director seed (Q5).
    key: 'hr.employee.private',
    label: 'Xem và sửa thông tin cá nhân nhân viên',
    domain: 'hr',
    rule: anyOf(perm('hr.member'), perm('hr.employee.private')),
  },
  {
    // Hồ sơ lương B4 (0245). MẬT từ 0255: không còn đi kèm phòng Kế toán / Giám đốc,
    // chỉ vai "Quản lý lương". Gồm cả số tài khoản ngân hàng, lương trong hợp đồng.
    key: 'hr.payroll.profile',
    label: 'Xem và sửa hồ sơ lương nhân viên',
    domain: 'hr',
    rule: perm('hr.payroll.profile'),
    mat: true,
  },
  {
    // Bảng lương B5 (0246): tính · gửi · chi. MẬT từ 0255 (như hồ sơ lương).
    key: 'hr.payroll.run',
    label: 'Tính, gửi duyệt và chi bảng lương',
    domain: 'hr',
    rule: perm('hr.payroll.run'),
    mat: true,
  },
  {
    key: 'hr.payroll.approve',
    label: 'Duyệt bảng lương',
    domain: 'hr',
    rule: perm('hr.payroll.approve'),
  },

  // ── Kế toán (hoá đơn) ────────────────────────────────────────────────────
  {
    key: 'accounting.invoice.view',
    label: 'Xem hoá đơn',
    domain: 'accounting',
    rule: perm('accounting.member'),
  },
  {
    key: 'accounting.invoice.manage',
    label: 'Tạo / sửa hoá đơn',
    domain: 'accounting',
    rule: perm('accounting.member'),
  },
  /*
   * HOÁ ĐƠN NCC (0188) mở cho CẢ HAI PHÒNG, khác `accounting.invoice.*` ở trên.
   *
   * Hoá đơn GTGT đi kèm hàng (điều khoản mặc định trên đơn mua ghi vậy), nên
   * Cung ứng là người CẦM tờ giấy trước; còn sổ công nợ là sổ của Kế toán. Bắt
   * một bên chờ bên kia thì tờ hoá đơn nằm trên bàn không ai nhập.
   *
   * Mở trước, siết sau: nới quyền thì dễ, thu quyền đã phát ra thì phải đi giải
   * thích với người đang dùng. Muốn chỉ Kế toán nhập thì bỏ `supply.member`
   * khỏi `manage` — một dòng, không migration.
   */
  {
    key: 'accounting.supplier_invoice.view',
    label: 'Xem hoá đơn nhà cung cấp',
    domain: 'accounting',
    rule: anyOf(perm('accounting.member'), perm('supply.member')),
  },
  {
    key: 'accounting.supplier_invoice.manage',
    label: 'Nhập / sửa hoá đơn nhà cung cấp',
    domain: 'accounting',
    rule: anyOf(perm('accounting.member'), perm('supply.member')),
    rowLevel: 'Hoá đơn đã vào sổ (posted) chỉ sửa được sau khi mở lại.',
  },
  {
    key: 'accounting.payable.view',
    label: 'Xem công nợ NCC',
    domain: 'accounting',
    rule: perm('accounting.member'),
  },
  /*
   * SỐ HOÁ ĐƠN NCC TRÊN PHIẾU NHẬP (0306, Q1 duyệt 26/11/2026): Kho ghi lúc
   * nhận nếu hoá đơn đi kèm hàng, Kế toán ghi bù ở Công nợ NCC. Quyền này CHỈ
   * chạm ba ô hoá đơn — không đổi tồn, không sửa phiếu — nên vẫn đúng chốt
   * "Kế toán chỉ giám sát Kho" (26/11).
   */
  {
    key: 'accounting.receipt_invoice.write',
    label: 'Ghi số hoá đơn NCC lên phiếu nhập kho',
    domain: 'accounting',
    rule: anyOf(
      perm('accounting.member'),
      memberEdit('warehouse.member', 'warehouse.edit'),
    ),
  },
  {
    key: 'accounting.payable.manage',
    label: 'Ghi / xoá thanh toán NCC',
    domain: 'accounting',
    rule: perm('accounting.member'),
    rowLevel: 'Xoá: người ghi hoặc Ban quản lý.',
  },
  /*
   * TỶ GIÁ (0219): bảng của Kế toán. Cung ứng xem được (đơn USD của họ quy VND
   * theo bảng này), nhưng chỉ Kế toán nhập — một nguồn tỷ giá, một người chịu.
   */
  {
    key: 'accounting.fx.view',
    label: 'Xem bảng tỷ giá',
    domain: 'accounting',
    rule: anyOf(perm('accounting.member'), perm('supply.member')),
  },
  {
    key: 'accounting.fx.manage',
    label: 'Nhập / sửa tỷ giá, gán tỷ giá cho chứng từ',
    domain: 'accounting',
    rule: perm('accounting.member'),
    rowLevel: 'Dòng đã có chứng từ dùng thì khoá sửa — thêm ngày mới.',
  },

  // ── Ban Giám Đốc ─────────────────────────────────────────────────────────
  {
    key: 'exec.tower.view',
    label: 'Xem tháp điều hành',
    domain: 'exec',
    rule: perm('exec.tower.view'),
  },
  {
    key: 'exec.approvals.view',
    label: 'Xem lịch sử phê duyệt',
    domain: 'exec',
    rule: perm('exec.approvals.view'),
  },
  {
    // Ngưỡng "giá trị lớn" quyết định phiếu nào được ký nhanh hàng loạt, phiếu
    // nào bắt mở ra đọc. Đó là luật của người KÝ, nên gắn theo quyền ký chứ
    // không nhét vào `system.settings.manage` — Giám đốc không cần (và không
    // nên có) chìa khoá cấu hình hệ thống để chỉnh ngưỡng của chính mình.
    key: 'exec.threshold.manage',
    label: 'Đặt ngưỡng giá trị lớn khi ký',
    domain: 'exec',
    rule: perm('exec.approvals.view'),
  },

  // ── Quản trị hệ thống (dùng vai users.role='admin', chưa gắn permission) ──
  {
    key: 'system.users.manage',
    label: 'Quản lý người dùng',
    domain: 'system',
    rule: role('admin'),
    rowLevel: 'Không tự đổi vai/khoá/xoá chính mình.',
  },
  {
    key: 'system.departments.manage',
    label: 'Quản lý phòng ban',
    domain: 'system',
    rule: role('admin'),
  },
  {
    key: 'system.catalogs.manage',
    label: 'Quản lý danh mục dùng chung',
    domain: 'system',
    rule: role('admin'),
  },
  {
    key: 'system.settings.manage',
    label: 'Quản lý cấu hình hệ thống',
    domain: 'system',
    rule: role('admin'),
  },
  {
    key: 'system.rbac.manage',
    label: 'Quản trị phân quyền (trang này)',
    domain: 'system',
    rule: role('admin'),
  },

  // ── Công việc (ACL riêng theo quan hệ giao/nhận, không qua permission) ────
  {
    key: 'task.assign',
    label: 'Giao việc cho người khác',
    domain: 'task',
    rule: role('admin', 'manager'),
  },
  {
    key: 'task.manage',
    label: 'Sửa / xoá / duyệt việc',
    domain: 'task',
    rule: role('admin', 'manager'),
    rowLevel: 'Chỉ quản lý ĐÃ giao việc đó; việc tự-tạo thì người tạo tự sửa.',
  },
  {
    key: 'task.view',
    label: 'Xem việc',
    domain: 'task',
    rule: PUBLIC,
    rowLevel: 'Người giao / người nhận / quản lý cùng phòng của việc đó.',
  },
]

/** Đánh giá luật với tập quyền + vai toàn cục của user. KHÔNG gồm admin-bypass. */
export function evalRule(
  rule: Rule,
  ctx: { role: GlobalRole; has: (key: string) => boolean },
): boolean {
  switch (rule.kind) {
    case 'public':
      return true
    case 'perm':
      return ctx.has(rule.key)
    case 'role':
      return rule.of.includes(ctx.role)
    case 'allOf':
      return rule.of.every((r) => evalRule(r, ctx))
    case 'anyOf':
      return rule.of.some((r) => evalRule(r, ctx))
  }
}

/** true nếu user LÀM ĐƯỢC thao tác (admin bypass toàn quyền). */
export function canDo(
  action: Action,
  ctx: { role: GlobalRole; has: (key: string) => boolean },
): boolean {
  if (ctx.role === 'admin') return true
  return evalRule(action.rule, ctx)
}

/** Mọi permission key mà registry tham chiếu (cho test kiểm khớp seed). */
export function referencedPermissionKeys(): string[] {
  const keys = new Set<string>()
  const walk = (r: Rule) => {
    if (r.kind === 'perm') keys.add(r.key)
    else if (r.kind === 'allOf' || r.kind === 'anyOf') r.of.forEach(walk)
  }
  for (const a of ACTIONS) walk(a.rule)
  return [...keys]
}
