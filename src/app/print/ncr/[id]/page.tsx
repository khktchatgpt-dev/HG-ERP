import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { usersRepo } from '@/modules/core/users/users.repo'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import { settingsService } from '@/modules/core/settings/settings.service'
import { ncrRepo } from '@/modules/dept/production/ncr.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { loaiLoi, MUC_DO, pct, soKiemTra, tongNcr, tyLeLoi } from '@/lib/bien-ban-loi'
import { PrintLogo, PrintPage, printCell } from '../../PrintSheet'

/**
 * BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI (NCR) — mẫu ISO HG-QT-01/M01, lần ban hành 01/00,
 * hiệu lực 01/08/2025 (Drive "QT01-M01 Danh mục tai lieu sản phẩm lỗi.doc").
 * Bản vẽ https://claude.ai/artifact/61sckCd7E3HewzPdATuCoH, duyệt Q1–Q7 28/11/2026.
 *
 * Giữ ĐÚNG 10 mục của mẫu giấy. Phần mềm điền mục 1–3 (và mức độ nếu thống kê đã
 * tick); mục 5–10 để chấm cho quản đốc / QC ghi tay và ký. Số đọc từ BẢN CHỤP lúc
 * lập (`lines`), không đọc sổ sống — giấy đã ký phải ra cùng một số mỗi lần in.
 * Không skeuomorphism: đây là tờ giấy THẬT đi ký, như phiếu PBS / biên bản kho.
 */
const CHAM = 'border-b border-dotted border-black'
const vnDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const gioVn = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const so = (n: number) => (n ? n.toLocaleString('vi-VN') : '—')

function O({ label, on = false }: { label: string; on?: boolean }) {
  return (
    <span className="mr-4 inline-flex items-center gap-1 whitespace-nowrap">
      <span
        className={`inline-block size-2.5 border border-black ${on ? 'bg-black' : ''}`}
        aria-hidden
      />
      {label}
    </span>
  )
}

function Muc({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-2.5 break-inside-avoid">
      <h3 className="mb-1 text-[13px] font-bold">
        {n}. {title}
      </h3>
      {children}
    </section>
  )
}

function DongCham() {
  return <div className={`${CHAM} h-[18px]`} />
}

function Ky({ label }: { label: string }) {
  return (
    <div className="flex items-end gap-1">
      <span className="whitespace-nowrap">{label}</span>
      <span className={`${CHAM} h-[16px] flex-1`} />
    </div>
  )
}

export default async function NcrPrintPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const { id } = await params
  const ncr = await ncrRepo.findById(id)
  if (!ncr) notFound()

  const [lsx, team, author, stages, company] = await Promise.all([
    ncr.production_order_id ? productionRepo.findById(ncr.production_order_id) : null,
    ncr.team_department_id ? departmentsRepo.findById(ncr.team_department_id) : null,
    ncr.created_by ? usersRepo.findById(ncr.created_by) : null,
    productionRepo.listStages(),
    settingsService.getAll(),
  ])
  const stageLabel = stages.find((s) => s.code === ncr.stage)?.label ?? ncr.stage
  const t = tongNcr(ncr.lines)
  const sp = [
    ...new Map(
      ncr.lines.map((l) => [
        l.product_code ?? '',
        { code: l.product_code, name: l.product_name },
      ]),
    ).values(),
  ]
  const tenSp = sp.map((s) => s.name ?? s.code ?? '—').join('; ')
  const maSp = sp.map((s) => s.code ?? '—').join('; ')
  const loai = loaiLoi(ncr.lines)

  return (
    <PrintPage orientation="portrait" maxWidth="max-w-3xl" pdfName={ncr.code}>
      <div className="text-[12.5px] leading-snug">
        {ncr.cancelled_at && (
          <p className="mb-2 border border-black p-1 text-center font-bold">
            ĐÃ HUỶ {gioVn(ncr.cancelled_at)} — {ncr.cancel_reason}
          </p>
        )}

        {/* Đầu biểu mẫu ISO: ô tên đơn vị · tên biểu mẫu · ô kiểm soát tài liệu. */}
        <table className="w-full border-collapse border border-black">
          <tbody>
            <tr>
              <td
                className={`${printCell} w-[120px] text-center align-middle text-[11px] font-bold uppercase`}
                rowSpan={2}
              >
                <PrintLogo className="mx-auto h-auto w-[88px]" />
                <span className="sr-only">{company.company_name ?? 'Hoàng Gia'}</span>
              </td>
              <td
                className={`${printCell} text-center align-middle text-[15px] font-bold`}
                rowSpan={2}
              >
                BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI
              </td>
              <td className={`${printCell} w-[190px] text-[11px]`}>
                Mã số: HG-QT-01/M01
                <br />
                Lần ban hành/sửa đổi: 01/00
                <br />
                Hiệu lực: 01/08/2025
                <br />
                Trang: 1/1
              </td>
            </tr>
            <tr>
              <td className={`${printCell} text-[11px]`}>Ngày cập nhật: 01/08/2025</td>
            </tr>
          </tbody>
        </table>

        <h2 className="mt-3 mb-1 text-center text-[16px] font-bold">
          BIÊN BẢN XỬ LÝ SẢN PHẨM LỖI (NCR)
        </h2>

        <Muc n={1} title="Thông tin chung">
          <div className="grid grid-cols-2 gap-x-6 gap-y-0.5">
            <div>
              Mã NCR: <b>{ncr.code}</b>
            </div>
            <div>
              Ngày phát hiện: <b>{vnDate(ncr.entry_date)}</b>
            </div>
            <div>
              Bộ phận phát hiện: <b>{team?.name ?? '—'}</b>
            </div>
            <div>
              Công đoạn: <b>{stageLabel}</b>
            </div>
            <div>
              Người phát hiện:{' '}
              {ncr.detector ? (
                <b>{ncr.detector}</b>
              ) : (
                <span className={`${CHAM} inline-block w-40`} />
              )}
            </div>
            <div>
              Phiếu sổ: <b>{ncr.doc_no}</b> · người lập: <b>{author?.name ?? '—'}</b>
            </div>
          </div>
        </Muc>

        <Muc n={2} title="Thông tin sản phẩm lỗi">
          <div className="mb-1 grid grid-cols-2 gap-x-6 gap-y-0.5">
            <div>
              Tên sản phẩm: <b>{tenSp}</b>
            </div>
            <div>
              Mã hàng (Item Code): <b>{maSp}</b>
            </div>
            <div>
              Lệnh sản xuất (WO): <b>{lsx?.code ?? '—'}</b>
            </div>
            <div>
              Khách hàng: <b>{lsx?.customer_name ?? '—'}</b>
            </div>
          </div>
          <table className="w-full border-collapse border border-black text-[12px]">
            <thead>
              <tr className="bg-neutral-100">
                <th className={`${printCell} text-left`}>Chi tiết</th>
                <th className={`${printCell} w-20`}>SL kiểm tra</th>
                <th className={`${printCell} w-20`}>SL lỗi (phế)</th>
                <th className={`${printCell} w-20`}>SL sửa lại</th>
                <th className={`${printCell} w-16`}>Tỷ lệ lỗi</th>
                <th className={`${printCell} text-left`}>Loại lỗi</th>
              </tr>
            </thead>
            <tbody>
              {ncr.lines.map((l) => (
                <tr key={l.entry_id}>
                  <td className={`${printCell} text-left`}>
                    {sp.length > 1 && l.product_code ? `${l.product_code} · ` : ''}
                    {l.cluster && l.cluster !== l.name ? `${l.cluster} · ` : ''}
                    {l.name}
                  </td>
                  <td className={`${printCell} text-right tabular-nums`}>
                    {so(soKiemTra(l))}
                  </td>
                  <td className={`${printCell} text-right tabular-nums`}>
                    {so(l.defect)}
                  </td>
                  <td className={`${printCell} text-right tabular-nums`}>
                    {so(l.rework)}
                  </td>
                  <td className={`${printCell} text-right tabular-nums`}>
                    {pct(tyLeLoi(l))}
                  </td>
                  <td className={`${printCell} text-left`}>{l.reason || '—'}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className={`${printCell} text-left`}>Cộng {ncr.lines.length} dòng</td>
                <td className={`${printCell} text-right tabular-nums`}>
                  {so(t.kiemTra)}
                </td>
                <td className={`${printCell} text-right tabular-nums`}>{so(t.defect)}</td>
                <td className={`${printCell} text-right tabular-nums`}>{so(t.rework)}</td>
                <td className={`${printCell} text-right tabular-nums`}>{pct(t.tyLe)}</td>
                <td className={printCell} />
              </tr>
            </tbody>
          </table>
          <p className="mt-0.5 text-[10.5px]">
            SL kiểm tra = đạt + lỗi + sửa lại của dòng sổ. Tỷ lệ lỗi = (lỗi + sửa lại) /
            SL kiểm tra.
          </p>
        </Muc>

        <Muc n={3} title="Mô tả lỗi (Defect Description)">
          <div>
            Loại lỗi: <b>{loai || '—'}</b>
          </div>
          <div>Mô tả chi tiết: {ncr.description && <b>{ncr.description}</b>}</div>
          {!ncr.description && <DongCham />}
          <DongCham />
          <div className="mt-0.5">
            Hình ảnh đính kèm: <O label="Có" />
            <O label="Không" />
          </div>
        </Muc>

        <Muc n={4} title="Phân loại mức độ lỗi">
          {MUC_DO.map((m) => (
            <O
              key={m.key}
              label={`${m.key === 'critical' ? 'Critical' : m.key === 'major' ? 'Major' : 'Minor'} (${m.label})`}
              on={ncr.severity === m.key}
            />
          ))}
        </Muc>

        <Muc n={5} title="Xử lý tức thời (Containment Action)">
          <O label="Cách ly sản phẩm lỗi" />
          <O label="Dừng chuyền" />
          <O label="Kiểm tra 100% lô" />
          <O label="Thông báo các bộ phận liên quan" />
          <div className="mt-0.5">Mô tả hành động:</div>
          <DongCham />
        </Muc>

        <Muc n={6} title="Quyết định xử lý sản phẩm lỗi">
          <O label="Sửa chữa (Rework)" />
          <O label="Làm lại (Reprocess)" />
          <O label="Phế phẩm (Scrap)" />
          <O label="Chấp nhận có điều kiện (Use as is – cần phê duyệt)" />
          <div className="mt-1 grid grid-cols-2 gap-x-6">
            <Ky label="Người phê duyệt:" />
            <Ky label="Ngày:" />
          </div>
        </Muc>

        <Muc n={7} title="Phân tích nguyên nhân (Root Cause Analysis)">
          <div>Áp dụng: 5 Why / Fishbone — Nguyên nhân chính:</div>
          <DongCham />
          <div className="mt-0.5">
            Phân loại: <O label="Con người (Man)" />
            <O label="Máy móc (Machine)" />
            <O label="Nguyên liệu (Material)" />
            <O label="Phương pháp (Method)" />
            <O label="Môi trường (Environment)" />
          </div>
        </Muc>

        <Muc n={8} title="Hành động khắc phục (Corrective Action)">
          <div>Nội dung:</div>
          <DongCham />
          <div className="mt-1 grid grid-cols-2 gap-x-6">
            <Ky label="Người phụ trách:" />
            <Ky label="Thời hạn:" />
          </div>
        </Muc>

        <Muc n={9} title="Hành động phòng ngừa (Preventive Action)">
          <div>Nội dung:</div>
          <DongCham />
          <div className="mt-1 grid grid-cols-2 gap-x-6">
            <Ky label="Người phụ trách:" />
            <Ky label="Thời hạn:" />
          </div>
        </Muc>

        <Muc n={10} title="Đánh giá hiệu lực">
          <O label="Hiệu quả" />
          <O label="Chưa hiệu quả" />
          <div className="mt-0.5">Ghi chú:</div>
          <DongCham />
          <div className="mt-1 grid grid-cols-2 gap-x-6">
            <Ky label="Người xác nhận:" />
            <Ky label="Ngày:" />
          </div>
        </Muc>

        <p className="mt-3 text-[10px] text-neutral-600">
          In từ HG-ERP · {ncr.code} · số lỗi chụp lúc lập {gioVn(ncr.created_at)}
        </p>
      </div>
    </PrintPage>
  )
}
