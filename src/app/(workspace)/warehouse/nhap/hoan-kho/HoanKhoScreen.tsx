'use client'

import { useBeRong } from '@/lib/use-be-rong'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { Printer, X } from 'lucide-react'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn } from '@/lib/date-vn'
import {
  WarehouseDocPrintSheet,
  type WarehousePrintLine,
} from '@/app/print/warehouse/WarehouseDocPrintSheet'
import type { PrintCompany } from '@/app/print/PrintSheet'
import type { DocTemplate } from '@/lib/doc-templates'
import type { VatTuTon } from '@/lib/kho-chon-vat-tu'
import {
  kiemTruocGhiSoHoan,
  themDongHoan,
  tinhTongHoan,
  type DauPhieuHoan,
  type DongHoan,
} from '@/lib/kho-hoan-kho'
import { ApNhom, ApNut, DauTrang, KhoKhung, ThanhTT } from '../../_erp/khung'
import { GoiY, HopThoai, OChu, ONgay, OSo, docSoVn } from '../../_erp/o-nhap'
import { OTim } from '../../_erp/o-tim'
import { NoiNhanTim } from '../../_erp/noi-nhan-tim'
import type { NoiNhan } from '@/lib/kho-noi-nhan'
import { useCtrlEnter } from '../../_erp/useCtrlEnter'
import { NganMa, NutMa, ThanCoNgan, useNganMa } from '../../_erp/ngan-ma'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

/**
 * HOÀN KHO TỪ TỔ — khuôn F, Kho lối ERP không kit. 05/12/2026 (bản vẽ
 * https://claude.ai/artifact/4d1QPjdEjUe4bsx4WX37xz, chủ dự án duyệt): KHÔNG chọn
 * lệnh sản xuất. Tổ trả → tìm vật tư trong CẢ danh mục → gõ số hoàn. Giá hoàn = giá
 * bình quân hiện tại (phiếu nhập không gõ đơn giá). Ngăn phải "Mã đang chọn" bày
 * tồn theo kệ + biến động gần nhất. Ghi sổ chỉ ở thanh chốt đáy; lỗi hiện TẠI CHỖ.
 */
export function HoanKhoScreen({
  noiNhan,
  gan,
  today,
  nguoiNhan,
  canEdit,
  company,
  tpl,
}: {
  /** Danh mục nơi nhận (0311) + id các nơi dùng gần đây. */
  noiNhan: NoiNhan[]
  gan: string[]
  today: string
  nguoiNhan: string
  canEdit: boolean
  company: PrintCompany
  tpl: DocTemplate
}) {
  const router = useRouterBao()
  const [rows, setRows] = useState<DongHoan[]>([])
  const [head, setHead] = useState<DauPhieuHoan>({
    to: '',
    recipient_id: null,
    nguoi_tra: '',
    doc_date: today,
    note: '',
  })
  const ngan = useNganMa()
  const [xemIn, setXemIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [daThu, setDaThu] = useState(false)
  const [loiGhi, setLoiGhi] = useState<string | null>(null)
  const [bao, setBao] = useState<string | null>(null)

  const dat = (p: Partial<DauPhieuHoan>) => setHead((h) => ({ ...h, ...p }))
  const patch = (i: number, p: Partial<DongHoan>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)))

  const tong = useMemo(() => tinhTongHoan(rows), [rows])
  const kiem = useMemo(() => kiemTruocGhiSoHoan(head, rows), [head, rows])
  const thieuTo = daThu && !kiem.ok && kiem.focus === 'to'
  const k = (need: boolean) => (need ? 'k need' : 'k')

  const choFocus = useRef<string | null>(null)
  // Khung lưới hẹp (có ngăn phải): bỏ cột Ghi chú, ghi chú xuống dưới tên vật tư.
  const khungLuoi = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khungLuoi)
  const gon = beRong > 0 && beRong < 720
  useLayoutEffect(() => {
    const id = choFocus.current
    if (!id) return
    choFocus.current = null
    const el = document.getElementById(id) as HTMLInputElement | null
    el?.focus()
    el?.select()
  })

  async function timVatTu(q: string): Promise<VatTuTon[]> {
    const res = await api<{ rows: VatTuTon[] }>(
      `/api/dept/warehouse/stock/tim?q=${encodeURIComponent(q)}`,
    )
    return res.rows
  }

  function chonVatTu(vt: VatTuTon) {
    const r = themDongHoan(rows, {
      id: vt.id,
      code: vt.code,
      name: vt.name,
      unit: vt.unit,
      ton: vt.qty_ok,
    })
    if (r.trung) setBao(`${vt.code} đã có ở dòng ${r.index + 1} — một mã một dòng.`)
    else {
      setRows(r.rows)
      setBao(null)
    }
    choFocus.current = `hoan-qty-${r.index}`
  }

  /** Enter ở ô số: xuống ô số dòng dưới; dòng cuối thì về ô tìm. */
  const sangO = (i: number) => (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return
    const el = document.getElementById(
      i + 1 < rows.length ? `hoan-qty-${i + 1}` : 'hoan-tim',
    ) as HTMLInputElement | null
    el?.focus()
    el?.select()
  }

  const nhayToi = () => {
    setDaThu(true)
    if (kiem.ok) return
    if (typeof kiem.focus === 'number') {
      const el = document.getElementById(`hoan-qty-${kiem.focus}`) as HTMLInputElement | null // prettier-ignore
      el?.focus()
      el?.select()
    } else document.getElementById(`hoan-${kiem.focus}`)?.focus()
  }

  const blocked = !canEdit
    ? 'Tài khoản này không có quyền ghi sổ kho'
    : busy
      ? 'Đang ghi sổ…'
      : !kiem.ok
        ? kiem.message
        : undefined
  const ghiDuoc = blocked == null
  const lyDo = `Hoàn kho từ ${head.to}`.trim()
  const ghiChu =
    [head.nguoi_tra.trim() && `Người trả: ${head.nguoi_tra.trim()}`, head.note.trim()] // prettier-ignore
      .filter(Boolean)
      .join(' · ')

  async function ghiSo() {
    if (!ghiDuoc) return
    setBusy(true)
    setLoiGhi(null)
    try {
      const res = await api<{ id: string; code: string }>(
        '/api/dept/warehouse/docs/receipt',
        {
          method: 'POST',
          body: {
            // Hoàn kho: KHÔNG gắn đơn mua, KHÔNG gắn lệnh. Service đặt mã lý do N3.
            hoan_kho: true,
            recipient_id: head.recipient_id,
            counterparty: head.to.trim(),
            reason: lyDo,
            doc_date: head.doc_date || null,
            note: ghiChu || null,
            lines: rows
              .filter((r) => r.qty > 0)
              .map((r) => ({
                material_id: r.id,
                qty: r.qty,
                note: r.note.trim() || null,
              })),
          },
        },
      )
      const q = new URLSearchParams({
        vua_ghi: res.id,
        ma: res.code,
        chi_tiet: `${tong.so_dong} dòng hoàn · ${fmt(tong.tong)} đơn vị về kho`,
      })
      router.push(`/warehouse/nhap?${q}`)
      router.refresh()
    } catch (e) {
      setLoiGhi(apiErrorText(e))
      setBusy(false)
    }
  }

  const bamGhi = () => {
    if (!canEdit || busy) return
    setLoiGhi(null)
    if (ghiDuoc) void ghiSo()
    else nhayToi()
  }
  const phimGhi = useCtrlEnter(bamGhi)

  const sel = ngan.sel
  const dauPhieu = (
    <div className="kh-hc" role="group" aria-label="Đầu phiếu hoàn kho">
      <div>
        <span className={k(thieuTo)}>
          <i className="kh-buoc">1</i>Nơi trả
        </span>
        <NoiNhanTim
          id="hoan-to"
          label="Nơi trả"
          list={noiNhan}
          gan={gan}
          value={head.recipient_id ? { id: head.recipient_id, name: head.to } : null}
          onPick={(n) => dat({ to: n.name, recipient_id: n.id })}
          need={thieuTo}
          disabled={busy}
        />
      </div>
      <div style={{ flex: '0 1 190px' }}>
        <span className="k">Người trả</span>
        <OChu
          value={head.nguoi_tra}
          onCommit={(v) => dat({ nguoi_tra: v })}
          placeholder="không bắt buộc"
          label="Người trả"
          disabled={busy}
        />
      </div>
      <div style={{ width: 140 }}>
        <span className="k">
          <i className="kh-buoc">2</i>Ngày{head.doc_date === today ? ' · hôm nay' : ''}
        </span>
        <ONgay
          value={head.doc_date}
          onChange={(v) => dat({ doc_date: v })}
          label="Ngày chứng từ"
          disabled={busy}
        />
        {head.doc_date && head.doc_date !== today && (
          <GoiY tone="warn">ghi lùi về {isoToVn(head.doc_date)}</GoiY>
        )}
      </div>
      <div style={{ flex: '1 1 260px' }}>
        <span className="k">Ghi chú phiếu</span>
        <OChu
          value={head.note}
          onCommit={(v) => dat({ note: v })}
          placeholder="ví dụ: tổ cắt dư sau khi đổi bản vẽ"
          label="Ghi chú phiếu"
          disabled={busy}
        />
      </div>
      <div>
        <span className="k">Người nhận</span>
        <span className="v">{nguoiNhan}</span>
      </div>
    </div>
  )

  return (
    <KhoKhung label="Hoàn kho từ tổ" onKeyDown={phimGhi}>
      <DauTrang
        crumb="Kho › Nhận hàng"
        title="Hoàn kho từ tổ"
        ctx={
          <>
            Phiếu nhập kho · <span className="kh-tag done">N3</span> nhập lại vật tư thừa
            từ tổ · số PNK cấp khi ghi sổ
          </>
        }
        actions={
          <ApNhom>
            <ApNut
              icon={<Printer size={15} aria-hidden />}
              onClick={() => setXemIn(true)}
              why={rows.length === 0 ? 'Chưa có dòng nào để in' : null}
            >
              Xem bản in
            </ApNut>
            <ApNut
              icon={<X size={15} aria-hidden />}
              href={busy ? undefined : '/warehouse/nhap'}
              why={busy ? 'Đang ghi sổ…' : null}
            >
              Huỷ
            </ApNut>
          </ApNhom>
        }
      />

      {dauPhieu}

      <div className="kh-them">
        <span className="lbl">+ Thêm dòng</span>
        <OTim<VatTuTon>
          id="hoan-tim"
          search={timVatTu}
          onPick={chonVatTu}
          keyOf={(m) => m.id}
          render={(m) => (
            <span className="kh-goi-y-vt">
              <b className="kh-ma">{m.code}</b>
              <span className="ten">
                {m.name}
                {m.ke && <span className="kh-mut"> · kệ {m.ke}</span>}
              </span>
              <span className="ton">
                tồn <b className="kh-num">{fmt(m.qty_ok)}</b>{' '}
                <span className="kh-mut">{m.unit}</span>
              </span>
            </span>
          )}
          cuoi={() => 'Tìm trong cả danh mục vật tư · Enter thêm 1 dòng'}
          placeholder="Gõ mã, tên hoặc kệ · Enter thêm"
          label="Tìm vật tư để thêm dòng"
          width={420}
          disabled={busy}
          rong="Không có vật tư nào khớp trong cả danh mục"
        />
        {bao && (
          <span className="bao kh-warn" role="status">
            {bao}
          </span>
        )}
        <span className="kh-mut" style={{ marginLeft: 'auto' }}>
          Enter ở ô số xuống dòng · Ctrl+Enter ghi sổ
        </span>
      </div>

      <ThanCoNgan
        ngan={
          <NganMa
            vt={sel}
            delta={rows.find((x) => x.id === sel?.id)?.qty ?? 0}
            mo={ngan.mo}
            onDong={ngan.dong}
          />
        }
      >
        <div className="kh-grid" ref={khungLuoi}>
          <table className="kh-tb" aria-label="Dòng hoàn kho">
            <colgroup>
              <col style={{ width: gon ? 28 : 34 }} />
              <col style={{ width: gon ? 96 : 104 }} />
              <col />
              <col style={{ width: gon ? 44 : 56 }} />
              <col style={{ width: gon ? 100 : 108 }} />
              <col style={{ width: gon ? 100 : 100 }} />
              {!gon && <col style={{ width: 150 }} />}
              <col style={{ width: gon ? 48 : 56 }} />
            </colgroup>
            <thead>
              <tr>
                <th>#</th>
                <th>Mã</th>
                <th>Tên vật tư</th>
                <th>ĐVT</th>
                <th className="r">Tồn hiện tại</th>
                <th className="r">Hoàn lại</th>
                {!gon && <th>Ghi chú</th>}
                <th aria-label="Xoá dòng" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const vt = { id: r.id, code: r.code, name: r.name, unit: r.unit, qty_ok: r.ton } // prettier-ignore
                return (
                  <tr
                    key={r.id}
                    className={r.id === sel?.id ? 'd f chon' : 'd f'}
                    onClick={() => ngan.chon(vt)}
                    onFocus={() => ngan.chon(vt)}
                  >
                    <td className="kh-num kh-mut">{i + 1}</td>
                    <td className="kh-ma">
                      {r.code}
                      <NutMa vt={vt} chon={ngan.chon} />
                    </td>
                    <td title={r.name}>
                      <span
                        style={{
                          display: 'block',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {r.name}
                      </span>
                      {gon && (
                        <OChu
                          value={r.note}
                          onCommit={(v) => patch(i, { note: v })}
                          placeholder="ghi chú (không bắt buộc)"
                          label={`Ghi chú ${r.code}`}
                          disabled={busy}
                        />
                      )}
                    </td>
                    <td className="kh-mut">{r.unit}</td>
                    <td className="r kh-num">
                      {r.ton == null ? <span className="kh-empty">?</span> : fmt(r.ton)}
                    </td>
                    <td className="r go" onKeyDown={sangO(i)}>
                      <OSo
                        id={`hoan-qty-${i}`}
                        value={String(r.qty)}
                        onCommit={(v) => patch(i, { qty: docSoVn(v) })}
                        label={`Hoàn ${r.code}`}
                        disabled={busy}
                      />
                    </td>
                    {!gon && (
                      <td className="go">
                        <OChu
                          value={r.note}
                          onCommit={(v) => patch(i, { note: v })}
                          placeholder="ghi chú (không bắt buộc)"
                          label={`Ghi chú ${r.code}`}
                          disabled={busy}
                        />
                      </td>
                    )}
                    <td>
                      <button
                        type="button"
                        className="mo"
                        style={{ width: 'auto', color: 'var(--kh-stop)' }}
                        onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                        aria-label={`Xoá dòng ${r.code}`}
                      >
                        Xoá
                      </button>
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={gon ? 7 : 8}
                    className="kh-mut"
                    style={{ textAlign: 'center', padding: 20 }}
                  >
                    Chưa có dòng nào — tổ trả vật tư gì thì gõ mã hoặc tên vật tư ở ô
                    “Thêm dòng” phía trên. Không cần chọn lệnh sản xuất.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}>Tổng · {rows.length} dòng</td>
                <td className="r kh-num">{fmt(tong.tong)}</td>
                <td colSpan={gon ? 1 : 2} style={{ fontWeight: 400 }}>
                  {gon
                    ? `${tong.so_dong} dòng`
                    : `${tong.so_dong} dòng có số · nhiều ĐVT, tổng chỉ để đếm`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ThanCoNgan>

      {/* THANH CHỐT ĐÁY — nói vì sao chưa ghi sổ được bằng câu BẤM ĐƯỢC. */}
      <div className="kh-commit" role="group" aria-label="Ghi sổ phiếu hoàn kho">
        <span className="m">
          <span className="k">Dòng hoàn</span>
          <span className="v">{tong.so_dong}</span>
        </span>
        <span className="m">
          <span className="k">Hoàn về kho</span>
          <span className="v">{fmt(tong.tong)}</span>
        </span>
        {loiGhi ? (
          <span className="why" role="alert">
            Chưa ghi sổ được: {loiGhi}
          </span>
        ) : blocked && !busy && (daThu || !canEdit) ? (
          <button type="button" className="why" onClick={bamGhi}>
            Chưa lưu được: {blocked}
          </button>
        ) : (
          <span className="why" />
        )}
        <span className="ghi">
          <span className="kh-kbd">Ctrl + Enter</span>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!canEdit || busy || undefined}
            title={blocked}
            onClick={bamGhi}
          >
            {busy ? 'Đang ghi sổ…' : 'Ghi sổ'}
          </button>
        </span>
      </div>

      <ThanhTT
        left="Hoàn tính theo giá BQ hiện tại · không cần lệnh sản xuất · mọi dòng mang mã N3 · không có cột Tình trạng — hàng lỗi xử ở xưởng"
        right={<b>{rows.length} dòng</b>}
      />

      {xemIn && (
        <HopThoai
          title="Xem trước phiếu nhập kho"
          subtitle="Dựng từ bản đang gõ — chưa ghi sổ, chưa có số phiếu. Đúng mẫu 01-VT sẽ in ra."
          onClose={() => setXemIn(false)}
          width={900}
        >
          <WarehouseDocPrintSheet
            head={{
              kind: 'receipt',
              code: null,
              date: new Date(head.doc_date),
              counterparty: head.to.trim() || null,
              reason: lyDo,
              note: ghiChu || null,
              creator_name: nguoiNhan,
            }}
            lines={rows
              .filter((r) => r.qty > 0)
              .map<WarehousePrintLine>((r) => ({
                id: r.id,
                material_code: r.code,
                material_name: r.name,
                material_unit: r.unit,
                qty_doc: r.qty,
                qty: r.qty,
                note: r.note || null,
              }))}
            company={company}
            tpl={tpl}
          />
        </HopThoai>
      )}
    </KhoKhung>
  )
}
