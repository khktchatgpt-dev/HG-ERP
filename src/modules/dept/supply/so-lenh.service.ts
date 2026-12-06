import { donSeTre, soNgayTreMoc } from '@/lib/lsx-don-tre'
import { VIEC_NHAN, viecCuaDon } from '@/lib/lsx-viec-can-lam'
import { isPoStatus, PO_STATUS_LABEL } from '@/lib/po-status'
import { SPEC_FIELDS } from '@/lib/lsx-spec-summary'
import { assessMeetingRisk, MEETING_LEVEL } from '@/lib/supply-meeting'
import { lsxLinesRepo } from '@/modules/dept/production/lsx-lines.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import type { User } from '@/modules/core/users/users.repo'
import { buildLsxSupplyRows, loadPoReportDetails } from './lsx-supply.service'
import { db } from '@/server/db'
import { apKhuCho } from './khu-cho.repo'
import { theoLo } from '@/server/theo-lo'
import { poLineAmount, type PoLineAmountInput } from '@/lib/po-line'
import type {
  SoLenhData,
  SoLenhDong,
  SoLenhDon,
  SoLenhLenh,
  SoLenhSp,
} from './so-lenh-excel'

const dayDiff = (iso: string, today: string) =>
  Math.round(
    (Date.parse(iso.slice(0, 10) + 'T00:00:00Z') -
      Date.parse(today.slice(0, 10) + 'T00:00:00Z')) /
      86_400_000,
  )

/**
 * NẠP DỮ LIỆU cho Sổ lệnh Cung ứng. Cùng nguồn với màn Lệnh sản xuất
 * (`buildLsxSupplyRows` + `assessMeetingRisk` + `loadPoReportDetails`) nên file
 * không thể nói khác màn; "sẽ trễ" và "cần làm" đi qua đúng `donSeTre` /
 * `viecCuaDon` của màn chi tiết lệnh. `ids` = các lệnh đang hiện trên màn (null =
 * mọi lệnh đang chạy).
 */
export async function loadSoLenh(
  user: User,
  today: string,
  ids: string[] | null,
  boLoc: string,
): Promise<SoLenhData> {
  const all = await buildLsxSupplyRows(user, today)
  const want = ids ? new Set(ids) : null
  const rows = all.filter((r) => !want || want.has(r.id))
  const poIds = [...new Set(rows.flatMap((r) => r.pos.map((p) => p.id)))]
  const [detail, lines, actives] = await Promise.all([
    loadPoReportDetails(poIds),
    lsxLinesRepo.listLinesBulk(rows.map((r) => r.id)),
    productionRepo.listActive(),
  ])
  const container = new Map(
    actives.map((a) => [
      a.id,
      (a as { container_summary?: string | null }).container_summary ?? null,
    ]),
  )
  const unitByLsx = new Map<string, string>()
  const specsBy = new Map<string, Record<string, string | null | undefined>>()
  for (const l of lines) {
    const k = `${l.production_order_id}|${l.product_code}`
    if (!unitByLsx.has(k)) unitByLsx.set(k, l.unit ?? '')
    if (!specsBy.has(k)) specsBy.set(k, l.specs ?? {})
  }

  const lenh: SoLenhLenh[] = []
  const don: SoLenhDon[] = []
  const sp: SoLenhSp[] = []
  const poInfo: PoInfo[] = []

  for (const r of rows) {
    const risk = assessMeetingRisk(r, today)
    const moc = r.materials_due_at ?? r.ship_date
    let seTre = 0
    let xong = 0
    let tong = 0
    const tien: Record<string, number> = {}
    for (const p of r.pos) {
      const d = detail[p.id]
      const lt = d?.line_count ?? 0
      const lx = d ? Math.max(0, lt - d.lines_missing) : 0
      xong += lx
      tong += lt
      if (p.status !== 'cancelled')
        tien[p.currency] = (tien[p.currency] ?? 0) + (d?.amount ?? 0)
      poInfo.push({
        id: p.id,
        lsx: r.code,
        code: p.code,
        supplier: p.supplier_name,
        currency: p.currency,
      })
      const tre = donSeTre(p, moc)
      if (tre) seTre++
      const lech = soNgayTreMoc(p.expected_at, moc)
      don.push({
        lsx: r.code,
        code: p.code,
        supplier: p.supplier_name,
        doc_no: d?.supplier_doc_no ?? '',
        status: isPoStatus(p.status) ? PO_STATUS_LABEL[p.status] : p.status,
        ordered_at: p.ordered_at,
        expected_at: p.expected_at,
        hen: p.late
          ? `Quá hẹn${p.expected_at ? ` ${-dayDiff(p.expected_at, today)} ngày` : ''}`
          : tre && lech != null
            ? `Sẽ trễ: sau mốc VT ${lech} ngày`
            : '',
        dong_xong: lx,
        dong_tong: lt,
        assignee: p.assignee_name ?? '',
        amount: d?.amount ?? 0,
        currency: p.currency,
        viec: viecCuaDon(
          {
            id: p.id,
            status: p.status,
            expected_at: p.expected_at,
            late: p.late,
            assignee_name: p.assignee_name,
          },
          moc,
        )
          .map((k) => VIEC_NHAN[k].label)
          .join(' · '),
        mua_chung: p.shared,
      })
    }
    const theoDvt = new Map<string, number>()
    for (const pr of r.products) {
      const dv = (unitByLsx.get(`${r.id}|${pr.code}`) ?? '').trim()
      theoDvt.set(dv, (theoDvt.get(dv) ?? 0) + pr.qty)
      const s = specsBy.get(`${r.id}|${pr.code}`) ?? {}
      const f = (k: string) => (s[k] ?? '').toString()
      sp.push({
        lsx: r.code,
        code: pr.code,
        name: pr.name,
        qty: pr.qty,
        unit: dv,
        son: f(SPEC_FIELDS[0].key),
        go: f(SPEC_FIELDS[1].key),
        kinh: f(SPEC_FIELDS[2].key),
        nem: f(SPEC_FIELDS[3].key),
        may: f(SPEC_FIELDS[4].key),
      })
    }
    lenh.push({
      code: r.code,
      customer_name: r.customer_name,
      order_codes: r.order_codes,
      ship_date: r.ship_date,
      materials_due_at: r.materials_due_at,
      con_ngay: moc ? dayDiff(moc, today) : null,
      container: container.get(r.id) ?? null,
      muc_level: risk.level,
      muc: MEETING_LEVEL[risk.level].label,
      vuong_gi: risk.reason,
      cam_bong: risk.owner ?? '',
      so_sp: r.products.length,
      tong_sp: [...theoDvt]
        .map(([dv, n]) => `${n.toLocaleString('vi-VN')}${dv ? ` ${dv}` : ''}`)
        .join(' · '),
      so_don: r.posTotal,
      chua_gui: r.posUnsent,
      dang_mo: r.posOpen,
      qua_hen: r.posLate,
      se_tre: seTre,
      dong_xong: xong,
      dong_tong: tong,
      phu_trach: [
        ...new Set(r.pos.map((p) => p.assignee_name).filter((x): x is string => !!x)),
      ],
      tien_vnd: tien.VND ?? 0,
      tien_khac: Object.entries(tien)
        .filter(([c, v]) => c !== 'VND' && v > 0)
        .map(([c, v]) => `${v.toLocaleString('vi-VN')} ${c}`)
        .join(' · '),
    })
  }
  const dong = await loadDong(poInfo)
  return { today, nguoiLap: user.name ?? '', boLoc, lenh, don, sp, dong }
}

type PoInfo = {
  id: string
  lsx: string
  code: string
  supplier: string
  currency: string
}

type LineRow = PoLineAmountInput & {
  id: string
  po_id: string
  material_id: string | null
  line_name: string | null
  line_unit: string | null
  spec: string | null
  unit2: string | null
  note: string | null
  sort_order: number
  closed_short_at: string | null
}

/**
 * TỪNG DÒNG của từng đơn mua (vật tư, SL đặt / về / thiếu, đơn giá, thành tiền).
 * Thành tiền qua `poLineAmount` — đúng hàm tổng tiền đơn, nên cộng các dòng ra
 * đúng "Giá trị" ở sheet Đơn mua. SL về lấy từ view `supply_po_line_status`.
 */
async function loadDong(poInfo: PoInfo[]): Promise<SoLenhDong[]> {
  const poIds = [...new Set(poInfo.map((x) => x.id))]
  const [lines, status] = await Promise.all([
    theoLo<LineRow>(poIds, (lo) =>
      db()
        .from('supply_purchase_order_lines')
        .select(
          'id, po_id, material_id, line_name, line_unit, spec, unit2, note, sort_order, closed_short_at, qty_ordered, unit_price, price_basis, qty2',
        )
        .in('po_id', lo)
        .order('sort_order'),
    ),
    theoLo<{ id: string | null; qty_received: number | null }>(poIds, (lo) =>
      db().from('supply_po_line_status').select('id, qty_received').in('po_id', lo),
    ),
  ])
  const ve = new Map(
    (await apKhuCho(status.filter((x): x is typeof x & { id: string } => !!x.id))).map((x) => [x.id, Number(x.qty_received ?? 0)]),
  )
  const mats = await theoLo<{ id: string; code: string; name: string; unit: string }>(
    lines.map((l) => l.material_id).filter((v): v is string => !!v),
    (lo) => db().from('warehouse_materials').select('id, code, name, unit').in('id', lo),
  )
  const mat = new Map(mats.map((m) => [m.id, m]))
  const byPo = new Map<string, LineRow[]>()
  for (const l of lines) byPo.set(l.po_id, [...(byPo.get(l.po_id) ?? []), l])
  const out: SoLenhDong[] = []
  for (const info of poInfo) {
    ;(byPo.get(info.id) ?? [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .forEach((l, i) => {
        const m = l.material_id ? mat.get(l.material_id) : undefined
        const dat = l.qty_ordered
        const v = ve.get(l.id) ?? 0
        out.push({
          lsx: info.lsx,
          po: info.code,
          supplier: info.supplier,
          stt: i + 1,
          ma_vt: m?.code ?? '',
          ten: l.line_name || m?.name || '',
          quy_cach: l.spec ?? '',
          dvt: l.line_unit || m?.unit || '',
          sl_dat: dat,
          sl_ve: v,
          con_thieu: l.closed_short_at ? 0 : Math.max(0, dat - v),
          don_gia: l.unit_price ?? 0,
          thanh_tien: poLineAmount(l),
          currency: info.currency,
          tinh_trang: l.closed_short_at
            ? 'Chốt thiếu'
            : v <= 0
              ? 'Chưa về'
              : v >= dat
                ? 'Đủ'
                : 'Về một phần',
          ghi_chu: l.note ?? '',
        })
      })
  }
  return out
}
