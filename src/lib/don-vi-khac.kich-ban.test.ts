import { describe, expect, it } from 'vitest'
import { layHet, veSoKho } from './don-vi-khac'

/**
 * KỊCH BẢN TỒN KHI XUẤT / NHẬP QUA ĐƠN VỊ KHÁC (09/12/2026, chủ dự án hỏi: "nhập về
 * xuất hết rồi nhập thêm thì quy đổi có còn đúng không").
 *
 * Mô phỏng đúng cách máy chủ ghi: mỗi lượt là MỘT dòng sổ theo ĐVT kho, làm tròn 6 số
 * lẻ (numeric(18,6), 0315). Tồn = tổng các dòng sổ — không ai giữ "tồn theo Con".
 */
const so6 = (n: number) => Math.round(n * 1e6) / 1e6
const tongSo = (dong: number[]) => so6(dong.reduce((a, b) => a + b, 0)) + 0 // +0: bỏ dấu −0 của JS

/** Một lượt xuất từ màn Xuất: gõ `soGo` theo đơn vị có hệ số `f`, kèm luật lấy hết. */
function xuat(so: number[], soGo: number, f: number) {
  const ton = tongSo(so)
  so.push(-so6(layHet(veSoKho(soGo, f), ton, f)))
}

describe('tồn qua đơn vị khác — nhập, xuất hết, nhập thêm', () => {
  const F = 1 / 650 // 1 Con ≈ 0,0015384… Kg (NK-0234: 2 Kg ≈ 1.300 Con)

  it('xuất hết bằng Con trong NHIỀU lượt lẻ vẫn về đúng 0, nhập thêm không mang số dư cũ', () => {
    const so: number[] = [2] // nhập 2 Kg
    for (let i = 0; i < 12; i++) xuat(so, 100, F) // 12 lượt × 100 Con
    xuat(so, 100, F) // lượt cuối: còn ≈100 Con → lấy hết
    expect(tongSo(so)).toBe(0)
    so.push(3) // nhập thêm 3 Kg
    expect(tongSo(so)).toBe(3)
  })

  it('1.300 lượt × 1 Con: luật lấy hết dọn phần lẻ làm tròn, không để rác 0,0006 Kg', () => {
    const so: number[] = [2]
    for (let i = 0; i < 1300; i++) xuat(so, 1, F)
    expect(tongSo(so)).toBe(0)
  })

  it('xuất trộn Kg và Con trên cùng mã: sổ chỉ cộng Kg nên không lệch', () => {
    const so: number[] = [2]
    so.push(-0.5) // xuất 0,5 Kg gõ thẳng
    xuat(so, 325, F) // 325 Con = 0,5 Kg
    expect(tongSo(so)).toBe(1)
    xuat(so, 650, F)
    expect(tongSo(so)).toBe(0)
  })

  it('đổi hệ số SAU khi đã xuất không sửa ngược sổ cũ — chỉ đổi cách đọc ≈', () => {
    const so: number[] = [2]
    xuat(so, 650, F) // 1 Kg theo hệ số cũ
    const F2 = 1 / 700 // lô mới nhẹ hơn
    expect(tongSo(so)).toBe(1) // vẫn 1 Kg
    xuat(so, 700, F2) // 700 Con theo hệ số mới = 1 Kg
    expect(tongSo(so)).toBe(0)
  })

  it('hệ số SAI là rủi ro thật duy nhất: gõ Con theo hệ số lệch 7% thì sổ lệch đúng 7%', () => {
    const so: number[] = [2]
    // Thực tế lô này 700 Con/Kg (1.400 Con), kho vẫn khai 650 → xuất 1.300 Con là hết sổ
    xuat(so, 1300, F)
    expect(tongSo(so)).toBe(0) // sổ nói hết, nhưng trong thùng còn ≈100 Con
  })
})
