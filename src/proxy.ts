import { NextResponse, type NextRequest } from 'next/server'
import { verifySessionToken } from '@/modules/core/auth/session'
import { COOKIE_KHU, HEADER_DUONG_DAN, khuGhiCookie } from '@/workspaces/khu-dang-dung'
import { chuyenThuVienCu } from '@/lib/thu-vien-chuyen'
import { chuyenSoTheoNgay } from '@/lib/so-theo-ngay-chuyen'
import { vnTodayIso } from '@/lib/local-date'

// `/design-lab` (sổ thiết kế public) đã XOÁ 07/10/2026 — không còn đường public nào ngoài đăng nhập.
const PUBLIC_PATHS = ['/login', '/register', '/api/login', '/api/register', '/api/logout']

/**
 * ẢNH `/api/files/<id>/img` — ra khỏi gác phiên, tự gác bằng CHỮ KÝ trong URL.
 *
 * BẮT BUỘC phải vậy: trình tối ưu ảnh của Next gọi URL này từ SERVER
 * (`/_next/image?url=…`) nên KHÔNG mang cookie phiên — để proxy gác thì mọi ảnh
 * đều 401 và vỡ hết. Route tự kiểm HMAC (`@/server/file-image`) và chỉ phục vụ
 * file có mime `image/*`; tài liệu vẫn đi `/api/files/<id>` có gác phiên.
 *
 * Không nới lỏng gì thêm: bản ảnh đã tối ưu mà Vercel phát ra vốn đã nằm trên
 * CDN công khai.
 */
const IMAGE_PATH = /^\/api\/files\/[0-9a-f-]{36}\/img$/i

/**
 * Trang đã DỌN CHỖ — giữ link/bookmark cũ sống. Đổi ở đây (proxy) thay vì bằng
 * page stub vì stub nằm trong layout workspace cũ nên vẫn bị gác quyền vào
 * workspace đó; proxy chạy trước layout nên ai cũng đi tới đích được.
 *
 * `/technical/products` → `/products`: hồ sơ SP tách ra khu dùng chung để mọi
 * phòng xem được, không phải vào workspace Kỹ thuật (xem `src/app/(shared)`).
 * KHÔNG ảnh hưởng API `/api/dept/technical/products/*` — pathname đó bắt đầu
 * bằng `/api/`.
 */
const MOVED_PREFIXES: ReadonlyArray<readonly [from: string, to: string]> = [
  // '/technical/products' + '/products' cũ → thư viện mới: xem `chuyenThuVienCu`.
  // Hoá đơn NCC không phải việc của Cung ứng — trang bên khu Mua hàng đã bỏ
  // 17/09/2026, ai còn giữ link cũ thì đẩy thẳng sang sổ của Kế toán.
  ['/mua-hang/hoa-don', '/finance/hoa-don-ncc'],
  // Nhóm menu "Thiết lập" (22/12/2026, bản vẽ EQefhMcfPqMFK5B7L6AdUe Q5): công đoạn và
  // lộ trình dời về `/thiet-lap/*` — trang dùng chung khu Sản xuất + Thống kê.
  ['/production/cau-hinh/cong-doan', '/thiet-lap/cong-doan'],
  ['/thongke/lo-trinh', '/thiet-lap/lo-trinh'],
  // '/thongke/ngay' (Sổ ngày & chốt sổ) + '/thongke/da-ghi' (Sổ theo ngày), gỡ
  // 08/12/2026 → Phiếu đã ghi / trang phiếu: đổi cả tham số, xem `chuyenSoTheoNgay`.
  // Kho "Nhận hàng › Theo lệnh" thành mục menu riêng "Đơn hàng" (01/12/2026, bản vẽ
  // 8itZyQ2axRhoGZU59peai1) — id lệnh giữ nguyên: …/theo-lenh/<id> → …/don-hang/<id>.
  ['/warehouse/nhap/theo-lenh', '/warehouse/don-hang'],
  // Trang lãi/lỗ theo lệnh gỡ 03/10/2026 (chủ dự án: "bỏ trang lãi lỗ, xem chi tiết
  // sẽ phân tích bên trong") — phân tích nằm trong ngăn soi của bảng kê giá trị đơn.
  ['/exec/lai-lo', '/exec/gia-tri-don'],
  /*
    KHU CUNG ỨNG CŨ `/planning/*` ĐÃ XOÁ HẲN (29/09/2026, chủ dự án chốt "xoá
    hết"). Link/bookmark cũ đẩy sang màn mới tương ứng. Khớp theo TIỀN TỐ và
    lấy dòng ĐẦU khớp được — nên đường cụ thể phải đứng trước đường chung.
    Id giữ nguyên (cùng bảng): /planning/pos/<id> → /mua-hang/don/<id>.
  */
  ['/planning/pos/new', '/mua-hang/don/moi'],
  ['/planning/pos', '/mua-hang/don'],
  ['/planning/suppliers', '/mua-hang/ncc'],
  ['/planning/materials/nhom', '/mua-hang/vat-tu'],
  ['/planning/materials', '/mua-hang/vat-tu'],
  ['/planning/stock', '/mua-hang/ton'],
  ['/planning/lsx', '/mua-hang/yeu-cau'],
  ['/planning/viec-cua-toi', '/mua-hang/hop-thu'],
  ['/planning/hang-sap-ve', '/mua-hang/theo-doi'],
  // Mục 'Nhận hàng' gộp vào Đơn mua thành cách xem 'Đang về' (01/10/2026).
  ['/mua-hang/nhan-hang', '/mua-hang/theo-doi'],
  // Cách xem 'Đang về' trong Đơn mua tách thành mục riêng 'Theo dõi đơn hàng' (01/10/2026 chiều).
  ['/mua-hang/don/dang-ve', '/mua-hang/theo-doi'],
  ['/planning/docs', '/warehouse/phieu-nhap'],
  ['/planning/board', '/production'],
  ['/planning/tracking', '/mua-hang'],
  ['/planning/van-de', '/mua-hang'],
  ['/planning/hop', '/mua-hang'],
  ['/planning', '/mua-hang'],
]

/**
 * Trang đổi mật khẩu BẮT BUỘC + những đường duy nhất người đang bị giữ ở đó còn
 * đi được: chính API đổi mật khẩu, và đăng xuất (đăng nhập nhầm tài khoản thì
 * phải có lối ra, không thì kẹt cứng).
 */
const FORCE_CHANGE_PATH = '/doi-mat-khau'
const FORCE_CHANGE_ALLOW = [FORCE_CHANGE_PATH, '/api/account/password', '/api/logout']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next()
  }
  if (IMAGE_PATH.test(pathname)) return NextResponse.next()

  // Đổi chỗ TRƯỚC khi gác đăng nhập, để người chưa đăng nhập bấm link cũ thì
  // `?next=` đã là URL mới (khỏi phải nhảy hai lần sau khi đăng nhập).
  // Module Việc cũ (08/08/2026, ẩn cùng mục "Cá nhân") đã XOÁ 05/11/2026 (B3) — thay
  // bằng trang dùng chung Phân công việc. `/tasks/<id>` giữ được việc đang mở qua
  // `?viec=` (cùng đường chuông dùng); `/tasks/new` về tab "Việc tôi giao".
  if (pathname === '/tasks' || pathname.startsWith('/tasks/')) {
    const rest = pathname.slice('/tasks/'.length)
    const url = request.nextUrl.clone()
    url.pathname = '/phan-cong-viec'
    url.search = rest === 'new' ? '?muc=giao' : rest ? `?viec=${rest}` : ''
    return NextResponse.redirect(url)
  }
  // Chấm công › "Mã trên máy & ca" gỡ 15/12/2026 → tab "Mã máy chưa ghép" ở Hồ sơ nhân
  // viên (bản vẽ CZucH2kCPn9xD2kBTTKW7D, Q1). Sửa ca giờ làm ở hồ sơ / Sửa trên bảng.
  if (pathname === '/hr/cham-cong/ma-may') {
    const url = request.nextUrl.clone()
    url.pathname = '/hr/nhan-vien'
    url.search = '?xem=ma-may'
    return NextResponse.redirect(url)
  }
  // Thư viện SP cũ → /thu-vien (20/11/2026): đổi cả tab, tham số lọc; ?cu=1 giữ cũ.
  const tvMoi = chuyenThuVienCu(pathname, request.nextUrl.search)
  if (tvMoi) return NextResponse.redirect(new URL(tvMoi, request.url))
  // Sổ theo ngày / Sổ ngày cũ → Phiếu đã ghi (08/12/2026): ?phieu= về trang phiếu.
  const phieuMoi = chuyenSoTheoNgay(pathname, request.nextUrl.search, vnTodayIso())
  if (phieuMoi) return NextResponse.redirect(new URL(phieuMoi, request.url))

  for (const [from, to] of MOVED_PREFIXES) {
    if (pathname === from || pathname.startsWith(from + '/')) {
      const url = request.nextUrl.clone()
      url.pathname = to + pathname.slice(from.length)
      return NextResponse.redirect(url)
    }
  }

  const token = request.cookies.get('session')?.value
  const session = token ? await verifySessionToken(token) : null

  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    // Nhớ trang đang định vào để sau login quay lại đúng chỗ ("/" thì thôi —
    // login sẽ tự đưa vào workspace mặc định).
    if (pathname !== '/') {
      url.searchParams.set('next', pathname + request.nextUrl.search)
    }
    return NextResponse.redirect(url)
  }

  /*
   * MẬT KHẨU TẠM — giữ người dùng ở /doi-mat-khau cho tới khi họ tự đặt lại.
   *
   * Gác ở proxy chứ không ở từng trang: tài khoản mới cấp (hoặc vừa bị admin
   * reset vì lộ mật khẩu) đang dùng mật khẩu mà NGƯỜI KHÁC BIẾT — chừa sót một
   * trang là chừa cả một đường vào. Cờ đọc từ claim `mc` trong token; token
   * được cấp lại ngay khi đổi xong (xem `accountService.changePassword`) nên
   * không có độ trễ.
   */
  if (session.mc && !FORCE_CHANGE_ALLOW.includes(pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        {
          error: 'Bạn phải đổi mật khẩu trước khi tiếp tục',
          code: 'MUST_CHANGE_PASSWORD',
        },
        { status: 403 },
      )
    }
    const url = request.nextUrl.clone()
    url.pathname = FORCE_CHANGE_PATH
    url.search = ''
    return NextResponse.redirect(url)
  }

  return ghiKhuDangDung(request, tiepTuc(request))
}

/**
 * Header `x-duong-dan` (= trang đang mở) cho layout `/production` — layout không tự biết
 * đường dẫn, mà nó phải phân biệt trang dùng chung với khu Thống kê (cấu hình công đoạn,
 * 21/12/2026) với các trang riêng của khu Sản xuất. Chỉ gắn cho `/production`: các khu
 * khác không cần. Header nội bộ của RSC Next tự gắn lại sau (adapter), không mất.
 */
function tiepTuc(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl
  if (pathname !== '/production' && !pathname.startsWith('/production/'))
    return NextResponse.next()
  const h = new Headers(request.headers)
  h.set(HEADER_DUONG_DAN, pathname)
  return NextResponse.next({ request: { headers: h } })
}

/**
 * Nhớ workspace người dùng vừa MỞ (không tính prefetch — sidebar prefetch ô chuyển phòng
 * sẽ ghi nhầm) để trang dùng chung giữ đúng sidebar. Xem `workspaces/khu-dang-dung.ts`.
 */
function ghiKhuDangDung(request: NextRequest, res: NextResponse): NextResponse {
  const { pathname } = request.nextUrl
  if (pathname.startsWith('/api/')) return res
  const h = request.headers
  if (
    h.get('next-router-prefetch') ||
    h.get('purpose') === 'prefetch' ||
    h.get('sec-purpose')?.includes('prefetch')
  )
    return res
  // Trang dùng chung của gia đình SX giữ khu đang đứng (10/11/2026) — xem khuGhiCookie.
  const ghi = khuGhiCookie(pathname, request.cookies.get(COOKIE_KHU)?.value)
  if (ghi)
    res.cookies.set(COOKIE_KHU, ghi, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 30,
    })
  return res
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
