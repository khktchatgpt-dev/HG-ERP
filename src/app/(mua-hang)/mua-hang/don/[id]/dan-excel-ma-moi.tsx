'use client'

import { Btn, Combobox, Pick, TextInput } from '@/components/kit'
import { api, ApiError, apiErrorText } from '@/lib/api'
import type { PoMaterial } from '@/lib/po-material.types'
import type { MaterialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'
import { dvtLa, type MaMoi } from '@/app/(mua-hang)/mua-hang/don/_lib/ma-moi'

/** Phần "dòng chưa có mã" của hộp Dán từ Excel (B2): khai mã mới tại dòng, tìm mã khác. */

export const TAX_RONG: MaterialTaxonomy = { units: [], groups: [], packUnits: [] }

export const timVatTu = async (q: string) =>
  (
    await api<{ materials: PoMaterial[] }>(
      `/api/dept/supply/po-materials?q=${encodeURIComponent(q)}&limit=12`,
    )
  ).materials

export type KetQuaTao = { id: string } | { loi: string }

/**
 * Tạo một mã. Tên + quy cách đã có trong danh mục thì máy chủ trả 409 kèm id mã đó →
 * dùng luôn mã có sẵn (hai dòng giống nhau trên cùng tờ cũng về một mã nhờ chỗ này).
 */
export async function taoMotMa(body: Record<string, unknown>): Promise<KetQuaTao> {
  try {
    const { material } = await api<{ material: { id: string } }>(
      '/api/dept/warehouse/materials',
      { method: 'POST', body },
    )
    return { id: material.id }
  } catch (e) {
    const id = e instanceof ApiError && e.code?.match(/^MATERIAL_EXISTS:(.+)$/)?.[1]
    return id ? { id } : { loi: apiErrorText(e) }
  }
}

export function KhaiMaMoi({
  moi,
  tax,
  gan,
  loi,
  onDoi,
  onDung,
}: {
  moi: MaMoi
  tax: MaterialTaxonomy
  /** Mã gần giống đang có — bày ngay đây để khỏi mở trùng. */
  gan: PoMaterial[]
  loi?: string
  onDoi: (patch: Partial<MaMoi>) => void
  onDung: (k: number) => void
}) {
  const la = dvtLa(moi, tax)
  const dvt = tax.units.includes(moi.unit) || !moi.unit ? tax.units : [moi.unit, ...tax.units] // prettier-ignore
  return (
    <div className="py-1">
      <div className="flex flex-wrap items-end gap-2">
        <O label="Tên mã mới" className="min-w-[220px] flex-1">
          <TextInput
            label="Tên mã mới"
            maxLength={200}
            value={moi.name}
            onCommit={(name) => onDoi({ name })}
          />
        </O>
        <O label="Quy cách" className="w-[170px]">
          <TextInput
            label="Quy cách mã mới"
            maxLength={200}
            value={moi.spec}
            onCommit={(spec) => onDoi({ spec })}
          />
        </O>
        <O label="ĐVT">
          <Pick
            label="ĐVT mã mới"
            width={100}
            value={moi.unit}
            onChange={(unit) => onDoi({ unit })}
            options={[
              ...(moi.unit ? [] : [{ value: '', label: '— chọn —' }]),
              ...dvt.map((u) => ({ value: u, label: u })),
            ]}
          />
        </O>
        <O label="Nhóm">
          <NhomPick value={moi.group} tax={tax} onChange={(group) => onDoi({ group })} />
        </O>
      </div>
      {la && <p className="k-t-warn text-k-sm mt-1">{la}. Kiểm tra lại trước khi tạo</p>}
      {loi && <p className="k-t-stop text-k-sm mt-1">Chưa tạo được: {loi}</p>}
      {gan.length > 0 && (
        <div className="text-k-sm mt-2 flex flex-col items-start gap-1">
          <span className="k-t-warn">Mã gần giống đang có:</span>
          {gan.slice(0, 4).map((c, k) => (
            <span key={c.id} className="inline-flex items-center gap-1.5">
              <span>
                <span className="num">{c.code}</span> · {c.name}
                {c.spec && <span className="text-[var(--ink-3)]"> · {c.spec}</span>}
              </span>
              <Btn onClick={() => onDung(k)}>Dùng mã này</Btn>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function NhomPick({
  value,
  tax,
  label = 'Nhóm mã mới',
  onChange,
}: {
  value: string
  tax: MaterialTaxonomy
  label?: string
  onChange: (g: string) => void
}) {
  return (
    <Pick
      label={label}
      width={230}
      value={value}
      onChange={onChange}
      options={[
        { value: '', label: '— chọn nhóm —' },
        ...tax.groups.map((g) => ({ value: g.name, label: g.name })),
      ]}
    />
  )
}

export function TimMaKhac({ onChon }: { onChon: (m: PoMaterial) => void }) {
  return (
    <div className="py-1">
      <Combobox<PoMaterial>
        label="Tìm mã trong danh mục"
        placeholder="Gõ mã, tên hoặc quy cách"
        width={420}
        search={timVatTu}
        keyOf={(m) => m.id}
        render={(m) => (
          <span className="text-k-sm">
            <span className="num">{m.code}</span> · {m.name}
            {m.spec && ` · ${m.spec}`} · {m.unit}
          </span>
        )}
        onPick={onChon}
      />
    </div>
  )
}

const O = ({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) => (
  <div className={className}>
    <div className="text-k-sm mb-0.5 text-[var(--ink-3)]">{label}</div>
    {children}
  </div>
)
