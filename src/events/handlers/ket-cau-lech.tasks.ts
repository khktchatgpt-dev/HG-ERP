import { emit, on } from '../bus'
import { tasksRepo } from '@/modules/workflow/tasks/tasks.repo'
import { activityRepo } from '@/modules/workflow/tasks/activity.repo'
import { usersRepo } from '@/modules/core/users/users.repo'
import { ketCauLechService } from '@/modules/dept/production/ket-cau-lech.service'
import { ketCauLechRepo } from '@/modules/dept/production/ket-cau-lech.repo'
import { moTaLech } from '@/lib/lech-ket-cau'
import { vnTodayIso } from '@/lib/local-date'

const TAG = 'lech-ket-cau'
const tagLenh = (lsxId: string) => `lsx:${lsxId}`

/**
 * NGOÀI PRODUCTION KHÔNG GIAO VIỆC CHO NGƯỜI THẬT — máy dev / worktree chạy trên
 * chính DB thật (cùng luật tin "lệnh đổi chờ soát"). Thử thì đặt
 * `HG_BAO_LECH_THU=<user_id>` trong `.env.local`: việc giao về người đó.
 */
async function nguoiNhan(): Promise<string | null> {
  if (process.env.NODE_ENV !== 'production') return process.env.HG_BAO_LECH_THU || null
  return ketCauLechRepo.nguoiNhan()
}

/** Bỏ dòng "Cập nhật … · lần lưu của …" khi so nội dung — lưu lại y nguyên thì không đụng việc. */
const loiChinh = (s: string | null) => (s ?? '').replace(/^Cập nhật .*$/m, '').trim()

const dmy = (iso: string) => iso.split('-').reverse().join('/')

export type KetQuaBaoLech =
  | { viec: 'bo_qua'; vi: string }
  | { viec: 'tao' | 'cap_nhat' | 'het_lech'; taskId: string; soMa: number; moTa: string }

/**
 * Lệnh lệch định mức hồ sơ SP → MỘT việc cho Kỹ thuật mỗi lệnh (chủ dự án chốt
 * 27/11/2026: người nhận lấy từ settings, tự báo khi lưu, gom theo lệnh). Việc
 * còn mở thì sửa nội dung, không tạo việc mới; hết lệch thì ghi lại là đã khớp
 * và để Kỹ thuật tự đóng. `opts.nguoiNhan` cho script báo bù chỉ định thẳng.
 */
export async function baoLechKetCau(
  lsxId: string,
  actorId: string,
  opts: { nguoiNhan?: string | null; chiXem?: boolean } = {},
): Promise<KetQuaBaoLech> {
  const assigneeId = opts.nguoiNhan !== undefined ? opts.nguoiNhan : await nguoiNhan()
  if (!assigneeId) return { viec: 'bo_qua', vi: 'chưa đặt người nhận' }
  const kq = await ketCauLechService.tinhLech(lsxId)
  if (!kq) return { viec: 'bo_qua', vi: 'không có lệnh' }

  const [mo, actor, assignee] = await Promise.all([
    tasksRepo.findOpenByTag(tagLenh(lsxId)),
    usersRepo.findById(actorId),
    usersRepo.findById(assigneeId),
  ])
  if (!assignee || !assignee.is_active || assignee.deleted_at)
    return { viec: 'bo_qua', vi: 'người nhận không còn hoạt động' }
  const ngay = dmy(vnTodayIso())
  const ten = actor?.name ?? 'thống kê'

  if (kq.ds.length === 0) {
    if (!mo) return { viec: 'bo_qua', vi: 'không lệch' }
    const moTa = `Lệnh ${kq.lsx.code}: bảng chi tiết đã KHỚP định mức hồ sơ SP — không còn lệch.\nCập nhật ${ngay} · lần lưu của ${ten}.`
    if (loiChinh(mo.description) === loiChinh(moTa))
      return { viec: 'bo_qua', vi: 'không đổi' }
    if (!opts.chiXem) {
      await tasksRepo.patch(mo.id, { description: moTa })
      await activityRepo.log({
        task_id: mo.id,
        actor_id: actorId,
        action: 'updated',
        payload: { het_lech: true },
      })
    }
    return { viec: 'het_lech', taskId: mo.id, soMa: 0, moTa }
  }

  const moTa = moTaLech(kq.lsx, kq.ds, ngay, ten)
  if (mo) {
    if (loiChinh(mo.description) === loiChinh(moTa))
      return { viec: 'bo_qua', vi: 'không đổi' }
    if (!opts.chiXem) {
      await tasksRepo.patch(mo.id, { description: moTa })
      await activityRepo.log({
        task_id: mo.id,
        actor_id: actorId,
        action: 'updated',
        payload: { so_ma: kq.ds.length },
      })
    }
    return { viec: 'cap_nhat', taskId: mo.id, soMa: kq.ds.length, moTa }
  }

  if (opts.chiXem) return { viec: 'tao', taskId: '(chưa tạo)', soMa: kq.ds.length, moTa }
  const title = `Lệch kết cấu · ${kq.lsx.code}`.slice(0, 200)
  const task = await tasksRepo.insert({
    title,
    description: moTa,
    assigner_id: actorId,
    assignee_id: assigneeId,
    department_id: assignee.department_id ?? null,
    priority: 'normal',
    kind: 'assigned',
    category: 'Kết cấu',
    tags: [TAG, tagLenh(lsxId)],
  })
  await activityRepo.log({
    task_id: task.id,
    actor_id: actorId,
    action: 'created',
    payload: { title, assignee_id: assigneeId, kind: 'assigned', tu_dong: TAG },
  })
  await emit({
    name: 'task.created',
    task_id: task.id,
    title,
    assigner_id: actorId,
    assignee_id: assigneeId,
    kind: 'assigned',
  })
  return { viec: 'tao', taskId: task.id, soMa: kq.ds.length, moTa }
}

export function registerKetCauLechHandlers(): void {
  on('production.components.saved', async (e) => {
    await baoLechKetCau(e.lsx_id, e.saved_by)
  })
}
