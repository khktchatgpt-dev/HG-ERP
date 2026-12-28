/**
 * Workspace registry — 1 nơi định nghĩa mọi workspace.
 *
 * Thêm/sửa workspace = sửa file này. Sidebar, dashboard, theme, redirect,
 * và permissions đều đọc từ đây.
 */

// Nguồn DUY NHẤT của union role: users.repo (UserRole). `import type` bị xoá lúc
// biên dịch nên client import workspaces.config không kéo theo runtime users.repo.
import type { UserRole } from '@/modules/core/users/users.repo'
export type Role = UserRole

/**
 * Năng lực nghiệp vụ theo PHÒNG (không suy được từ role) — dùng để lọc menu.
 * Server tính qua `resolveNavCapabilities` (workspaces/access.ts) rồi truyền
 * vào resolveNavSections. Ví dụ: 'production.shaping' = được định hình bảng
 * chi tiết (thống kê xưởng) — tổ trưởng cùng role employee nhưng không có.
 */
export type NavCapability =
  /** Toàn cảnh điều phối — quản đốc/GĐ/Kế hoạch/Cung ứng + người xem chéo. */
  | 'production.overview'
  /** Kế hoạch SX (lộ trình + giao tổ + hạn + ưu tiên) — Trưởng phòng Kế hoạch. */
  | 'production.plan'
  /** Định hình bảng chi tiết từ BOM Kỹ thuật — Thống kê xưởng. */
  | 'production.shaping'
  /** Nhập sổ số liệu / gia công — bộ phận sản xuất (thống kê). */
  | 'production.record'
  /** Thành viên tổ xưởng — thấy màn "Việc của tổ" (tổ trưởng, mobile). */
  | 'production.team'
  /** Có quyền DUYỆT ĐƠN MUA (`supply.po.approve`) — thấy "Chờ tôi ký" bên Mua hàng. */
  | 'supply.approve'
  /**
   * TRƯỞNG PHÒNG CUNG ỨNG (`supply.lead`, không tính admin) — thấy "Chờ tôi xem":
   * xem đơn trước khi lên bàn Giám đốc (05/11/2026).
   */
  | 'supply.review'
  /** Giao được việc (`tasksService.canGive`) — thấy "Việc tôi giao" ở nhóm VIỆC (B2, 05/11/2026). */
  | 'tasks.give'
  /** Có nhận việc (`tasksService.canReceive`) — khối BGĐ không, nên không có "Việc của tôi". */
  | 'tasks.receive'
  /** Xem / sửa HỒ SƠ LƯƠNG (`hr.payroll.profile`) — quyền mật, chỉ vai "Quản lý lương" (0255). */
  | 'hr.payroll'
  /** Cấu hình công đoạn (0287) — quản đốc / manager / admin. */
  | 'production.configure'
  /** Vào được khu Kho (`canEnterWorkspace`) — mục "Báo cáo kho tháng" ở menu Tài chính (13/11/2026). */
  | 'warehouse.view'

export type NavItem = {
  href: string
  label: string
  icon: string
  /**
   * Chỉ sáng khi pathname KHỚP ĐÚNG href — cho trang gốc của một nhóm có trang con
   * cùng tiền tố ('/hr/cham-cong' Tổng quan vs '/hr/cham-cong/luot').
   */
  exact?: boolean
  /** Visible cho role nào. Bỏ trống = mọi role trong workspace này thấy. */
  roles?: readonly Role[]
  /** Ngoài role, còn cần là head của dept? Chỉ có ý nghĩa nếu roles không loại. */
  requireHead?: boolean
  /** Chỉ hiện khi user có năng lực này (lọc theo phòng, xem NavCapability). */
  capability?: NavCapability
  /**
   * Số đếm SỐNG cạnh nhãn (vd "Chờ tôi phê duyệt · 5"). KHÔNG khai trong config
   * tĩnh — server gắn lúc render qua `withNavBadges` (xem workspaces/nav-badges).
   */
  badge?: number
  /**
   * Số đếm này là việc CHẶN (đỏ) hay chỉ hàng đợi (xám). Không khai thì sidebar
   * đoán theo nhãn (`/chờ|duyệt|ký|xử lý/`). Nhóm VIỆC khai tường minh (B2).
   */
  urgent?: boolean
  /** Chữ nhỏ cạnh nhãn, server gắn cùng badge ("1 trễ"). */
  badgeNote?: string
  /**
   * Href có `?muc=`: mục này sáng khi URL KHÔNG mang `muc` (vào từ chuông). Server
   * đặt đúng mục trang sẽ mở mặc định — xem `resolveNavSections` + `lib/nav-active`.
   */
  defaultTab?: boolean
}

export type NavSection = {
  heading: string
  items: readonly NavItem[]
  /**
   * Nhóm GẬP SẴN (Kho "cho người mới", 27/10/2026): việc hằng ngày để mở, sổ
   * sách / báo cáo gập lại — người mới chỉ phải nhìn vài dòng. Nhóm chứa trang
   * đang mở thì tự mở; rail thu gọn (chỉ icon) vẫn bày đủ.
   */
  gap?: boolean
}

export type WorkspaceId =
  | 'sales'
  | 'finance'
  | 'warehouse'
  | 'technical'
  | 'planning'
  | 'qc'
  | 'production'
  // HAI BỀ MẶT (chốt 18/09/2026, thay cách tách theo VAI của 07/2026):
  // `production` = bề mặt VĂN PHÒNG (điều hành + ghi sổ + kế hoạch, nav lọc
  // theo vai), `team` = bề mặt XƯỞNG (tablet, một việc mỗi lần). Xem
  // docs/san-xuat-thiet-ke-giao-dien.md §4 — bốn hệ ERP lớn đều chia theo TƯ
  // THẾ LÀM VIỆC chứ không theo phòng ban.
  | 'team'
  // TÁCH 10/11/2026 (chủ dự án: "tách riêng phần thống kê ra làm khu làm việc
  // riêng, không thể gộp chung được"): `thongke` = bề mặt GHI SỔ của thống kê
  // tổ (ghi sản lượng · giao nhận), rời khỏi `production` (điều hành
  // + kế hoạch). Cùng gia đình SX: vào lẫn nhau, chung một quyền xem chéo.
  | 'thongke'
  | 'hr'
  | 'exec'
  | 'system'

export type WorkspaceConfig = {
  id: WorkspaceId
  label: string
  short: string
  /** Route base. Home dashboard = `${route}/`. */
  route: string
  /**
   * CỬA VÀO — nơi người dùng rơi xuống khi BƯỚC VÀO workspace (đăng nhập, bấm
   * ở ô chuyển phòng). Mặc định là `route`.
   *
   * Tách khỏi `route` vì `route` còn là DẤU NHẬN DẠNG: `resolveWorkspaceFromPath`
   * dựa vào nó để biết một đường dẫn thuộc phòng nào (tô màu, sáng mục menu).
   * Đổi `route` để dời cửa vào là làm cả khu cũ mất danh tính. Cung ứng đang
   * cần đúng việc này: cửa vào đã sang khu Mua hàng mới, nhưng `/planning` vẫn
   * phải là Cung ứng vì nó còn phục vụ.
   */
  home?: string
  /**
   * Đường dẫn PHỤ mà workspace này cũng sở hữu — `resolveWorkspaceFromPath`
   * nhận diện chúng y như `route`.
   *
   * Sinh ra khi gộp ba khu Sản xuất làm một (18/09/2026): `/thongke/*` và
   * `/kehoach-sx/*` vẫn là địa chỉ thật của hàng chục trang đã chạy, nhưng
   * chúng thuộc về khu `production`. Khai ở đây RẺ hơn nhiều so với dời thư
   * mục + `MOVED_PREFIXES`, và giữ nguyên mọi link đã phát ra ngoài.
   */
  altRoutes?: readonly string[]
  /** Tailwind color name — dùng để tô accent bar, badge, hover. */
  accent:
    | 'orange'
    | 'emerald'
    | 'amber'
    | 'sky'
    | 'violet'
    | 'slate'
    | 'red'
    | 'yellow'
    | 'zinc'
    | 'purple'
  /** 2 ký tự viết tắt hiện trong logo box. */
  logoText: string
  /** Sidebar sections. */
  sections: readonly NavSection[]
  /**
   * Đã có UI thực chưa? Chưa ready → login không redirect tự động vào đây,
   * fallback về `/` (dashboard cũ). Chuyển sang `true` khi Phase 3 build xong.
   */
  ready: boolean
  /**
   * Ẩn section "Cá nhân" (tổng quan, kế hoạch, công việc, nghỉ phép, thông báo).
   * Dùng cho System workspace — IT admin không cần các mục cá nhân trong sidebar quản trị.
   */
  hidePersonalSection?: boolean
  /**
   * Menu CHO NGƯỜI MỚI (Kho, 27/10/2026): rail mở chữ sẵn khi người dùng chưa
   * chọn (rail chỉ icon là bắt người mới đoán hình) và gập nhóm "Dùng chung".
   * Ai đã chọn thu gọn thì giữ lựa chọn đó (localStorage).
   */
  menuChoNguoiMoi?: boolean
  // openView đã BỎ (0086): xem chéo workspace giờ cần permission tường minh
  // 'workspace.view.<id>' — xem workspaces/access.ts.
}

// ── Nav "Cá nhân" chung, tự thêm ở đầu mỗi workspace ──────────────────────
// Icon là TÊN trong registry `components/workspace/nav-icons.tsx` (lucide) —
// chuỗi để serialize được qua ranh giới server→client; tên lạ ra chấm tròn.

/**
 * TẠM ẨN mục "Cá nhân" cho TOÀN BỘ workspace (yêu cầu 08/08/2026) — các trang
 * tổng quan/kế hoạch/công việc/nghỉ phép chưa đưa vào dùng, để trên sidebar chỉ
 * gây tò mò bấm nhầm. Muốn bật lại: đổi về `false` (các route vẫn sống, ai có
 * link vẫn vào được — chỉ ẩn khỏi điều hướng).
 */
export const HIDE_PERSONAL_SECTION_GLOBALLY = true

export const PERSONAL_SECTION: NavSection = {
  heading: 'Cá nhân',
  items: [
    { href: '/', label: 'Tổng quan', icon: 'home' },
    { href: '/plan', label: 'Kế hoạch', icon: 'calendar-range' },
    { href: '/phan-cong-viec', label: 'Công việc', icon: 'list-todo' },
    { href: '/hr/leave/mine', label: 'Đơn nghỉ phép', icon: 'calendar-off' },
    { href: '/notifications', label: 'Thông báo', icon: 'bell' },
  ],
} as const

/**
 * NHÓM VIỆC — đứng ĐẦU sidebar của MỌI khu (B2, 05/11/2026, bản vẽ
 * https://claude.ai/artifact/RhpXain2mB7mbatN3kSZuV; chủ dự án: "trên menu làm
 * việc phải có gì đó nổi bật để biết họ có việc được giao").
 *
 * Hai dòng cùng đường dẫn, khác `?muc=`:
 *  - "Việc của tôi · n": n = `mineBoard.summary.doing` (việc bóng ở tôi: chưa làm ·
 *    đang làm · bị trả lại · tạm dừng), ghi chú "k trễ" = `summary.overdue` — đúng
 *    số in trên tab của trang Phân công việc. Mọi người.
 *  - "Việc tôi giao · m": m = `givenBoard.summary.to_approve` (đã báo xong, chờ tôi
 *    duyệt). Chỉ ai giao được việc (`tasks.give`). Việc chưa ai báo KHÔNG đếm đỏ —
 *    bóng đang ở người khác.
 * Đỏ (`urgent`) vì có người đang đợi mình, cùng luật "Chờ tôi xử lý". Số đếm gắn ở
 * `nav-badges.viecBadges` cho mọi khu. Số 0 → không số, dòng vẫn còn.
 */
export const VIEC_SECTION: NavSection = {
  heading: 'Việc',
  items: [
    // Giám đốc không nhận việc (05/11/2026): khối BGĐ không có dòng này.
    {
      href: '/phan-cong-viec?muc=cua-toi',
      label: 'Việc của tôi',
      icon: 'list-todo',
      urgent: true,
      capability: 'tasks.receive',
    },
    {
      href: '/phan-cong-viec?muc=giao',
      label: 'Việc tôi giao',
      icon: 'clipboard-check',
      urgent: true,
      capability: 'tasks.give',
    },
  ],
} as const

/**
 * Nav DÙNG CHUNG — trang không thuộc phòng nào, mọi workspace đều thấy (tự thêm
 * vào cuối sidebar như PERSONAL_SECTION). Đặt ở đây để workspace mới có ngay,
 * khỏi phải nhớ copy vào từng config.
 *
 * `/thu-vien` (hồ sơ + thư viện SP) mở cho mọi phòng xem — chỉ Kỹ thuật / Bán
 * hàng / Giám đốc sửa được (xem `src/app/(shared)` và rbac `actions.ts`).
 */
export const SHARED_SECTION: NavSection = {
  heading: 'Dùng chung',
  // Armchair — công ty làm bàn ghế ngoại thất, thư viện SP chính là ghế.
  items: [
    // "Phân công việc" KHÔNG còn ở đây (05/11/2026, B2): nó là nhóm VIỆC đứng đầu
    // mọi sidebar (`VIEC_SECTION`) — một đích một dòng.
    // Thư viện SP MỚI cho mọi phòng (20/11/2026) — thay `/products` cũ. `exact`
    // để không sáng đôi với "Lệnh SX · hồ sơ SP" (/thu-vien/lenh) của Kỹ thuật.
    { href: '/thu-vien', label: 'Thư viện sản phẩm', icon: 'armchair', exact: true },
    // Góp ý hệ thống (0253) — mọi người viết / xem được, nên ở khu dùng chung.
    { href: '/gop-y', label: 'Góp ý hệ thống', icon: 'messages-square' },
    // "Lệnh SX · hồ sơ SP" (/thu-vien/lenh) là phần riêng của Kỹ thuật — ở nav
    // workspace `technical`, page tự gác.
    // Khuôn nhôm: Kỹ thuật giữ, nhưng Cung ứng tra để đặt hàng và Sản xuất tra
    // để nhận dạng cây nhôm — nên nó ở khu dùng chung, không nhốt trong /technical.
    { href: '/khuon', label: 'Khuôn nhôm', icon: 'shapes' },
  ],
} as const

// ── Config từng workspace ─────────────────────────────────────────────────

export const WORKSPACES: Record<WorkspaceId, WorkspaceConfig> = {
  sales: {
    id: 'sales',
    label: 'Bán hàng',
    short: 'Sales',
    route: '/sales',
    accent: 'orange',
    logoText: 'SL',
    // Đã migrate sang (workspace)/sales — bật để login đưa NV Sales vào workspace.
    ready: true,
    sections: [
      {
        heading: 'Sales',
        items: [
          { href: '/sales', label: 'Trang chủ', icon: 'home' },
          { href: '/sales/customers', label: 'Khách hàng', icon: 'users' },
          { href: '/sales/quotes', label: 'Báo giá', icon: 'file-text' },
          { href: '/sales/orders', label: 'Đơn hàng', icon: 'clipboard-list' },
          // Điền đơn giá hàng loạt (14/08/2026) — 71/71 dòng đơn đang giá 0 nên
          // mọi số tiền của Sale lẫn bảng tin GĐ ra 0. Bỏ mục này khỏi nav khi
          // dữ liệu giá đã đầy; trang vẫn sống cho lần nhập đơn lớn sau.
          {
            href: '/sales/orders/gia',
            label: 'Điền đơn giá',
            icon: 'circle-dollar-sign',
          },
          /*
           * Giá thành kế hoạch (0220): bốn số từ bảng tính giá của Sale, theo
           * SP. Giám đốc đọc nó ở Tiền theo lệnh; Sale nạp ở đây.
           */
          { href: '/sales/gia-thanh', label: 'Tính giá SP', icon: 'chart-column' },
          { href: '/sales/lsx', label: 'Lệnh sản xuất', icon: 'factory' },
          // Kế hoạch xuất hàng (06/10/2026): khách × tháng theo ĐỢT (nhóm lệnh).
          {
            href: '/sales/ke-hoach-xuat',
            label: 'Kế hoạch xuất hàng',
            icon: 'container',
          },
          // Phân tích doanh số (06/10/2026): khách / loại / khung / SP / tháng + lãi KH.
          { href: '/sales/phan-tich', label: 'Phân tích doanh số', icon: 'chart-gantt' },
        ],
      },
      {
        heading: 'Quản lý',
        items: [
          // Đội nhóm / Báo cáo dùng chung trang quản lý (chưa có bản riêng cho Sales).
          { href: '/team', label: 'Đội nhóm', icon: 'users-round', requireHead: true },
          {
            href: '/reports/weekly',
            label: 'Báo cáo',
            icon: 'chart-column',
            roles: ['manager', 'admin'],
          },
        ],
      },
    ],
  },

  finance: {
    id: 'finance',
    label: 'Tài chính - Kế toán',
    short: 'Finance',
    route: '/finance',
    accent: 'emerald',
    logoText: 'KT',
    // Đã migrate sang (workspace)/finance.
    ready: true,
    sections: [
      {
        heading: 'Kế toán',
        items: [
          { href: '/finance', label: 'Trang chủ', icon: 'home' },
          /*
           * CỬA VÀO công nợ là SỔ THEO KỲ, không phải ảnh chụp "tại thời điểm
           * này": chỉ sổ theo kỳ mới chốt được và lên được báo cáo tài chính.
           * Màn ghi thanh toán (`/finance/cong-no-ncc`) vào TỪ đây — cho nó một
           * mục ngang hàng là dựng hai chỗ cùng nói "công nợ" trong một phòng,
           * rồi hai chỗ ra hai con số.
           */
          {
            href: '/finance/so-cong-no',
            label: 'Công nợ NCC',
            icon: 'circle-dollar-sign',
          },
          { href: '/finance/invoices', label: 'Hoá đơn', icon: 'receipt' },
          {
            href: '/ho-so-luong',
            label: 'Hồ sơ lương',
            icon: 'wallet',
            capability: 'hr.payroll',
          },
          {
            href: '/bang-luong',
            label: 'Bảng lương',
            icon: 'receipt',
            capability: 'hr.payroll',
          },
          /*
           * Điều khoản thanh toán là DANH MỤC, không phải chứng từ — nhưng nó
           * đứng riêng ở nav vì đang là chốt chặn: 0/164 NCC khai số ngày, nên
           * 6,578 tỷ công nợ không khoản nào có hạn. Khai xong hết thì mục này
           * gập vào hồ sơ NCC được.
           */
          {
            href: '/finance/dieu-khoan-ncc',
            label: 'Hạn thanh toán',
            icon: 'calendar-check',
          },
          /*
           * Tỷ giá (0219) cũng là DANH MỤC — đứng riêng vì Kế toán là người
           * nhập và vì mọi màn cộng tiền đa tiền tệ (Tiền theo lệnh, Công nợ)
           * đều tựa vào bảng này.
           */
          { href: '/finance/ty-gia', label: 'Tỷ giá', icon: 'arrow-left-right' },
          { href: '/may-moc/chi-phi', label: 'Chi phí bảo trì', icon: 'wrench' },
          /*
           * Đối chiếu hoá đơn ↔ đơn mua KHÔNG đứng riêng ở nav: nó là bước soi
           * chi tiết, vào từ một lệnh hoặc một đơn cụ thể. Cho nó một mục ngang
           * hàng "Hoá đơn" là dựng hai chỗ cùng nói về hoá đơn trong một phòng.
           */
          {
            href: '/finance/theo-lenh',
            label: 'Tiền theo lệnh',
            icon: 'chart-column',
          },
          {
            href: '/finance/bao-cao',
            label: 'Báo cáo mua hàng',
            icon: 'chart-pie',
          },
          /*
           * Q5 rà phân bổ chức năng Kho (13/11/2026): Kế toán trưởng chốt kỳ sổ kho
           * (0297) nhưng làm việc ở khu này — thiếu mục này thì phải đổi khu mới tới.
           * Bấm vào là sang sidebar Kho (Báo cáo tháng nằm dưới layout Kho). Chỉ
           * hiện với người vào được khu Kho, không thì link dội về trang đầu.
           */
          {
            href: '/warehouse/bao-cao',
            label: 'Báo cáo kho tháng',
            icon: 'boxes',
            capability: 'warehouse.view',
          },
        ],
      },
      {
        heading: 'Quản lý',
        items: [
          // Dùng chung trang quản lý (chưa có bản riêng cho Finance).
          { href: '/team', label: 'Đội nhóm', icon: 'users-round', requireHead: true },
          {
            href: '/reports/weekly',
            label: 'Báo cáo',
            icon: 'chart-column',
            roles: ['manager', 'admin'],
          },
        ],
      },
    ],
  },

  warehouse: {
    id: 'warehouse',
    label: 'Kho',
    short: 'Warehouse',
    route: '/warehouse',
    accent: 'amber',
    logoText: 'KH',
    /*
     * DỰNG LẠI TỪNG MÀN MỘT (từ 16/09/2026, `docs/kho-buoc-1-nhap-kho.md`).
     * Khu Kho bị gỡ sạch màn ngày 16/09 (commit 20033fb) sau đợt dựng 31 màn
     * trong 10 giờ mà không ai nghiệm thu giữa chừng. Lần này mỗi bước một
     * màn, chạy thật xong mới thêm mục kế: Nhập → Xuất → Tồn → Danh mục.
     *
     * `home` trỏ thẳng vào màn đầu tiên: KHÔNG dựng trang chủ khu Kho ở bước
     * này — bàn làm việc là màn phụ, dựng sau khi bốn màn chính chạy thật.
     * Mục nav chỉ có thứ ĐÃ CÓ route; để mục trỏ vào route chưa dựng là dẫn
     * người dùng vào 404.
     */
    ready: true,
    // B8a (19/10/2026): vào khu Kho là Bàn làm việc — Hàng về lùi xuống mục thứ hai.
    home: '/warehouse',
    // B2 "Kho cho người mới" (27/10/2026): rail mở chữ sẵn, "Dùng chung" gập.
    menuChoNguoiMoi: true,
    /*
     * B2 "Kho cho người mới" (bản vẽ A https://claude.ai/artifact/QpEkCkMHdMhFhF3WYhEF7z,
     * duyệt Q1 27/10/2026): 5 việc hằng ngày ở trên, sổ sách / báo cáo gập lại.
     * Nhãn theo chữ của thủ kho, đường dẫn giữ nguyên.
     */
    sections: [
      {
        heading: 'Việc hằng ngày',
        items: [
          // B8a → B2: trang đầu "Hôm nay" — exact để không sáng ở mọi trang con.
          { href: '/warehouse', label: 'Hôm nay', icon: 'home', exact: true },
          { href: '/warehouse/nhap', label: 'Nhận hàng', icon: 'arrow-down-to-line' },
          // Sổ MỌI đơn mua đã duyệt trở đi, cả ngoài lệnh + đã về đủ (B1 07/12/2026,
          // bản vẽ 1YfP3gef9pt79kv2j7NM6u, V3: ngay dưới Nhận hàng). exact: trang
          // một đơn `/warehouse/don-mua/[id]` mở từ nhiều nơi, không sáng mục này.
          {
            href: '/warehouse/don-mua',
            label: 'Đơn mua',
            icon: 'file-text',
            exact: true,
          },
          // Trang riêng theo dõi vật tư từng đơn hàng (01/12/2026, bản vẽ
          // 8itZyQ2axRhoGZU59peai1) — thay tab "Theo lệnh" dưới Nhận hàng.
          {
            href: '/warehouse/don-hang',
            label: 'Đơn mua theo lệnh',
            icon: 'folder-kanban',
          },
          // Bước 2 (16/09/2026): xuất theo thực tế lấy, không theo định mức.
          { href: '/warehouse/xuat', label: 'Xuất hàng', icon: 'arrow-up-from-line' },
          // Bước 3 (16/09/2026): tra tồn — màn hay mở nhất sau hai màn việc.
          { href: '/warehouse/ton', label: 'Tồn kho', icon: 'boxes' },
          // B2/B3 nhận hàng (06/12/2026): khu chờ — sai quy cách / hỏng / ngoài đơn chưa rõ,
          // Cung ứng quyết trên sự cố của đơn, Kho mở khoá hoặc trả NCC.
          {
            href: '/warehouse/hang-cho',
            label: 'Hàng chờ xử lý',
            icon: 'triangle-alert',
          },
          // B1 (27/10/2026): gõ số đếm được của vài mã, máy ghi phần thừa/thiếu
          // thành một đợt kiểm kê — trưởng kho đổi tồn ngay.
          {
            href: '/warehouse/cap-nhat-ton',
            label: 'Cập nhật số thực tế',
            icon: 'notebook-pen',
          },
        ],
      },
      /*
       * 16/11/2026 (chủ dự án: "nên làm phần riêng, không nằm trong sổ sách"):
       * danh mục là DỮ LIỆU GỐC Kho giữ (ĐVT · kệ · ngưỡng, thêm mã mới), không phải
       * sổ ghi chép — nhóm riêng, để mở (không gập như Sổ sách).
       */
      {
        heading: 'Danh mục',
        items: [
          // Bước 4 (16/09/2026): danh mục BẢN CỦA KHO — Kho hỏi ĐVT · kệ · ngưỡng.
          { href: '/warehouse/vat-tu', label: 'Danh mục vật tư', icon: 'package' },
          // 24/11/2026 (bản vẽ 27qPqf6o…): thủ kho gán nhóm vật tư cho từng người.
          { href: '/warehouse/phu-trach', label: 'Phụ trách nhóm', icon: 'users' },
        ],
      },
      {
        heading: 'Sổ sách',
        gap: true,
        items: [
          // 23/11/2026 (bản vẽ JG1wTjeF…): "Phiếu đã ghi" trộn mọi loại tách thành
          // hai sổ theo kỳ tháng. Số trên Phiếu nhập = thiếu số phiếu NCC 14 ngày.
          { href: '/warehouse/phieu-nhap', label: 'Phiếu nhập', icon: 'book-open' },
          { href: '/warehouse/phieu-xuat', label: 'Phiếu xuất', icon: 'book-open' },
          // 05/12/2026 (bản vẽ XPaESqZX…): Kho truy vết đã xuất gì cho từng tổ / khoán.
          {
            href: '/warehouse/so-xuat',
            label: 'Sổ xuất theo nơi nhận',
            icon: 'book-open',
          },
          // B7 (19/10/2026): đợt kiểm kê cả nhóm — đếm mù, sổ chốt lúc bắt đầu đếm.
          {
            href: '/warehouse/kiem-ke',
            label: 'Kiểm kê định kỳ',
            icon: 'clipboard-check',
          },
          // B6 (19/10/2026): nhập–xuất–tồn theo kỳ, có giá trị (bình quân gia
          // quyền cả kỳ) — Kho đối chiếu cuối tháng, Kế toán lên sổ 152.
          { href: '/warehouse/bao-cao', label: 'Báo cáo tháng', icon: 'chart-column' },
        ],
      },
      /*
       * Q6 rà phân bổ chức năng (13/11/2026, báo cáo L6Ue1fNS7sDC8Faj7SWC9C): hai mục
       * chưa ai dùng (Đề nghị mua 0 phiếu, Dụng cụ 0 đang giao) gập riêng để Sổ sách chỉ
       * còn sổ. Đưa Đề nghị mua về "Việc" khi Kho khai ngưỡng và có phiếu đầu tiên.
       */
      {
        heading: 'Ít dùng',
        gap: true,
        items: [
          // 0236 (13/10/2026): "Giấy đề nghị mua vật tư" — Kho lập thay tờ giấy
          // chụp gửi Zalo; lãnh đạo duyệt, Cung ứng lập đơn mua từ phiếu.
          { href: '/warehouse/de-nghi', label: 'Đề nghị mua', icon: 'clipboard-list' },
          // Kho giữ kho dụng cụ cầm tay: giao / thu hồi (0270). Bấm vào là sang khu
          // Máy móc (dải tab + hệ giao diện khác) — chấp nhận vì nằm ở nhóm ít dùng.
          { href: '/may-moc/dung-cu', label: 'Dụng cụ theo người', icon: 'wrench' },
        ],
      },
    ],
  },

  technical: {
    id: 'technical',
    label: 'Kỹ thuật',
    short: 'Technical',
    route: '/technical',
    accent: 'sky',
    logoText: 'KT',
    ready: true,
    sections: [
      {
        heading: 'Kỹ thuật',
        items: [
          { href: '/technical', label: 'Trang chủ', icon: 'home' },
          // "Thư viện sản phẩm" (/thu-vien) ở SHARED_SECTION — mọi workspace đều
          // có (20/11/2026). Còn lại màn RIÊNG: lệnh đang chạy thiếu hồ sơ SP.
          { href: '/thu-vien/lenh', label: 'Lệnh SX · hồ sơ SP', icon: 'clipboard-list' },
          { href: '/technical/showroom', label: 'Mẫu showroom', icon: 'store' },
          { href: '/technical/load-cont', label: 'Tính load cont', icon: 'container' },
          // Trang DÙNG CHUNG (/cat-phoi, khu (shared)) — Kỹ thuật lập quy cắt,
          // xưởng cắt theo. Không đưa vào SHARED_SECTION vì Kế toán/Nhân sự
          // không có việc gì ở đó.
          { href: '/cat-phoi', label: 'Quy cắt phôi', icon: 'scissors' },
          {
            href: '/technical/dinh-muc',
            label: 'Sức khoẻ định mức',
            icon: 'heart-pulse',
          },
        ],
      },
    ],
  },

  planning: {
    id: 'planning',
    // Đổi tên 15/08/2026: "Kế hoạch - Cung ứng" → "Cung ứng". Kế hoạch SX đã
    // tách hẳn sang workspace riêng (prodplan /kehoach-sx — 0084/0087) nên tên
    // cũ chỉ còn gây hiểu nhầm. Route /planning giữ nguyên (link/bookmark sống).
    label: 'Cung ứng',
    short: 'Cung ứng',
    route: '/planning',
    /*
      CỬA VÀO ĐÃ DỜI SANG KHU MUA HÀNG MỚI (15/09/2026).

      Đăng nhập hay bấm ô chuyển phòng giờ rơi vào `/mua-hang` — màn "Bàn làm
      việc" dựng bằng kit mới theo Khuôn A của sổ `/design-lab`. Nó là bản GỘP
      của bốn trang cũ (Tổng quan, Chờ tôi xử lý, Vấn đề, Việc cần quyết định),
      đúng như chủ dự án chốt 10/09: bốn trang cho một vai là dashboard kiểu
      web, không hệ ERP nào làm thế.

      VÌ SAO GIỜ MỚI DỜI. Ghi chú 14/09 bên dưới hoãn việc này với lý do "bảy
      trên chín mục còn là trang tạm". Đo lại 15/09: chỉ còn HAI — Yêu cầu mua
      và Hoá đơn NCC — và cả hai đều là trang nói thẳng chưa dựng cùng lý do,
      không phải trang trắng. Chủ dự án chốt tạm bỏ qua, dựng sau.

      `route` GIỮ NGUYÊN `/planning`: nó là dấu nhận dạng, không phải cửa vào.
      Khu cũ đã xoá hẳn 29/09/2026; `route` giữ lại chỉ làm dấu nhận dạng phòng.
    */
    home: '/mua-hang',
    accent: 'violet',
    logoText: 'CƯ',
    ready: true,
    sections: [
      /*
        MỘT SIDEBAR CHO CẢ PHÒNG (16/09/2026 — chủ dự án chốt).

        Từ 14/09 phòng Cung ứng sống với HAI thanh điều hướng: sidebar này
        (240px, theme v3) khi ở `/planning/*`, và một rail 52px riêng khi ở
        `/mua-hang/*`. Hai cây menu khác nhau, hai nếp bấm khác nhau, và mục
        nào nằm ở thanh nào thì phải nhớ — chủ dự án gọi đúng tên: "lẫn lộn".

        Chốt: giữ GIAO DIỆN sidebar cũ (được chấm đẹp hơn), đổi RUỘT sang các
        màn mới. Rail 52px xoá hẳn — đường lùi là `git revert`, không phải nuôi
        song song thêm một tháng nữa.

        Trang cũ `/planning/*` ĐÃ XOÁ HẲN 29/09/2026 — link cũ chuyển hướng ở
        proxy.ts (`MOVED_PREFIXES`). Bản đồ mục cũ →
        màn mới có test canh ở `workspaces.config.test.ts`: gỡ một màn mới mà
        quên đường thay thế thì test đỏ, chứ không phải người dùng phát hiện.
      */
      /*
        XẾP LẠI THEO VÒNG VIỆC CỦA NGƯỜI MUA (B1, 21/11/2026, bản rà
        77oKZUg7NYzErJHCks99hE — chủ dự án: "quá nhiều trang, thông tin rối").
        Một ngày người mua chỉ hỏi bốn câu: việc hôm nay · lệnh còn đặt gì · đơn
        và hàng ở đâu · mua của ai. Nhóm "Mua hàng" giữ các trang trả lời ba câu
        đầu; câu thứ tư ở "Danh mục & tra cứu". Bốn trang đo 30 ngày gần như không
        ai ghi (Kế hoạch mua 0, Soát thay đổi 0, Vận chuyển 0 — từ trước tới nay;
        Hạng mục 6) vào nhóm "Ít dùng" gập sẵn: CHƯA xoá, link cũ vẫn mở.
        Bước sau (cần bản vẽ): B2 gộp Bàn làm việc + Hộp thư thành "Hôm nay",
        B3 gộp NPL theo lệnh + Lệnh sản xuất thành "Cần đặt".
      */
      {
        heading: 'Mua hàng',
        items: [
          // `exact`: mọi trang khu đều nằm dưới `/mua-hang/…` — thiếu nó thì Bàn làm
          // việc sáng đôi cùng mục đang mở (thấy 21/11/2026 khi xếp lại menu).
          { href: '/mua-hang', label: 'Bàn làm việc', icon: 'home', exact: true },
          /*
            CHỜ TÔI XEM (05/11/2026, bản vẽ RcqWLU7F1z33btAR97gZBo) — trưởng
            phòng Cung ứng xem nháp NV lập rồi trình Giám đốc. Số đếm = đúng số
            dòng của hộp (`poReviewService.choXemCount`).
          */
          {
            href: '/mua-hang/cho-xem',
            label: 'Chờ tôi xem',
            icon: 'eye',
            capability: 'supply.review',
          },
          /*
            CHỜ TÔI KÝ (27/09/2026) — MỘT hộp ký chung với Ban Giám đốc
            (execService.signBox), chỉ hiện cho người có quyền duyệt đơn mua
            (chị Thảo). Trước đó chị ký ở màn Đơn mua bằng nút duyệt hàng loạt
            — lách luật "giá trị lớn phải mở ra đọc" của hộp ký Giám đốc.
          */
          {
            href: '/mua-hang/cho-ky',
            label: 'Chờ tôi ký',
            icon: 'stamp',
            capability: 'supply.approve',
          },
          // SỔ đề nghị mua của Kho (Hộp ký H3 · Q27) — tra cứu, KHÔNG đếm: phiếu chờ
          // duyệt chỉ đếm ở "Chờ tôi ký" (một phiếu một con số).
          {
            href: '/duyet/de-nghi',
            label: 'Sổ đề nghị mua',
            icon: 'receipt-text',
            capability: 'supply.approve',
          },
          // Hộp thư đơn mua: bản mới của "Chờ tôi xử lý" — badge giữ nguyên nguồn
          // đếm (`countMyTodos`), chỉ đổi href nó bám vào. Đổi tên từ "Hộp thư việc"
          // 05/11/2026 (B3): đây là việc TRÊN ĐƠN MUA (giục NCC, gửi đơn…), không phải
          // việc được giao — chữ "việc" trùng với "Phân công việc" làm người dùng nhầm.
          {
            href: '/mua-hang/hop-thu',
            label: 'Hộp thư đơn mua',
            icon: 'clipboard-check',
          },
          // LỆNH SẢN XUẤT (đổi tên 11/11/2026, chủ dự án: "trang xem và lấy thông tin
          // lsx nhưng tên đặt sai"). Trước đó menu ghi "Yêu cầu mua" mà đầu trang ghi
          // "Vật tư theo lệnh" — hai tên một màn. URL giữ `/yeu-cau` cho link cũ.
          { href: '/mua-hang/yeu-cau', label: 'Lệnh sản xuất', icon: 'factory' },
          /*
            MỘT CHỖ DUY NHẤT cho câu "lệnh này còn đặt gì" (bản rà 8 bước 9, 26/12/2026).
            Bốn màn từng cùng trả lời câu đó bằng bốn cách tính: NPL theo lệnh, tab Cân đối
            vật tư của trang lệnh, Kế hoạch mua, và khu Vật tư theo lệnh — người mua không
            biết tin màn nào. Nay chỉ còn "Vật tư theo lệnh" trên menu; "NPL theo lệnh"
            (`/mua-hang/npl`, 20/11/2026) và "Kế hoạch mua" (`/mua-hang/bang-ke`, nhóm Ít
            dùng) GỠ KHỎI MENU — trang vẫn mở được bằng địa chỉ cũ, chưa xoá mã.
          */
          // VẬT TƯ THEO LỆNH (22/12/2026, C6): từng sản phẩm của lệnh còn thiếu gì phải
          // đặt, hàng về tới đâu — theo BẢNG KÊ MUA Cung ứng giữ (0329) khi Kỹ thuật chưa
          // có định mức. Đường dẫn cố ý KHÔNG là `/mua-hang/vat-tu-…`: mục sáng theo tiền
          // tố, đặt thế thì mục "Vật tư" sáng đôi.
          {
            href: '/mua-hang/lenh-vat-tu',
            label: 'Vật tư theo lệnh',
            icon: 'clipboard-list',
          },
          { href: '/mua-hang/don', label: 'Đơn mua', icon: 'shopping-cart' },
          // HÀNG VỀ (tên cũ "Theo dõi đơn hàng", 01/10/2026 → đổi 21/11/2026, B1):
          // đơn đã gửi NCC → tới khi hàng về kho, gồm cả chuyến hàng và nhận hàng
          // (người mua lập 62/67 phiếu nhập theo đơn trong 30 ngày). Tên nói đúng câu
          // trang trả lời: "hàng nào về hôm nay, trễ, chưa có ngày". Đầu trang + đường
          // dẫn crumb đổi cùng, không để "hai tên một màn". URL giữ `/theo-doi`.
          { href: '/mua-hang/theo-doi', label: 'Hàng về', icon: 'truck' },
          /*
            HOÁ ĐƠN NCC ĐÃ RỜI KHU CUNG ỨNG (17/09/2026, chủ dự án: "cung ứng
            không quản lí về hoá đơn").

            Mục này vốn chỉ dẫn tới một trang nói "chưa dựng" rồi trỏ tiếp sang
            Kế toán — một dòng nav chiếm chỗ trong sáu dòng nghiệp vụ mà không
            làm được việc gì. Hoá đơn và công nợ là sổ của Kế toán; ai cần thì
            vào khu Tài chính. Đường cũ chuyển hướng ở proxy.ts.
          */
        ],
      },
      {
        heading: 'Danh mục & tra cứu',
        items: [
          // Tra giá nhiều món một lượt (28/10/2026) — đứng đầu nhóm: việc hằng ngày khi mua món mới.
          { href: '/mua-hang/tra-gia', label: 'Tra giá vật tư', icon: 'scale' },
          { href: '/mua-hang/ncc', label: 'Nhà cung cấp', icon: 'building-2' },
          { href: '/mua-hang/vat-tu', label: 'Vật tư', icon: 'package' },
          { href: '/mua-hang/bang-gia', label: 'Bảng giá', icon: 'circle-dollar-sign' },
          // Bộ cột của từng mẫu đơn mua do phòng tự sửa (0333).
          { href: '/mua-hang/mau-don', label: 'Mẫu đơn mua', icon: 'table' },
          // Hai thẻ trong trang: tồn hiện nay · nhập xuất theo kỳ (29/12/2026).
          { href: '/mua-hang/ton', label: 'Tồn kho', icon: 'boxes' },
        ],
      },
      /*
        ÍT DÙNG (B1, 21/11/2026) — gập sẵn, như nhóm cùng tên của Kho. Đo 30 ngày
        tới 20/11: Kế hoạch mua 0 dòng nhu cầu / chọn NCC, Soát thay đổi 0 lần soát,
        Vận chuyển 0 chuyến / 0 phiếu phí (cả ba: 0 từ trước tới nay), Hạng mục 6.
        App không đếm lượt mở trang nên CHƯA xoá — B5 đếm lại sau 30 ngày rồi hỏi.
        Soát thay đổi bỏ số trên menu: gập thì số đó lên đầu nhóm mà không ai xử lý.
      */
      {
        heading: 'Ít dùng',
        gap: true,
        items: [
          // Việc ngoài sản xuất gom nhiều đơn mua (0230) — Xây dựng văn phòng, Dự trữ kho…
          { href: '/mua-hang/hang-muc', label: 'Hạng mục', icon: 'folder-kanban' },
          // "Kế hoạch mua" (`/mua-hang/bang-ke`) gỡ khỏi menu 26/12/2026 — xem chú thích
          // "MỘT CHỖ DUY NHẤT" ở nhóm Mua hàng. Trang Soát thay đổi còn nút mở nó.
          // 02/11/2026 (T1): trang riêng "lệnh nào đổi từ lần soát" — định mức, lệnh
          // SX (và đơn hàng Sale ở T4).
          { href: '/mua-hang/soat', label: 'Soát thay đổi', icon: 'arrow-left-right' },
          // Đơn vị vận chuyển + phiếu phí theo chuyến — TÁCH khỏi Nhà cung cấp
          // (chủ dự án chốt 28/09/2026: "nhà xe không chung với nhà cung cấp").
          { href: '/mua-hang/van-chuyen', label: 'Vận chuyển', icon: 'route' },
        ],
      },
      /*
        Mục "Khu Cung ứng cũ" (cầu tạm về `/planning`) đã gỡ 29/09/2026 cùng
        lúc XOÁ HẲN khu cũ — chủ dự án chốt "xoá hết". Link cũ do `MOVED_PREFIXES`
        ở proxy.ts chuyển sang màn mới.
      */
    ],
  },

  qc: {
    id: 'qc',
    label: 'Kiểm soát chất lượng',
    short: 'QC',
    route: '/qc',
    accent: 'slate',
    logoText: 'QC',
    ready: false,
    sections: [
      {
        heading: 'QC',
        items: [{ href: '/qc', label: 'Trang chủ', icon: 'home' }],
      },
    ],
  },

  production: {
    id: 'production',
    label: 'Sản xuất',
    short: 'Điều hành SX',
    route: '/production',
    altRoutes: ['/thongke', '/kehoach-sx', '/thiet-lap'],
    accent: 'red',
    logoText: 'SX',
    ready: true,
    // BỀ MẶT VĂN PHÒNG của Sản xuất — gộp ba khu cũ (điều hành `/production`,
    // thống kê `/thongke`, kế hoạch `/kehoach-sx`) làm một, 18/09/2026.
    //
    // Vì sao gộp: bốn hệ ERP sản xuất lớn (SAP PP, Dynamics SCM, Odoo MRP,
    // NetSuite) đều KHÔNG chia module theo phòng ban — họ chia theo TƯ THẾ làm
    // việc: văn phòng (màn rộng, nhiều bộ lọc) vs mặt xưởng (tablet, nút to,
    // một việc mỗi lần). Người kiêm nhiệm — thống kê ôm nhiều tổ, quản đốc
    // kiêm kế hoạch — trước phải nhảy ba khu và tự nhớ mình còn nợ gì bên kia.
    // Vai xử bằng `capability` ngay dưới đây, không bằng workspace riêng.
    // Bề mặt XƯỞNG vẫn tách: workspace `team` (/to).
    //
    // NAV ĐÃ VỀ ĐÍCH 6 MỤC + 1 công cụ (18/09/2026, sau khi M1–M5 dựng xong).
    // "Kế hoạch tuần" và "Theo tổ" rút khỏi nav nhưng KHÔNG xoá: chúng là hai
    // LĂNG KÍNH của cùng bộ số, nên đứng làm đường dẫn ngay cạnh khối tương
    // ứng ở màn Tình hình xưởng — đúng chỗ người ta nảy ra nhu cầu xem sâu
    // hơn. Bỏ khỏi nav mà không để đường vào thì là xoá chức năng.
    sections: [
      {
        heading: '1 · Lệnh',
        // MENU XẾP THEO ĐƯỜNG ĐI CỦA MỘT LỆNH (04/11/2026, chủ dự án: "nhìn
        // workspace này rối quá"): bốn nhóm đánh số 1→4 theo thứ tự lệnh chảy
        // qua tay người, tên nhóm nói luôn AI làm. Trước đó bảy nhóm xếp theo
        // loại màn (Điều hành / Ghi sổ / Xem / Kế hoạch / Công cụ / Cấu hình),
        // bước 2 "định hình" không có cửa vào từ menu — phải đi vòng qua Hồ sơ
        // lệnh. Nhóm ít dùng gập sẵn (cơ chế `gap` của Kho).
        items: [
          {
            href: '/production',
            // 10/11/2026: trang đầu thành 'Vào việc' (khuôn A) — Tình hình xưởng là khối dưới.
            label: 'Vào việc',
            icon: 'factory',
            capability: 'production.overview',
          },
          { href: '/thongke/lenh', label: 'Lệnh sản xuất', icon: 'factory', exact: true },
        ],
      },
      {
        // Kế hoạch chuẩn bị lệnh: định hình chi tiết (bảng + lộ trình cụm, hồ sơ
        // SP cập nhật theo) rồi gắn tổ & hạn. Badge "Định hình chi tiết" = lệnh
        // chưa có bảng (nav-badges, cùng hàm trang đích).
        heading: '2 · Kế hoạch chuẩn bị',
        items: [
          {
            href: '/kehoach-sx',
            label: 'Giao tổ & hạn',
            icon: 'calendar-range',
            capability: 'production.plan',
            exact: true,
          },
          {
            href: '/kehoach-sx/chi-tieu',
            label: 'Chỉ tiêu ngày',
            icon: 'list-todo',
            capability: 'production.plan',
          },
        ],
      },
      // Nhóm "3 · Thống kê ghi sổ" (Ghi sản lượng · Giao nhận · Sổ ngày) RỜI
      // sang khu `thongke` 10/11/2026 — thống kê tổ có khu riêng, quản đốc
      // kiêm ghi sổ thì chuyển khu (cùng gia đình SX, không cần quyền thêm).
      {
        // B6 (03/11/2026): sáu bảng báo cáo trên một màn, kỳ tự do.
        heading: '3 · Xem',
        items: [
          // 12/11/2026 (bản vẽ 11/11 tab 3): kg / giờ-người theo công đoạn, tổ, ngày.
          { href: '/thongke/nang-suat', label: 'Năng suất', icon: 'scale' },
          { href: '/thongke/bao-cao', label: 'Báo cáo', icon: 'chart-column' },
        ],
      },
      // THIẾT LẬP (22/12/2026, bản vẽ EQefhMcfPqMFK5B7L6AdUe, duyệt Q1–Q6): định nghĩa
      // công đoạn → gán công đoạn cho sản phẩm. Cùng tên, cùng chỗ (cuối menu, trước
      // Công cụ) ở cả khu Sản xuất lẫn Thống kê — như Dynamics "Setup", Odoo
      // "Configuration". Trang dùng chung `/thiet-lap/*`, sidebar giữ khu người xem
      // đang đứng (`TRANG_CHUNG_SX`).
      {
        heading: 'Thiết lập',
        items: [
          {
            href: '/thiet-lap/cong-doan',
            label: 'Công đoạn',
            icon: 'settings',
            capability: 'production.configure',
          },
          {
            href: '/thiet-lap/lo-trinh',
            label: 'Lộ trình theo SP',
            icon: 'shapes',
            capability: 'production.shaping',
          },
        ],
      },
      {
        // Không nằm trên đường đi của lệnh. Từng GẬP SẴN (04/11) — 21/12/2026 mở ra:
        // chủ dự án tìm chỗ thêm công đoạn "Dán giấy" mà không thấy, vì mục cấu hình
        // nằm trong nhóm gập và chỉ tên "Công đoạn".
        heading: 'Công cụ',
        items: [
          { href: '/cat-phoi', label: 'Quy cắt phôi', icon: 'scissors' },
          // Khu (may-moc) — Tổ Cơ Điện nhận báo hỏng, ghi bảo trì (0270).
          { href: '/may-moc', label: 'Máy móc & bảo trì', icon: 'wrench' },
        ],
      },
    ],
  },

  thongke: {
    id: 'thongke',
    label: 'Thống kê sản xuất',
    short: 'Thống kê SX',
    // Khu của THỐNG KÊ TỔ (10/11/2026, tách khỏi `production`). Menu HAI NHÓM theo
    // việc (08/12/2026, bản vẽ WufCimq4… Bước 2): "1 · Ghi" là chỗ gõ số và xem lại
    // thứ mình vừa gõ, "2 · Xem số" là tra cứu; công cụ ít dùng gập sẵn. Màn "Sổ ngày
    // & chốt sổ" đã gỡ — ghi là vào sổ, sai thì sửa phiếu. Trang dùng chung với khu
    // Sản xuất (Lệnh, Hồ sơ lệnh, Báo cáo) giữ nguyên URL `/thongke/*`; layout chọn
    // sidebar theo khu người xem đang đứng (`khuChoTrangChung`), nên `route`/
    // `altRoutes` ở đây chỉ nhận các trang RIÊNG của ghi sổ — `khuTheoDuongDan` chọn
    // tiền tố DÀI nhất.
    route: '/thongke/ghi',
    altRoutes: [
      '/thongke/giao-nhan',
      '/thongke/gia-cong',
      '/thongke/phieu',
      '/thongke/so-cong-doan',
      '/thongke/dan-so',
    ],
    accent: 'violet',
    logoText: 'TK',
    ready: true,
    sections: [
      {
        heading: '1 · Ghi',
        items: [
          {
            href: '/thongke/ghi',
            label: 'Ghi sản lượng',
            icon: 'notebook-pen',
            capability: 'production.record',
          },
          // "Phiếu đã ghi" (bản vẽ WufCimq4… Bước 3–4, 08/12/2026): tìm phiếu qua nhiều
          // ngày; bấm một phiếu là mở TRANG PHIẾU `/thongke/phieu/<số>` — nơi sửa, xem
          // lịch sử sửa, xoá, in. Màn "Sổ theo ngày" đã gỡ; URL cũ tự chuyển (proxy).
          {
            href: '/thongke/phieu',
            label: 'Phiếu đã ghi',
            icon: 'file-text',
            capability: 'production.record',
          },
        ],
      },
      // GIAO NHẬN theo VIỆC (B1, bản vẽ CDbbzH7ks1jVBwL5srNABj, duyệt Q9 + A5
      // 12/12/2026): nhóm "2 · Giao nhận" là việc phải làm, nhóm "3 · Theo dõi BTP"
      // chỉ xem. Giao hàng · Nhận hàng · Xử lý chênh · Sổ phiếu cùng trang danh sách
      // phiếu, khác `?muc=` (lib/pgt-muc) — tab trên trang ghi lại `muc` nên mục
      // sáng luôn khớp tab. Vào trang không mang `muc` thì "Giao hàng" sáng.
      {
        heading: '2 · Giao nhận',
        items: [
          {
            href: '/thongke/giao-nhan/tong-quan',
            label: 'Việc giao nhận',
            icon: 'tower-control',
            capability: 'production.record',
          },
          {
            href: '/thongke/giao-nhan?muc=giao',
            label: 'Giao hàng',
            icon: 'arrow-up-from-line',
            capability: 'production.record',
            defaultTab: true,
          },
          {
            href: '/thongke/giao-nhan?muc=nhan',
            label: 'Nhận hàng',
            icon: 'arrow-down-to-line',
            capability: 'production.record',
          },
          {
            href: '/thongke/giao-nhan/chenh',
            label: 'Xử lý chênh',
            icon: 'triangle-alert',
            capability: 'production.record',
          },
          // Gia công ngoài (B2, bản vẽ CqEaovg9…, duyệt 18/12/2026): sổ hàng đang ở điểm
          // gia công + ghi phiếu giao / nhận / chuyển điểm + điểm gia công. Số = lâu chưa nhận.
          {
            href: '/thongke/gia-cong',
            label: 'Gia công ngoài',
            icon: 'truck',
            capability: 'production.record',
          },
        ],
      },
      {
        heading: '3 · Theo dõi BTP',
        items: [
          {
            href: '/thongke/giao-nhan/theo-lenh',
            label: 'Theo lệnh',
            icon: 'clipboard-check',
            capability: 'production.record',
          },
          {
            href: '/thongke/giao-nhan/ton',
            label: 'Tồn BTP',
            icon: 'boxes',
            capability: 'production.record',
          },
          {
            href: '/thongke/giao-nhan?muc=lich-su',
            label: 'Sổ phiếu',
            icon: 'history',
            capability: 'production.record',
          },
        ],
      },
      {
        heading: '4 · Xem số',
        items: [
          // 14/11/2026 (bản vẽ CpB5jKcS…): tờ mỗi công đoạn, cả tháng — như sổ Excel thống kê.
          {
            href: '/thongke/so-cong-doan',
            label: 'Sổ công đoạn',
            icon: 'table',
            capability: 'production.record',
          },
          { href: '/thongke/lenh', label: 'Lệnh sản xuất', icon: 'factory', exact: true },
          { href: '/thongke/nang-suat', label: 'Năng suất', icon: 'scale' },
          { href: '/thongke/bao-cao', label: 'Báo cáo', icon: 'chart-column' },
        ],
      },
      // THIẾT LẬP (22/12/2026, bản vẽ EQefhMcfPqMFK5B7L6AdUe, duyệt Q1–Q6): định nghĩa
      // công đoạn → gán công đoạn cho sản phẩm. Cùng tên, cùng chỗ (cuối menu, trước
      // Công cụ) ở cả khu Sản xuất lẫn Thống kê — như Dynamics "Setup", Odoo
      // "Configuration". Trang dùng chung `/thiet-lap/*`, sidebar giữ khu người xem
      // đang đứng (`TRANG_CHUNG_SX`).
      {
        heading: 'Thiết lập',
        items: [
          {
            href: '/thiet-lap/cong-doan',
            label: 'Công đoạn',
            icon: 'settings',
            capability: 'production.configure',
          },
          {
            href: '/thiet-lap/lo-trinh',
            label: 'Lộ trình theo SP',
            icon: 'shapes',
            capability: 'production.shaping',
          },
        ],
      },
      {
        heading: 'Công cụ',
        gap: true,
        items: [
          // 17/11/2026 (bản vẽ TN9FdcN5…): nhập số cũ / số hôm nay bằng một lần dán tờ Excel.
          {
            href: '/thongke/dan-so',
            label: 'Dán sổ Excel',
            icon: 'clipboard-list',
            capability: 'production.record',
          },
          { href: '/cat-phoi', label: 'Quy cắt phôi', icon: 'scissors' },
          { href: '/may-moc', label: 'Máy móc & bảo trì', icon: 'wrench' },
        ],
      },
    ],
  },

  team: {
    id: 'team',
    label: 'Tổ sản xuất',
    short: 'Tổ SX',
    route: '/to',
    accent: 'amber',
    logoText: 'TỔ',
    ready: true,
    // Workspace của TỔ TRƯỞNG/tổ viên (nhãn 0087) — 3 trang gọn thay 1 trang dài.
    sections: [
      {
        heading: 'Tổ của tôi',
        items: [
          { href: '/to', label: 'Việc của tổ', icon: 'hammer' },
          { href: '/to/lenh', label: 'Lệnh đang chạy', icon: 'factory' },
          { href: '/to/qua-trinh', label: 'Quá trình tổ', icon: 'history' },
          { href: '/cat-phoi', label: 'Quy cắt phôi', icon: 'scissors' },
          { href: '/may-moc', label: 'Máy móc & bảo trì', icon: 'wrench' },
        ],
      },
    ],
  },

  hr: {
    id: 'hr',
    label: 'Nhân sự',
    short: 'HR',
    route: '/hr',
    accent: 'yellow',
    logoText: 'HR',
    // Đã migrate sang (workspace)/hr.
    ready: true,
    // Menu 3 nhóm cha theo LOẠI DỮ LIỆU (chủ dự án duyệt 17/10/2026): Nhân sự = danh
    // mục người; Chấm công = sự thật thô máy ghi, không tính gì; Tính công = kết quả
    // có luật + duyệt + chốt — ẨN tới khi chốt luật tính công (câu 21).
    sections: [
      {
        heading: 'Nhân sự',
        items: [
          { href: '/hr', label: 'Trang chủ', icon: 'home' },
          { href: '/hr/nhan-vien', label: 'Hồ sơ nhân viên', icon: 'users' },
          // Trang DÙNG CHUNG (khu (luong)) — Kế toán vào từ menu Tài chính (B4).
          {
            href: '/ho-so-luong',
            label: 'Hồ sơ lương',
            icon: 'wallet',
            capability: 'hr.payroll',
          },
          {
            href: '/bang-luong',
            label: 'Bảng lương',
            icon: 'receipt',
            capability: 'hr.payroll',
          },
          { href: '/hr/leave', label: 'Duyệt nghỉ phép', icon: 'calendar-check' },
          // Nhân sự giao / thu hồi dụng cụ cầm tay cùng Kho — người nghỉ còn giữ đồ (0276).
          { href: '/may-moc/dung-cu', label: 'Dụng cụ theo người', icon: 'wrench' },
        ],
      },
      {
        heading: 'Chấm công',
        items: [
          { href: '/hr/cham-cong', label: 'Tổng quan', icon: 'fingerprint', exact: true },
          {
            href: '/hr/cham-cong/lay-du-lieu',
            label: 'Lấy dữ liệu từ máy',
            icon: 'arrow-down-to-line',
          },
          { href: '/hr/cham-cong/luot', label: 'Lượt quẹt', icon: 'table' },
          {
            // Mã quẹt chưa thuộc hồ sơ nào — tab ở Hồ sơ nhân viên từ 15/12/2026 (thay trang
            // "Mã trên máy & ca"; ca sửa ở hồ sơ).
            href: '/hr/nhan-vien?xem=ma-may',
            label: 'Mã máy chưa ghép',
            icon: 'key-round',
          },
          {
            href: '/hr/cham-cong/co-mat',
            label: 'Có mặt theo tổ',
            icon: 'calendar-range',
          },
          {
            // Giờ theo khung — luật thật của Nhân sự (17/10/2026), thay bảng tổ theo ca.
            href: '/hr/cham-cong/gio-cong',
            label: 'Bảng công',
            icon: 'users-round',
          },
          {
            // B3 (0244): kỳ công — tổ xác nhận, chốt kỳ, mở lại.
            href: '/hr/cham-cong/ky',
            label: 'Kỳ công & chốt',
            icon: 'lock',
          },
          {
            // B2 (0243): bản cách tính theo kỳ — hệ số lương, khung giờ, cách tính theo tổ.
            href: '/hr/cham-cong/cach-tinh',
            label: 'Cách tính công',
            icon: 'calculator',
          },
          {
            href: '/hr/cham-cong/dieu-chinh',
            label: 'Điều chỉnh công',
            icon: 'notebook-pen',
          },
        ],
      },
    ],
  },

  exec: {
    id: 'exec',
    label: 'Ban Giám Đốc',
    short: 'Exec',
    route: '/exec',
    accent: 'zinc',
    logoText: 'GĐ',
    ready: true,
    /*
     * 15/08/2026 — thiết kế lại toàn bộ (docs/exec-v3-approval-center.md): khu
     * GĐ tổ chức theo VIỆC CẦN QUYẾT ĐỊNH chứ không theo phòng ban, 3 tầng:
     *   1. Điều hành (action)  — Tổng quan + Chờ tôi phê duyệt (trung tâm).
     *   2. Theo dõi (monitoring) — Đơn hàng / Sản xuất / Mua hàng, chỉ đọc.
     *   3. Ký & báo cáo (analysis) — lịch sử ký, luật ký, báo cáo tuần.
     * Bản trước đó ("việc duy nhất của GĐ là ký" — exec-v2) thu sidebar về mỗi
     * Hộp ký; chủ dự án đảo lại: phê duyệt vẫn là trung tâm nhưng GĐ cần thêm
     * lớp theo dõi tổng thể ngay trong khu của mình.
     */
    sections: [
      {
        heading: 'Điều hành',
        items: [
          { href: '/exec', label: 'Tổng quan', icon: 'home' },
          { href: '/may-moc', label: 'Máy móc & bảo trì', icon: 'wrench' },
          // Stamp = con dấu. Trung tâm phê duyệt: mọi loại phiếu gom một chỗ.
          { href: '/exec/approvals', label: 'Chờ tôi phê duyệt', icon: 'stamp' },
          // SỔ đề nghị mua (Hộp ký H3 · Q27) — tra cứu tiến độ mua, KHÔNG đếm: phiếu
          // chờ duyệt chỉ đếm ở "Chờ tôi phê duyệt" (một phiếu một con số).
          { href: '/duyet/de-nghi', label: 'Sổ đề nghị mua', icon: 'receipt-text' },
          // Đơn bán của lệnh đặt cạnh đơn mua cho lệnh, cộng thẳng từ chứng từ (02/10/2026); lãi/lỗ là bước sau.
          {
            href: '/exec/gia-tri-don',
            label: 'Giá trị đơn theo lệnh',
            icon: 'circle-dollar-sign',
          },
          // Trang Lãi/lỗ theo lệnh GỠ 03/10/2026 (chủ dự án) — phân tích nằm trong ngăn soi của bảng kê trên.
        ],
      },
      {
        heading: 'Theo dõi',
        items: [
          // Vế BÁN: sổ đơn theo chuỗi KHÁCH → ĐƠN → LSX → VẬT TƯ.
          { href: '/exec/orders', label: 'Đơn hàng', icon: 'clipboard-list' },
          // Lệnh sản xuất mọi trạng thái — chỉ đọc, duyệt ở Trung tâm phê duyệt.
          { href: '/exec/production', label: 'Sản xuất', icon: 'factory' },
          // Mỗi tổ, mỗi đội làm bao nhiêu từng ngày trong tuần (28/12/2026).
          {
            href: '/exec/san-luong',
            label: 'Sản lượng hằng ngày',
            icon: 'calendar-range',
          },
          // Cả tháng / cả tuần, mọi lệnh: ra bao nhiêu bộ, còn thiếu, dư, sổ lệch, lỗi.
          {
            href: '/exec/bao-cao-san-xuat',
            label: 'Báo cáo sản xuất',
            icon: 'chart-column',
          },
          // Vế MUA: đơn mua theo trạng thái, quá hẹn, đọng chưa gửi, NCC.
          { href: '/exec/purchasing', label: 'Mua hàng & NCC', icon: 'shopping-cart' },
        ],
      },
      {
        heading: 'Ký & báo cáo',
        items: [
          { href: '/exec/approvals/history', label: 'Lịch sử ký', icon: 'history' },
          { href: '/exec/luat-ky', label: 'Luật ký', icon: 'key-round' },
          // Trang dùng chung khu (manager) — chỉ role manager/admin vào được.
          {
            href: '/reports/weekly',
            label: 'Báo cáo tuần',
            icon: 'chart-column',
            roles: ['manager', 'admin'],
          },
        ],
      },
    ],
  },

  system: {
    id: 'system',
    label: 'Quản trị hệ thống',
    short: 'System',
    route: '/admin',
    accent: 'purple',
    logoText: 'HT',
    ready: true,
    hidePersonalSection: true,
    sections: [
      {
        heading: 'Quản trị',
        items: [
          { href: '/admin', label: 'Tổng quan', icon: 'home', roles: ['admin'] },
          {
            href: '/admin/users',
            label: 'Nhân viên & tài khoản',
            icon: 'users',
            roles: ['admin'],
          },
          {
            href: '/admin/departments',
            label: 'Phòng ban',
            icon: 'building-2',
            roles: ['admin'],
          },
          {
            href: '/admin/permissions',
            label: 'Phân quyền',
            icon: 'key-round',
            roles: ['admin'],
          },
          {
            href: '/admin/catalogs',
            label: 'Danh mục dùng chung',
            icon: 'library',
            roles: ['admin'],
          },
          // "Nguyên nhân lỗi SX" (/admin/defect-codes) đã gỡ khỏi nav: bảng
          // production_defect_codes (0067) có sẵn nhưng TRANG QUẢN LÝ CHƯA DỰNG
          // → bấm vào là 404. Thêm lại item này khi có màn thật.
          {
            href: '/admin/doc-templates',
            label: 'Mẫu chứng từ',
            icon: 'file-text',
            roles: ['admin'],
          },
          {
            href: '/admin/audit',
            label: 'Nhật ký thao tác',
            icon: 'scroll-text',
            roles: ['admin'],
          },
          {
            href: '/admin/health',
            label: 'Sức khoẻ hệ thống',
            icon: 'heart-pulse',
            roles: ['admin'],
          },
          {
            href: '/admin/settings',
            label: 'Cấu hình',
            icon: 'settings',
            roles: ['admin'],
          },
        ],
      },
      // Quản trị viên XEM lương (chỉ đọc, 21/10/2026). Khu (luong) bày sidebar theo
      // workspace nhà — với quản trị là khu này, nên phải có mục ở đây mới đi lại được.
      {
        heading: 'Lương (chỉ xem)',
        items: [
          {
            href: '/ho-so-luong',
            label: 'Hồ sơ lương',
            icon: 'wallet',
            capability: 'hr.payroll',
          },
          {
            href: '/bang-luong',
            label: 'Bảng lương',
            icon: 'receipt',
            capability: 'hr.payroll',
          },
        ],
      },
      {
        // Admin nhập danh sách máy, gán quyền Tổ Cơ điện — cần lối vào thẳng từ
        // khu mình thay vì phải chuyển sang khu Sản xuất (0270).
        heading: 'Vận hành',
        items: [{ href: '/may-moc', label: 'Máy móc & bảo trì', icon: 'wrench' }],
      },
    ],
  },
} as const

export const WORKSPACE_IDS = Object.keys(WORKSPACES) as readonly WorkspaceId[]

// ── Nav resolution (dùng chung sidebar desktop + drawer mobile) ────────────
function itemVisible(
  item: NavItem,
  ctx: { role: string; isHead: boolean; capabilities?: ReadonlySet<string> },
): boolean {
  if (item.roles && !item.roles.includes(ctx.role as Role)) return false
  if (item.requireHead && !ctx.isHead) return false
  if (item.capability && !ctx.capabilities?.has(item.capability)) return false
  return true
}

/**
 * Danh sách section điều hướng đã lọc theo quyền (role + head + capability).
 * Kết quả serializable — dùng được cho cả server sidebar và client drawer mobile.
 */
export function resolveNavSections(
  workspace: WorkspaceConfig,
  ctx: { role: string; isHead: boolean; capabilities?: ReadonlySet<string> },
): NavSection[] {
  // Nhóm VIỆC lọc theo quyền giao; mục `defaultTab` = mục trang mở khi URL không
  // có `muc` (usePhanCong: giao được → "giao", không → "cua-toi").
  const viecItems = VIEC_SECTION.items.filter((i) => itemVisible(i, ctx))
  const macDinh =
    viecItems.find((i) => i.href.endsWith('?muc=giao'))?.href ?? viecItems[0]?.href
  const viec: NavSection = {
    heading: VIEC_SECTION.heading,
    items: viecItems.map((i) => (i.href === macDinh ? { ...i, defaultTab: true } : i)),
  }
  return [
    viec,
    ...(HIDE_PERSONAL_SECTION_GLOBALLY || workspace.hidePersonalSection
      ? []
      : [PERSONAL_SECTION]),
    ...workspace.sections.map((s) => ({
      heading: s.heading,
      ...(s.gap ? { gap: true } : {}),
      items: s.items.filter((i) => itemVisible(i, ctx)),
    })),
    workspace.menuChoNguoiMoi ? { ...SHARED_SECTION, gap: true } : SHARED_SECTION,
  ].filter((s) => s.items.length > 0)
}

/**
 * Gắn số đếm sống vào nav item theo href — server tính số (nav-badges.ts) rồi
 * gọi hàm này trước khi đưa sections xuống client. Thuần, không side effect.
 */
export type NavBadge = number | { n: number; note?: string }

export function withNavBadges(
  sections: NavSection[],
  badges: Record<string, NavBadge>,
): NavSection[] {
  if (Object.keys(badges).length === 0) return sections
  const gan = (i: NavItem): NavItem => {
    const b = badges[i.href]
    if (b == null) return i
    if (typeof b === 'number') return b ? { ...i, badge: b } : i
    if (!b.n) return i
    return { ...i, badge: b.n, ...(b.note ? { badgeNote: b.note } : {}) }
  }
  return sections.map((s) => ({
    heading: s.heading,
    ...(s.gap ? { gap: true } : {}),
    items: s.items.map(gan),
  }))
}

/**
 * Tailwind class map cho accent — dùng ở Topbar, Sidebar highlight, badge.
 * `bgSoft`/`text` kèm dark-variant vì shell dùng chúng trên nền token (bg-card
 * tự đảo sáng/tối): màu -50 trên nền tối chói như đèn pha, phải lùi về -950/40.
 */
export const ACCENT_CLASSES: Record<
  WorkspaceConfig['accent'],
  {
    bg: string
    bgSoft: string
    text: string
    border: string
    ring: string
  }
> = {
  orange: {
    bg: 'bg-orange-500',
    bgSoft: 'bg-orange-50',
    text: 'text-orange-600',
    border: 'border-orange-500',
    ring: 'ring-orange-500',
  },
  emerald: {
    bg: 'bg-emerald-500',
    bgSoft: 'bg-emerald-50',
    text: 'text-emerald-600',
    border: 'border-emerald-500',
    ring: 'ring-emerald-500',
  },
  amber: {
    bg: 'bg-amber-500',
    bgSoft: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-500',
    ring: 'ring-amber-500',
  },
  sky: {
    bg: 'bg-sky-500',
    bgSoft: 'bg-sky-50',
    text: 'text-sky-600',
    border: 'border-sky-500',
    ring: 'ring-sky-500',
  },
  violet: {
    bg: 'bg-violet-500',
    bgSoft: 'bg-violet-50',
    text: 'text-violet-600',
    border: 'border-violet-500',
    ring: 'ring-violet-500',
  },
  slate: {
    bg: 'bg-slate-500',
    bgSoft: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-500',
    ring: 'ring-slate-500',
  },
  red: {
    bg: 'bg-red-600',
    bgSoft: 'bg-red-50',
    text: 'text-red-600',
    border: 'border-red-600',
    ring: 'ring-red-600',
  },
  yellow: {
    bg: 'bg-yellow-500',
    bgSoft: 'bg-yellow-50',
    text: 'text-yellow-700',
    border: 'border-yellow-500',
    ring: 'ring-yellow-500',
  },
  zinc: {
    bg: 'bg-zinc-800',
    bgSoft: 'bg-zinc-100',
    text: 'text-zinc-800',
    border: 'border-zinc-800',
    ring: 'ring-zinc-800',
  },
  purple: {
    bg: 'bg-purple-600',
    bgSoft: 'bg-purple-50',
    text: 'text-purple-600',
    border: 'border-purple-600',
    ring: 'ring-purple-600',
  },
}
