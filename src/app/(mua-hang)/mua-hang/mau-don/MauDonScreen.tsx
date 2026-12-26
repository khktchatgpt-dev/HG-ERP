'use client'

import { useState } from 'react'
import Link from 'next/link'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn, todayVn } from '@/lib/date-vn'
import { cotGoc, nhanGoc, type FormCol } from '@/lib/po-form'
import { PO_TEMPLATE_META, type PoTemplate } from '@/lib/po-template'
import { useRouterBao } from '@/lib/tai-trang'
import type { PoFormRow } from '@/modules/dept/supply/po-forms.repo'
import {
  DauTrang,
  HopThoai,
  INPUT,
  Nhan,
  Nut,
  O,
  TD,
  TH,
  ThanhDuoi,
  Trang,
} from '../_erp/ui'

type Dong = {
  ma: string
  ten: string
  t: PoTemplate
  cols: FormCol[]
  form: PoFormRow | null
}

/** Mẫu phòng tự đặt đứng trước, rồi 14 mẫu có sẵn. */
function dongMau(forms: PoFormRow[]): Dong[] {
  return [
    ...forms
      .filter((f) => !f.is_base)
      .map((f) => ({ ma: f.id, ten: f.name, t: f.base_template, cols: f.columns, form: f })), // prettier-ignore
    ...Object.values(PO_TEMPLATE_META).map((m) => {
      const f = forms.find((x) => x.is_base && x.base_template === m.key) ?? null
      return { ma: m.key, ten: m.label, t: m.key, cols: f?.columns ?? cotGoc(m.key), form: f } // prettier-ignore
    }),
  ]
}

export function MauDonScreen({
  forms,
  canManage,
}: {
  forms: PoFormRow[]
  canManage: boolean
}) {
  const [tao, setTao] = useState(false)
  const rows = dongMau(forms)
  const tuDat = rows.filter((r) => r.form && !r.form.is_base).length
  return (
    <Trang>
      <DauTrang
        eyebrow="Danh mục"
        title="Mẫu đơn mua"
        actions={
          <Nut
            chinh
            khoa={canManage ? undefined : 'Chỉ người lập đơn mua mới tạo được mẫu'}
            onClick={() => setTao(true)}
          >
            Tạo mẫu mới
          </Nut>
        }
      />
      <div className="min-h-0 flex-1 overflow-auto bg-[var(--surface-card)]">
        <table className="w-full min-w-[820px] border-collapse">
          <thead>
            <tr>
              <th className={`${TH} w-[220px]`}>Mẫu</th>
              <th className={TH}>Cột in trên phiếu</th>
              <th className={TH}>Tình trạng</th>
              <th className={TH}>Sửa gần nhất</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.ma} className="hover:bg-[var(--act-wash)]">
                <td className={`${TD} align-top`}>
                  <Link
                    href={`/mua-hang/mau-don/${r.ma}`}
                    className="font-semibold text-[var(--act-text)] hover:underline"
                  >
                    {r.ten}
                  </Link>
                  {r.form && !r.form.is_base && (
                    <span className="block text-[11.5px] text-[var(--ink-3)]">
                      tính tiền như {PO_TEMPLATE_META[r.t].label}
                    </span>
                  )}
                </td>
                <td className={`${TD} align-top text-[var(--ink-2)]`}>
                  {r.cols.map((c) => c.label ?? nhanGoc(r.t, c.key)).join(' · ')}
                </td>
                <td className={`${TD} align-top`}>
                  {!r.form ? (
                    <span className="text-[var(--ink-3)]">Có sẵn</span>
                  ) : r.form.is_base ? (
                    <Nhan>Đã sửa cột</Nhan>
                  ) : (
                    <Nhan>Phòng tự đặt</Nhan>
                  )}
                </td>
                <td className={`${TD} align-top whitespace-nowrap`}>
                  {r.form
                    ? `${isoToVn(todayVn(new Date(r.form.updated_at)))}${r.form.updated_by_name ? ` · ${r.form.updated_by_name}` : ''}`
                    : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ThanhDuoi
        left={
          <span>
            {rows.length} mẫu, trong đó {tuDat} mẫu phòng tự đặt
          </span>
        }
      />
      {tao && <TaoMau rows={rows} onClose={() => setTao(false)} />}
    </Trang>
  )
}

function TaoMau({ rows, onClose }: { rows: Dong[]; onClose: () => void }) {
  const router = useRouterBao()
  const [ten, setTen] = useState('')
  const [tu, setTu] = useState('')
  const [loi, setLoi] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const goc = rows.find((r) => r.ma === tu)
  const thieu =
    ten.trim().length < 2 ? 'Chưa có tên mẫu' : !goc ? 'Chưa chọn mẫu để chép' : undefined

  async function luu() {
    if (!goc) return
    setBusy(true)
    setLoi(null)
    try {
      const r = await api<{ id: string }>('/api/dept/supply/po-forms', {
        method: 'POST',
        body: { base_template: goc.t, name: ten.trim(), columns: goc.cols },
      })
      router.push(`/mua-hang/mau-don/${r.id}`)
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title="Tạo mẫu mới"
      onClose={onClose}
      footer={
        <>
          {loi && <span className="mr-auto text-[12px] text-[var(--stop)]">{loi}</span>}
          <Nut onClick={onClose}>Thôi</Nut>
          <Nut chinh khoa={thieu} busy={busy} onClick={luu}>
            Tạo và sửa cột
          </Nut>
        </>
      }
    >
      <O label="Tên mẫu">
        <input
          autoFocus
          aria-label="Tên mẫu"
          className={INPUT}
          value={ten}
          maxLength={80}
          placeholder="Nệm – giá USD"
          onChange={(e) => setTen(e.target.value)}
        />
      </O>
      <O
        label="Chép từ mẫu"
        help="Mẫu mới lấy bộ cột và cách tính tiền của mẫu này. Cách tính tiền không đổi được về sau."
      >
        <select
          aria-label="Chép từ mẫu"
          className={INPUT}
          value={tu}
          onChange={(e) => setTu(e.target.value)}
        >
          <option value="" disabled>
            — Chọn mẫu —
          </option>
          {rows.map((r) => (
            <option key={r.ma} value={r.ma}>
              {r.ten}
            </option>
          ))}
        </select>
      </O>
    </HopThoai>
  )
}
