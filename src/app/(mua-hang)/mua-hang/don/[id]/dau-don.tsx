'use client'

import { Checks, FactKv, FastTab, Field, FieldGroup, NoticeBar } from '@/components/kit'
import { TERM_FIELDS, dmy, dmyAt, money } from './don-chung-tu.shared'
import type { DonCtx } from './useDonChungTu'
import { CauHoiGd } from './cau-hoi-gd'
import { chietKhauNhan } from './o-chiet-khau'

/** Khối `nccBody` của màn chứng từ đơn mua. */
export function NhaCungCapTomTat({ d }: { d: DonCtx }) {
  const { p, supplierOpt } = d
  return (
    <>
      <div className="k-strong" style={{ marginBottom: 4 }}>
        {p.supplier?.name ?? supplierOpt?.name ?? '—'}
      </div>
      {!p.supplier && !supplierOpt ? (
        <div className="text-k-sm text-[var(--ink-3)]">
          Chọn nhà cung cấp ở Đầu đơn — tiền tệ và điều khoản thanh toán tự theo hồ sơ.
        </div>
      ) : !p.facts ? (
        <FactKv
          rows={[
            ['Tiền tệ', <span key="a" className="num">{supplierOpt?.currency?.toUpperCase() ?? '—'}</span>], // prettier-ignore
            ['Thanh toán', <span key="b">{supplierOpt?.payment_terms ?? '—'}</span>], // prettier-ignore
            ['Lead time', <span key="c" className="num">{supplierOpt?.lead_time_days != null ? `${supplierOpt.lead_time_days} ngày` : '—'}</span>], // prettier-ignore
            ['Lịch sử mua', <span key="d" className="text-[var(--ink-3)]">hiện sau khi lưu đơn</span>], // prettier-ignore
          ]}
        />
      ) : (
        <FactKv
          rows={[
            ['Giao đúng hẹn', p.facts.onTime ? <span key="a" className="num k-t-done">{p.facts.onTime.hit} / {p.facts.onTime.of} đơn</span> : <span key="a" className="k-t-warn">chưa có lịch sử</span>], // prettier-ignore
            // GỌN 3 dòng (26/09/2026): cột phải nhường chỗ cho khối Trao đổi — 6
            // dòng dữ kiện NCC đẩy ô viết xuống gần đáy màn. "Mua gần nhất" bỏ:
            // hồ sơ NCC có đủ, ở đây nó không trả lời câu nào của đơn này.
            ['Đã đặt · nhận đủ', <span key="b" className="num">{p.facts.orders} · {p.facts.received} đơn</span>], // prettier-ignore
            ['Mã · MST', <span key="e" className="num">{p.supplier?.code ?? '—'} · {p.supplier?.tax_no ?? '—'}</span>], // prettier-ignore
          ]}
        />
      )}
    </>
  )
}

/** Khối `blkChecks` của màn chứng từ đơn mua. */
export function BangKiem({ d }: { d: DonCtx }) {
  const { editing, checks, blockers, po } = d
  return (
    <>
      {!editing && checks.length > 0 && (
        <Checks
          compact={blockers.length === 0}
          title={
            po?.status === 'approved'
              ? blockers.length > 0
                ? 'Chưa gửi NCC được'
                : 'Lưu ý trước khi gửi NCC'
              : blockers.length > 0
                ? 'Chưa gửi duyệt được'
                : 'Lưu ý trước khi gửi duyệt'
          }
          items={checks}
        />
      )}
    </>
  )
}

/** Khối `blkUnsent` của màn chứng từ đơn mua. */
export function ChuaGuiNcc({ d }: { d: DonCtx }) {
  const { editing, unsentAdj, po, perms, setSentNote, setSentSheet } = d
  return (
    <>
      {!editing && unsentAdj && po && (
        <NoticeBar
          tone="warn"
          tag={`Điều chỉnh lần ${unsentAdj.seq} chưa tới NCC`}
          action={
            perms.canEdit
              ? { label: 'Ghi đã gửi NCC', onClick: () => { setSentNote(''); setSentSheet(unsentAdj.seq) } } // prettier-ignore
              : undefined
          }
        >
          Áp dụng {dmyAt(unsentAdj.created_at)} — in phiếu đặt hàng gửi lại{' '}
          {po.supplier_name} để NCC làm theo số mới.
        </NoticeBar>
      )}
    </>
  )
}

/** Khối `blkDauDon` của màn chứng từ đơn mua. */
export function DauDon({ d }: { d: DonCtx }) {
  const { drafting, po, supplierOpt, lsx, header, today, meta, p, totals } = d
  // Lúc SOẠN mọi ô đã lên đầu đơn (`DauDonSoan`, 27/12/2026) — ở đây chỉ còn câu hỏi của GĐ.
  if (drafting)
    return po ? <CauHoiGd poId={po.id} status={po.status} canAnswer={d.perms.canEdit} /> : null // prettier-ignore
  return (
    <>
      {/* Câu hỏi của Giám đốc còn mở + ô trả lời (0218) — rỗng thì không vẽ gì. */}
      {po && <CauHoiGd poId={po.id} status={po.status} canAnswer={d.perms.canEdit} />}
      {/* ══ 2. ĐẦU ĐƠN — gấp, nhóm có tên, 3 cột ═══════════════════════ */}
      <FastTab
        id="dau-don"
        title="Đầu đơn"
        defaultOpen={false}
        flush
        summary={[
          ['NCC', po?.supplier_name ?? supplierOpt?.name ?? '—'],
          ['Lệnh', <span key="l" className="num">{po?.lsx_code ?? lsx?.code ?? 'ngoài LSX'}</span>], // prettier-ignore
          ['Hạn giao', header.expectedAt ? <span key="h" className={`num ${header.expectedAt < today ? 'k-t-stop' : ''}`}>{dmy(header.expectedAt)}</span> : <span key="h" className="k-t-warn">chưa có</span>], // prettier-ignore
          ['Mẫu', meta.label],
          // Gia công B1 (Màn 4): đơn gia công nói nó làm cho phương án nào của lệnh.
          ...(p.phuongAn?.length ? [['Phương án', <span key="pa" className="block max-w-[360px] truncate">{p.phuongAn.map((x) => (x.lsx_code === po?.lsx_code ? x.text : `${x.lsx_code} · ${x.text}`)).join(' | ')}</span>] as [string, React.ReactNode]] : []), // prettier-ignore
        ]}
      >
        <>
          <FieldGroup title="Chung">
            <>
              <Field label="Mẫu đơn">{meta.label}</Field>
              <Field label="Nhà cung cấp">{po?.supplier_name}</Field>
              <Field label="Lệnh sản xuất">
                <span className="num">{po?.lsx_code ?? 'Ngoài LSX'}</span>
              </Field>
              {/* Gia công B1 (Màn 4): phương án làm ngoài trỏ tới đơn này. */}
              {!!p.phuongAn?.length && (
                <Field label="Phương án">
                  {p.phuongAn.map((x) => (
                    <a
                      key={x.lsx_id}
                      href={`/thongke/lsx/${x.lsx_id}?tab=lam_ngoai`}
                      className="block hover:underline"
                    >
                      <span className="num">{x.lsx_code}</span> · {x.text}
                    </a>
                  ))}
                </Field>
              )}
              <Field label="Người phụ trách">{po?.assignee_name ?? 'chưa giao ai'}</Field>
              <Field label="Ngày đặt">
                <span className="num">{dmy(po?.created_at)}</span>
              </Field>
              {/* Số hợp đồng in lên phiếu nên nó thuộc bộ "chữ trên phiếu",
                    sửa được cả khi đơn đã gửi — kế toán hay đòi ghi số HĐ sau. */}
              <Field label="Số hợp đồng">
                <span className="num">{po?.contract_no ?? '—'}</span>
              </Field>
            </>
          </FieldGroup>
          <FieldGroup title="Giao hàng">
            <Field
              label="Hạn giao"
              tone={
                po?.expected_at && po.expected_at.slice(0, 10) < today
                  ? 'stop'
                  : undefined
              }
            >
              <span className="num">{dmy(po?.expected_at) || '—'}</span>
            </Field>
            <Field label="Thời gian giao của NCC" inherited>
              <span className="num">
                {supplierOpt?.lead_time_days != null
                  ? `${supplierOpt.lead_time_days} ngày`
                  : '—'}
              </span>
            </Field>
          </FieldGroup>
          <FieldGroup title="Giá &amp; thuế">
            <>
              <Field label="Tiền tệ">
                <span className="num">{po?.currency}</span>
              </Field>
              <Field label="Thuế suất">
                <span className="num">
                  {po?.vat_rate ?? 0}%{po?.price_includes_vat ? ' · giá đã gồm' : ''}
                </span>
              </Field>
              <Field label="Chiết khấu">
                <span className="num">
                  {po?.discount_amount ? money(po.discount_amount, po.currency) : '—'}
                </span>
                {po?.discount_amount ? (
                  <span className="text-[var(--ink-3)]"> · {chietKhauNhan(po)}</span>
                ) : null}
              </Field>
              {/*
                    TỶ GIÁ CHỐT (0219) — chỉ đơn ngoại tệ. Quy VND tính lúc đọc
                    từ tổng hiện tại × tỷ giá: dòng hàng đổi thì số đổi, tỷ giá
                    thì không. Chưa có tỷ giá: nói rõ ai gỡ (Kế toán), không
                    bày "0 đ".
                  */}
              {po && po.currency !== 'VND' && (
                <>
                  <Field label={po.fx_date ? 'Tỷ giá chốt' : 'Tỷ giá'}>
                    {po.fx_rate ? (
                      <span className="num">
                        {Number(po.fx_rate).toLocaleString('vi-VN')}
                        <span className="text-[var(--ink-3)]">
                          {' '}
                          ·{' '}
                          {po.fx_date
                            ? `ngày duyệt ${dmy(po.fx_date)}`
                            : 'nhập cho đơn này'}
                        </span>
                      </span>
                    ) : po.approved_at ? (
                      <span className="k-t-warn">
                        chưa có — Kế toán thêm tỷ giá ≤ {dmy(po.approved_at.slice(0, 10))}{' '}
                        ở{' '}
                        <a className="underline" href="/finance/ty-gia">
                          Tỷ giá
                        </a>{' '}
                        rồi gán
                      </span>
                    ) : (
                      <span className="text-[var(--ink-3)]">chốt lúc Giám đốc duyệt</span>
                    )}
                  </Field>
                  <Field label="Quy VND">
                    <span className="num">
                      {po.fx_rate
                        ? money(Math.round(totals.grandTotal * Number(po.fx_rate)), 'VND')
                        : '—'}
                    </span>
                  </Field>
                </>
              )}
            </>
            <Field label="Điều khoản TT của NCC" inherited>
              {supplierOpt?.payment_terms ?? '—'}
            </Field>
          </FieldGroup>
        </>

        {/* ══ ĐIỀU KHOẢN — nhóm RIÊNG, có tên ═══════════════════════════════
              Năm điều khoản này in nguyên văn lên phiếu gửi NCC, nên chúng là
              một khối nghiệp vụ chứ không phải vài ô lẻ. Bản đầu rải chúng vào
              nhóm "Giao hàng" và "Giá & thuế" dưới nhãn chung chung ("Nơi giao",
              "Thanh toán") — chữ "điều khoản" không xuất hiện ở đâu, nên người
              soạn không tìm ra chỗ ghi (chủ dự án 10/09/2026). */}
        <FieldGroup title="Điều khoản — in lên phiếu gửi NCC">
          {TERM_FIELDS.map(([k, label]) => (
            <div
              key={k}
              className="k-f"
              style={{
                gridColumn: '1 / -1',
                gridTemplateColumns: 'minmax(120px, 170px) 1fr',
                alignItems: 'start',
              }}
            >
              <dt>{label}</dt>
              <dd>
                <span className="whitespace-pre-line">{header.terms[k] || '—'}</span>
              </dd>
            </div>
          ))}
          <Field label="Người ký">{po?.signer_role ?? meta.signerRole}</Field>
        </FieldGroup>

        {/* Ô này IN CUỐI PHIẾU GỬI NCC (PoPrintSheet + Excel). Chữ gợi ý cũ nói
            "nội bộ — NCC không thấy" là ngược thực tế (sửa 30/09/2026); ghi chú
            nội bộ nằm ở mục Trao đổi (doc_notes). */}
        <FieldGroup title="Ghi chú đơn — in lên phiếu gửi NCC">
          <div style={{ gridColumn: '1 / -1' }} className="k-note k-note-text">
            {po?.note || 'Không có ghi chú.'}
          </div>
        </FieldGroup>
      </FastTab>
    </>
  )
}
