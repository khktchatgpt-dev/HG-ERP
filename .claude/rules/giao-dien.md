---
paths:
  - 'src/app/**/*.{tsx,css}'
  - 'src/components/**'
  - 'src/workspaces/**'
---

## Frontend & UI conventions (admin/workspace)

> **30/09/2026 — bộ luật lint canh giao diện đã GỠ** (xem mục "Luật lint riêng" bên
> dưới). Mọi quy ước màu / cỡ chữ / thẻ thô / icon dưới đây là **hướng dẫn ưu tiên**, không
> còn máy chặn.

### Ba hệ giao diện đang chạy — không hệ nào là bắt buộc cho màn mới

> **23/12/2026 — luật "màn mới không dùng kit" và tài liệu `docs/erp-khong-kit.md` ĐÃ BỎ**
> theo quyết định của chủ dự án (cùng đợt gỡ skill `erp-ui`). Khung sáu tầng, mẫu chép
> `warehouse/_erp`, "màn cũ dựng lại theo lối ERP" không còn là quy ước của dự án — **đừng
> dựng lại tài liệu hay luật đó**; cần đọc lại thì lấy ở lịch sử git trước lần bỏ. Mã các màn
> đã dựng theo lối này GIỮ NGUYÊN; chú thích trong mã còn nhắc tên file ấy là vết lịch sử.

Repo đang có ba hệ; bảng dưới để nhận ra một file đang ở hệ nào:

|           | CSS riêng của khu                  | Bộ kit ERP                               | Theme v3 + ERP kit cũ                         |
| --------- | ---------------------------------- | ---------------------------------------- | --------------------------------------------- |
| Import từ | file `.css` của khu                | `@/components/kit`                       | `@/components/erp/*`, `@/components/shadcn/*` |
| Lớp token | biến trong lớp gốc khu (`.kh.kh`…) | `.kit` (`src/components/kit/tokens.css`) | `.theme-v3` (`src/app/globals.css`)           |

Sửa màn đang chạy thì dùng đúng hệ file đó đang dùng; màn mới theo hệ của khu nó thuộc về
(các màn bên cạnh đang chạy bằng hệ nào thì theo hệ đó), trừ khi chủ dự án nói khác. Trong
một file **chỉ dùng một hệ**; trộn hệ là các bộ token đánh nhau. **Đừng viết lại hàng loạt**
màn cũ.

### Thiết kế theo hướng ERP

> **Sổ `/design-lab` ĐÃ XOÁ 07/10/2026** (chủ dự án: "không dùng nữa"; 06/10: "UI/UX quá
> kém"). Màn mẫu, sách tra thành phần, trang chụp `/design-lab/chup` đều đã gỡ. **Đừng dựng
> lại trang nào dưới `src/app/design-lab`**, kể cả trang tạm để duyệt — cần bản vẽ thì làm
> Artifact HTML. Tham chiếu nay là MÀN THẬT đang chạy (bảng dưới).
>
> **Skill `erp-ui` ĐÃ GỠ 23/12/2026** (chủ dự án: "bỏ các skill liên quan thiết kế hệ thống
> hay luồng hết đi"). Quy trình nhiệm vụ → luồng → bản vẽ chờ duyệt → dựng → kiểm không còn
> là bước bắt buộc trước khi dựng màn; **đừng dựng lại skill quy trình thiết kế / luồng**.
> Nguyên tắc còn lại nằm ngay ở mục này. Bảng tra thành phần,
> luật kiểm 20 dòng, 26 bẫy đã dính đi theo skill — cần thì lấy ở lịch sử git trước lần gỡ.

Việc đầu tiên không phải chọn thành phần, mà là **xác định màn thuộc khuôn nào** — khuôn đã
chốt sẵn phần lớn quyết định bố cục.

**Sáu khuôn màn.** Số loại màn trong một ERP là tập ĐÓNG; chốt khuôn là chốt luôn bố cục.
Không chọn được khuôn nào nghĩa là câu hỏi nghiệp vụ chưa rõ, không phải cần khuôn thứ bảy —
tập nở từ bốn lên sáu một lần duy nhất, khi rà 12 trang thật của phòng Cung ứng lộ ra hai
loại màn mà bốn khuôn đầu, vốn dựng từ mỗi luồng đơn mua, không chứa nổi.

| Khuôn                  | Trả lời câu hỏi                                 | Màn thật tham chiếu                       | Chép của                                                        |
| ---------------------- | ----------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| **A · Vào việc**       | Hôm nay tôi phải làm gì?                        | `/mua-hang` (Bàn làm việc)                | SAP Fiori launchpad, Dynamics workspace                         |
| **B · Hộp thư**        | Việc nào chờ tôi, ở MỌI loại chứng từ?          | `/mua-hang/hop-thu`, `/exec/approvals`    | SAP My Inbox, Odoo activity                                     |
| **C · Danh sách**      | Trong tập này, cái nào cần tôi động vào?        | `/mua-hang/don`, `/mua-hang/vat-tu`       | SAP List Report, Dynamics List page                             |
| **D · Chứng từ**       | Tờ này ở đâu, ai giữ, vướng gì?                 | `/mua-hang/don/[id]`, `/thongke/lsx/[id]` | SAP Object Page, Dynamics Details master                        |
| **E · Hồ sơ danh mục** | Đối tượng này là ai, làm ăn ra sao, dùng ở đâu? | `/mua-hang/ncc/[id]`, `/khuon/[id]`       | SAP Business Partner, Dynamics Vendor master, Odoo partner form |
| **F · Bảng nhập liệu** | Khai 40 dòng nhanh như Excel mà không sai?      | `/mua-hang/don/moi`, `/thongke/ghi`       | Dynamics journal entry, SAP mass entry, Odoo list sửa tại chỗ   |

**Đừng nhầm D với E, hay D với F.** Hồ sơ danh mục KHÔNG có vòng đời duyệt — nhét nó vào
khuôn chứng từ là phải bịa ra một vòng đời, rồi người dùng đi tìm nút "gửi duyệt" trên thứ
không ai duyệt bao giờ; chỗ của ba trục trạng thái ở đó là **dải hiệu suất** (`MetricStrip`,
mỗi ô bắt buộc kèm mẫu số). Màn nhập liệu thì lưới là nhân vật chính, đầu đơn co thành
**dải chip** (`HeadChips`) vì mỗi hàng đầu trang là một hàng lưới bị lấy mất, và thanh chốt
đáy (`CommitBar`) phải nói vì sao chưa lưu được bằng một câu **bấm được**.

Khuôn E và F từng đẻ ra bốn thành phần cho kit — `MetricStrip`/`Metric`, `MasterWarn`,
`HeadChips`/`HeadChip`, `CommitBar`. Tra thành phần: đọc JSDoc trên kiểu props trong
`src/components/kit/*.tsx` (nguồn sự thật duy nhất từ khi sách tra bị xoá).

**Sáu nguyên tắc**:

1. **Một màn = một việc của một người** — câu hỏi của màn phải nói được trong một câu không có
   chữ "và". Khối nào người dùng chỉ cần khi làm việc khác thì thành trang riêng có URL; màn
   này chỉ để lại một liên kết kèm con số. (Sửa 23/12/2026: bản cũ "một màn trả lời một câu
   hỏi nghiệp vụ — không phải một màn trưng một bảng" không giới hạn cỡ câu hỏi, nên một câu
   hỏi rộng kéo nhiều việc vào một trang — chủ dự án chê gộp trang 23/11 và 23/12.)
2. **Chứng từ tự kể chuyện đời nó** — đang ở bước nào / ai đang giữ / đã có chuyện gì.
3. **Con số là một lời hứa** — badge, chip lọc, ô việc phải đếm bằng **đúng hàm trang đích
   dùng**. Số 0 không phải lúc nào cũng xấu, đừng tô đỏ.
4. **Dày, nhưng có kỷ luật căn chỉnh** — thang chữ nền giữ 13px. Chữa "khó nhìn" bằng cách
   nới thoáng là phản xạ web; nguyên nhân thật thường là tương phản. **Không thẻ nổi**: khối
   ngăn nhau bằng một vạch mảnh, lưới sát mép, FactBox một vạch dọc (kit mặc định phẳng từ
   10/09/2026 — SAP GUI, Dynamics đều bày như vậy).
5. **Một màu hành động, ba màu vòng đời** — `--act` cho thứ bấm được/đang chọn; `--stop`
   `--warn` `--done` chỉ mã hoá vòng đời dữ liệu, **không bao giờ lên nút hay dòng đang chọn**.
   **Và NỀN ĐẶC = BẤM ĐƯỢC** (siết 16/09/2026, sau khi chủ dự án chấm "chỉ có mỗi màu xanh
   trắng, rất khó phân biệt"): dải `StatusTrack` từng tô `--act` đặc cho bước đang đứng,
   tức cùng nền và cùng bo góc với nút chính — đo được `rgb(31,75,184)` ở cả hai. Nay dải
   bước là CHỮ (không hộp, ngăn bằng vạch tóc), bước đang đứng có nền NHẠT + chấm tròn màu
   theo `poTrackTone`/`TrackTone` (idle·wait·run·done·stop). Nút khoá cũng bỏ `opacity`
   (chữ 2,2:1 — trượt AA) đổi sang nền xám đặc (5,31:1), và bấm vào thì hiện lý do TẠI CHỖ
   dưới thanh thay vì giấu trong tooltip.
6. **Số nào không kiểm được thì không ai tin** — chân bảng nói tổng KHÔNG gồm gì; số suy ra
   từ phép tính bày được phép tính nguyên văn (`WhyBox`).

**Luật kiểm trước khi coi màn là xong** — ba dòng hay trượt nhất:

- Bảng dài phải có tiêu đề cột dính **và** chân tổng dính. Cha đặt `min-h-screen` thì bảng
  không bao giờ cuộn trong khung và cả hai thứ dính đều vô hiệu — dùng `ScreenFrame`.
- Hành động bị chặn phải nói vướng gì **và cách gỡ**, ngay tại chỗ. Không cho bấm rồi mới
  báo lỗi.
- Trạng thái rỗng phải nói lý do và việc làm tiếp (`Empty` bắt buộc `reason` + `next`).

**Màn mẫu đã dựng thật theo phân tích riêng**: [`docs/mua-hang-phieu-mua.md`](../../docs/mua-hang-phieu-mua.md)
— Phiếu mua (`/mua-hang/don`): đối chiếu SAP/Dynamics/Odoo/NetSuite, 8 lối mòn đo được của màn
cũ, bản đồ tính năng cũ → mới. Làm màn danh sách khác thì chép cấu trúc tài liệu này.

**LUỒNG chạy thế nào — đọc TRƯỚC khi chọn khuôn màn**:
[`docs/tieu-chi-workflow-erp.md`](../../docs/tieu-chi-workflow-erp.md). Khuôn màn trả lời
"màn trông thế nào"; tài liệu này trả lời câu đứng trước nó. Bốn nguyên lý nền (chứng từ là
nguyên tử · danh mục ≠ chứng từ · ba dòng chảy · không xoá chỉ đảo), bảy tiêu chí luồng đo
được, sáu lối mòn còn lại đo trên mã nguồn, và **sáu bước thiết kế một luồng mới** — bắt đầu
bằng máy trạng thái, chọn khuôn màn là bước CUỐI.

**Nền tảng đối chiếu**: [`docs/thiet-ke-huong-erp.md`](../../docs/thiet-ke-huong-erp.md) — đo
HG-ERP với SAP/Odoo/Dynamics/NetSuite/Zoho trên mã nguồn + DB thật, và bốn lỗ hổng còn lại
(hộp thư bị nhốt một phòng, chưa có nơi trao đổi trên chứng từ, chỉ có duyệt/từ chối, không
ai biết đơn đang kẹt).

### Theme v3 "HG Ledger" (màn CŨ — 168 file)

- **Ưu tiên token cho màu** (hướng dẫn, không còn máy chặn) — khối `.theme-v3` trong `src/app/globals.css`, gắn ở gốc `WorkspaceShell`. Hạn chế gõ màu Tailwind cứng (zinc/sky/emerald/violet…), chỉ khi token không có thứ mình cần; mặc định dùng class token: `bg-background/bg-card/bg-muted`, `text-foreground/text-muted-foreground`, `border`/`border-input`, `text-[var(--primary)]` v.v.
- **Một màu hành động**: royal cobalt `--primary` (#2743c4) cho nút chính/link/focus/tab đang chọn. Hover/selected dùng tint `--accent` (#eef1fc). **Ba màu trạng thái** `--warn/--stop/--done` chỉ mã hoá vòng đời (nhãn, vạch `spine`), không bao giờ dùng cho nút.
- **Chữ**: thang 5 bậc `t-display/t-title/t-body/t-label/t-data` (globals.css). Mọi MÃ chứng từ, tiền, số lượng, ngày = `t-data` (JetBrains Mono, tabular-nums); mã phiếu hiển thị qua `DocChip`. KPI lớn: `font-mono tabular-nums`.
- **Icon**: chỉ MỘT bộ **lucide-react** — 16px trong nút/menu (icon đứng TRƯỚC chữ), 20px ở sidebar/tab, stroke 1.8 (đang chọn 2.1). Icon đứng một mình bắt buộc `aria-label` + Tooltip. Icon không tự mang màu — màu theo chữ bên cạnh. Ánh xạ khái niệm→icon dùng cố định (bảng `ICO_MEANING` ở `src/components/kit/Icon.tsx`).
- **BẪY Radix portal — ĐÃ VÁ Ở PRIMITIVE (02/09/2026), không phải nhớ nữa**: Dialog/AlertDialog/Popover/Select/DropdownMenu render ra `<body>` NGOÀI shell nên token theme không phủ tới. Nay mỗi `*Content` tự gọi `usePortalTheme()` ([`src/components/shadcn/portal-theme.ts`](../../src/components/shadcn/portal-theme.ts)) — dò lớp theme đang phủ trong DOM rồi tự gắn lại. **Chỗ gọi KHÔNG cần gõ `theme-v3` nữa**; các chỗ đang gõ là thừa (vô hại, dọn dần). Dò theo DOM chứ không hằng số hoá nên đường lùi v2 vẫn nguyên. `Dialog`/`AlertDialog` cũng đã đổi nền mặc định `bg-background` → `bg-card`: dialog là thẻ trắng nổi trên nền đã tối, để màu canvas là ra hộp xám. `Modal` render inline nên vốn tự ăn theme.
- **Sổ tham chiếu cũ ĐÃ BỊ THAY** (09–10/09/2026): `design-lab/DesignLab.tsx` (14 mục token/chữ/icon của v3) và toàn bộ `kit-lab` đã xoá; cả sổ `/design-lab` thay thế nó cũng xoá nốt 07/10/2026. Quy ước icon/chữ của v3 dưới đây vẫn đúng cho 168 màn cũ, nhưng không còn trang trưng bày riêng.
- **`theme-v2` đã XOÁ HẲN 09/09/2026** — không nơi nào gắn lớp đó nữa, khối token cũng đã bỏ khỏi globals.css. Đường lùi khẩn giờ là `git revert` một PR, không phải đổi một lớp CSS.

### Kit & pattern

- **Dùng ERP kit** ở `src/components/erp/*` và `src/components/shadcn/*` — TUYỆT ĐỐI KHÔNG dựng concept "tờ giấy in", "con dấu mộc xoay", "cột lề hẹp" hay bất kỳ skeuomorphism nào. Đây là Web SaaS ERP.
- **Thành phần kit phải dùng khi sửa màn ĐANG chạy bằng kit này** (màn ở hệ khác thì theo hệ của màn đó):
  - `RefChain`: chuỗi liên kết chứng từ cha→con (`Đơn hàng khách → Lệnh SX → Đơn đặt`).
  - `DocChip`: mã chứng từ và mã vật tư (`PO-…`, `LSX-…`, `VT-…`).
  - `StatTiles` / `StatTile` / `StatsBar`: dải 4 thẻ KPI tóm tắt đầu trang.
  - `PageHeader` & `Breadcrumbs`: điều hướng và nhận diện trang.
  - Action Toolbar: nút chính + nút phụ + DropdownMenu (⋯) luôn ở góc trên bên phải header.
  - `DataTable` hoặc `shadcn/table`: bảng dữ liệu có sticky header, căn phải font-mono cho số/tiền, tổng kết kế toán ở chân bảng.
  - `shadcn/tabs`: chia tab nghiệp vụ (Tổng quan, Đợt giao, Điều khoản, Dòng thời gian, Hồ sơ).
  - `Badge` (`@/components/Badge`): nhãn trạng thái theo token vòng đời (`primary`, `warn`, `done`, `stop`, `gray`).
- **Mẫu tham chiếu chuẩn**:
  - Màn MỚI → sáu khuôn + màn thật tham chiếu (mục trên). Đừng chép từ màn theme v3 cũ.
  - Chi tiết đơn đặt vật tư (đã chuyển sang kit mới): `src/app/(workspace)/planning/pos/[id]/PoDetailScreen.tsx`
  - Chi tiết đơn hàng (còn theme v3): `src/components/sales/OrderDetailView.tsx`
  - Chi tiết lệnh sản xuất (còn theme v3): `src/components/production/LsxDetailView.tsx`
- **Shell nằm ở layout, không ở page.** Mỗi workspace có `(<ws>)/layout.tsx` bọc `WorkspaceShell` + `(<ws>)/loading.tsx` dùng `ContentSkeleton`. Page trả nội dung trực tiếp. Sidebar tự highlight theo pathname (`NavLink` + `useLinkStatus`) — không truyền `current`.
- **Khung chờ ở MỌI thư mục có trang con đổi được** (11/11/2026, chủ dự án: "chuyển trang không có loading, người dùng nhấn nhiều lần"). `loading.tsx` của thư mục D chỉ hiện khi CON của D đổi (Next khoá theo tên con, bỏ `?…`) — một file ở gốc khu chỉ chạy lúc đi từ khu khác vào, danh sách → chi tiết thì màn đứng im. Luật + test canh: `src/app/khung-cho.test.ts` — D có ≥ 2 trang con hoặc con `[x]`, VÀ có layout vẽ shell ở D/phía trên (không thì khung chờ nuốt sidebar — vì thế gốc `(workspace)` KHÔNG có). Thêm trang con thì thêm `loading.tsx` một dòng `export { default } from '../loading'`. Phòng Cung ứng thêm LỚP CHỜ `components/workspace/LopTaiTrang.tsx` (gắn ở `WorkspaceShell` khi `workspace.id === 'planning'`, nên chạy cả ở trang dùng chung): bấm chuyển trang là lớp trong suốt phủ màn NUỐT cú bấm tiếp, sau 150 ms mờ màn + vòng quay — chủ dự án 11/11: "cần hiệu ứng loading chứ không phải thanh tiến trình, vì thanh tiến trình người dùng vẫn nhấn tiếp được". Nghe cú bấm `<a>` + `router.push/replace` qua `useRouterBao()` (`lib/tai-trang`) — trong `(mua-hang)` KHÔNG gọi push/replace bằng `useRouter` trần (`src/app/(mua-hang)/router-bao.test.ts` canh).
- **Gọi API từ client** qua `api()`/`ApiError` ở `@/lib/api` (JSON, tự redirect 401). Không `fetch` thủ công. Mutation: try/catch → `router.refresh()` → toast (`useToast`) → `TopProgressBar active={busy}`. Nút submit có `Spinner`. Form đóng + toast khi thành công.
- **Workspace mới**: bật `ready: true` trong `src/workspaces/workspaces.config.ts` + nav item; login tự redirect qua `resolveWorkspace`.
- **Trang DÙNG CHUNG** (không thuộc phòng nào) đặt ở `src/app/(shared)/*` + thêm vào `SHARED_SECTION` của `workspaces.config.ts` để mọi sidebar đều có. Layout `(shared)` chỉ gác đăng nhập và render `WorkspaceShell` theo workspace NHÀ của người xem — người xem giữ sidebar phòng mình. Quyền SỬA vẫn do service/registry quyết + page truyền cờ `canEdit` xuống để ẩn nút. Hiện có: `/products` (hồ sơ SP — mọi phòng xem, chỉ Kỹ thuật/Bán hàng/Giám đốc sửa).
- **Đổi chỗ route đã publish**: thêm cặp `[cũ, mới]` vào `MOVED_PREFIXES` ở `src/proxy.ts` (chạy trước gate đăng nhập) thay vì để page stub redirect — stub nằm trong layout cũ nên vẫn bị gác quyền của khu cũ.
