import { db } from '@/server/db'

/** Người Kỹ thuật nhận việc báo lệch — `settings.ket_cau_lech_assignee` (uuid). Trống = tắt. */
const SETTINGS_KEY = 'ket_cau_lech_assignee'

export const ketCauLechRepo = {
  async nguoiNhan(): Promise<string | null> {
    const { data } = await db()
      .from('settings')
      .select('value')
      .eq('key', SETTINGS_KEY)
      .maybeSingle()
    const v = (data as { value: unknown } | null)?.value
    return typeof v === 'string' && v.length > 0 ? v : null
  },
}
