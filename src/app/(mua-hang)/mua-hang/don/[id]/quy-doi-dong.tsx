'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { ArrowLeftRight, X } from 'lucide-react'
import { Popover as P } from 'radix-ui'
import {
  baremFor,
  cartonPriceSuggest,
  lineAmount,
  lineBasis,
  lineQty2,
  refreshLineFromMaterial,
  type Line,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import {
  daLaDvGia,
  doiCoSo,
  dvQuyDoi,
  goiYQuyDoi,
  laTuKhai,
  lechDanhMuc,
  motDvt,
  oQuyDoi,
  type VatTuDm,
} from '@/app/(mua-hang)/mua-hang/don/_lib/quy-doi'
import { invalidateMaterialPickCache } from '@/components/supply/MaterialPicker'
import { api, apiErrorText } from '@/lib/api'
import type { DonViKhac } from '@/lib/don-vi-khac'
import { fmtSoVn, poField } from '@/lib/po-fields'
import { fmtMoney, packCount, roundMoney } from '@/lib/po-line'
import { numStr, toNum } from './don-chung-tu.shared'
import { EditCell } from './o-dong'
import { OChuNo } from './o-chu-no'
import { OSo } from './o-so'
import type { DonCtx } from './useDonChungTu'

/**
 * SỬA NHANH QUY ĐỔI & CÁCH TÍNH ngay tại dòng (27/12/2026, chủ dự án: "thay vì vào mở trang
 * sửa, vì mỗi loại vật tư mỗi đơn vị tính khác nhau cũng như cách tính khác nhau").
 *
 * Bấm ô ĐVT của dòng là mở. Mỗi mẫu chỉ bày ô của cách tính ấy. Gõ là áp ngay cho DÒNG NÀY;
 * danh mục chỉ đổi khi bấm "Lưu vào danh mục", và nói trước sẽ đổi số nào.
 */
export function QuyDoiDong({
  d,
  l,
  i,
  children,
  className,
  tabIndex,
}: {
  d: DonCtx
  l: Line
  i: number
  children: ReactNode
  className?: string
  tabIndex?: number
}) {
  const [mo, setMo] = useState(false)
  // Khung đóng là ô bị gỡ khỏi trang trước khi kịp rời ô — chốt số đang gõ dở trước đã.
  const doi = (v: boolean) => {
    if (!v) (document.activeElement as HTMLElement | null)?.blur()
    setMo(v)
  }
  return (
    <P.Root open={mo} onOpenChange={doi}>
      <P.Trigger asChild>
        <button
          type="button"
          tabIndex={tabIndex}
          className={className}
          aria-label={`Đơn vị và cách tính tiền: ${l.code || l.name || `dòng ${i + 1}`}`}
          title="Bấm để xem đơn vị Kho dùng và sửa cách tính tiền của dòng"
        >
          {children}
        </button>
      </P.Trigger>
      <P.Portal>
        <div className="kit contents">
          <P.Content
            align="start"
            sideOffset={4}
            collisionPadding={12}
            aria-label="Đơn vị và cách tính tiền"
            className="qdd bdh"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              // Phím trong khung không được lọt xuống lưới (mũi tên, Enter) hay ra màn (Esc).
              if (!e.ctrlKey && !e.metaKey) e.stopPropagation()
              if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'checkbox') doi(false) // prettier-ignore
            }}
          >
            <Khung d={d} l={l} i={i} onDong={() => doi(false)} />
          </P.Content>
        </div>
      </P.Portal>
    </P.Root>
  )
}

function Khung({
  d,
  l,
  i,
  onDong,
}: {
  d: DonCtx
  l: Line
  i: number
  onDong: () => void
}) {
  const { template: t, header, patch, setField } = d
  const [dm, setDm] = useState<{ m: VatTuDm; dv: DonViKhac[] } | null>(null)
  const [loi, setLoi] = useState<string | null>(null)
  const ma = l.is_free ? '' : l.material_id
  useEffect(() => {
    if (!ma) return
    let con = true
    const goc = `/api/dept/warehouse/materials/${ma}`
    Promise.all([
      api<{ material: VatTuDm }>(goc),
      api<{ units: DonViKhac[] }>(`${goc}/units`).catch(() => ({ units: [] })),
    ])
      .then(
        ([a, b]) => con && a?.material && setDm({ m: a.material, dv: b?.units ?? [] }),
      )
      .catch((e) => con && setLoi(`Chưa đọc được danh mục: ${apiErrorText(e)}`))
    return () => {
      con = false
    }
  }, [ma])

  const sua = (part: Partial<Line>) => patch(i, part)
  const dvt = l.unit || 'ĐVT'
  const dv = dvQuyDoi(t, l)
  const mot = motDvt(t, l)
  const goiY = goiYQuyDoi(t, l, dm?.m ?? null, dm?.dv ?? [])
  const cot = oQuyDoi(t)
    .map((k) => poField(t, k))
    .filter((f) => f != null)
  // Barem suy từ quy cách trong tên: chỉ mẫu tính theo kg.
  const fCan = t === 'aluminium' ? poField(t, 'kgm') : t === 'metal_kg' ? poField(t, 'kgunit') : undefined // prettier-ignore
  const barem = fCan ? baremFor(fCan, l) : null
  const dangCan = Number(fCan?.field ? l[fCan.field as keyof Line] : 0) || 0
  const bongKg = daLaDvGia(t, l)
  const giaThung = cartonPriceSuggest(t, l)
  const goTay = (l.qty2_manual ?? '') !== ''

  return (
    <>
      <div className="qdd-dau">
        <strong>
          {l.code} {l.name}
        </strong>
        <button type="button" aria-label="Đóng" onClick={onDong}>
          <X size={16} strokeWidth={1.8} aria-hidden />
        </button>
      </div>

      <section>
        <h3>Kho ghi sổ theo</h3>
        <p>
          {l.is_free ? (
            'Dòng tự do, không ghi sổ kho.'
          ) : (
            <>
              <b>{dvt}</b>: nhập, xuất và tồn đều tính bằng {dvt}.
            </>
          )}
        </p>
      </section>

      <section>
        <h3>Tính tiền</h3>
        <p>Chỉ để tính tiền đơn mua, không đổi số Kho nhập, xuất, tồn.</p>
        {bongKg ? (
          <p>Dòng này đặt thẳng theo kg nên không cần quy đổi.</p>
        ) : (
          <>
            {dv !== '' && (
              <CachTinh
                l={l}
                t={t}
                currency={header.currency}
                dvt={dvt}
                dv={dv}
                mot={mot}
                onPatch={sua}
              />
            )}
            <h4>
              {laTuKhai(t)
                ? 'Nếu báo giá theo đơn vị khác'
                : `Số để đổi 1 ${dvt} ra ${dv}`}
            </h4>
            <div className="qdd-luoi">
              {cot.map((f) => (
                <label
                  key={f.key}
                  className={
                    f.kind === 'inner' || f.kind === 'unit2' ? 'rong' : undefined
                  }
                >
                  {/* prettier-ignore */}
                  <span>{f.kind === 'unit2' ? `1 ${dvt} bằng` : f.label}</span>
                  <EditCell
                    f={f}
                    l={l}
                    template={t}
                    onField={(v) => setField(i, f, v)}
                    onPatch={sua}
                  />
                </label>
              ))}
            </div>
            {(goiY.length > 0 ||
              (barem?.kg != null && Math.abs(barem.kg - dangCan) > 1e-6)) && (
              <div className="qdd-goi">
                {goiY.map((g) => (
                  <button
                    key={g.nguon + g.cau}
                    type="button"
                    onClick={() => sua(g.patch)}
                  >
                    {g.nguon}: <b>{g.cau}</b>
                  </button>
                ))}
                {fCan?.field &&
                  barem?.kg != null &&
                  Math.abs(barem.kg - dangCan) > 1e-6 && (
                    <button
                      type="button"
                      title="Tính từ quy cách ghi trong tên vật tư"
                      onClick={() => sua({ [fCan.field as string]: barem.kg } as Partial<Line>)} // prettier-ignore
                    >
                      Tính từ tên:{' '}
                      <b>
                        {fmtSoVn(barem.kg)} {fCan.label}
                      </b>
                      {/* prettier-ignore */}
                    </button>
                  )}
              </div>
            )}
            {!laTuKhai(t) && (
              <p>
                {mot == null ? (
                  <>Chưa đủ số để quy đổi, tiền đang tính theo {dvt}.</>
                ) : (
                  <>
                    1 {dvt} ={' '}
                    <b>
                      {fmtSoVn(Math.round(mot * 1e6) / 1e6)} {dv}
                    </b>
                    {/* prettier-ignore */}
                  </>
                )}
              </p>
            )}
          </>
        )}
        {giaThung != null && giaThung > 0 && Number(l.price) !== giaThung && (
          <div className="qdd-goi ke">
            <button type="button" onClick={() => sua({ price: giaThung })}>
              Dùng đơn giá theo m² + bản in: <b>{fmtSoVn(giaThung)}</b>
            </button>
          </div>
        )}
        <PhepTinh l={l} t={t} currency={header.currency} dvt={dvt} dv={dv} />
        {goTay && (
          <div className="qdd-goi ke">
            <button type="button" onClick={() => sua({ qty2_manual: '' })}>
              Tổng {dv} đang gõ tay, bấm để dùng số tự tính
            </button>
          </div>
        )}
      </section>

      {!l.is_free && (
        <details className="qdd-kien">
          <summary>
            Mua theo kiện
            <span>
              {l.pack_size && l.pack_unit
                ? `1 ${l.pack_unit} = ${fmtSoVn(l.pack_size)} ${dvt}`
                : 'chưa khai'}
            </span>
          </summary>
          <p>Chỉ để đếm số kiện khi đặt, không đổi tiền và không đổi số Kho.</p>
          <div className="qdd-luoi">
            <label>
              <span>1 kiện gọi là</span>
              <OChuNo
                label="Đơn vị đóng gói"
                minWidth={90}
                placeholder="vd Bì"
                value={l.pack_unit}
                onCommit={(v) => sua({ pack_unit: v.trim() })}
              />
            </label>
            <label>
              <span>Mỗi kiện có ({dvt})</span>
              <OSo
                label="Số lượng mỗi kiện"
                placeholder="vd 500"
                value={numStr(l.pack_size ?? '')}
                onCommit={(v) => {
                  const n = toNum(v)
                  sua({ pack_size: n === '' || n <= 0 ? null : n })
                }}
              />
            </label>
          </div>
          <DemKien l={l} />
        </details>
      )}

      {ma && (
        <LuuDanhMuc
          key={JSON.stringify(dm?.m ?? null)}
          d={d}
          l={l}
          m={dm?.m ?? null}
          loi={loi}
          onXong={(m) => setDm((c) => ({ m, dv: c?.dv ?? [] }))}
          onDong={onDong}
        />
      )}
    </>
  )
}

type Chung = {
  l: Line
  t: DonCtx['template']
  currency: string
  dvt: string
  dv: string
}

/** Đơn giá đang gõ là giá của cái gì. Đổi lựa chọn thì GIỮ con số, đổi cách nhân. */
function CachTinh({
  l,
  t,
  currency,
  dvt,
  dv,
  mot,
  onPatch,
}: Chung & { mot: number | null; onPatch: (p: Partial<Line>) => void }) {
  const theo = lineBasis(t, l)
  const gia = l.price === '' ? null : Number(l.price)
  const kia = gia == null || mot == null ? null : theo === 'unit2' ? gia * mot : gia / mot
  const hien = (v: number | null) =>
    v == null ? 'chưa có giá' : fmtMoney(roundMoney(v, currency), currency)
  const nut = (b: 'unit' | 'unit2', ten: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={theo === b}
      disabled={b === 'unit2' && mot == null}
      onClick={() => theo !== b && onPatch(doiCoSo(t, b))}
    >
      <span>1 {ten}</span>
      <b>{theo === b ? hien(gia) : kia == null ? '—' : `≈ ${hien(kia)}`}</b>
    </button>
  )
  return (
    <>
      <h4>Nhà cung cấp báo giá theo</h4>
      <div className="qdd-theo" role="radiogroup" aria-label="Nhà cung cấp báo giá theo">
        {nut('unit', dvt)}
        {nut('unit2', dv)}
      </div>
      {mot == null && <p>Muốn chọn {dv} thì điền số quy đổi bên dưới trước.</p>}
    </>
  )
}

/** Phép tính ra tiền, viết nguyên văn để đối chiếu tờ báo giá. */
function PhepTinh({ l, t, currency, dvt, dv }: Chung) {
  const sl = Number(l.qty) || 0
  if (sl <= 0 || l.price === '')
    return <p className="qdd-phep">Điền SL đặt và đơn giá để thấy phép tính.</p>
  const q2 = lineBasis(t, l) === 'unit2' ? lineQty2(t, l) : null
  return (
    <p className="qdd-phep">
      <span>
        {fmtSoVn(sl)} {dvt}
        {q2 != null && ` = ${fmtSoVn(q2)} ${dv}`} × {fmtMoney(Number(l.price), currency)}{' '}
        =
      </span>
      <b>{fmtMoney(roundMoney(lineAmount(t, l), currency), currency)}</b>
    </p>
  )
}

function DemKien({ l }: { l: Line }) {
  const n = l.qty === '' || !l.pack_unit ? null : packCount(Number(l.qty), l.pack_size)
  if (n == null) return null
  return (
    <p>
      Đang đặt {Number.isInteger(n) ? '' : 'khoảng '}
      <b>
        {fmtSoVn(n)} {l.pack_unit}
      </b>
      {/* prettier-ignore */}
      {!Number.isInteger(n) && ', chưa tròn kiện'}
    </p>
  )
}

/** Ghi số của dòng về danh mục — liệt kê từng số cũ → mới, bỏ tích được. */
function LuuDanhMuc({
  d,
  l,
  m,
  loi,
  onXong,
  onDong,
}: {
  d: DonCtx
  l: Line
  m: VatTuDm | null
  loi: string | null
  onXong: (m: VatTuDm) => void
  onDong: () => void
}) {
  const [bo, setBo] = useState<Record<string, boolean>>({})
  const [dang, setDang] = useState(false)
  const [hong, setHong] = useState<string | null>(null)
  const muc = m ? lechDanhMuc(d.template, l, m) : []
  const chon = muc.filter((x) => bo[x.khoa] ?? x.chon)

  const luu = async () => {
    setDang(true)
    setHong(null)
    try {
      const { material } = await api<{ material: VatTuDm }>(
        `/api/dept/warehouse/materials/${l.material_id}`,
        { method: 'PATCH', body: Object.assign({}, ...chon.map((x) => x.body)) },
      )
      // Dòng khác cùng mã chỉ được LẤP Ô TRỐNG; ĐVT và quy cách của dòng giữ nguyên.
      d.setLines((ls) =>
        ls.map((x) =>
          x.material_id === l.material_id
            ? { ...refreshLineFromMaterial(d.template, x, material, true), unit: x.unit, spec: x.spec } // prettier-ignore
            : x,
        ),
      )
      invalidateMaterialPickCache()
      d.toast.success('Đã lưu vào danh mục', chon.map((x) => `${x.nhan}: ${x.moi}`).join(' · ')) // prettier-ignore
      onXong(material)
    } catch (e) {
      setHong(`Chưa lưu được: ${apiErrorText(e)}`)
    } finally {
      setDang(false)
    }
  }

  return (
    <section>
      <h3>Lưu cho đơn mua sau</h3>
      {loi ? (
        <p className="loi">{loi}</p>
      ) : !m ? (
        <p>Đang đọc danh mục…</p>
      ) : muc.length === 0 ? (
        <p>Số trên dòng đang khớp với danh mục.</p>
      ) : (
        <>
          {muc.map((x) => (
            <label key={x.khoa} className="qdd-muc">
              <input
                type="checkbox"
                checked={bo[x.khoa] ?? x.chon}
                onChange={(e) => setBo({ ...bo, [x.khoa]: e.target.checked })}
              />
              <span>
                {x.nhan}: {x.cu ?? 'chưa có'} → <b>{x.moi}</b>
              </span>
            </label>
          ))}
        </>
      )}
      {hong && (
        <p className="loi" role="alert">
          {hong}
        </p>
      )}
      <div className="qdd-chan">
        {muc.length > 0 && (
          <button
            type="button"
            className="bdh-nut chinh"
            disabled={dang || chon.length === 0}
            onClick={() => void luu()}
          >
            {dang ? 'Đang lưu…' : 'Lưu vào danh mục'}
          </button>
        )}
        <button
          type="button"
          className="bdh-nut"
          onClick={() => {
            onDong()
            d.setEditMaterial(l.material_id)
          }}
        >
          Sửa tên, nhóm, đơn vị…
        </button>
      </div>
    </section>
  )
}

/** Nội dung ô ĐVT trên lưới: đơn vị, và 1 đơn vị ấy bằng bao nhiêu nếu đã biết. */
export function ODvt({ d, l, i }: { d: DonCtx; l: Line; i: number }) {
  const mot = motDvt(d.template, l)
  return (
    <QuyDoiDong d={d} l={l} i={i} className="qdd-o" tabIndex={-1}>
      <span>
        {l.unit}
        <ArrowLeftRight size={11} strokeWidth={2} aria-hidden />
      </span>
      {mot != null && (
        <small>
          = {fmtSoVn(Number(mot.toPrecision(mot < 10 ? 2 : 3)))} {dvQuyDoi(d.template, l)}
        </small>
      )}
    </QuyDoiDong>
  )
}
