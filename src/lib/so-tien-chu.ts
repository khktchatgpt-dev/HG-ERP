/**
 * SỐ TIỀN VIẾT BẰNG CHỮ (tiếng Việt) — dòng "Tổng số tiền (viết bằng chữ)" của
 * phiếu nhập / xuất kho mẫu 01-VT / 02-VT (Kho B1, 07/12/2026). Thuần, có test.
 *
 * Văn phong kế toán thường dùng: "linh" cho hàng chục bằng 0 (105 = một trăm
 * linh năm), "mốt" (21), "lăm" (15, 25), "mười" (10–19); nhóm giữa có đủ "không
 * trăm" (1.005.000 = một triệu không trăm linh năm nghìn). Nhóm toàn 0 bỏ qua.
 * Số lẻ dưới 1 đồng làm tròn — phiếu kho ghi tiền đồng chẵn.
 */

const CS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const NHOM = ['', 'nghìn', 'triệu']

/** Đọc một nhóm 3 chữ số; `du` = phải đọc đủ hàng trăm (nhóm không đứng đầu). */
function docNhom(n: number, du: boolean): string {
  const tram = Math.floor(n / 100)
  const chuc = Math.floor((n % 100) / 10)
  const dv = n % 10
  const out: string[] = []
  if (du || tram > 0) out.push(`${CS[tram]} trăm`)
  if (chuc === 0) {
    if (dv > 0 && (du || tram > 0)) out.push('linh')
  } else if (chuc === 1) out.push('mười')
  else out.push(`${CS[chuc]} mươi`)
  if (dv > 0) {
    if (dv === 1 && chuc > 1) out.push('mốt')
    else if (dv === 5 && chuc > 0) out.push('lăm')
    else out.push(CS[dv])
  }
  return out.join(' ')
}

/** Dưới một tỷ; `du` = phía trước đã có số (đọc đủ "không trăm"). */
function duoiTy(x: number, du: boolean): string {
  const nhom = [Math.floor(x / 1e6), Math.floor((x % 1e6) / 1000), x % 1000]
  const phan: string[] = []
  nhom.forEach((v, i) => {
    if (v === 0) return
    phan.push([docNhom(v, du || phan.length > 0), NHOM[2 - i]].filter(Boolean).join(' '))
  })
  return phan.join(' ')
}

/** Số nguyên không âm → chữ thường, không có "đồng". 10¹² = "một nghìn tỷ". */
export function docSo(n: number): string {
  const x = Math.round(Math.abs(n))
  if (x === 0) return 'không'
  const ty = Math.floor(x / 1e9)
  const du = x % 1e9
  if (ty === 0) return duoiTy(du, false)
  return [`${docSo(ty)} tỷ`, du > 0 ? duoiTy(du, true) : ''].filter(Boolean).join(' ')
}

/** "Mười chín triệu bảy trăm linh năm nghìn ba trăm đồng". Âm thì thêm "Âm". */
export function soTienBangChu(n: number): string {
  const s = `${docSo(n)} đồng`
  const am = Math.round(n) < 0
  const cau = am ? `âm ${s}` : s
  return cau.charAt(0).toUpperCase() + cau.slice(1)
}
