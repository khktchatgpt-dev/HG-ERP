import { khongDau } from './ghep-ten'

type DongMay = {
  id: string
  device_user_id: string
  name_on_device: string | null
  employee_id: string | null
}

/**
 * Hai máy mới (.204, .205) cài CÙNG ID cho một người, nên chọn ID 32 ở một máy là chọn luôn
 * dòng ID 32 cùng tên ở máy kia. Chỉ kéo theo dòng chưa có chủ và TÊN giống hệt (bỏ dấu):
 * cùng số mà khác tên là người khác (máy cũ đánh số kiểu khác). Hàm thuần.
 */
export function idCungNguoi(dus: DongMay[], chon: string[]): string[] {
  const out = new Set(chon)
  for (const c of dus.filter((u) => chon.includes(u.id))) {
    const ten = khongDau(c.name_on_device)
    if (!ten) continue
    for (const u of dus)
      if (
        !u.employee_id &&
        u.device_user_id === c.device_user_id &&
        khongDau(u.name_on_device) === ten
      )
        out.add(u.id)
  }
  return [...out]
}
