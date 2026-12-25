'use client'

import { templateDefaults } from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import { OThue } from './o-thue'
import { doiTienTe, laNgoaiTe, TyGiaO } from './ty-gia-don'
import {
  Checks,
  Combobox,
  DateInput,
  FactKv,
  FastTab,
  Field,
  FieldGroup,
  GridBtn,
  NoticeBar,
  Pick,
  TextArea,
  TextInput,
} from '@/components/kit'
import { PO_CURRENCIES } from '@/lib/po-line'
import { TERM_FIELDS, dmy, dmyAt, money } from './don-chung-tu.shared'
import type { DonCtx } from './useDonChungTu'
import { CauHoiGd } from './cau-hoi-gd'
import { chietKhauNhan, OChietKhau } from './o-chiet-khau'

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
  const {
    headOpen,
    drafting,
    po,
    supplierOpt,
    lsx,
    header,
    today,
    meta,
    toggleExtraLsx,
    p,
    lsxOptions,
    setHeader,
    termsEdit,
    markDirty,
    termsEditing,
    tplTerms,
    tplSigner,
    template,
    noteOver,
    dateEdit,
    editReason,
    setEditReason,
    totals,
  } = d
  const termsDiff = TERM_FIELDS.filter(([k]) => header.terms[k] !== tplTerms[k]).length
  return (
    <>
      {/* Câu hỏi của Giám đốc còn mở + ô trả lời (0218) — rỗng thì không vẽ gì. */}
      {po && <CauHoiGd poId={po.id} status={po.status} canAnswer={d.perms.canEdit} />}
      {/* ══ 2. ĐẦU ĐƠN — gấp, nhóm có tên, 3 cột ═══════════════════════ */}
      <FastTab
        key={headOpen ? 'dau-don-mo' : drafting ? 'dau-don-sua' : 'dau-don-xem'}
        id="dau-don"
        /*
            Lúc SỬA, khối này chỉ còn điều khoản + ghi chú (mọi ô đầu đơn đã lên
            dải trên), nên gọi nó "Đầu đơn" là sai tên và dải tóm tắt NCC/Lệnh/
            Hạn giao lặp y nguyên thứ vừa hiện cách đó hai dòng. Lúc ĐỌC thì khối
            này đúng là cả đầu đơn, giữ nguyên tên và tóm tắt.
          */
        title={drafting ? 'Điều khoản & ghi chú' : 'Đầu đơn'}
        /* Lúc soạn GẬP SẴN (duyệt 30/09/2026) — 5 điều khoản đã theo mẫu, mở sẵn là
           351px chắn giữa lưới và đáy trang; tóm tắt nói đủ để biết có cần mở không.
           Nút "Điều khoản" ở thanh chốt đáy mở đúng khối này (headOpen). */
        defaultOpen={headOpen}
        flush
        summary={
          drafting
            ? [
                ['Điều khoản', termsDiff > 0 ? `${termsDiff} ô khác mẫu` : `theo mẫu ${meta.label}`], // prettier-ignore
                ['Ghi chú đơn', header.note.trim() ? <span key="g" className="block max-w-[320px] truncate">{header.note.trim()}</span> : 'chưa có'], // prettier-ignore
              ]
            : [
                ['NCC', po?.supplier_name ?? supplierOpt?.name ?? '—'],
                ['Lệnh', <span key="l" className="num">{po?.lsx_code ?? lsx?.code ?? 'ngoài LSX'}</span>], // prettier-ignore
                ['Hạn giao', header.expectedAt ? <span key="h" className={`num ${header.expectedAt < today ? 'k-t-stop' : ''}`}>{dmy(header.expectedAt)}</span> : <span key="h" className="k-t-warn">chưa có</span>], // prettier-ignore
                ['Mẫu', meta.label],
                // Gia công B1 (Màn 4): đơn gia công nói nó làm cho phương án nào của lệnh.
                ...(p.phuongAn?.length ? [['Phương án', <span key="pa" className="block max-w-[360px] truncate">{p.phuongAn.map((x) => (x.lsx_code === po?.lsx_code ? x.text : `${x.lsx_code} · ${x.text}`)).join(' | ')}</span>] as [string, React.ReactNode]] : []), // prettier-ignore
              ]
        }
      >
        {/* Ba nhom nay CHI hien khi DOC don: luc sua, moi o cua chung
              da nam tren DAI DAU DON o dau luoi. Hai cho sua cung mot o
              la nguoi dung phai tu hoi cho nao moi that. */}
        {!drafting && (
          <>
            <FieldGroup title="Chung">
              {drafting ? (
                <>
                  {/* Mẫu đơn / Loại đơn / Lệnh / NCC KHÔNG lặp lại ở đây khi đang
                    sửa — chúng đã ở DẢI QUYẾT ĐỊNH trên đầu lưới. Hai chỗ sửa
                    cùng một ô là người dùng phải tự hỏi chỗ nào mới thật. Lúc
                    ĐỌC (không sửa) thì vẫn hiện đủ ở đây, vì khi đó không có
                    dải nào cả. */}
                  {header.poType === 'lsx' && (
                    <Field label="Gộp thêm lệnh">
                      <span className="flex flex-wrap items-center gap-1">
                        {header.extraLsxIds.map((id) => (
                          <GridBtn
                            key={id}
                            title="Bỏ lệnh này khỏi đơn"
                            onClick={() => toggleExtraLsx(id, false)}
                          >
                            {p.lsxs.find((l) => l.id === id)?.code ?? '?'} ×
                          </GridBtn>
                        ))}
                        <span className="min-w-[180px]">
                          <Combobox
                            label="Gộp thêm lệnh"
                            value=""
                            onChange={(v) => v && toggleExtraLsx(v, true)}
                            emptyLabel={header.extraLsxIds.length ? '+ thêm lệnh nữa' : '— một đơn mua cho nhiều lệnh —'} // prettier-ignore
                            placeholder="Gõ số lệnh hoặc tên khách…"
                            options={lsxOptions.filter((o) => o.value !== header.lsxId && !header.extraLsxIds.includes(o.value))} // prettier-ignore
                          />
                        </span>
                      </span>
                    </Field>
                  )}
                  <Field label="Số hợp đồng">
                    <TextInput
                      label="Số hợp đồng"
                      value={header.contractNo}
                      onCommit={(v) => setHeader((h) => ({ ...h, contractNo: v }))}
                      mono
                    />
                  </Field>
                </>
              ) : (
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
                  <Field label="Người phụ trách">
                    {po?.assignee_name ?? 'chưa giao ai'}
                  </Field>
                  <Field label="Ngày đặt">
                    <span className="num">{dmy(po?.created_at)}</span>
                  </Field>
                  {/* Số hợp đồng in lên phiếu nên nó thuộc bộ "chữ trên phiếu",
                    sửa được cả khi đơn đã gửi — kế toán hay đòi ghi số HĐ sau. */}
                  <Field label="Số hợp đồng">
                    {termsEdit ? (
                      <TextInput
                        label="Số hợp đồng"
                        value={header.contractNo}
                        onCommit={(v) => setHeader((h) => ({ ...h, contractNo: v }))}
                        mono
                      />
                    ) : (
                      <span className="num">{po?.contract_no ?? '—'}</span>
                    )}
                  </Field>
                </>
              )}
            </FieldGroup>
            <FieldGroup title="Giao hàng">
              {drafting /* Hạn giao nằm trên DẢI QUYẾT ĐỊNH ở đầu lưới — không lặp ở đây. */ ? null : termsEditing &&
                dateEdit.ok ? (
                /*
                  HẸN GIAO SỬA TẠI CHỖ (B1, 28/09/2026) — trước đó là mục "Đổi hẹn giao"
                  ở tầng 3 của "⋯" kèm hộp bắt lý do, và 0/85 đơn có vết đổi hẹn.
                  Lý do để trống được; máy tự ghi "cũ → mới · ai".
                */
                <>
                  <Field label="Hạn giao">
                    <span className="flex flex-col gap-1">
                      <DateInput
                        label="Hạn giao"
                        value={header.expectedAt}
                        onChange={(v) => setHeader((h) => ({ ...h, expectedAt: v }))}
                      />
                      {dateEdit.changed && (
                        <span className="text-k-sm text-[var(--ink-2)]">
                          đang là <s>{dmy(dateEdit.current) || 'chưa hẹn'}</s> → máy ghi
                          vết “Dời hẹn {dmy(dateEdit.current) || 'chưa hẹn'} →{' '}
                          {dmy(header.expectedAt)}”, đợt chưa giao trượt theo
                        </span>
                      )}
                    </span>
                  </Field>
                  {dateEdit.changed && (
                    <Field label="Lý do dời">
                      <TextInput
                        label="Lý do dời hẹn"
                        value={editReason}
                        onCommit={setEditReason}
                        placeholder="để trống được — ghi nếu NCC có nói vì sao"
                      />
                    </Field>
                  )}
                </>
              ) : (
                <Field
                  label="Hạn giao"
                  tone={
                    po?.expected_at && po.expected_at.slice(0, 10) < today
                      ? 'stop'
                      : undefined
                  }
                >
                  <span className="num">{dmy(po?.expected_at) || '—'}</span>
                  {termsEditing && !dateEdit.ok && (
                    <span className="text-k-sm ml-2 text-[var(--ink-3)]">
                      · {dateEdit.why}
                    </span>
                  )}
                </Field>
              )}
              <Field label="Thời gian giao của NCC" inherited>
                <span className="num">
                  {supplierOpt?.lead_time_days != null
                    ? `${supplierOpt.lead_time_days} ngày`
                    : '—'}
                </span>
              </Field>
            </FieldGroup>
            <FieldGroup title="Giá &amp; thuế">
              {drafting ? (
                <>
                  <Field label="Tiền tệ">
                    <Pick
                      label="Tiền tệ"
                      value={header.currency}
                      onChange={(v) => {
                        markDirty('currency')
                        setHeader((h) => doiTienTe(h, v))
                      }}
                      options={PO_CURRENCIES.map((c) => ({ value: c, label: c }))}
                    />
                  </Field>
                  {laNgoaiTe(header) && (
                    <Field label="Tỷ giá của đơn">
                      <TyGiaO header={header} setHeader={setHeader} />
                    </Field>
                  )}
                  <Field label="Thuế">
                    <OThue
                      vat={header.vat}
                      inclVat={header.inclVat}
                      onChon={d.chonThue}
                      macDinh={d.thueMd}
                      dem={d.p.thueDem}
                    />
                  </Field>
                  <Field label="Chiết khấu">
                    <OChietKhau
                      header={header}
                      amount={d.totals.discountAmount}
                      onChange={(p) => setHeader((h) => ({ ...h, ...p }))}
                    />
                  </Field>
                </>
              ) : (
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
                            chưa có — Kế toán thêm tỷ giá ≤{' '}
                            {dmy(po.approved_at.slice(0, 10))} ở{' '}
                            <a className="underline" href="/finance/ty-gia">
                              Tỷ giá
                            </a>{' '}
                            rồi gán
                          </span>
                        ) : (
                          <span className="text-[var(--ink-3)]">
                            chốt lúc Giám đốc duyệt
                          </span>
                        )}
                      </Field>
                      <Field label="Quy VND">
                        <span className="num">
                          {po.fx_rate
                            ? money(
                                Math.round(totals.grandTotal * Number(po.fx_rate)),
                                'VND',
                              )
                            : '—'}
                        </span>
                      </Field>
                    </>
                  )}
                </>
              )}
              <Field label="Điều khoản TT của NCC" inherited>
                {supplierOpt?.payment_terms ?? '—'}
              </Field>
            </FieldGroup>
          </>
        )}

        {/* ══ ĐIỀU KHOẢN — nhóm RIÊNG, có tên ═══════════════════════════════
              Năm điều khoản này in nguyên văn lên phiếu gửi NCC, nên chúng là
              một khối nghiệp vụ chứ không phải vài ô lẻ. Bản đầu rải chúng vào
              nhóm "Giao hàng" và "Giá & thuế" dưới nhãn chung chung ("Nơi giao",
              "Thanh toán") — chữ "điều khoản" không xuất hiện ở đâu, nên người
              soạn không tìm ra chỗ ghi (chủ dự án 10/09/2026). */}
        <FieldGroup title="Điều khoản — in lên phiếu gửi NCC">
          {/* MỖI ĐIỀU KHOẢN MỘT HÀNG TRỌN BỀ NGANG (21/10/2026, phòng Cung ứng: "khó
              nhập, không cho xuống hàng"). Trước đây mỗi ô là một ô của lưới 3 cột
              — còn ~200px, cao 2 dòng, câu điều khoản dài bị bẻ vụn, dòng mới chìm
              dưới đáy ô. Điều khoản là ĐOẠN VĂN in nguyên lên phiếu, không phải trị
              số, nên được cả bề ngang. Enter = xuống dòng; chặn lan lên trên để
              không phím tắt nào của màn (Enter đi tiếp ở lưới…) nuốt mất. */}
          {TERM_FIELDS.map(([k, label, hint]) => (
            <div
              key={k}
              className="k-f"
              style={{
                gridColumn: '1 / -1',
                gridTemplateColumns: 'minmax(120px, 170px) 1fr',
                // `.k-f` canh baseline — với ô nhiều dòng nhãn tụt xuống đáy ô.
                alignItems: 'start',
              }}
            >
              <dt style={termsEditing ? { paddingTop: 7 } : undefined}>{label}</dt>
              <dd
                className={
                  termsEditing && header.terms[k] === tplTerms[k]
                    ? 'k-inherit'
                    : undefined
                }
              >
                {termsEditing ? (
                  <TextArea
                    aria-label={label}
                    rows={k === 'quality' ? 3 : 2}
                    maxRows={12}
                    placeholder={hint}
                    value={header.terms[k]}
                    onKeyDown={(e) => e.key === 'Enter' && e.stopPropagation()}
                    onChange={(v) => setHeader((h) => ({ ...h, terms: { ...h.terms, [k]: v } }))} // prettier-ignore
                  />
                ) : (
                  <span className="whitespace-pre-line">{header.terms[k] || '—'}</span>
                )}
              </dd>
            </div>
          ))}
          <Field
            label="Người ký"
            inherited={termsEditing && header.signerRole === tplSigner}
          >
            {termsEditing ? (
              <TextInput
                label="Người ký"
                value={header.signerRole}
                onCommit={(v) => setHeader((h) => ({ ...h, signerRole: v }))}
              />
            ) : (
              (po?.signer_role ?? meta.signerRole)
            )}
          </Field>
          {termsEditing && (
            <div
              style={{ gridColumn: '1 / -1' }}
              className="text-k-sm flex flex-wrap items-center gap-2 pt-1 text-[var(--ink-3)]"
            >
              <GridBtn
                title={`Nạp lại năm điều khoản và người ký theo mẫu ${meta.label.toLowerCase()}`}
                onClick={() => {
                  const d = templateDefaults(template)
                  setHeader((h) => ({ ...h, terms: d.terms, signerRole: d.signerRole }))
                }}
              >
                Lấy lại theo mẫu
              </GridBtn>
              <span>
                Ô nền nhạt là mặc định của mẫu <b>{meta.label}</b> — sửa ở đây chỉ đổi cho
                đơn này. <b>Enter</b> để xuống dòng — phiếu in giữ đúng từng dòng.
              </span>
            </div>
          )}
        </FieldGroup>

        {/* Ô này IN CUỐI PHIẾU GỬI NCC (PoPrintSheet + Excel). Chữ gợi ý cũ nói
            "nội bộ — NCC không thấy" là ngược thực tế (sửa 30/09/2026); ghi chú
            nội bộ nằm ở mục Trao đổi (doc_notes). */}
        <FieldGroup title="Ghi chú đơn — in lên phiếu gửi NCC">
          {termsEditing ? (
            <div style={{ gridColumn: '1 / -1' }}>
              <TextArea
                aria-label="Ghi chú đơn"
                value={header.note}
                onChange={(v) => setHeader((h) => ({ ...h, note: v }))}
                rows={3}
                maxRows={12}
                placeholder="In cuối phiếu gửi NCC. Ghi chú nội bộ (NCC không thấy) ghi ở mục Trao đổi."
              />
              {noteOver > 0 && (
                <p className="text-k-sm mt-1 font-semibold text-[var(--stop)]">
                  Dài hơn mức cho phép {noteOver} ký tự — xoá bớt vết cũ ở cuối ghi chú
                  rồi lưu lại.
                </p>
              )}
            </div>
          ) : (
            <div style={{ gridColumn: '1 / -1' }} className="k-note k-note-text">
              {po?.note || 'Không có ghi chú.'}
            </div>
          )}
        </FieldGroup>
      </FastTab>
    </>
  )
}
