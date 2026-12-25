'use client'

import { useEffect, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, apiErrorText } from '@/lib/api'
import {
  cotBatBuoc,
  cotDungDuoc,
  cotGoc,
  FORM_LABEL_MAX,
  gonBoCot,
  laCotGoc,
  loiBoCot,
  nhanGoc,
  type FormCol,
} from '@/lib/po-form'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { useRouterBao } from '@/lib/tai-trang'
import { DauTrang, HopThoai, INPUT, MenuBa, Nut, TD, TH, Trang } from '../../_erp/ui'
import { XemPhieu } from './xem-phieu'

/**
 * SỬA BỘ CỘT CỦA MỘT MẪU (0333). Trái: danh sách cột theo thứ tự in (đổi tên, lên,
 * xuống, bỏ) + các cột thêm được. Phải: bảng hàng dựng bằng ĐÚNG hàm của phiếu in.
 */
export function SuaMauScreen({
  ma,
  template,
  tuDat,
  daSua,
  ten: tenDau,
  cols: colsDau,
  canManage,
}: {
  ma: string
  template: PoTemplate
  /** Mẫu phòng tự đặt — đổi tên và bỏ được. */
  tuDat: boolean
  /** Có bản lưu trong DB (mẫu có sẵn: đang khác bộ cột gốc). */
  daSua: boolean
  ten: string
  cols: FormCol[]
  canManage: boolean
}) {
  const router = useRouterBao()
  const toast = useToast()
  const [ten, setTen] = useState(tenDau)
  const [cols, setCols] = useState(colsDau)
  const [busy, setBusy] = useState(false)
  const [hoi, setHoi] = useState(false)
  const [loiLuu, setLoiLuu] = useState<string | null>(null)

  const batBuoc = new Set(cotBatBuoc(template))
  const conLai = cotDungDuoc(template).filter((k) => !cols.some((c) => c.key === k))
  const doi =
    ten.trim() !== tenDau ||
    JSON.stringify(gonBoCot(template, cols)) !== JSON.stringify(gonBoCot(template, colsDau)) // prettier-ignore
  const loi =
    tuDat && ten.trim().length < 2 ? 'Chưa có tên mẫu' : loiBoCot(template, cols)
  const khoa = !canManage
    ? 'Chỉ người lập đơn mua mới sửa được mẫu'
    : (loi ?? (doi ? undefined : 'Chưa đổi gì'))

  useEffect(() => {
    if (!doi) return
    const giu = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', giu)
    return () => window.removeEventListener('beforeunload', giu)
  }, [doi])

  const sua = (f: (c: FormCol[]) => FormCol[]) => {
    setLoiLuu(null)
    setCols(f)
  }
  const doiCho = (i: number, j: number) =>
    sua((cs) => {
      const n = [...cs]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })
  /** Cột thêm đứng ngay sau tên hàng — chỗ mắt đọc đầu tiên; STT về đầu, ghi chú về cuối. */
  const them = (key: string) =>
    sua((cs) => {
      if (key === '@stt') return [{ key }, ...cs]
      if (key === '@note') return [...cs, { key }]
      const i = cs.findIndex((c) => c.key === '@name') + 1
      return [...cs.slice(0, i), { key }, ...cs.slice(i)]
    })

  async function goi(viec: () => Promise<unknown>, xong: string, ve?: string) {
    setBusy(true)
    setLoiLuu(null)
    try {
      await viec()
      toast.success(xong)
      if (ve) router.push(ve)
      else router.refresh()
    } catch (e) {
      setLoiLuu(apiErrorText(e))
    } finally {
      setBusy(false)
      setHoi(false)
    }
  }
  const url = `/api/dept/supply/po-forms/${ma}`
  const luu = () =>
    goi(
      () =>
        api(url, {
          method: 'PATCH',
          body: { ...(tuDat ? { name: ten.trim() } : {}), columns: cols },
        }),
      'Đã lưu mẫu',
    )

  return (
    <Trang>
      <DauTrang
        eyebrow="Mẫu đơn mua"
        title={ten.trim() || 'Chưa đặt tên'}
        actions={
          <>
            <Nut href="/mua-hang/mau-don">Danh sách mẫu</Nut>
            <Nut chinh khoa={khoa} busy={busy} onClick={luu}>
              Lưu mẫu
            </Nut>
            {canManage && (tuDat || daSua || doi) && (
              <MenuBa
                items={[
                  ...(!laCotGoc(template, cols)
                    ? [{ label: 'Đưa các cột về như ban đầu', onClick: () => sua(() => cotGoc(template)) }] // prettier-ignore
                    : []),
                  ...(tuDat
                    ? [{ label: 'Bỏ mẫu này', onClick: () => setHoi(true) }]
                    : []),
                ]}
              />
            )}
          </>
        }
        facts={[
          { k: 'Cách tính tiền', v: poTemplateMeta(template).label },
          { k: 'Áp dụng', v: 'Đơn lập sau khi lưu. Đơn đã lập giữ nguyên cột cũ.' },
        ]}
      />
      {(loiLuu || (loi && doi)) && (
        <div
          role="alert"
          className="border-b border-[var(--warn-line)] bg-[var(--warn-wash)] px-4 py-1.5 text-[12.5px] text-[var(--warn)]"
        >
          {loiLuu ?? loi}
        </div>
      )}
      <div className="grid min-h-0 flex-1 auto-rows-max overflow-auto bg-[var(--surface-card)] lg:auto-rows-auto lg:grid-cols-[440px_minmax(0,1fr)] lg:overflow-hidden">
        <fieldset
          disabled={!canManage}
          className="min-w-0 border-b border-[var(--line)] lg:overflow-auto lg:border-r lg:border-b-0"
        >
          {tuDat && (
            <label className="grid gap-1 border-b border-[var(--hair)] px-4 py-2.5">
              <span className="text-[12px] font-semibold text-[var(--ink-2)]">
                Tên mẫu
              </span>
              <input
                className={INPUT}
                value={ten}
                maxLength={80}
                onChange={(e) => setTen(e.target.value)}
              />
            </label>
          )}
          {conLai.length > 0 && (
            <div className="border-b border-[var(--hair)] px-4 py-2.5">
              <div className="pb-1.5 text-[12px] font-semibold text-[var(--ink-2)]">
                Thêm cột
              </div>
              <div className="flex flex-wrap gap-1.5">
                {conLai.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="rounded-[3px] border border-[var(--line)] bg-[var(--surface-card)] px-2.5 py-[5px] text-[12.5px] font-semibold hover:border-[var(--act)]"
                    onClick={() => them(k)}
                  >
                    + {nhanGoc(template, k)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={TH}>Thứ tự</th>
                <th className={TH}>Tên cột trên phiếu</th>
                <th className={TH} />
              </tr>
            </thead>
            <tbody>
              {cols.map((c, i) => {
                const goc = nhanGoc(template, c.key)
                return (
                  <tr key={c.key}>
                    <td className={`${TD} align-middle! whitespace-nowrap`}>
                      <NutNho
                        label={`Đưa cột ${goc} lên`}
                        off={i === 0}
                        onClick={() => doiCho(i, i - 1)}
                      >
                        ↑
                      </NutNho>{' '}
                      {/* prettier-ignore */}
                      <NutNho label={`Đưa cột ${goc} xuống`} off={i === cols.length - 1} onClick={() => doiCho(i, i + 1)}>↓</NutNho>{' '}
                      {/* prettier-ignore */}
                    </td>
                    <td className={TD}>
                      <input
                        aria-label={`Tên cột ${goc}`}
                        className={`${INPUT} py-[4px]!`}
                        maxLength={FORM_LABEL_MAX}
                        placeholder={goc}
                        value={c.label ?? goc}
                        onChange={(e) =>
                          sua((cs) =>
                            cs.map((x) =>
                              x.key === c.key ? { ...x, label: e.target.value } : x,
                            ),
                          )
                        }
                      />
                      {c.label != null && c.label.trim() !== goc && (
                        <span className="text-[11.5px] text-[var(--ink-3)]">
                          tên gốc: {goc}
                        </span>
                      )}
                    </td>
                    <td className={`${TD} text-right align-middle! whitespace-nowrap`}>
                      {batBuoc.has(c.key) ? (
                        <span className="text-[11.5px] text-[var(--ink-3)]">
                          bắt buộc
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Bỏ cột ${goc}`}
                          className="px-1.5 py-1 text-[12.5px] font-semibold text-[var(--act-text)] hover:underline"
                          onClick={() => sua((cs) => cs.filter((x) => x.key !== c.key))}
                        >
                          Bỏ
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </fieldset>
        <XemPhieu template={template} cols={cols} />
      </div>
      {hoi && (
        <HopThoai
          title={`Bỏ mẫu "${tenDau}"?`}
          onClose={() => setHoi(false)}
          footer={
            <>
              <Nut onClick={() => setHoi(false)}>Thôi</Nut>
              <Nut
                chinh
                busy={busy}
                onClick={
                  () =>
                  goi(() => api(url, { method: 'DELETE' }), 'Đã bỏ mẫu', '/mua-hang/mau-don') // prettier-ignore
                }
              >
                Bỏ mẫu
              </Nut>
            </>
          }
        >
          Mẫu không còn trong ô chọn khi soạn đơn. Đơn đã lập theo mẫu này vẫn in như cũ.
        </HopThoai>
      )}
    </Trang>
  )
}

function NutNho({
  label,
  off,
  onClick,
  children,
}: {
  label: string
  off: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={off}
      onClick={onClick}
      className="mr-0.5 h-[28px] w-[28px] rounded-[3px] border border-[var(--line)] bg-[var(--surface-card)] hover:border-[var(--act)] disabled:cursor-not-allowed disabled:text-[var(--ink-empty)] disabled:hover:border-[var(--line)]"
    >
      {children}
    </button>
  )
}
