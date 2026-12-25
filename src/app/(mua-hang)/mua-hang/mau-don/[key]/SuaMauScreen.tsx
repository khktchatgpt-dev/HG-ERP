'use client'

import { useEffect, useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { api, apiErrorText } from '@/lib/api'
import {
  cotBatBuoc,
  cotDungDuoc,
  cotGoc,
  gonBoCot,
  laCotGoc,
  loiBoCot,
  nhanGoc,
  tenSoSanh,
  type FormCol,
} from '@/lib/po-form'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { useRouterBao } from '@/lib/tai-trang'
import { DauTrang, HopThoai, INPUT, MenuBa, Nhan, Nut, Trang } from '../../_erp/ui'
import { CotMoi } from './cot-moi'
import { CotDangChon, ThemCot } from './khoi-cot'
import { XemPhieu } from './xem-phieu'

/**
 * SỬA BỘ CỘT CỦA MỘT MẪU (0333) — sửa THẲNG trên bảng hàng của phiếu: chọn cột, kéo đổi
 * chỗ; dưới bảng là khối của cột đang chọn rồi tới các cột thêm được.
 */
export function SuaMauScreen({
  ma,
  template,
  tuDat,
  daSua,
  ten: tenDau,
  cols: colsDau,
  cotPhong = [],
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
  /** Cột phòng tự tạo ở mọi mẫu — dùng lại được, cùng khoá thì đổi mẫu không mất số. */
  cotPhong?: FormCol[]
  canManage: boolean
}) {
  const router = useRouterBao()
  const toast = useToast()
  const [ten, setTen] = useState(tenDau)
  const [cols, setCols] = useState(colsDau)
  const [busy, setBusy] = useState(false)
  const [hoi, setHoi] = useState(false)
  const [taoCot, setTaoCot] = useState(false)
  const [loiLuu, setLoiLuu] = useState<string | null>(null)

  const [chonKey, setChon] = useState('@name')
  const [vuong, setVuong] = useState<string | null>(null)
  const viTri = Math.max(0, cols.findIndex((c) => c.key === chonKey)) // prettier-ignore
  const chon = cols[viTri]

  const batBuoc = new Set(cotBatBuoc(template))
  const tenCua = (c: FormCol) => c.label?.trim() || nhanGoc(template, c.key)
  const conLai: FormCol[] = [
    ...cotDungDuoc(template).map((key) => ({ key })),
    ...cotPhong.filter((c) => !cols.some((x) => tenSoSanh(tenCua(x)) === tenSoSanh(c.label ?? ''))), // prettier-ignore
  ].filter((k) => !cols.some((c) => c.key === k.key))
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
  /** Đổi chỗ: sai luật thứ tự thì giữ nguyên và nói vì sao, không để mẫu rơi vào thế lỗi. */
  const doiCho = (i: number, j: number) => {
    const n = [...cols]
    n.splice(j, 0, ...n.splice(i, 1))
    const v = loiBoCot(template, cols) ? null : loiBoCot(template, n)
    setVuong(v)
    if (!v) sua(() => n)
  }
  const doiChon = (key: string) => {
    setVuong(null)
    setChon(key)
  }
  /** Cột thêm đứng ngay sau cột đang chọn và được chọn luôn; STT về đầu, ghi chú về cuối. */
  const them = (cot: FormCol) => {
    doiChon(cot.key)
    sua((cs) => {
      if (cot.key === '@stt') return [cot, ...cs]
      if (cot.key === '@note') return [...cs, cot]
      return [...cs.slice(0, viTri + 1), cot, ...cs.slice(viTri + 1)]
    })
  }
  const bo = () => {
    doiChon((cols[viTri + 1] ?? cols[viTri - 1]).key)
    sua((cs) => cs.filter((_, i) => i !== viTri))
  }
  const datTen = (label: string | undefined) =>
    sua((cs) =>
      cs.map((x, i) => {
        if (i !== viTri) return x
        const r: FormCol = { ...x, label }
        if (label === undefined) delete r.label
        return r
      }),
    )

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
        status={doi && <Nhan tone="warn">Chưa lưu</Nhan>}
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
                    ? [{ label: 'Đưa các cột về như ban đầu', onClick: () => { doiChon('@name'); sua(() => cotGoc(template)) } }] // prettier-ignore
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
      <div className="min-h-0 flex-1 overflow-auto bg-[var(--surface-card)]">
        {tuDat && (
          <label className="grid gap-1 border-b border-[var(--hair)] px-4 py-2.5">
            <span className="text-[12px] font-semibold text-[var(--ink-2)]">Tên mẫu</span>
            <input
              className={`${INPUT} max-w-[420px]`}
              value={ten}
              maxLength={80}
              disabled={!canManage}
              onChange={(e) => setTen(e.target.value)}
            />
          </label>
        )}
        <section
          aria-label="Bảng hàng trên phiếu"
          className="border-b border-[var(--line)] bg-[var(--surface)] px-4 py-3"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 pb-2">
            <span className="text-[13px] font-bold">Bảng hàng trên phiếu in</span>
            <span className="text-[12.5px] text-[var(--ink-2)]">
              {cols.length} cột, số liệu ví dụ.
              {canManage && ' Bấm vào cột để sửa'}
              {canManage && (
                <span className="max-md:hidden">, kéo tiêu đề để đổi chỗ</span>
              )}
              {canManage && '.'}
            </span>
          </div>
          <XemPhieu
            template={template}
            cols={cols}
            chon={chon.key}
            suaDuoc={canManage}
            onChon={doiChon}
            onKeo={
              (k, dich) =>
              doiCho(cols.findIndex((c) => c.key === k), cols.findIndex((c) => c.key === dich)) // prettier-ignore
            }
          />
        </section>
        {canManage && (
          <>
            <CotDangChon
              template={template}
              cot={chon}
              viTri={viTri}
              tong={cols.length}
              batBuoc={batBuoc.has(chon.key)}
              vuong={vuong}
              onTen={datTen}
              onDoi={(b) => doiCho(viTri, viTri + b)}
              onBo={bo}
            />
            <ThemCot
              conLai={conLai}
              tenCua={tenCua}
              sau={tenCua(chon)}
              onThem={them}
              onTao={() => setTaoCot(true)}
            />
          </>
        )}
        <p className="border-t border-[var(--hair)] px-4 py-3 text-[12.5px] text-[var(--ink-2)]">
          Khi in, cột mà cả đơn không dòng nào có dữ liệu sẽ tự ẩn. Đơn USD có tỷ giá sẽ
          tự có thêm cột đơn giá VND.
        </p>
      </div>
      {taoCot && (
        <CotMoi
          dangCo={cols.map(tenCua)}
          themDuoc={conLai.map(tenCua)}
          onThem={them}
          onClose={() => setTaoCot(false)}
        />
      )}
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
