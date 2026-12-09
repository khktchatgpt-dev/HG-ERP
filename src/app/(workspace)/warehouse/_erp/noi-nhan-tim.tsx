'use client'

import { useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { NHOM_NOI_NHAN, doanNhom, locNoiNhan, type NoiNhan } from '@/lib/kho-noi-nhan'
import { OTim } from './o-tim'

type Opt = NoiNhan & { moi?: boolean }

const khopTen = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Ô chọn NƠI NHẬN (0311, bản vẽ https://claude.ai/artifact/XPaESqZXtiSYfWvDcP5QHf, duyệt
 * 05/12/2026) — dùng chung Xuất hàng + Hoàn kho. Gõ là ra, gợi ý kèm nhóm (Tổ sản xuất /
 * Khoán / Khác); hàng "Hay dùng" là các nơi phiếu gần đây nhắm tới (không còn dãy nút
 * kéo dài đầu phiếu). Gõ tên chưa có → dòng cuối "+ Thêm … làm nơi nhận mới": Kho tự
 * thêm ngay tại chỗ, không phải vào cài đặt. Nhóm của nơi mới đoán theo tên (có "khoán"
 * → Khoán), đổi được sau ở danh mục.
 */
export function NoiNhanTim({
  id,
  label,
  list,
  gan,
  value,
  onPick,
  need,
  disabled,
  width = 420,
  goiYGan = false,
}: {
  id?: string
  label: string
  list: NoiNhan[]
  /** Id các nơi dùng gần đây, mới nhất trước. */
  gan: string[]
  value: { id: string; name: string } | null
  onPick: (n: NoiNhan) => void
  need?: boolean
  disabled?: boolean
  width?: number
  /**
   * Nơi hay dùng đứng ĐẦU danh sách gợi ý (ô rỗng mở ra là thấy) thay cho hàng nút
   * "Hay dùng" dưới ô — màn Xuất hàng dựng lại 09/12/2026 (Q6) để đầu phiếu một hàng.
   */
  goiYGan?: boolean
}) {
  const [moi, setMoi] = useState<NoiNhan[]>([])
  const [loi, setLoi] = useState<string | null>(null)
  const ds = useMemo(() => [...list, ...moi], [list, moi])
  const cur = useMemo<Opt | null>(
    () =>
      value
        ? (ds.find((d) => d.id === value.id) ?? {
            id: value.id,
            name: value.name,
            grp: 'khac',
            department_id: null,
          })
        : null,
    [value, ds],
  )
  const hayDung = useMemo(
    () =>
      gan
        .map((g) => ds.find((d) => d.id === g))
        .filter((d): d is NoiNhan => !!d)
        .slice(0, 5),
    [gan, ds],
  )

  const loc = (q: string): Opt[] => {
    let ra: Opt[] = locNoiNhan(ds, q)
    if (goiYGan && !q.trim() && hayDung.length > 0) {
      const dau = new Set(hayDung.map((h) => h.id))
      ra = [...hayDung, ...ra.filter((o) => !dau.has(o.id))]
    }
    const ten = q.trim().replace(/\s+/g, ' ')
    if (ten.length >= 2 && !ds.some((d) => khopTen(d.name, ten)))
      ra.push({ id: '', name: ten, grp: doanNhom(ten), department_id: null, moi: true })
    return ra
  }

  async function chon(o: Opt) {
    setLoi(null)
    if (!o.moi) return onPick(o)
    try {
      const tao = await api<NoiNhan>('/api/dept/warehouse/noi-nhan', {
        method: 'POST',
        body: { name: o.name, grp: o.grp },
      })
      setMoi((m) => (m.some((x) => x.id === tao.id) ? m : [...m, tao]))
      onPick(tao)
    } catch (e) {
      setLoi(apiErrorText(e, 'Không thêm được nơi nhận'))
    }
  }

  return (
    <div>
      <span id={id ? `${id}-wrap` : undefined} tabIndex={-1}>
        <OTim<Opt>
          id={id}
          loc={loc}
          keyOf={(o) => o.id || `moi:${o.name}`}
          textOf={(o) => o.name}
          value={cur}
          giuChu
          onPick={(o) => void chon(o)}
          render={(o) =>
            o.moi ? (
              <span className="kh-lnk">
                + Thêm “{o.name}” làm nơi nhận mới · nhóm {NHOM_NOI_NHAN[o.grp]}
              </span>
            ) : (
              <span style={{ display: 'flex', gap: 10, justifyContent: 'space-between' }}>
                <span>{o.name}</span>
                <span className="kh-mut">
                  {goiYGan && hayDung.some((h) => h.id === o.id) ? 'hay dùng · ' : ''}
                  {NHOM_NOI_NHAN[o.grp]}
                </span>
              </span>
            )
          }
          label={label}
          placeholder="chọn hoặc gõ tên tổ / khoán / phòng…"
          tone={need ? 'need' : undefined}
          disabled={disabled}
          width={width}
          rong="Gõ tên nơi nhận"
          moKhiRong
        />
      </span>
      {loi && (
        <div className="kh-stop" role="alert" style={{ fontSize: 12, marginTop: 3 }}>
          {loi}
        </div>
      )}
      {!goiYGan && hayDung.length > 0 && (
        <div style={{ marginTop: 5 }} aria-label="Nơi nhận hay dùng">
          <span className="kh-mut" style={{ fontSize: 11 }}>
            Hay dùng:&nbsp;
          </span>
          {hayDung.map((n) => (
            <button
              key={n.id}
              type="button"
              className={value?.id === n.id ? 'kh-chip on' : 'kh-chip'}
              disabled={disabled}
              onClick={() => onPick(n)}
            >
              {n.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
