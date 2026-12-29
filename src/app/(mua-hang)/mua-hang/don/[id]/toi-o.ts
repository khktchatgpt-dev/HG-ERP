/**
 * Đưa con trỏ tới một ô đầu đơn theo TÊN Ô (`aria-label`) — ô chọn, danh sách hay ô chữ.
 * Bản cũ tìm `select[aria-label]` trong khi ô đã đổi sang ô gõ-tìm nên bấm không đi đâu.
 */
export function toiODauDon(ten: string) {
  // Đầu đơn đang thu gọn thì mở ra trước.
  document.querySelector<HTMLButtonElement>('#dau-don .ddm-mo')?.click()
  requestAnimationFrame(() => {
    const o = document.querySelector<HTMLElement>(`#dau-don [aria-label="${ten}"]:is(input, select, textarea)`) // prettier-ignore
    o?.scrollIntoView({ block: 'nearest' })
    o?.focus()
  })
}

/** Bốn ô phải điền, theo thứ tự (ô Tên shop chỉ có mặt khi NCC là sàn). */
const THU_TU = ['Cho việc', 'Nhà cung cấp', 'Tên shop', 'Mẫu đơn', 'Hạn giao']

/** Vừa chọn xong ô `tu` → sang ô còn TRỐNG kế tiếp; không còn ô trống thì đứng yên. */
export function sangOKe(tu: string) {
  requestAnimationFrame(() => {
    for (const ten of THU_TU.slice(THU_TU.indexOf(tu) + 1)) {
      const o = document.querySelector<HTMLInputElement | HTMLSelectElement>(`#dau-don [aria-label="${ten}"]:is(input, select)`) // prettier-ignore
      if (o && !o.value) return o.focus()
    }
  })
}

/** Bấm Lưu mà thiếu nguyên nhân: con trỏ tới đúng ô trong khung "Vì sao sửa". */
export function toiNguyenNhan(o: 'cause' | 'lsx' | 'note') {
  const chon = { cause: 'input[type=radio]', lsx: '[aria-label="Thêm lệnh khác"]', note: 'textarea' }[o] // prettier-ignore
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`#vi-sao-sua ${chon}`)
    el?.scrollIntoView?.({ block: 'nearest' })
    el?.focus()
  })
}
