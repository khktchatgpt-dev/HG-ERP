'use client'

import { useId, useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { saveBlockReason } from '@/lib/material-edit'
import {
  useMaterialCore,
  type MaterialCore,
} from '@/components/warehouse/useMaterialCore'
import type { Material } from '@/modules/dept/warehouse/warehouse.repo'
import { GoiY, HopThoai, OChu, OSo, docSoVn } from '../../_erp/o-nhap'
import { DoiChieu, OMaMoi, useMaTuCap } from '../../vat-tu/sua-ma-phu'

const soChu = (v: string) => (v.trim() === '' ? '' : String(docSoVn(v)))

/**
 * TẠO NHANH VẬT TƯ NGAY TRONG PHIẾU NHẬP NGOÀI ĐƠN (bản vẽ
 * https://claude.ai/artifact/Uj8RXqVcNWq6mzzLykVKX1, duyệt 05/12/2026).
 *
 * Bản GỌN của hộp "Thêm mã" (`vat-tu/sua-ma.tsx`): chỉ Nhóm · Tên · ĐVT, mã tự
 * cấp xem trước. Dùng CHUNG bộ não `useMaterialCore` + `useMaTuCap` và cùng
 * `POST materials`, nên hai chỗ không thể lệch luật nhau (nhóm quyết định mã,
 * đối chiếu tên gần giống phải tích, ĐVT lạ phải xác nhận, barem lệch phải xác
 * nhận). Kệ, ngưỡng tồn, mã vạch, quy cách để trống — điền sau ở Danh mục.
 * Nhóm có ô quy đổi (kg/m, dài cây, kg/đơn vị) thì hiện thêm đúng các ô đó.
 */
export function TaoNhanhHop({
  ten,
  onClose,
  onTao,
  onDungMa,
}: {
  /** Chữ vừa gõ ở ô Thêm dòng — điền sẵn làm tên. */
  ten: string
  onClose: () => void
  /** Mã vừa tạo — màn thêm luôn dòng vào phiếu. */
  onTao: (m: Material) => void
  /** "Dùng mã này" ở khối gần giống — màn thêm dòng của mã đó. */
  onDungMa: (code: string) => void
}) {
  const dsDvt = useId()
  const [busy, setBusy] = useState(false)
  const [loiGhi, setLoiGhi] = useState<string | null>(null)
  const [daThu, setDaThu] = useState(false)
  const [daDoiChieu, setDaDoiChieu] = useState('')

  const s = useMaterialCore({ active: true, initial: { group_name: '', name: ten } })
  const { f } = s
  const set = (k: keyof MaterialCore) => (v: string) => s.setF((p) => ({ ...p, [k]: v }))
  const ma = useMaTuCap(f.group_name)
  const canDoiChieu = s.similar.length > 0 && daDoiChieu !== f.name
  const unitWarnOpen = s.unitWarn != null && !s.unitConfirmed
  const units = useMemo(() => s.tax.units.filter(Boolean), [s.tax.units])
  const quyDoi = s.needsBarWeight || (s.needsWeight && s.sheetLike)

  const why =
    saveBlockReason({
      name: f.name,
      unit: f.unit,
      unitUnconfirmed: unitWarnOpen,
      baremUnconfirmed: s.baremBlocked && !s.baremConfirmed,
      kgOffPct: s.kgOff || null,
      clearedUnconfirmed: [],
    }) ??
    (!f.group_name.trim() ? 'chọn nhóm vật tư' : null) ??
    (ma.rieng && !ma.code.trim() ? 'gõ mã riêng hoặc bấm “tự cấp mã”' : null) ??
    (canDoiChieu ? `tích “đã đối chiếu” ${s.similar.length} mã gần giống` : null)

  /** Chặn thì nhảy tới ô phải sửa (câu chặn BẤM ĐƯỢC — khuôn F). */
  const nhayToi = () => {
    const id = !f.group_name.trim()
      ? 'tn-nhom'
      : !f.name.trim()
        ? 'tn-ten'
        : !f.unit.trim() || unitWarnOpen
          ? 'tn-dvt'
          : ma.rieng && !ma.code.trim()
            ? 'tn-ma'
            : canDoiChieu
              ? 'tn-doichieu'
              : null
    if (id) document.getElementById(id)?.focus()
  }

  async function luu() {
    setDaThu(true)
    if (why) return nhayToi()
    if (busy) return
    setBusy(true)
    setLoiGhi(null)
    try {
      const r = await api<{ material: Material }>('/api/dept/warehouse/materials', {
        method: 'POST',
        body: {
          ...s.corePayload(),
          // Bỏ trống = server tự cấp (đúng hàm đã cho xem trước).
          code: ma.rieng ? ma.code.trim() : null,
          shelf_location: null,
          min_stock: 0,
          barcode: null,
        },
      })
      onTao(r.material)
    } catch (e) {
      setLoiGhi(apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <HopThoai
      title="Tạo nhanh vật tư"
      subtitle="mã cấp khi lưu · chọn nhóm trước, nhóm quyết định mã"
      onClose={onClose}
      width={600}
      footer={
        <>
          <span style={{ marginRight: 'auto', fontSize: 12.5 }}>
            {loiGhi ? (
              <span className="kh-stop" role="alert">
                Chưa tạo được: {loiGhi}
              </span>
            ) : why && daThu ? (
              <button
                type="button"
                className="kh-stop kh-lnk"
                style={{ fontFamily: 'inherit' }}
                onClick={nhayToi}
              >
                Chưa tạo được: {why}
              </button>
            ) : (
              <span className="kh-mut">
                Kệ, ngưỡng tồn, mã vạch để trống — điền sau ở Danh mục vật tư
              </span>
            )}
          </span>
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!why || busy || undefined}
            title={why ?? undefined}
            onClick={() => void luu()}
          >
            {busy ? 'Đang tạo…' : 'Tạo và thêm dòng'}
          </button>
        </>
      }
    >
      <datalist id={dsDvt}>
        {units.map((u) => (
          <option key={u} value={u} />
        ))}
      </datalist>
      <div className="kh-sec">
        <div className="kh-fg">
          <label className="w2">
            <span className={daThu && !f.group_name.trim() ? 'k need' : 'k'}>Nhóm *</span>
            <select
              id="tn-nhom"
              className="kh-o"
              value={f.group_name}
              onChange={(e) =>
                s.setF((p) => ({ ...p, group_name: e.target.value, sub_group: '' }))
              }
              aria-label="Nhóm"
            >
              <option value="">— chưa chọn —</option>
              {s.tax.groups.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label className="w2">
            <span className="k">Mã</span>
            <OMaMoi
              ma={ma}
              group={f.group_name}
              need={daThu && ma.rieng && !ma.code.trim()}
            />
          </label>
          <label className="w3">
            <span className={daThu && !f.name.trim() ? 'k need' : 'k'}>Tên vật tư *</span>
            <OChu
              id="tn-ten"
              value={f.name}
              onCommit={set('name')}
              label="Tên vật tư"
              maxLength={200}
            />
          </label>
          <label>
            <span className={unitWarnOpen || (daThu && !f.unit.trim()) ? 'k need' : 'k'}>
              ĐVT *
            </span>
            <OChu
              id="tn-dvt"
              value={f.unit}
              onCommit={set('unit')}
              list={dsDvt}
              label="ĐVT"
              tone={unitWarnOpen ? 'need' : undefined}
            />
          </label>
          {quyDoi &&
            (s.needsBarWeight ? (
              <>
                <label>
                  <span className={s.baremBlocked && !s.baremConfirmed ? 'k need' : 'k'}>
                    kg / m
                  </span>
                  <OSo
                    value={f.kg_per_m}
                    onCommit={(v) => set('kg_per_m')(soChu(v))}
                    label="kg trên mét"
                    tone={s.baremBlocked && !s.baremConfirmed ? 'need' : undefined}
                  />
                </label>
                <label>
                  <span className="k">Dài cây (m)</span>
                  <OSo
                    value={f.default_bar_length_m}
                    onCommit={(v) => set('default_bar_length_m')(soChu(v))}
                    label="Dài cây (m)"
                  />
                </label>
              </>
            ) : (
              <label>
                <span className="k">kg mỗi {f.unit || 'đơn vị'}</span>
                <OSo
                  value={f.kg_per_unit}
                  onCommit={(v) => set('kg_per_unit')(soChu(v))}
                  label="kg mỗi đơn vị"
                />
              </label>
            ))}
          {s.specSuggest && !f.spec.trim() && (
            <div className="w4">
              <GoiY tone="mut" onClick={() => set('spec')(s.specSuggest ?? '')}>
                Tên có quy cách “{s.specSuggest}” — bấm để điền
              </GoiY>
            </div>
          )}
        </div>
      </div>

      {unitWarnOpen && s.unitWarn && (
        <div className="kh-note stop">
          <span className="tag">ĐVT lạ</span>
          <span>
            {s.unitWarn.kind === 'suggest'
              ? `Danh mục có “${s.unitWarn.suggest}” — nghi gõ nhầm.`
              : `ĐVT “${f.unit}” chưa ai dùng trong danh mục.`}{' '}
            Phiếu nhập, xuất, tồn đều đếm theo đơn vị này.{' '}
            <button
              type="button"
              className="kh-lnk"
              style={{ fontFamily: 'inherit' }}
              onClick={s.confirmUnit}
            >
              Đúng là “{f.unit}”
            </button>
          </span>
        </div>
      )}
      {s.baremBlocked && !s.baremConfirmed && (
        <div className="kh-note stop">
          <span className="tag">Barem lệch</span>
          <span>
            Số gõ lệch quá 5% so với số máy tính — nghi gõ nhầm dấu chấm.{' '}
            <button
              type="button"
              className="kh-lnk"
              style={{ fontFamily: 'inherit' }}
              onClick={s.confirmBarem}
            >
              Đúng là số này
            </button>
          </span>
        </div>
      )}
      {s.similar.length > 0 && (
        <div id="tn-doichieu" tabIndex={-1}>
          <DoiChieu
            similar={s.similar}
            ok={daDoiChieu === f.name}
            onOk={(on) => setDaDoiChieu(on ? f.name : '')}
            onOpenCode={onDungMa}
          />
        </div>
      )}
    </HopThoai>
  )
}
