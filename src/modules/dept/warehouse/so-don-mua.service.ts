import { nplTheoLenhRepo } from '@/modules/dept/supply/npl-theo-lenh.repo'
import { tenNganNcc } from '@/lib/goi-y-ncc'
import { buildSoDonMua, type SdmDon } from '@/lib/kho-so-don-mua'
import { donTheoLenhRepo } from './don-theo-lenh.repo'
import { soDonMuaRepo } from './so-don-mua.repo'

/**
 * KHO · SỔ ĐƠN MUA (B1, 07/12/2026) — nạp mọi đơn (cả nháp / chờ duyệt từ
 * 22/12/2026, chỉ xem) rồi giao cho
 * lõi thuần `lib/kho-so-don-mua`. Màn và file Excel cùng gọi hàm này, cùng lọc
 * bằng `dsTrongRo`, nên Excel có đúng các dòng màn đang bày. Chỉ đọc: Kho không
 * sửa đơn mua.
 */
export async function loadSoDonMua(today: string): Promise<SdmDon[]> {
  const [donRaw, diKem, suCo] = await Promise.all([
    soDonMuaRepo.listDon(),
    nplTheoLenhRepo.lenhDiKem(),
    soDonMuaRepo.suCoMo(),
  ])
  const poIds = donRaw.map((d) => d.id)
  const lenhIds = [
    ...new Set([
      ...donRaw.map((d) => d.production_order_id).filter((x): x is string => !!x),
      ...diKem.map((x) => x.production_order_id),
    ]),
  ]
  const nccIds = [
    ...new Set(donRaw.map((d) => d.supplier_id).filter((x): x is string => !!x)),
  ]
  const nguoiIds = [
    ...new Set(
      donRaw.map((d) => d.assigned_to ?? d.created_by).filter((x): x is string => !!x),
    ),
  ]
  const [dongRaw, soDong, lenh, tenNcc, lienHe] = await Promise.all([
    nplTheoLenhRepo.dongCuaDon(poIds),
    soDonMuaRepo.soDong(poIds),
    nplTheoLenhRepo.lenhTheoId(lenhIds),
    nplTheoLenhRepo.tenNcc(nccIds),
    soDonMuaRepo.lienHe(nguoiIds),
  ])
  // Dòng phí / dịch vụ (0234) không phải hàng nhận vào kho.
  const dongHang = dongRaw.filter((d) => d.line_kind !== 'phi')
  const phieuByPo = await donTheoLenhRepo.phieuNhap(
    new Map(dongHang.map((d) => [d.id, d.po_id])),
  )
  const soNcc = await soDonMuaRepo.soNccPhieu([
    ...new Set([...phieuByPo.values()].flat().map((p) => p.doc_id)),
  ])

  const maLenh = new Map(lenh.map((l) => [l.id, l.code]))
  const diKemByPo = new Map<string, string[]>()
  for (const x of diKem)
    diKemByPo.set(x.po_id, [...(diKemByPo.get(x.po_id) ?? []), x.production_order_id])

  return buildSoDonMua({
    today,
    dons: donRaw.map((d) => ({
      id: d.id,
      code: d.code,
      status: d.status,
      expected_at: d.expected_at ? d.expected_at.slice(0, 10) : null,
      lenh: [
        ...new Set(
          [d.production_order_id, ...(diKemByPo.get(d.id) ?? [])]
            .filter((x): x is string => !!x)
            .map((id) => maLenh.get(id) ?? '?'),
        ),
      ],
      ncc: d.supplier_id ? tenNganNcc(tenNcc.get(d.supplier_id) ?? '') : '',
      ...((l) => ({
        nguoi: l?.ten ?? '',
        nguoi_chuc: l?.chuc ?? null,
        nguoi_sdt: l?.sdt ?? null,
      }))(lienHe.get(d.assigned_to ?? d.created_by ?? '')),
      so_ncc: d.supplier_doc_no,
    })),
    dongs: dongHang.map((d) => {
      const s = soDong.get(d.id)
      return {
        id: d.id,
        po_id: d.po_id,
        ma: d.mat_code ?? '—',
        ten: d.mat_name ?? d.line_name ?? '(dòng không tên)',
        dvt: d.line_unit || d.mat_unit || '',
        qty: d.qty,
        received: s?.received ?? 0,
        closed: s?.closed ?? false,
        khu_cho: s?.khu_cho ?? 0,
        nhom: d.nhom,
        quy_cach: d.quy_cach ?? null,
        ghi_chu: d.ghi_chu ?? null,
      }
    }),
    phieu: new Map(
      [...phieuByPo].map(([po, ps]) => [
        po,
        ps.map((p) => ({ date: p.date, so_ncc: soNcc.get(p.doc_id) ?? null })),
      ]),
    ),
    suCo,
  })
}
