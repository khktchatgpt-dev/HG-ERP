import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import Link from 'next/link'
import { WarehouseDocPrintSheet } from '../WarehouseDocPrintSheet'
import { giaPhieuService } from '@/modules/dept/warehouse/gia-phieu.service'
import { hienGiaPhieu } from '@/lib/kho-gia-phieu'
import { timMaLyDo } from '@/lib/kho-ma-ly-do'
import { nxtRepo } from '@/modules/dept/warehouse/nxt.repo'
import { docsRepo, stocktakeRepo } from '@/modules/dept/warehouse/stock.repo'
import { materialsRepo } from '@/modules/dept/warehouse/warehouse.repo'
import { loadNhapCho } from '@/modules/dept/warehouse/nhap-cho.repo'
import { nhanTruocPhieu } from '@/modules/dept/warehouse/nhan-du.repo'
import { duCuaPhieu } from '@/lib/kho-nhan-du'
import { chenhLechPhieu } from '@/lib/kho-doi-chieu'
import { resolveSignatures } from '@/lib/doc-templates'
import { ngayGioVn, todayVn } from '@/lib/date-vn'
import {
  PrintLetterhead,
  PrintMeta,
  PrintPage,
  PrintSignatures,
  PrintTitle,
} from '../../PrintSheet'

/**
 * In phiếu kho TT200: 01-VT (nhập) / 02-VT (xuất) — 2 cột số lượng "theo chứng
 * từ" và "thực nhập/xuất"; 05-VT (biên bản kiểm kê — 0157/GĐ C) — tồn sổ / thực
 * đếm / chênh lệch.
 *
 * GIÁ (B1, 07/12/2026, bản vẽ 2YpH4Phja3jtFLcH88VR87): phiếu nhập in giá trên
 * dòng (chưa VAT), phiếu xuất in bình quân cả tháng — tạm tính khi tháng chưa
 * chốt (`lib/kho-gia-phieu`). Mặc định CÓ giá (Q2); `?gia=0` = "In không giá"
 * cho người soạn hàng (giữ cột Vị trí kệ + Ghi chú). Người ngoài khu Kho luôn
 * nhận bản không giá (Q3).
 */
export default async function WarehouseDocPrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ gia?: string }>
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const { id } = await params
  const khongGia = (await searchParams).gia === '0'

  const doc = await docsRepo.findById(id)
  // Sổ phiếu Kho: /warehouse/phieu-nhap · /warehouse/phieu-xuat (23/11/2026).
  if (!doc) redirect('/warehouse/phieu-nhap')
  if (doc.kind === 'stocktake') {
    const [stLines, company, tpl] = await Promise.all([
      stocktakeRepo.listByDoc(id),
      settingsService.getAll(),
      // Mẫu in (0164): tiêu đề, mẫu số TT200, các cột ký — sửa ở /admin/doc-templates.
      docTemplatesService.get('KK'),
    ])
    // Biên bản đầy đủ mọi dòng đã đếm; tên/ĐVT tra danh mục (dòng KK chỉ giữ id).
    const mats = new Map(
      (
        await Promise.all(
          [...new Set(stLines.map((l) => l.material_id))].map((mid) =>
            materialsRepo.findById(mid),
          ),
        )
      )
        .filter((m): m is NonNullable<typeof m> => m != null)
        .map((m) => [m.id, m]),
    )
    // Ngày + giờ theo giờ VN, không theo múi máy chủ (Vercel = UTC — vá 26/10/2026).
    // Tiêu đề in nhận Date: dựng nửa đêm GIỜ MÁY của ngày VN, như phiếu nhập/xuất.
    const d = new Date(`${todayVn(new Date(doc.created_at))}T00:00:00`)
    return (
      <PrintPage orientation="portrait" maxWidth="max-w-3xl">
        <PrintLetterhead
          company={company}
          date={d}
          nationalHeading={tpl.national_heading}
          formNo={{
            code: tpl.form_no ?? '05-VT',
            note: (
              <>
                Ban hành theo Thông tư số 200/2014/TT-BTC
                <br />
                ngày 22/12/2014 của Bộ Tài chính
              </>
            ),
          }}
        />
        <PrintTitle vi={tpl.title_vi} en={tpl.title_en ?? undefined} />
        <div className="mb-3 text-center text-[12px]">
          Số: <b className="font-mono">{doc.code}</b>
          {doc.status === 'pending' && <b> — CHỜ DUYỆT (chưa áp sổ)</b>}
          {doc.status === 'rejected' && <b> — ĐÃ TỪ CHỐI (không áp sổ)</b>}
        </div>
        <PrintMeta
          rows={[
            ['— Thời điểm kiểm kê:', ngayGioVn(doc.created_at)],
            ['— Lý do / đợt kiểm:', doc.reason ?? '……………………………'],
          ]}
        />
        <table className="w-full border-collapse border border-black text-center text-[12px]">
          <thead>
            <tr className="font-semibold">
              <td className="border border-black px-1">STT</td>
              <td className="border border-black px-2">
                Tên, nhãn hiệu, quy cách vật tư
              </td>
              <td className="border border-black px-1">Mã hàng</td>
              <td className="border border-black px-1">ĐVT</td>
              <td className="border border-black px-1">Tồn sổ</td>
              <td className="border border-black px-1">Thực đếm</td>
              <td className="border border-black px-1">Thừa</td>
              <td className="border border-black px-1">Thiếu</td>
              <td className="border border-black px-2">Ghi chú</td>
            </tr>
          </thead>
          <tbody>
            {stLines.map((l, i) => {
              const m = mats.get(l.material_id)
              return (
                <tr key={l.id}>
                  <td className="border border-black px-1">{i + 1}</td>
                  <td className="border border-black px-2 text-left">{m?.name ?? '?'}</td>
                  <td className="border border-black px-1 font-mono text-[11px]">
                    {m?.code ?? ''}
                  </td>
                  <td className="border border-black px-1">{m?.unit ?? ''}</td>
                  <td className="border border-black px-1">
                    {l.system_qty.toLocaleString('vi-VN')}
                  </td>
                  <td className="border border-black px-1 font-semibold">
                    {l.counted_qty.toLocaleString('vi-VN')}
                  </td>
                  <td className="border border-black px-1">
                    {l.diff > 0 ? l.diff.toLocaleString('vi-VN') : ''}
                  </td>
                  <td className="border border-black px-1">
                    {l.diff < 0 ? Math.abs(l.diff).toLocaleString('vi-VN') : ''}
                  </td>
                  <td className="border border-black px-2 text-left text-[11px]">
                    {l.note ?? ''}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {doc.note && <div className="mt-2 text-[12px]">— Ghi chú: {doc.note}</div>}
        {doc.reject_reason && (
          <div className="mt-2 text-[12px]">— Lý do từ chối: {doc.reject_reason}</div>
        )}
        <PrintSignatures
          space="mt-8"
          cols={resolveSignatures(tpl.signatures, {
            names: {
              creator: doc.created_by_name,
              approver: doc.approved_by_name,
            },
          })}
        />
      </PrintPage>
    )
  }
  const [lines, company, tpl, gia] = await Promise.all([
    docsRepo.listLines(id),
    settingsService.getAll(),
    docTemplatesService.get(doc.kind === 'receipt' ? 'PNK' : 'PXK'),
    khongGia ? null : giaPhieuService.cuaPhieu(user, doc),
  ])
  const poLineIds = [...new Set(lines.map((l) => l.po_line_id).filter((x): x is string => !!x))] // prettier-ignore
  const [nhapCho, truoc] =
    doc.kind === 'receipt'
      ? await Promise.all([
          loadNhapCho(id, lines),
          poLineIds.length ? nhanTruocPhieu(id, doc.created_at, poLineIds) : null,
        ])
      : [null, null]
  // Còn phải nhận lúc lập phiếu (lib/kho-nhan-du, 07/12/2026).
  const du = truoc ? duCuaPhieu(lines, truoc) : null
  // Khối "Chênh lệch so với đơn" (B2 11/12/2026) — thay câu "Dư x" dưới tên hàng.
  const chenhLech = du
    ? chenhLechPhieu(
        lines.map((l) => ({ ...l, material_code: l.material_code ?? '', material_unit: l.material_unit ?? '' })), // prettier-ignore
        (lid) => {
          const d = du.get(lid)
          return d && { con: d.con, khong_tien: d.duKhongTien, la_du_khong_tien: d.laDuKhongTien } // prettier-ignore
        },
        (lid) => gia?.dong.get(lid)?.don_gia ?? null,
        doc.note,
      )
    : []
  // Phiếu xuất không gõ lý do (chỉ có mã) từng in "……" — dựng câu từ mã + lệnh trên dòng.
  const lyDoXuat =
    doc.kind === 'receipt' || doc.reason?.trim()
      ? doc.reason
      : await lyDoTuMa(doc.reason_code ?? lines[0]?.reason_code ?? null, lines)

  // Ai không thấy giá (ngoài khu Kho) thì không có nút đổi — chỉ một bản.
  const coTheXemGia = khongGia || gia != null
  return (
    <>
      {coTheXemGia && (
        <div className="mx-auto flex max-w-3xl justify-end gap-3 px-6 pt-3 text-[12px] print:hidden">
          <span className="text-neutral-500">
            {khongGia ? 'Bản không giá — có Vị trí kệ, Ghi chú' : 'Bản có giá'}
          </span>
          <Link
            href={khongGia ? `/print/warehouse/${id}` : `/print/warehouse/${id}?gia=0`}
            className="font-semibold text-[var(--primary)] underline"
          >
            {khongGia ? 'In có giá' : 'In không giá'}
          </Link>
        </div>
      )}
      <WarehouseDocPrintSheet
        head={{
          kind: doc.kind === 'receipt' ? 'receipt' : 'issue',
          code: doc.code,
          // NGÀY CHỨNG TỪ, không phải lúc bấm ghi sổ (vá 04/10/2026): phiếu ghi
          // hộ lùi ngày (PNK-2026-0056 hàng về 20/09, ghi sổ 30/09) từng in ra
          // ngày ghi sổ. Giờ địa phương 00:00 để ngày không trôi theo múi giờ.
          date: new Date(`${doc.doc_date.slice(0, 10)}T00:00:00`),
          nhap_cho: nhapCho,
          supplier_doc_no: doc.supplier_doc_no,
          counterparty: doc.counterparty,
          reason: lyDoXuat,
          note: doc.note,
          creator_name: doc.created_by_name,
        }}
        lines={lines.map((l) => ({
          id: l.id,
          // Dòng sổ cũ có thể mất tên/ĐVT (vật tư bị đổi) — in ô trống, không "null".
          material_code: l.material_code ?? '',
          material_name: l.material_name ?? '',
          material_unit: l.material_unit ?? '',
          qty_doc: du?.get(l.id)?.con ?? l.qty_ordered,
          bo_qty_doc: du?.get(l.id) != null && du.get(l.id)!.con == null,
          du_cau: du?.get(l.id)?.laDuKhongTien ? 'Phần dư · NCC không tính tiền' : null,
          qty: l.qty,
          theo_dv: l.theo_dv,
          qty_rejected: l.qty_rejected,
          shelf_location: l.shelf_location,
          note: l.note,
        }))}
        company={company}
        tpl={tpl}
        gia={gia && hienGiaPhieu(gia)}
        chenhLech={chenhLech}
      />
    </>
  )
}

/** "X1 · Cấp cho lệnh SX 08/26-27 - MX" — mã lý do + mã lệnh trên các dòng. */
async function lyDoTuMa(
  ma: string | null,
  lines: { production_order_id: string | null }[],
): Promise<string | null> {
  const khai = timMaLyDo(ma)
  if (!khai) return null
  const ids = [
    ...new Set(lines.map((l) => l.production_order_id).filter((x): x is string => !!x)),
  ]
  const lenh = ids.length ? [...(await nxtRepo.maLenh(ids)).values()] : []
  return [`${khai.ma} · ${khai.nhan}`, lenh.join(', ')].filter(Boolean).join(' ')
}
