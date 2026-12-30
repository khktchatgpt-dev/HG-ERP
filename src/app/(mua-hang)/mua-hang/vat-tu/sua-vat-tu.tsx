'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Btn,
  Chip,
  Combobox,
  Field,
  FieldGrid,
  Hint,
  Loading,
  NoticeBar,
  NumInput,
  Pick,
  Sheet,
  SheetActions,
  TextArea,
  TextInput,
  ToneText,
  showMoney,
  useToast,
} from '@/components/kit'
import { api, apiErrorText } from '@/lib/api'
import { fieldsClearedByPayload } from '@/lib/material-group-fields'
import { barLengthFromName, doiDonViKho, saveBlockReason } from '@/lib/material-edit'
import { normalizeUnit } from '@/lib/unit'
import {
  coreFromMaterial,
  useMaterialCore,
  type MaterialCore,
} from '@/components/warehouse/useMaterialCore'
import type { Material } from '@/modules/dept/warehouse/warehouse.repo'
import type { MaterialTaxonomy } from '@/modules/dept/warehouse/taxonomy.service'
import { supplierOption } from '@/lib/supplier-option'
import { VatTuLichSu, type GiaMua, type ThayDoi } from './vat-tu-lich-su'
import { DaiNgungDung, KhoiBoMa, NutBoMa, useMaHienDung, type BoMaCtx } from './bo-ma'
import { DoiChieuGanGiong, MaMoiO, useMaMoi } from './them-vat-tu'

/** Tên đơn vị để so và bày: danh mục có cả "m2" lẫn "m²", "kg" lẫn "Kg". */
const tenDv = (u: string) =>
  normalizeUnit(u.trim().replace(/^m2$/i, 'm²').replace(/^m3$/i, 'm³'))

/** `m` = null là THÊM vật tư mới (05/10/2026, Bản 11 · V1) — cùng bộ ô, cùng luật. */
type Nap = { m: Material | null; gia: GiaMua[] | null; doi: ThayDoi[] | null }

/**
 * SỬA VẬT TƯ TRONG KHU MUA HÀNG (29/09/2026, artboard 16/16b đã duyệt).
 *
 * Thay modal hệ cũ của `/planning/materials` (đã xoá). Một bộ não với form cũ —
 * `useMaterialCore` (đọc kg/m từ tên, cổng barem, ĐVT lạ, dò trùng, ghi null ô
 * ngoài nhóm) — chỉ giao diện dựng lại bằng kit.
 *
 * Chỉ các ô NGƯỜI MUA được sửa (`PURCHASING_EDITABLE_FIELDS` ở service): kệ,
 * ngưỡng tồn, ngừng dùng là của Kho — nói ra, không bày ô.
 * VAT không bày: 0/13.316 mã có khai (đo 29/09).
 *
 * DÙNG CHUNG HAI NƠI: danh mục `/mua-hang/vat-tu` (truyền sẵn `tax`, `suppliers`
 * từ server) và màn soạn/sửa đơn (thay modal hệ cũ EditMaterialDialog, 29/09) —
 * ở đó panel tự nạp hai thứ này. `onSaved` trả bản đã lưu để đơn hút lại số mới.
 */
export function SuaVatTuSheet({
  id,
  tax,
  suppliers,
  onClose,
  onSaved,
  boMa,
}: {
  id: string
  /** Danh mục ĐVT/nhóm — bỏ trống thì panel tự nạp. */
  tax?: MaterialTaxonomy
  /** NCC cho ô "NCC mặc định" — bỏ trống thì panel tự nạp. */
  suppliers?: { value: string; label: string; hint?: string }[]
  onClose: () => void
  /** Bản vật tư SAU khi lưu (từ PATCH). */
  onSaved: (m: Material) => void
  /**
   * Ngừng dùng / xoá mã (Bản 11) — chỉ màn danh mục truyền. Ở màn soạn đơn mã
   * đang nằm trên dòng đơn, bỏ mã ở đó là sai chỗ.
   */
  boMa?: BoMaCtx
}) {
  const toast = useToast()
  const [nap, setNap] = useState<Nap | null>(null)
  const [nen, setNen] = useState<{
    tax: MaterialTaxonomy
    suppliers: { value: string; label: string; hint?: string }[]
  } | null>(tax && suppliers ? { tax, suppliers } : null)
  useEffect(() => {
    let live = true
    if (!(tax && suppliers))
      Promise.all([
        tax ?? api<MaterialTaxonomy>('/api/dept/warehouse/material-taxonomy'),
        suppliers ??
          api<{
            rows: {
              id: string
              code: string | null
              name: string
              short_name: string | null
              is_carrier?: boolean
            }[]
          }>('/api/dept/supply/suppliers?page=1&page_size=500').then((r) =>
            r.rows.filter((x) => !x.is_carrier).map(supplierOption),
          ),
      ])
        .then(([t, sp]) => live && setNen({ tax: t, suppliers: sp }))
        .catch((e) => {
          toast.error('Không nạp được danh mục', apiErrorText(e))
          onClose()
        })
    api<{ material: Material }>(`/api/dept/warehouse/materials/${id}`)
      .then(async ({ material: m }) => {
        if (!live) return
        setNap({ m, gia: null, doi: null })
        // Lịch sử nạp sau, hỏng thì panel sửa vẫn dùng được.
        const [g, d] = await Promise.all([
          api<{ prices: GiaMua[] }>(`/api/dept/supply/materials/${id}/price-history`).then((r) => r.prices).catch(() => []),
          api<{ changes: ThayDoi[] }>(`/api/dept/warehouse/materials/${id}/changes`).then((r) => r.changes).catch(() => []),
        ]) // prettier-ignore
        if (live) setNap({ m, gia: g, doi: d })
      })
      .catch((e) => {
        toast.error('Không mở được vật tư', apiErrorText(e))
        onClose()
      })
    return () => {
      live = false
    }
    // Chỉ nạp theo id — toast/onClose đổi danh tính mỗi render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!nap || !nen)
    return (
      <Sheet open onClose={onClose} title="Sửa vật tư" stakes="nhe" width={720}>
        <Loading rows={8} />
      </Sheet>
    )
  return (
    <Form
      key={nap.m?.id}
      nap={nap}
      tax={nen.tax}
      suppliers={nen.suppliers}
      onClose={onClose}
      onSaved={onSaved}
      boMa={boMa}
    />
  )
}

/**
 * THÊM VẬT TƯ (05/10/2026, bản vẽ Bản 11 · V1) — chính panel Sửa với `m = null`:
 * cùng bộ ô, cùng luật (barem, ĐVT lạ, ghi null ô ngoài nhóm), thêm ô Mã tự
 * cấp + bước đối chiếu tên gần giống. Chỉ màn danh mục mở (đã có sẵn `tax`,
 * `suppliers` từ server); soạn đơn vẫn dùng hộp "Thêm nhanh" của nó.
 */
export function ThemVatTuSheet({
  tax,
  suppliers,
  group,
  onClose,
  onCreated,
  onOpenCode,
}: {
  tax: MaterialTaxonomy
  suppliers: { value: string; label: string; hint?: string }[]
  /** Nhóm điền sẵn — bộ lọc nhóm đang chọn ở danh sách. */
  group?: string
  onClose: () => void
  onCreated: (m: Material) => void
  onOpenCode: (code: string) => void
}) {
  return (
    <Form
      nap={{ m: null, gia: null, doi: null }}
      tax={tax}
      suppliers={suppliers}
      onClose={onClose}
      onSaved={onCreated}
      initialGroup={group}
      onOpenCode={onOpenCode}
    />
  )
}

function Form({
  nap: { m, gia, doi },
  tax,
  suppliers,
  onClose,
  onSaved,
  boMa,
  initialGroup,
  onOpenCode,
}: {
  nap: Nap
  tax: MaterialTaxonomy
  suppliers: { value: string; label: string; hint?: string }[]
  onClose: () => void
  onSaved: (m: Material) => void
  boMa?: BoMaCtx
  /** Chỉ khi THÊM: nhóm điền sẵn (bộ lọc nhóm đang chọn ở danh sách). */
  initialGroup?: string
  /** Chỉ khi THÊM: bấm một mã gần giống → đóng panel, mở mã đó. */
  onOpenCode?: (code: string) => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [boMo, setBoMo] = useState(false)
  // Lần ngừng dùng gần nhất — đọc từ sổ vết đã nạp sẵn cho phần Lịch sử.
  const vetNgung = doi?.find((c) => c.field === 'is_active' && c.after_value === 'false')
  const lanNgung = vetNgung
    ? {
        at: vetNgung.created_at,
        by: vetNgung.actor_name ?? null,
        reason: vetNgung.source_ref ?? null,
      }
    : null
  const s = useMaterialCore({ active: true, initial: m ? coreFromMaterial(m) : { group_name: initialGroup ?? '' }, taxonomy: tax, excludeCode: m?.code }) // prettier-ignore
  const { f } = s
  // ĐỔI ĐƠN VỊ GHI SỔ KHO (30/12/2026): sổ kho và đơn cũ chỉ lưu SỐ, đơn vị đọc từ mã —
  // đổi là cả lịch sử đổi chữ mà số đứng yên. Đếm chỗ dùng chỉ khi thật sự đổi.
  const dvCu = m?.unit ?? ''
  const daDoiDv = !!m && f.unit.trim() !== '' && normalizeUnit(f.unit) !== normalizeUnit(dvCu) // prettier-ignore
  const usage = useMaHienDung(m?.id ?? '', !!m && (!!boMa?.canRetire || daDoiDv))
  const [doiDvOk, setDoiDvOk] = useState('')
  const doiDv = daDoiDv
    ? doiDonViKho(dvCu, f.unit, usage, {
        quyDoi: [m.unit2_factor, m.kg_per_unit, m.pack_size].some((x) => Number(x) > 0),
      })
    : null
  const set = (k: keyof MaterialCore) => (v: string) => s.setF((p) => ({ ...p, [k]: v }))
  const [mua, setMua] = useState({
    price: m?.last_purchase_price == null ? '' : String(m.last_purchase_price),
    supplier: m?.default_supplier_id ?? '',
    tol: String(m?.over_tolerance_pct ?? 0),
    note: m?.note ?? '',
  })
  const ma = useMaMoi(!m, f.group_name)
  // ĐỔI MÃ khi sửa (09/10/2026): ô mã sửa được; khác mã cũ thì gửi lên + nói hệ quả.
  const [maSua, setMaSua] = useState(m?.code ?? '')
  const maMoi = maSua.trim().replace(/\s+/g, ' ')
  const doiMa = !!m && maMoi !== '' && maMoi !== m.code
  /*
   * GẦN GIỐNG PHẢI ĐỐI CHIẾU RỒI MỚI THÊM — luật của hộp "Thêm nhanh" ở soạn
   * đơn (0136), đem sang đây. Tick gắn với ĐÚNG cái tên lúc xác nhận: sửa tên là
   * danh sách gần giống đổi, phải đối chiếu lại.
   */
  const [daDoiChieu, setDaDoiChieu] = useState('')
  const canDoiChieu = !m && s.similar.length > 0 && daDoiChieu !== f.name

  const payload = s.corePayload()
  const cleared = useMemo(() => (m ? fieldsClearedByPayload(m as unknown as Record<string, unknown>, payload) : []), [m, payload]) // prettier-ignore
  const clearKey = cleared.map((c) => c.field).join(',')
  const [clearOkFor, setClearOkFor] = useState('')
  const barHint = barLengthFromName(f.name)
  const lastBuy = gia?.[0] ?? null
  const units = useMemo(
    () => [...new Set([...tax.units, m?.unit ?? ''].filter(Boolean))],
    [tax.units, m?.unit],
  )
  const dvGia = useMemo(() => {
    // Đơn vị đang lưu mà ngoài các nút quen vẫn phải hiện là đang chọn.
    const san = ['', 'kg', 'm', 'm²', 'm³', 'Lít']
    const cu = [m?.price_unit ?? '', f.price_unit].filter(
      (u) => u && !san.some((x) => tenDv(x) === tenDv(u)),
    )
    return [...san, ...new Set(cu)]
  }, [m?.price_unit, f.price_unit])
  // Hàng cân (sắt, nhôm): kg đã khai ở Barem, đừng bày ô kg thứ hai cho cùng một số.
  const kgODaCo =
    (s.needsBarWeight || (s.needsWeight && s.sheetLike)) && tenDv(f.price_unit) === 'Kg'
  const subs =
    s.subs.includes(f.sub_group) || !f.sub_group ? s.subs : [f.sub_group, ...s.subs]

  const whySave = saveBlockReason({
    name: f.name,
    unit: f.unit,
    unitUnconfirmed: s.unitWarn != null && !s.unitConfirmed,
    unitChangeUnconfirmed: !!doiDv?.canXacNhan && doiDvOk !== f.unit,
    baremUnconfirmed: s.baremBlocked && !s.baremConfirmed,
    kgOffPct: s.kgOff || null,
    clearedUnconfirmed: clearOkFor === clearKey ? [] : cleared.map((c) => c.label),
  })
  const why =
    whySave ??
    (!m && !f.group_name
      ? 'chọn nhóm (nhóm quyết định mã và phạm vi chặn trùng)'
      : null) ??
    (!m && ma.rieng && !ma.code.trim() ? 'gõ mã riêng hoặc bấm "Tự cấp mã"' : null) ??
    (m && maSua.trim() === '' ? 'mã vật tư không để trống' : null) ??
    (canDoiChieu ? `tick xác nhận đã đối chiếu ${s.similar.length} mã gần giống` : null)

  async function save() {
    if (why) return
    setBusy(true)
    try {
      const r = await api<{ material: Material }>(
        m ? `/api/dept/warehouse/materials/${m.id}` : '/api/dept/warehouse/materials',
        {
          method: m ? 'PATCH' : 'POST',
          body: {
            ...payload,
            // Mã: bỏ trống = server tự cấp (đúng hàm đã cho xem trước).
            ...(m
              ? doiMa
                ? { code: maMoi }
                : {}
              : { code: ma.rieng ? ma.code.trim() : null }),
            note: mua.note.trim() || null,
            last_purchase_price: mua.price.trim() === '' ? null : Number(mua.price.replace(/\./g, '').replace(',', '.')), // prettier-ignore
            default_supplier_id: mua.supplier || null,
            over_tolerance_pct: Number(mua.tol) || 0,
          },
        },
      )
      if (m)
        toast.success(
          doiMa ? `Đã đổi mã ${m.code} → ${r.material.code}` : `Đã lưu ${m.code}`,
          doiMa
            ? 'Đơn, phiếu đã có tự hiện mã mới; định mức SP và BOM lệnh đã đổi theo.'
            : daDoiDv
              ? `Đơn cũ và phiếu kho giờ hiện ${f.unit}, số giữ nguyên.`
              : 'Đơn mua soạn từ giờ dùng thông tin mới; đơn đã gửi không đổi.',
        )
      else
        toast.success(
          `Đã thêm ${r.material.code}`,
          'Mã dùng được ngay ở mọi đơn mua và phiếu kho.',
        )
      onSaved(r.material)
    } catch (e) {
      toast.error('Lưu không được', apiErrorText(e))
      setBusy(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={m ? `Sửa vật tư ${m.code}` : 'Thêm vật tư'}
      subtitle={
        m
          ? `${m.name} · ${m.group_name ?? 'chưa nhóm'} — đổi ở đây là đổi cho mọi đơn mua sau, đơn đã gửi giữ nguyên giá và quy cách.`
          : 'Mã mới dùng được ngay ở mọi đơn mua và phiếu kho. Kệ, ngưỡng tồn để Kho khai sau.'
      }
      stakes="nhe"
      width={720}
      footer={
        <div className="flex w-full items-center gap-3">
          {m && boMa?.canRetire && (
            <NutBoMa m={m} usage={usage} open={boMo} onOpen={() => setBoMo(true)} />
          )}
          <span className="text-k-sm flex-1">
            {why && (
              <ToneText tone="stop" strong={false}>
                Chưa lưu được: {why}
              </ToneText>
            )}
          </span>
          <SheetActions
            stakes="nhe"
            busy={busy}
            disabled={!!why}
            onCancel={onClose}
            onConfirm={() => void save()}
            cancelLabel="Thôi"
            confirmLabel={m ? 'Lưu vật tư' : 'Thêm vật tư'}
          />{' '}
          {/* prettier-ignore */}
        </div>
      }
    >
      {m && boMa && !m.is_active && <DaiNgungDung m={m} lan={lanNgung} ctx={boMa} />}
      {m && boMa && boMo && usage && (
        <div className="mb-4">
          <KhoiBoMa m={m} usage={usage} ctx={boMa} onCancel={() => setBoMo(false)} />
        </div>
      )}

      <FieldGrid>
        <Field label="Tên vật tư *">
          <TextInput value={f.name} onCommit={set('name')} label="Tên vật tư" />
        </Field>
        <Field label="Đơn vị ghi sổ kho *">
          <Pick
            label="Đơn vị ghi sổ kho"
            value={f.unit}
            onChange={set('unit')}
            // DÒNG TRỐNG khi chưa có ĐVT (22/10/2026, lỗi "đã chọn nhưng không tạo
            // được"): thiếu nó thì <select> hiện dòng đầu ("Cái") dù state rỗng;
            // người dùng chọn đúng dòng đang hiện thì không bắn onChange → vẫn
            // "thiếu ĐVT đặt hàng". ĐVT đang có mà ngoài danh mục cũng phải có dòng,
            // không thì ô hiện sai giá trị y như vậy.
            options={[
              ...(f.unit && units.includes(f.unit)
                ? []
                : [{ value: f.unit, label: f.unit || '— chọn đơn vị —' }]),
              ...units.map((u) => ({ value: u, label: u })),
            ]}
          />{' '}
          {/* prettier-ignore */}
          <Hint size="sm">Kho nhập, xuất, tồn và đơn mua đều dùng đơn vị này.</Hint>
        </Field>
        <Field label="Quy cách">
          <TextInput
            value={f.spec}
            onCommit={set('spec')}
            label="Quy cách"
            placeholder={s.groupCfg.specPlaceholder}
          />
        </Field>
        <Field label="Nhóm *">
          <Pick
            label="Nhóm"
            value={f.group_name}
            onChange={(v) => s.setF((p) => ({ ...p, group_name: v, sub_group: '' }))}
            options={[
              { value: '', label: '— chưa chọn —' },
              ...tax.groups.map((g) => ({ value: g.name, label: g.name })),
            ]}
          />
        </Field>
        <Field label="Nhóm con">
          <Pick
            label="Nhóm con"
            value={f.sub_group}
            onChange={set('sub_group')}
            options={[
              { value: '', label: '— chưa chọn —' },
              ...subs.map((x) => ({ value: x, label: x })),
            ]}
          />{' '}
          {/* prettier-ignore */}
        </Field>
        {!m && (
          <Field label="Mã vật tư">
            <MaMoiO ma={ma} />
          </Field>
        )}
        {m && (
          <Field label="Mã vật tư">
            <TextInput value={maSua} onCommit={setMaSua} label="Mã vật tư" />
            {doiMa && (
              <Hint size="sm">
                Đổi mã {m.code} → <b>{maMoi}</b>: đơn mua, phiếu kho, giá NCC đã có vẫn
                theo vật tư này (in lại ra mã mới); định mức hồ sơ SP và BOM lệnh ghi mã
                được đổi theo. Sổ vết giữ mã cũ.
              </Hint>
            )}
          </Field>
        )}
        <Field label="Vật liệu / màu">
          <TextInput
            value={f.material_grade}
            onCommit={set('material_grade')}
            label="Vật liệu / màu"
            placeholder={s.groupCfg.gradePlaceholder}
          />{' '}
          {/* prettier-ignore */}
        </Field>
        {s.groupCfg.showFinish && (
          <Field label="Màu / bề mặt">
            <TextInput
              value={f.finish}
              onCommit={set('finish')}
              label="Màu / bề mặt"
              placeholder="inox bóng, xi trắng…"
            />
          </Field>
        )}
        {s.groupCfg.showCarton && (
          <>
            <Field label="Cách mở thùng">
              <TextInput
                value={f.open_style}
                onCommit={set('open_style')}
                label="Cách mở thùng"
                placeholder="AD / MR / ĐK"
              />
            </Field>
            <Field label="SP mỗi thùng">
              <NumInput
                value={f.pcs_per_ctn}
                onCommit={set('pcs_per_ctn')}
                aria-label="SP mỗi thùng"
                align="left"
              />
            </Field>
          </>
        )}
      </FieldGrid>
      {s.specSuggest && !f.spec.trim() && (
        <div className="mt-1 flex items-center gap-2">
          <Hint size="sm">Tên có quy cách “{s.specSuggest}”.</Hint>
          <Btn icon="them" onClick={() => set('spec')(s.specSuggest ?? '')}>
            Điền quy cách
          </Btn>
        </div>
      )}
      {s.unitWarn && !s.unitConfirmed && (
        <div className="mt-3">
          <NoticeBar
            tag="ĐVT lạ"
            tone="stop"
            action={{ label: `Đúng là “${f.unit}”`, onClick: s.confirmUnit }}
          >
            {s.unitWarn.kind === 'suggest'
              ? `Danh mục có “${s.unitWarn.suggest}” — nghi gõ nhầm.`
              : 'ĐVT này chưa ai dùng trong danh mục.'}{' '}
            Sai ĐVT là mọi đơn sau đặt sai. {/* prettier-ignore */}
          </NoticeBar>
        </div>
      )}
      {doiDv && (
        <div className="mt-3">
          <NoticeBar
            tag="Đổi đơn vị"
            tone={doiDv.canXacNhan ? 'stop' : undefined}
            action={
              doiDv.canXacNhan && doiDvOk !== f.unit
                ? {
                    label: `Tôi hiểu, đổi sang ${f.unit}`,
                    onClick: () => setDoiDvOk(f.unit),
                  }
                : undefined
            }
          >
            {doiDv.cau}
          </NoticeBar>
        </div>
      )}
      {!m && s.similar.length > 0 && (
        <div className="mt-3">
          <DoiChieuGanGiong
            similar={s.similar}
            ok={daDoiChieu === f.name}
            onOk={(on) => setDaDoiChieu(on ? f.name : '')}
            onOpenCode={onOpenCode}
          />
        </div>
      )}
      {m && s.similar.length > 0 && (
        <div className="mt-3">
          <NoticeBar tag="Gần trùng">
            Nhóm này đã có {s.similar.map((x) => `${x.code} · ${x.name}`).join('; ')}. Hai
            mã một hàng thì đơn và tồn tách làm hai.
          </NoticeBar>
        </div>
      )}
      {cleared.length > 0 && clearOkFor !== clearKey && (
        <div className="mt-3">
          <NoticeBar
            tag="Lưu sẽ xoá"
            tone="stop"
            action={{
              label: 'Tôi hiểu, xoá khi lưu',
              onClick: () => setClearOkFor(clearKey),
            }}
          >
            Nhóm / hàng mới không dùng:{' '}
            {cleared.map((c) => `${c.label} ${c.oldValue}`).join(' · ')}.
          </NoticeBar>
        </div>
      )}

      {(s.needsBarWeight || (s.needsWeight && s.sheetLike)) && (
        <>
          <div className="k-sec mt-4">
            Barem — mẫu đơn “
            {s.guess.template === 'aluminium' ? 'nhôm cây' : 'sắt theo kg'}”
          </div>
          <FieldGrid note="Số nhân thẳng vào tiền: tiền = số lượng × kg mỗi đơn vị × giá/kg.">
            {s.needsBarWeight ? (
              <>
                <Field label="kg / m">
                  <NumInput
                    value={f.kg_per_m}
                    onCommit={set('kg_per_m')}
                    aria-label="kg trên mét"
                    align="left"
                  />
                </Field>
                <Field label="Dài cây (m)">
                  <NumInput
                    value={f.default_bar_length_m}
                    onCommit={set('default_bar_length_m')}
                    aria-label="Dài cây (m)"
                    align="left"
                  />{' '}
                  {/* prettier-ignore */}
                </Field>
              </>
            ) : (
              <Field label={`kg mỗi ${f.unit || 'đơn vị'}`}>
                <NumInput
                  value={f.kg_per_unit}
                  onCommit={set('kg_per_unit')}
                  aria-label="kg mỗi đơn vị"
                  align="left"
                />
              </Field>
            )}
          </FieldGrid>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {s.derived?.kg != null && (
              <Hint size="sm">
                Máy đọc từ tên:{' '}
                {s.derived.kg.toLocaleString('vi-VN', { maximumFractionDigits: 4 })} kg/m
                {f.kg_per_m.trim()
                  ? s.kgMismatch
                    ? ` — lệch ${Math.round(s.kgOff * 100)}%`
                    : ' — khớp (trong ngưỡng 5%)'
                  : ' — ô trống thì lưu số này'}{' '}
                {/* prettier-ignore */}
              </Hint>
            )}
            {
              s.needsBarWeight && !f.default_bar_length_m.trim() && barHint != null &&
              <Btn icon="them" onClick={() => set('default_bar_length_m')(String(barHint))}>Điền dài cây {barHint} m (đọc từ tên)</Btn> // prettier-ignore
            }
          </div>
          {s.baremBlocked && !s.baremConfirmed && (
            <div className="mt-2">
              <NoticeBar
                tag="Barem lệch"
                tone="stop"
                action={{ label: 'Đúng là số này', onClick: s.confirmBarem }}
              >
                Số gõ lệch quá 5% so với số máy tính — nghi gõ nhầm dấu chấm. Mọi đơn sau
                sẽ điền sẵn số này.
              </NoticeBar>
            </div>
          )}
        </>
      )}

      <div className="k-sec mt-4">Tính tiền khi mua</div>
      <Hint size="sm">Chỉ để tính tiền đơn mua, không đổi số Kho nhập, xuất, tồn.</Hint>
      <div className="my-2 flex flex-wrap items-center gap-2">
        <span className="text-k-sm">Nhà cung cấp báo giá theo</span>
        {dvGia.map((u) => (
          <Chip
            key={u || 'dvt'}
            on={tenDv(f.price_unit) === tenDv(u)}
            onClick={() => set('price_unit')(u)}
          >
            {u ? tenDv(u) : f.unit || 'đơn vị ghi sổ kho'}
          </Chip>
        ))}
        {s.dual && kgODaCo && (
          <Hint size="sm">Đổi ra kg theo số ở phần Barem bên trên.</Hint>
        )}
        {s.dual && !kgODaCo && (
          <span className="flex items-center gap-2">
            <span className="text-k-sm">1 {f.unit || 'đơn vị'} =</span>
            <NumInput
              value={f.unit2_factor}
              onCommit={set('unit2_factor')}
              aria-label="Số quy đổi để tính tiền"
              align="left"
            />
            <span className="text-k-sm">{tenDv(f.price_unit)}</span>
          </span>
        )}
      </div>
      <FieldGrid>
        <Field label={`Giá tham chiếu (₫/${f.price_unit || f.unit || 'ĐVT'})`}>
          <NumInput
            value={mua.price}
            onCommit={(v) => setMua((x) => ({ ...x, price: v }))}
            aria-label="Giá tham chiếu"
            align="left"
          />{' '}
          {/* prettier-ignore */}
        </Field>
        <Field label="NCC mặc định">
          <Combobox
            label="NCC mặc định"
            value={mua.supplier}
            onChange={(v: string) => setMua((x) => ({ ...x, supplier: v }))}
            options={suppliers}
            emptyLabel="— chưa chọn —"
          />{' '}
          {/* prettier-ignore */}
        </Field>
        <Field label="Nhận vượt tối đa (%)">
          <NumInput
            value={mua.tol}
            onCommit={(v) => setMua((x) => ({ ...x, tol: v }))}
            aria-label="Nhận vượt tối đa (%)"
            align="left"
          />{' '}
          {/* prettier-ignore */}
        </Field>
      </FieldGrid>
      {lastBuy && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Hint size="sm">
            Lần mua gần nhất: {showMoney(lastBuy.unit_price)} {lastBuy.currency} —{' '}
            {lastBuy.po_code}
            {lastBuy.supplier_name ? `, ${lastBuy.supplier_name}` : ''}
          </Hint>
          {String(lastBuy.unit_price) !== mua.price && (
            <Btn
              onClick={() => setMua((x) => ({ ...x, price: String(lastBuy.unit_price) }))}
            >
              Lấy giá này
            </Btn>
          )}
        </div>
      )}

      <div className="k-sec mt-4">Mua theo kiện</div>
      <Hint size="sm">
        Chỉ để đếm số kiện khi đặt, không đổi tiền và không đổi số Kho.
      </Hint>
      <FieldGrid>
        <Field label="1 kiện gọi là">
          <TextInput
            value={f.pack_unit}
            onCommit={set('pack_unit')}
            label="Tên kiện"
            placeholder="vd Bì"
          />
        </Field>
        <Field label={`Mỗi kiện có (${f.unit || 'đơn vị'})`}>
          <NumInput
            value={f.pack_size}
            onCommit={set('pack_size')}
            aria-label="Số lượng mỗi kiện"
            align="left"
          />
        </Field>
      </FieldGrid>

      {m && (
        <div className="mt-3">
          <VatTuLichSu gia={gia} doi={doi} />
        </div>
      )}

      <p className="text-k-sm mt-3 text-[var(--ink-3)]">
        Kho giữ: kệ · ngưỡng tồn — sửa ở màn Danh mục vật tư của Kho.
      </p>

      <div className="k-sec">Ghi chú</div>
      <TextArea
        value={mua.note}
        onChange={(v) => setMua((x) => ({ ...x, note: v }))}
        rows={3}
        placeholder="Điều cần nhớ khi mua mã này"
      />
    </Sheet>
  )
}
