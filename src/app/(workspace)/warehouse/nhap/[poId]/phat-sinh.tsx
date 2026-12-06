'use client'

import { useRef, useState } from 'react'
import { api } from '@/lib/api'
import type { DongNhan } from '@/lib/kho-phieu-nhap'
import {
  LECH_LOAI,
  LECH_NHAN,
  NGOAI_DON_LOAI,
  NGOAI_DON_NHAN,
  lechVuotConCho,
  loiLech,
  vaoKhuCho,
  type LechLoai,
  type NgoaiDonLoai,
} from '@/lib/kho-lech-nhan'
import { HopThoai, docSoVn } from '../../_erp/o-nhap'
import { OTim } from '../../_erp/o-tim'

export type LechDong = {
  po_line_id: string
  loai: LechLoai
  qty: number
  ghi_chu: string
}
export type NgoaiDong = {
  material_id: string
  code: string
  name: string
  unit: string
  qty: number
  loai: NgoaiDonLoai
  ghi_chu: string
}
type VatTu = { id: string; code: string; name: string; unit: string }

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const NHAN = { fontWeight: 600, color: 'var(--kh-ink2)', fontSize: 12.5 } as const
const COT = { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 } as const
/** Ảnh phiếu giao: ảnh chụp điện thoại hoặc PDF scan — trần 10 tệp một phiếu. */
export const TOI_DA_ANH = 10

/**
 * LỆCH & PHÁT SINH — khối dưới lưới phiếu nhận theo đơn (B2 + B3 + B4, kế hoạch
 * nhận hàng 06/12/2026). Ba thứ trước đây phải làm ngoài phiếu:
 *
 *   · ghi lệch một dòng đơn (thiếu / sai quy cách / hỏng) — phần sai, hỏng vào
 *     khu chờ, mỗi lệch thành một sự cố trên đơn (`lib/kho-lech-nhan`);
 *   · mã KHÔNG có trong đơn — NCC giao kèm (vào tồn) hay chưa rõ (khu chờ);
 *   · ảnh phiếu giao của NCC — đính vào đơn mua sau khi ghi sổ.
 *
 * Đứng NGOÀI lưới có chủ ý: lưới đã chật (Tên vật tư từng bị bóp mất, 06/12) —
 * thêm cột là bóp lần nữa, mà lệch thì hiếm, không đáng một cột mọi dòng.
 */
export function PhatSinh({
  rows,
  lech,
  setLech,
  ngoai,
  setNgoai,
  anh,
  setAnh,
  busy,
}: {
  rows: DongNhan[]
  lech: LechDong[]
  setLech: (v: LechDong[]) => void
  ngoai: NgoaiDong[]
  setNgoai: (v: NgoaiDong[]) => void
  anh: File[]
  setAnh: (v: File[]) => void
  busy: boolean
}) {
  const [hop, setHop] = useState<'lech' | 'ngoai' | null>(null)
  const oAnh = useRef<HTMLInputElement>(null)
  const ten = (id: string) => {
    const r = rows.find((x) => x.po_line_id === id)
    return r ? { code: r.code, name: r.name, unit: r.unit } : null
  }
  const coGi = lech.length + ngoai.length > 0

  return (
    <section className="kh-ps" aria-label="Lệch so với đơn và phát sinh">
      <div className="kh-ps-dau">
        <b>Lệch &amp; phát sinh</b>
        <span className="kh-mut">
          {coGi
            ? `${lech.length} lệch · ${ngoai.length} mã ngoài đơn — mỗi mục thành một sự cố trên đơn cho Cung ứng quyết`
            : 'Hàng về đúng đơn thì bỏ qua khối này'}
        </span>
        <span className="nut">
          <button
            type="button"
            className="kh-btn"
            disabled={busy}
            onClick={() => setHop('lech')}
          >
            + Ghi lệch dòng đơn
          </button>
          <button
            type="button"
            className="kh-btn"
            disabled={busy}
            onClick={() => setHop('ngoai')}
          >
            + Mã không có trong đơn
          </button>
          <button
            type="button"
            className="kh-btn"
            disabled={busy || anh.length >= TOI_DA_ANH}
            onClick={() => oAnh.current?.click()}
            title="Chụp / chọn ảnh phiếu giao của NCC — đính vào đơn mua khi ghi sổ"
          >
            Ảnh phiếu giao{anh.length ? ` (${anh.length})` : ''}
          </button>
          <input
            ref={oAnh}
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            multiple
            hidden
            aria-label="Chọn ảnh phiếu giao"
            onChange={(e) => {
              const ds = [...(e.target.files ?? [])]
              setAnh([...anh, ...ds].slice(0, TOI_DA_ANH))
              e.target.value = ''
            }}
          />
        </span>
      </div>

      {(coGi || anh.length > 0) && (
        <table className="kh-tb kh-ps-tb" aria-label="Lệch và mã ngoài đơn của phiếu">
          <tbody>
            {lech.map((x, i) => {
              const t = ten(x.po_line_id)
              return (
                <tr key={`l${i}`}>
                  <td style={{ width: 170 }}>
                    <span className={vaoKhuCho(x.loai) ? 'kh-stop' : 'kh-warn'}>
                      {LECH_NHAN[x.loai]}
                    </span>
                  </td>
                  <td>
                    <b className="kh-ma">{t?.code}</b> {t?.name}
                    {x.ghi_chu && <span className="kh-mut"> · {x.ghi_chu}</span>}
                  </td>
                  <td className="r num" style={{ width: 110 }}>
                    {so(x.qty)} {t?.unit}
                  </td>
                  <td className="kh-mut" style={{ width: 150 }}>
                    {vaoKhuCho(x.loai) ? 'vào khu chờ' : 'không đổi tồn'}
                  </td>
                  <td style={{ width: 52 }}>
                    <button
                      type="button"
                      className="kh-btn"
                      aria-label={`Bỏ lệch ${t?.code ?? ''}`}
                      onClick={() => setLech(lech.filter((_, j) => j !== i))}
                    >
                      Bỏ
                    </button>
                  </td>
                </tr>
              )
            })}
            {ngoai.map((x, i) => (
              <tr key={`n${i}`}>
                <td>
                  <span className={x.loai === 'cho' ? 'kh-stop' : 'kh-warn'}>
                    Mã ngoài đơn
                  </span>
                </td>
                <td>
                  <b className="kh-ma">{x.code}</b> {x.name}
                  {x.ghi_chu && <span className="kh-mut"> · {x.ghi_chu}</span>}
                </td>
                <td className="r num">
                  {so(x.qty)} {x.unit}
                </td>
                <td className="kh-mut">
                  {x.loai === 'cho' ? 'vào khu chờ' : 'giao kèm · vào tồn'}
                </td>
                <td>
                  <button
                    type="button"
                    className="kh-btn"
                    aria-label={`Bỏ mã ngoài đơn ${x.code}`}
                    onClick={() => setNgoai(ngoai.filter((_, j) => j !== i))}
                  >
                    Bỏ
                  </button>
                </td>
              </tr>
            ))}
            {anh.map((f, i) => (
              <tr key={`a${i}`}>
                <td>Ảnh phiếu giao</td>
                <td colSpan={3}>
                  {f.name}{' '}
                  <span className="kh-mut">
                    · {Math.max(1, Math.round(f.size / 1024))} KB
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="kh-btn"
                    aria-label={`Bỏ ảnh ${f.name}`}
                    onClick={() => setAnh(anh.filter((_, j) => j !== i))}
                  >
                    Bỏ
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {hop === 'lech' && (
        <HopLech
          rows={rows.filter((r) => !lech.some((x) => x.po_line_id === r.po_line_id))}
          onClose={() => setHop(null)}
          onThem={(x) => {
            setLech([...lech, x])
            setHop(null)
          }}
        />
      )}
      {hop === 'ngoai' && (
        <HopNgoai
          coSan={new Set([...rows.map((r) => r.material_id)])}
          onClose={() => setHop(null)}
          onThem={(x) => {
            setNgoai([...ngoai, x])
            setHop(null)
          }}
        />
      )}
    </section>
  )
}

function HopLech({
  rows,
  onClose,
  onThem,
}: {
  rows: DongNhan[]
  onClose: () => void
  onThem: (x: LechDong) => void
}) {
  const [lineId, setLineId] = useState('')
  const [loai, setLoai] = useState<LechLoai | null>(null)
  const [qty, setQty] = useState('')
  const [ghiChu, setGhiChu] = useState('')
  const [daThu, setDaThu] = useState(false)
  const dong = rows.find((r) => r.po_line_id === lineId)
  const goiY =
    dong && loai && !vaoKhuCho(loai) ? Math.max(0, dong.qty_open - dong.qty) : 0
  const chan = !lineId
    ? 'Chọn dòng đơn'
    : !loai
      ? 'Chọn loại lệch'
      : (loiLech({ loai, qty: docSoVn(qty), ghi_chu: ghiChu }) ??
        (dong
          ? lechVuotConCho({ conCho: dong.qty_open, lanNay: dong.qty, loai, qty: docSoVn(qty), unit: dong.unit }) // prettier-ignore
          : null))
  const bam = () => {
    setDaThu(true)
    if (chan || !loai) return
    onThem({ po_line_id: lineId, loai, qty: docSoVn(qty), ghi_chu: ghiChu.trim() })
  }
  return (
    <HopThoai
      title="Ghi lệch một dòng đơn"
      subtitle="Thành một sự cố trên đơn — Cung ứng quyết. Kho không sửa đơn mua."
      onClose={onClose}
      footer={
        <>
          {chan && (
            <span
              className={daThu ? 'chua kh-stop' : 'chua kh-mut'}
              role={daThu ? 'alert' : undefined}
            >
              Chưa thêm được: {chan}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!chan || undefined}
            onClick={bam}
          >
            Thêm vào phiếu
          </button>
        </>
      }
    >
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault()
          bam()
        }}
      >
        <label style={COT}>
          <span style={NHAN}>Dòng đơn</span>
          <select
            className="kh-o"
            value={lineId}
            onChange={(e) => setLineId(e.target.value)}
            aria-label="Dòng đơn bị lệch"
          >
            <option value="">— chọn dòng —</option>
            {rows.map((r) => (
              <option key={r.po_line_id} value={r.po_line_id}>
                {r.code} · {r.name} — đặt {so(r.qty_ordered)} {r.unit}, còn chờ{' '}
                {so(r.qty_open)}
              </option>
            ))}
          </select>
        </label>
        <fieldset style={{ ...COT, border: 0, margin: 0, padding: 0 }}>
          <legend style={{ ...NHAN, marginBottom: 4 }}>Lệch thế nào</legend>
          <span className="kh-loc-nho" style={{ flexWrap: 'wrap' }}>
            {LECH_LOAI.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={loai === k}
                onClick={() => setLoai(k)}
              >
                {LECH_NHAN[k]}
              </button>
            ))}
          </span>
          {loai && (
            <span className="kh-mut" style={{ fontSize: 12 }}>
              {vaoKhuCho(loai)
                ? 'Phần này VÀO KHU CHỜ (tồn khoá, chưa xuất được) — ghi riêng, không gộp vào "Lần này".'
                : 'Không đổi tồn — chỉ báo Cung ứng phần NCC còn nợ.'}
            </span>
          )}
        </fieldset>
        <label style={COT}>
          <span style={NHAN}>
            Số lượng{dong ? ` (${dong.unit})` : ''}
            {goiY > 0 && (
              <button
                type="button"
                className="kh-hint mut bam"
                style={{ marginLeft: 8 }}
                onClick={() => setQty(String(goiY))}
              >
                điền {so(goiY)} còn thiếu
              </button>
            )}
          </span>
          <input
            className="kh-o num"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-label="Số lượng lệch"
          />
        </label>
        <label style={COT}>
          <span style={NHAN}>
            Ghi chú{' '}
            {loai && vaoKhuCho(loai)
              ? '(bắt buộc — sai / hỏng thế nào)'
              : '(không bắt buộc)'}
          </span>
          <textarea
            className="kh-o"
            rows={2}
            maxLength={300}
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
            aria-label="Ghi chú lệch"
          />
        </label>
      </form>
    </HopThoai>
  )
}

function HopNgoai({
  coSan,
  onClose,
  onThem,
}: {
  coSan: Set<string>
  onClose: () => void
  onThem: (x: NgoaiDong) => void
}) {
  const [vt, setVt] = useState<VatTu | null>(null)
  const [loai, setLoai] = useState<NgoaiDonLoai | null>(null)
  const [qty, setQty] = useState('')
  const [ghiChu, setGhiChu] = useState('')
  const [daThu, setDaThu] = useState(false)
  const chan = !vt
    ? 'Chọn vật tư'
    : coSan.has(vt.id)
      ? `${vt.code} có trong đơn — nhận ở lưới, giao dư thì ghi vào "Lần này"`
      : !(docSoVn(qty) > 0)
        ? 'Ghi số lượng'
        : !loai
          ? 'Chọn giao kèm hay chờ quyết'
          : null
  const bam = () => {
    setDaThu(true)
    if (chan || !vt || !loai) return
    onThem({ material_id: vt.id, code: vt.code, name: vt.name, unit: vt.unit, qty: docSoVn(qty), loai, ghi_chu: ghiChu.trim() }) // prettier-ignore
  }
  async function tim(q: string): Promise<VatTu[]> {
    const res = await api<{ rows: VatTu[] }>(
      `/api/dept/warehouse/materials?q=${encodeURIComponent(q)}&active_only=true&page_size=20`,
    )
    return res.rows.map((m) => ({ id: m.id, code: m.code, name: m.name, unit: m.unit }))
  }
  return (
    <HopThoai
      title="Mã không có trong đơn"
      subtitle="Ghi ngay trên phiếu này — gắn đơn và NCC. Cung ứng quyết thêm vào đơn, trả NCC hay nhận không tính tiền."
      onClose={onClose}
      width={600}
      footer={
        <>
          {chan && (
            <span
              className={daThu ? 'chua kh-stop' : 'chua kh-mut'}
              role={daThu ? 'alert' : undefined}
            >
              Chưa thêm được: {chan}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!chan || undefined}
            onClick={bam}
          >
            Thêm vào phiếu
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={COT}>
          <span style={NHAN}>Vật tư</span>
          {vt ? (
            <span style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
              <b className="kh-ma">{vt.code}</b> {vt.name}
              <span className="kh-mut">{vt.unit}</span>
              <button
                type="button"
                className="kh-btn"
                style={{ marginLeft: 'auto' }}
                onClick={() => setVt(null)}
              >
                Đổi
              </button>
            </span>
          ) : (
            <OTim<VatTu>
              id="ngoai-don-tim"
              search={tim}
              onPick={setVt}
              keyOf={(m) => m.id}
              render={(m) => (
                <span style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
                  <b className="kh-ma">{m.code}</b>
                  <span>{m.name}</span>
                  <span className="kh-mut" style={{ marginLeft: 'auto' }}>
                    {m.unit}
                  </span>
                </span>
              )}
              placeholder="Gõ mã hoặc tên vật tư — chưa có trong danh mục thì tạo ở phiếu Nhập ngoài đơn"
              label="Tìm vật tư ngoài đơn"
            />
          )}
        </div>
        <label style={COT}>
          <span style={NHAN}>Số lượng{vt ? ` (${vt.unit})` : ''}</span>
          <input
            className="kh-o num"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-label="Số lượng ngoài đơn"
          />
        </label>
        <fieldset style={{ ...COT, border: 0, margin: 0, padding: 0 }}>
          <legend style={{ ...NHAN, marginBottom: 4 }}>Hàng này</legend>
          <span className="kh-loc-nho" style={{ flexWrap: 'wrap' }}>
            {NGOAI_DON_LOAI.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={loai === k}
                onClick={() => setLoai(k)}
              >
                {NGOAI_DON_NHAN[k]}
              </button>
            ))}
          </span>
        </fieldset>
        <label style={COT}>
          <span style={NHAN}>Ghi chú (không bắt buộc)</span>
          <textarea
            className="kh-o"
            rows={2}
            maxLength={300}
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
            aria-label="Ghi chú mã ngoài đơn"
          />
        </label>
      </div>
    </HopThoai>
  )
}
