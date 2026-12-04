'use client'

import { useEffect, useMemo, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { CATALOG_KEY, type CatalogItem } from '@/lib/catalog'
import type { PrintCompany } from '../PrintSheet'

/**
 * CATALOG GỬI KHÁCH — khuôn theo catalog nội thất chuyên nghiệp (tham khảo PDF
 * catalog trên mạng, 25/11/2026): bìa ảnh phủ kín trang với tiêu đề in hoa đậm;
 * trang CHIA NHÓM nền tối có ảnh thu nhỏ; trang SP chia hai ô, ảnh lớn trên nền
 * xám nhạt, tên in đậm, bảng thông số có vạch mảnh; chân trang có tên nhóm và số
 * trang; bìa sau nền tối. Màu nhấn là vàng đồng, còn lại đen – xám – trắng.
 * Mỗi trang cố định A4 (`break-after-page`), không để chữ tràn.
 */

const PER_PAGE = 2
const NHAN = '#b08d57' // màu nhấn duy nhất

type Trang =
  | { kind: 'bia' }
  | { kind: 'mucLuc' }
  | { kind: 'chia'; ten: string; soSp: number; so: number; anh: string[] }
  | { kind: 'sp'; ten: string; items: CatalogItem[]; trangSo: number }
  | { kind: 'sau' }

type MucLuc = { ten: string; soSp: number; trangSo: number }

function dungTrang(rows: CatalogItem[]): { trang: Trang[]; mucLuc: MucLuc[] } {
  const nhom = new Map<string, CatalogItem[]>()
  for (const r of rows) nhom.set(r.loaiTen, [...(nhom.get(r.loaiTen) ?? []), r])

  // Tính trước số trang: bìa, mục lục, rồi mỗi nhóm = 1 trang chia + các trang SP.
  const trang: Trang[] = [{ kind: 'bia' }, { kind: 'mucLuc' }]
  const mucLuc: MucLuc[] = []
  let so = trang.length + 1
  let nhomSo = 0
  for (const [ten, items] of nhom) {
    nhomSo++
    mucLuc.push({ ten, soSp: items.length, trangSo: so })
    trang.push({
      kind: 'chia',
      ten,
      soSp: items.length,
      so: nhomSo,
      anh: items
        .map((i) => i.imageUrl)
        .filter((x): x is string => !!x)
        .slice(0, 4),
    })
    so++
    for (let i = 0; i < items.length; i += PER_PAGE) {
      trang.push({ kind: 'sp', ten, items: items.slice(i, i + PER_PAGE), trangSo: so })
      so++
    }
  }
  trang.push({ kind: 'sau' })
  return { trang, mucLuc }
}

export function CatalogPrint({ company }: { company: PrintCompany }) {
  const [rows, setRows] = useState<CatalogItem[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [ngay] = useState(() => new Date())

  useEffect(() => {
    let ids: unknown = []
    try {
      ids = JSON.parse(sessionStorage.getItem(CATALOG_KEY) ?? '[]')
    } catch {
      ids = []
    }
    if (!Array.isArray(ids) || ids.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc sessionStorage một lần
      setErr(
        'Chưa có SP nào để in. Vào Thư viện SP, tick các SP cần gửi, rồi bấm “In catalog”.',
      )
      return
    }
    api<{ rows: CatalogItem[] }>('/api/dept/technical/products/catalog', {
      method: 'POST',
      body: { ids },
    })
      .then((r) => setRows(r.rows))
      .catch((e) => setErr(apiErrorText(e, 'Không tải được dữ liệu catalog')))
  }, [])

  const cuc = useMemo(() => dungTrang(rows ?? []), [rows])
  const anhBia = rows?.find((r) => r.imageUrl)?.imageUrl ?? null
  const khach = useMemo(() => {
    const ten = [
      ...new Set((rows ?? []).map((r) => r.customer).filter((x): x is string => !!x)),
    ]
    return ten.length === 1 ? ten[0] : ten.length > 1 ? 'Nhiều khách hàng' : null
  }, [rows])

  if (err || !rows) {
    return (
      <div className="mx-auto mt-16 max-w-md p-6 text-center text-[15px] text-stone-600">
        {err ?? 'Đang tải catalog…'}
      </div>
    )
  }

  const ctx = { company, anhBia, khach, ngay, mucLuc: cuc.mucLuc, tong: rows.length }
  const luuPdf = () => {
    const cu = document.title
    document.title = 'Catalog-san-pham'
    window.addEventListener('afterprint', () => (document.title = cu), { once: true })
    window.print()
  }
  return (
    <div className="min-h-screen bg-stone-300/50 px-4 py-8 print:min-h-0 print:bg-white print:p-0">
      {/* Lề 0 để trình duyệt không in tiêu đề, URL, ngày giờ lên trang. */}
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print { html, body { margin: 0 !important; padding: 0 !important; background: #fff; } }
      `}</style>
      <header className="mx-auto mb-8 flex max-w-[860px] flex-wrap items-center gap-3 rounded-xl bg-stone-900 px-5 py-3 text-white shadow-lg print:hidden">
        <div className="mr-auto min-w-0">
          <div className="text-[10px] tracking-[0.25em] text-stone-400 uppercase">
            Catalog gửi khách
          </div>
          <div className="text-[14px] font-semibold">
            {rows.length} sản phẩm · {cuc.mucLuc.length} nhóm · {cuc.trang.length} trang
          </div>
          <div className="mt-0.5 text-[11px] text-stone-400">
            In: Khổ A4 dọc · đích “Lưu dưới dạng PDF” hoặc máy in
          </div>
        </div>
        <button
          type="button"
          onClick={() => window.close()}
          className="rounded-lg px-4 py-2 text-[13px] text-stone-300 hover:bg-white/10"
        >
          Đóng
        </button>
        <button
          type="button"
          onClick={luuPdf}
          className="rounded-lg border border-white/25 px-4 py-2 text-[13px] font-medium hover:bg-white/10"
        >
          Lưu PDF
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-lg px-5 py-2 text-[13px] font-semibold text-stone-900 shadow"
          style={{ background: NHAN }}
        >
          In catalog
        </button>
      </header>
      <div className="flex flex-col items-center gap-8 print:gap-0">
        {cuc.trang.map((t, i) => (
          <Trang key={i} t={t} ctx={ctx} />
        ))}
      </div>
    </div>
  )
}

type Ctx = {
  company: PrintCompany
  anhBia: string | null
  khach: string | null
  ngay: Date
  mucLuc: MucLuc[]
  tong: number
}

const KHUNG =
  'relative mx-auto flex h-[297mm] w-[210mm] shrink-0 flex-col overflow-hidden break-after-page shadow-[0_6px_30px_rgba(0,0,0,0.18)] print:shadow-none'

function Trang({ t, ctx }: { t: Trang; ctx: Ctx }) {
  const ten = ctx.company.company_name ?? 'Hoàng Gia'

  if (t.kind === 'bia')
    return (
      <section className={`${KHUNG} bg-stone-900 text-white`}>
        {ctx.anhBia && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh qua /api/files/[id]/img
          <img
            src={ctx.anhBia}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-stone-900 via-stone-900/40 to-stone-900/10" />
        <div className="relative flex h-full flex-col justify-between p-14">
          <div className="text-[12px] font-semibold tracking-[0.35em] uppercase">
            {ten}
          </div>
          <div>
            <div className="h-1 w-20" style={{ background: NHAN }} />
            <h1 className="mt-6 text-[72px] leading-[0.95] font-black tracking-tight uppercase">
              Catalog
              <br />
              sản phẩm
            </h1>
            {ctx.khach && (
              <p className="mt-6 text-[16px] tracking-wide text-stone-200 uppercase">
                Dành cho {ctx.khach}
              </p>
            )}
          </div>
          <div className="flex justify-between text-[11px] tracking-wider text-stone-300 uppercase">
            <span>{ctx.tong} sản phẩm</span>
            <span>{ctx.ngay.toLocaleDateString('vi-VN')}</span>
          </div>
        </div>
      </section>
    )

  if (t.kind === 'mucLuc')
    return (
      <section className={`${KHUNG} bg-white px-16 py-16`}>
        <div className="text-[11px] font-semibold tracking-[0.35em] text-stone-500 uppercase">
          Nội dung
        </div>
        <h2 className="mt-2 text-[44px] leading-none font-black tracking-tight uppercase">
          Mục lục
        </h2>
        <ol className="mt-14 space-y-0">
          {ctx.mucLuc.map((m, i) => (
            <li
              key={m.ten}
              className="flex items-center gap-6 border-t border-stone-200 py-6 last:border-b"
            >
              <span className="w-10 text-[13px] font-semibold" style={{ color: NHAN }}>
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="flex-1 text-[22px] font-bold uppercase">{m.ten}</span>
              <span className="text-[13px] text-stone-500">{m.soSp} sản phẩm</span>
              <span className="w-10 text-right text-[18px] font-black">{m.trangSo}</span>
            </li>
          ))}
        </ol>
      </section>
    )

  if (t.kind === 'chia')
    return (
      <section className={`${KHUNG} bg-stone-900 p-14 text-white`}>
        <div className="flex items-center justify-between text-[11px] tracking-[0.35em] text-stone-400 uppercase">
          <span>{ten}</span>
          <span>Phần {String(t.so).padStart(2, '0')}</span>
        </div>
        <div className="mt-auto">
          <div className="text-[120px] leading-none font-black" style={{ color: NHAN }}>
            {String(t.so).padStart(2, '0')}
          </div>
          <h2 className="mt-4 text-[52px] leading-[0.95] font-black tracking-tight uppercase">
            {t.ten}
          </h2>
          <p className="mt-4 text-[14px] text-stone-300">
            {t.soSp} sản phẩm trong phần này
          </p>
        </div>
        {t.anh.length > 0 && (
          <div className="mt-12 grid grid-cols-2 gap-3">
            {t.anh.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element -- ảnh qua /api/files/[id]/img
              <img
                key={i}
                src={src}
                alt=""
                className="h-52 w-full bg-stone-800 object-cover"
              />
            ))}
          </div>
        )}
      </section>
    )

  if (t.kind === 'sau')
    return (
      <section
        className={`${KHUNG} items-center justify-center bg-stone-900 px-16 text-center text-white`}
      >
        <div className="h-1 w-20" style={{ background: NHAN }} />
        <div className="mt-8 text-[36px] font-black tracking-tight uppercase">{ten}</div>
        <div className="mt-8 space-y-1.5 text-[13px] text-stone-300">
          {ctx.company.company_address && <div>{ctx.company.company_address}</div>}
          {ctx.company.company_phone && (
            <div>Điện thoại: {ctx.company.company_phone}</div>
          )}
          {ctx.company.company_tax_code && <div>MST: {ctx.company.company_tax_code}</div>}
        </div>
        <p className="mt-14 max-w-sm text-[12px] leading-relaxed text-stone-400">
          Kích thước và vật liệu có thể điều chỉnh theo từng đợt sản xuất. Vui lòng xác
          nhận lại trước khi đặt hàng.
        </p>
      </section>
    )

  // Trang sản phẩm
  return (
    <section className={`${KHUNG} bg-white px-14 pt-14 pb-10`}>
      <div className="flex flex-1 flex-col justify-between gap-8">
        {t.items.map((r) => (
          <article key={r.id} className="flex flex-1 flex-col">
            <div className="flex h-[300px] items-center justify-center bg-stone-100">
              {r.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- ảnh qua /api/files/[id]/img
                <img
                  src={r.imageUrl}
                  alt={r.name}
                  className="h-full w-full object-contain p-6"
                />
              ) : (
                <span className="text-[12px] tracking-wide text-stone-400 uppercase">
                  Chưa có ảnh
                </span>
              )}
            </div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <h3 className="text-[19px] leading-tight font-black uppercase">{r.name}</h3>
              <span
                className="shrink-0 text-[12px] font-semibold tracking-wider"
                style={{ color: NHAN }}
              >
                {r.code}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-3 border-y border-stone-200 text-[12px]">
              <Spec nhan="Mã khách hàng" gia={r.customerCode} />
              <Spec nhan="Kích thước" gia={r.kichThuoc} />
              <Spec nhan="Vật liệu khung" gia={r.vatLieu} />
            </dl>
          </article>
        ))}
      </div>
      <div className="mt-8 flex items-center justify-between border-t border-stone-200 pt-3 text-[10px] tracking-[0.2em] text-stone-500 uppercase">
        <span>{t.ten}</span>
        <span className="text-[13px] font-black tracking-normal text-stone-900">
          {t.trangSo}
        </span>
      </div>
    </section>
  )
}

function Spec({ nhan, gia }: { nhan: string; gia: string | null }) {
  return (
    <div className="border-r border-stone-200 py-3 pr-3 pl-0 last:border-r-0">
      <dt className="text-[9px] tracking-[0.2em] text-stone-500 uppercase">{nhan}</dt>
      <dd className="mt-1 font-semibold">{gia || '—'}</dd>
    </div>
  )
}
