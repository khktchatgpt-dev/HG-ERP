'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import type { LoCho } from '@/modules/dept/warehouse/blocked.service'
import { DauTrang, KhoKhung, Rong, TabNgang, ThanhLoc, ThanhTT } from '../_erp/khung'
import { HopThoai, docSoVn } from '../_erp/o-nhap'

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const dm = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
const NHAN = { fontWeight: 600, color: 'var(--kh-ink2)', fontSize: 12.5 } as const
const COT = { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 } as const

export type KeCat = { id: string; code: string; name: string | null; kind: string }

type Ro = 'lam' | 'cho' | 'khac' | 'all'
const RO_NHAN: Record<Ro, string> = {
  lam: 'Cung ứng đã quyết — Kho làm',
  cho: 'Chờ Cung ứng quyết',
  khac: 'Không gắn sự cố',
  all: 'Tất cả',
}
const khoaLo = (l: LoCho) => `${l.material_id}|${l.bin_id ?? ''}`
const roCua = (l: LoCho): Exclude<Ro, 'all'> =>
  l.viec_kho ? 'lam' : l.issue ? 'cho' : 'khac'

/**
 * HÀNG CHỜ XỬ LÝ — khu chờ của Kho (B2/B3 kế hoạch nhận hàng, 06/12/2026).
 *
 * Câu màn trả lời: "hàng nào đang nằm khu chờ, Cung ứng quyết chưa, tôi phải làm
 * gì?". Lô vào đây khi Kho ghi sai quy cách / hỏng / mã ngoài đơn chưa rõ trên
 * phiếu nhận theo đơn. Cung ứng quyết trên sự cố của đơn (Q3); Kho làm phần kho
 * theo quyết định đó: MỞ KHOÁ (dùng / nhận không tính tiền) hoặc TRẢ NCC (trả /
 * đổi hàng). Kho không sửa đơn mua.
 *
 * Đây cũng là "màn xử lý hàng khoá" mà `CHO_GHI_HANG_KHOA` chờ từ 26/10 — lô khoá
 * từ trước (không có sự cố đi kèm) nằm tab "Không gắn sự cố", Kho tự mở khoá.
 */
export function HangChoScreen({
  rows: tatCa,
  canWrite,
  ke = [],
}: {
  rows: LoCho[]
  canWrite: boolean
  /** Kệ cất hàng sau khi mở khoá (khu tiếp nhận trước) — server lọc bỏ kệ khoá / huỷ. */
  ke?: KeCat[]
}) {
  const router = useRouterBao()
  /* Lô vừa mở khoá / trả: trừ NGAY lượng vừa làm, tới khi server trả danh sách mới
     (refresh có thể chậm vài giây — để nguyên thì nút còn bấm lại được trên số đã
     cũ). Làm HẾT lô thì ẩn; làm MỘT PHẦN thì lô ở lại với lượng còn (06/12/2026 —
     trước đó ẩn cả lô, Kho tưởng phần còn lại đã xử lý xong). */
  const [daLam, setDaLam] = useState<{ ds: LoCho[]; tru: Map<string, number> } | null>(
    null,
  )
  const rows =
    daLam && daLam.ds === tatCa
      ? tatCa.flatMap((l) => {
          const con = l.qty - (daLam.tru.get(khoaLo(l)) ?? 0)
          return con > 1e-6 ? [{ ...l, qty: con }] : []
        })
      : tatCa
  const dem = { lam: 0, cho: 0, khac: 0 }
  for (const l of rows) dem[roCua(l)]++
  const [ro, setRo] = useState<Ro>(dem.lam > 0 ? 'lam' : dem.cho > 0 ? 'cho' : 'all')
  const [q, setQ] = useState('')
  const [hop, setHop] = useState<{ lo: LoCho; viec: 'mo_khoa' | 'xuat_tra' } | null>(null)
  const [bao, setBao] = useState<string | null>(null)

  const tim = q.trim().toLowerCase()
  const hien = rows.filter(
    (l) =>
      (ro === 'all' || roCua(l) === ro) &&
      (!tim ||
        [l.material_code, l.material_name, l.po_code, l.doc_code, l.supplier_name]
          .filter(Boolean)
          .some((x) => x!.toLowerCase().includes(tim))),
  )
  const tabs = (['lam', 'cho', 'khac', 'all'] as const).map((k) => ({
    key: k,
    label: RO_NHAN[k],
    on: ro === k,
    onClick: () => setRo(k),
    n: k === 'all' ? rows.length : dem[k],
    tone: k === 'lam' && dem.lam > 0 ? ('red' as const) : k === 'cho' && dem.cho > 0 ? ('warn' as const) : undefined, // prettier-ignore
  }))

  return (
    <KhoKhung label="Hàng chờ xử lý">
      <DauTrang
        title="Hàng chờ xử lý"
        ctx={
          <>
            Khu chờ — hàng sai quy cách, hỏng, ngoài đơn chưa rõ · <b>chưa xuất được</b>{' '}
            tới khi mở khoá
          </>
        }
      />
      <TabNgang label="Lô chờ theo việc" tabs={tabs} />
      <ThanhLoc>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm mã, tên vật tư, đơn, phiếu, NCC…"
          aria-label="Tìm lô chờ"
        />
        {q.trim() && (
          <button type="button" className="clr" onClick={() => setQ('')}>
            Bỏ tìm
          </button>
        )}
        {bao && (
          <span
            className="kh-done"
            role="status"
            style={{ marginLeft: 'auto', fontWeight: 600 }}
          >
            {bao}
          </span>
        )}
      </ThanhLoc>

      {hien.length === 0 ? (
        <Rong
          tieuDe={
            rows.length === 0 ? 'Khu chờ trống' : `Không có lô nào trong "${RO_NHAN[ro]}"`
          }
          lyDo={
            rows.length === 0
              ? 'Hàng vào đây khi phiếu nhận theo đơn ghi lệch "Sai quy cách" / "Hỏng" hoặc mã ngoài đơn "Chưa rõ" (khối Lệch & phát sinh dưới lưới nhận hàng).'
              : tim
                ? `Không lô nào khớp "${q.trim()}".`
                : 'Tab này đang trống.'
          }
          tiep={
            <button
              type="button"
              className="kh-btn"
              onClick={() => {
                setQ('')
                setRo('all')
              }}
            >
              Xem tất cả lô chờ
            </button>
          }
        />
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Lô hàng ở khu chờ">
            <colgroup>
              <col style={{ width: 96 }} />
              <col />
              <col style={{ width: 100 }} />
              <col style={{ width: 56 }} />
              <col style={{ width: 128 }} />
              <col style={{ width: 280 }} />
              <col style={{ width: 196 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tên vật tư · lý do khoá</th>
                <th className="r">Đang chờ</th>
                <th className="r">Tuổi</th>
                <th>Phiếu · đơn</th>
                <th>Cung ứng</th>
                <th>Việc của Kho</th>
              </tr>
            </thead>
            <tbody>
              {hien.map((l) => (
                <tr key={khoaLo(l)}>
                  <td>
                    <b className="kh-ma">{l.material_code}</b>
                  </td>
                  <td>
                    {l.material_name}
                    {l.reason && (
                      <span className="kh-mut" style={{ display: 'block', fontSize: 12 }}>
                        {l.reason}
                      </span>
                    )}
                  </td>
                  <td className="r num">
                    <b>{so(l.qty)}</b> {l.material_unit}
                  </td>
                  <td
                    className={`r num ${l.tuoi != null && l.tuoi > 7 ? 'kh-stop' : l.tuoi != null && l.tuoi > 3 ? 'kh-warn' : ''}`}
                  >
                    {l.tuoi != null ? `${l.tuoi} ngày` : ''}
                  </td>
                  <td>
                    {l.doc_code && <span className="mono">{l.doc_code}</span>}
                    {l.po_code && (
                      <span style={{ display: 'block', fontSize: 12 }}>
                        <span className="mono">{l.po_code}</span>
                        <span className="kh-mut"> · {l.supplier_name}</span>
                      </span>
                    )}
                  </td>
                  <td>
                    {!l.issue ? (
                      <span className="kh-mut">
                        Lô khoá từ trước — không có sự cố đi kèm
                      </span>
                    ) : l.issue.status === 'mo' ? (
                      <span className="kh-warn">Chờ người phụ trách đơn quyết</span>
                    ) : (
                      <>
                        <span className="kh-quyet">{l.issue.resolution}</span>
                        <span
                          className="kh-mut"
                          style={{ display: 'block', fontSize: 12 }}
                        >
                          {l.issue.resolved_by_name} · {dm(l.issue.resolved_at)}
                        </span>
                      </>
                    )}
                  </td>
                  <td>
                    {canWrite ? (
                      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {(l.viec_kho === 'mo_khoa' || !l.issue) && (
                          <button
                            type="button"
                            className={['kh-btn', l.viec_kho && 'p']
                              .filter(Boolean)
                              .join(' ')}
                            onClick={() => setHop({ lo: l, viec: 'mo_khoa' })}
                          >
                            Mở khoá
                          </button>
                        )}
                        {l.viec_kho === 'xuat_tra' && (
                          <button
                            type="button"
                            className="kh-btn p"
                            onClick={() => setHop({ lo: l, viec: 'xuat_tra' })}
                          >
                            Trả NCC
                          </button>
                        )}
                        {l.issue && !l.viec_kho && (
                          <span className="kh-mut" style={{ fontSize: 12 }}>
                            {l.issue.status === 'mo'
                              ? 'Đợi Cung ứng'
                              : 'Quyết định không cần Kho làm'}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="kh-mut">Chỉ xem</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ThanhTT
        left={`${hien.length}/${rows.length} lô · lượng đọc từ sổ kho (đã trừ mọi lần mở khoá / trả / huỷ) · Cung ứng quyết ở trang đơn mua`}
        right={<Link href="/warehouse/ton">Tồn kho ↗</Link>}
      />

      {hop && (
        <HopLam
          lo={hop.lo}
          ke={ke}
          viec={hop.viec}
          onClose={() => setHop(null)}
          onXong={(t, sl) => {
            const k = khoaLo(hop.lo)
            setDaLam((d) => {
              const tru = new Map(d?.ds === tatCa ? d.tru : [])
              tru.set(k, (tru.get(k) ?? 0) + sl)
              return { ds: tatCa, tru }
            })
            setHop(null)
            setBao(t)
            router.refresh()
          }}
        />
      )}
    </KhoKhung>
  )
}

function HopLam({
  lo,
  ke,
  viec,
  onClose,
  onXong,
}: {
  lo: LoCho
  ke: KeCat[]
  viec: 'mo_khoa' | 'xuat_tra'
  onClose: () => void
  onXong: (bao: string, sl: number) => void
}) {
  const [qty, setQty] = useState(String(lo.qty))
  const [lyDo, setLyDo] = useState(
    lo.issue?.resolution ? `Theo quyết định Cung ứng: ${lo.issue.resolution}` : '',
  )
  // Mặc định cất ra khu tiếp nhận (đầu danh sách) — để nguyên kệ khoá là hàng dùng được nằm lẫn hàng hỏng.
  const [keDen, setKeDen] = useState(ke[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const sl = docSoVn(qty)
  const chan = !(sl > 0)
    ? 'Ghi số lượng'
    : sl > lo.qty + 1e-6
      ? `Khu chờ chỉ còn ${so(lo.qty)}`
      : viec === 'mo_khoa' && lyDo.trim().length < 3
        ? 'Ghi lý do mở khoá'
        : null
  async function bam() {
    if (chan || busy) return
    setBusy(true)
    setLoi(null)
    try {
      const base = {
        material_id: lo.material_id,
        bin_id: lo.bin_id,
        qty: sl,
        reason: lyDo.trim(),
      }
      const r =
        viec === 'mo_khoa'
          ? await api<{ code: string }>('/api/dept/warehouse/hang-cho/mo-khoa', { method: 'POST', body: { ...base, to_bin_id: keDen || null } }) // prettier-ignore
          : await api<{ code: string }>('/api/dept/warehouse/hang-cho/tra-ncc', { method: 'POST', body: { ...base, issue_id: lo.issue!.id } }) // prettier-ignore
      onXong(
        viec === 'mo_khoa'
          ? `${r.code}: mở khoá ${so(sl)} ${lo.material_unit ?? ''} ${lo.material_code} — vào tồn dùng được${keDen ? `, cất ở ${ke.find((k) => k.id === keDen)?.code ?? ''}` : ''}`
          : `${r.code}: trả NCC ${so(sl)} ${lo.material_unit ?? ''} ${lo.material_code}`,
        sl,
      )
    } catch (e) {
      setLoi(apiErrorText(e))
      setBusy(false)
    }
  }
  return (
    <HopThoai
      title={
        viec === 'mo_khoa' ? `Mở khoá ${lo.material_code}` : `Trả NCC ${lo.material_code}`
      }
      subtitle={
        viec === 'mo_khoa'
          ? 'Lượng chuyển từ khu chờ sang tồn dùng được — xuất được ngay.'
          : `Xuất trả ${lo.supplier_name ?? 'NCC'} từ khu chờ${lo.po_code && lo.po_line_id ? ` — hàng khu chờ chưa tính là đã về, ${lo.po_code} không đổi số đã về (còn thiếu thì vẫn chờ NCC giao bù)` : lo.po_code ? ` — mã ngoài đơn, ${lo.po_code} không đổi` : ''}.`
      }
      onClose={onClose}
      footer={
        <>
          {(loi || chan) && (
            <span
              className={loi ? 'chua kh-stop' : 'chua kh-mut'}
              role={loi ? 'alert' : undefined}
            >
              {loi ?? `Chưa làm được: ${chan}`}
            </span>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Thôi
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={!!chan || busy || undefined}
            onClick={() => void bam()}
          >
            {busy ? 'Đang ghi…' : viec === 'mo_khoa' ? 'Mở khoá' : 'Ghi phiếu trả NCC'}
          </button>
        </>
      }
    >
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
        onSubmit={(e) => {
          e.preventDefault()
          void bam()
        }}
      >
        <span>
          {lo.material_name} · đang chờ <b>{so(lo.qty)}</b> {lo.material_unit}
        </span>
        <label style={COT}>
          <span style={NHAN}>Số lượng</span>
          <input
            className="kh-o num"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            aria-label="Số lượng"
          />
        </label>
        {viec === 'mo_khoa' && (
          <label style={COT}>
            <span style={NHAN}>Cất vào kệ</span>
            <select
              className="kh-o"
              value={keDen}
              onChange={(e) => setKeDen(e.target.value)}
              aria-label="Cất vào kệ"
            >
              {ke.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.code}
                  {k.name ? ` — ${k.name}` : ''}
                </option>
              ))}
              <option value="">Để nguyên ở {lo.bin_code ?? 'kệ hiện tại'}</option>
            </select>
            {!keDen && (
              <span role="note" style={{ color: 'var(--kh-warn)', fontSize: 12 }}>
                Hàng mở khoá thành DÙNG ĐƯỢC nhưng vẫn nằm ở{' '}
                {lo.bin_code ?? 'kệ hiện tại'} — lẫn với hàng khoá, người soạn hàng dễ lấy
                nhầm. Nên chọn kệ cất.
              </span>
            )}
          </label>
        )}
        <label style={COT}>
          <span style={NHAN}>
            Lý do {viec === 'mo_khoa' ? '(bắt buộc — đi theo lô)' : '(không bắt buộc)'}
          </span>
          <textarea
            className="kh-o"
            rows={2}
            maxLength={500}
            value={lyDo}
            onChange={(e) => setLyDo(e.target.value)}
            aria-label="Lý do"
          />
        </label>
      </form>
    </HopThoai>
  )
}
