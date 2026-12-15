'use client'

import { useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { HopThoai } from '../_erp/o-nhap'

type Ma = { id: string; code: string; shelf_location: string | null; min_stock: number }

/** Số kiểu VN ("1.500" = 1500, "2,5" = 2.5); rỗng = không đổi; sai = NaN. */
function docNguong(v: string): number | null {
  const t = v.trim()
  if (!t) return null
  const n = Number(t.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

/**
 * ĐẶT KỆ / NGƯỠNG CHO NHIỀU MÃ MỘT LƯỢT (15/12/2026, mục 1 rà Kho).
 *
 * Ô để trống = giữ nguyên. Ghi lần lượt từng mã qua đúng `PATCH …/materials/[id]`
 * mà ô gõ trên dòng đang dùng — cùng quyền `warehouse.material.update`, mỗi mã
 * một dòng sổ vết. Mã đã đúng giá trị thì không gửi. Mã nào hỏng thì báo tên,
 * các mã còn lại vẫn ghi.
 */
export function DatKeNguongHop({
  ds,
  keList,
  onClose,
  onDone,
}: {
  ds: Ma[]
  /** id `<datalist>` gợi ý kệ của màn. */
  keList: string
  onClose: () => void
  /** `doi` = các mã đã ghi xong + giá trị mới; `cau` = câu báo. */
  onDone: (
    doi: { id: string; patch: { shelf_location?: string; min_stock?: number } }[],
    cau: string,
    loi: boolean,
  ) => void
}) {
  const [ke, setKe] = useState('')
  const [nguong, setNguong] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)

  const keMoi = ke.trim() || null
  const nguongMoi = docNguong(nguong)
  const nguongSai = nguongMoi != null && Number.isNaN(nguongMoi)
  const viec = ds
    .map((m) => {
      const patch: { shelf_location?: string; min_stock?: number } = {}
      if (keMoi && keMoi !== m.shelf_location) patch.shelf_location = keMoi
      if (nguongMoi != null && !nguongSai && nguongMoi !== m.min_stock)
        patch.min_stock = nguongMoi
      return { m, patch }
    })
    .filter((v) => Object.keys(v.patch).length > 0)

  const chan = nguongSai
    ? 'Ngưỡng phải là số ≥ 0'
    : !keMoi && nguongMoi == null
      ? 'Gõ kệ hoặc ngưỡng (ô trống = giữ nguyên)'
      : viec.length === 0
        ? `Cả ${ds.length} mã đã đúng giá trị này`
        : null

  async function lam() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    const xong: { id: string; patch: { shelf_location?: string; min_stock?: number } }[] =
      []
    const hong: string[] = []
    for (const { m, patch } of viec) {
      try {
        await api(`/api/dept/warehouse/materials/${m.id}`, {
          method: 'PATCH',
          body: patch,
        })
        xong.push({ id: m.id, patch })
      } catch (e) {
        hong.push(`${m.code}: ${apiErrorText(e)}`)
      }
    }
    if (xong.length === 0) {
      setLoi(`Không ghi được mã nào — ${hong.join('; ')}`)
      setBusy(false)
      return
    }
    const gi =
      [keMoi && `kệ ${keMoi}`, nguongMoi != null && `ngưỡng ${nguongMoi.toLocaleString('vi-VN')}`] // prettier-ignore
        .filter(Boolean)
        .join(' · ')
    const cau = `Đã đặt ${gi} cho ${xong.length} mã`
    onDone(
      xong,
      hong.length > 0
        ? `${cau} · ${hong.length} mã không ghi được — ${hong.join('; ')}`
        : `${cau}.`,
      hong.length > 0,
    )
  }

  const nhan = (t: string) => (
    <span className="kh-mut" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{t}</span>
  ) // prettier-ignore

  return (
    <HopThoai
      title={`Đặt kệ / ngưỡng cho ${ds.length} mã`}
      subtitle={ds.map((m) => m.code).join(' · ')}
      onClose={busy ? () => {} : onClose}
      width={520}
      footer={
        <>
          <span style={{ marginRight: 'auto', fontSize: 12.5 }}>
            {loi ? (
              <span className="kh-stop" role="alert">{loi}</span>
            ) : chan ? (
              <span className={nguongSai ? 'kh-stop' : 'kh-mut'}>{chan}</span>
            ) : (
              <span className="kh-mut">{viec.length} / {ds.length} mã sẽ đổi</span>
            )}
          </span>
          <button type="button" className="kh-btn" onClick={onClose} disabled={busy}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            disabled={busy || chan != null}
            onClick={() => void lam()}
          >
            {busy ? 'Đang ghi…' : `Ghi ${viec.length} mã`}
          </button>
        </>
      } // prettier-ignore
    >
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {nhan('Kệ gợi ý')}
          <input
            className="kh-o"
            value={ke}
            onChange={(e) => setKe(e.target.value)}
            list={keList}
            maxLength={50}
            placeholder="trống = giữ nguyên"
            aria-label="Kệ gợi ý"
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {nhan('Ngưỡng tối thiểu')}
          <input
            className={nguongSai ? 'kh-o num need' : 'kh-o num'}
            value={nguong}
            onChange={(e) => setNguong(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="trống = giữ nguyên"
            aria-label="Ngưỡng tối thiểu"
          />
        </label>
      </div>
      <p className="kh-mut" style={{ fontSize: 12.5 }}>
        Mỗi mã ghi một dòng sổ vết như khi sửa trên dòng. Mã đã đúng giá trị thì bỏ qua.
        Muốn xoá kệ của mã thì sửa trên dòng.
      </p>
    </HopThoai>
  ) // prettier-ignore
}
