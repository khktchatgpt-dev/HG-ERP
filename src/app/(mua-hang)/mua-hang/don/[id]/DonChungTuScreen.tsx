'use client'

import { SuaVatTuSheet } from '@/app/(mua-hang)/mua-hang/vat-tu/sua-vat-tu'
import { QuickAddMaterial } from '@/app/(mua-hang)/mua-hang/don/_lib/QuickAddMaterial'
import { refreshLineFromMaterial } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { MucChiaLenh } from './muc-chia-lenh'
import {
  Affected,
  Btn,
  Consequence,
  CoverageBar,
  Crumb,
  DateInput,
  DocBody,
  DocHead,
  DocMenu,
  DocMenuPanel,
  DocScreen,
  DocStatus,
  FactBox,
  FactKv,
  FactSection,
  FastTab,
  Field,
  GridBtn,
  HeadChip,
  HeadChips,
  HolderBar,
  Menu,
  NoticeBar,
  PrimaryStep,
  Sheet,
  SheetActions,
  SmartLinks,
  StatusBar,
  StatusTrack,
  Tag,
  TextArea,
  TextInput,
} from '@/components/kit'
import { invalidateMaterialPickCache } from '@/components/supply/MaterialPicker'
import {
  PO_NEXT_HINT,
  PO_STATUS_LABEL,
  PO_TRACK_STEPS,
  receiptTrackTone,
  type PoStatus,
} from '@/lib/po-status'
import { GhiPhiSheet, HuyPhiSheet } from './ChiPhiPanel'
import { CapNhatDanhMucSheet } from './SoanDonPanels'
import { DanExcelSheet } from './dan-excel'
import { TaiChinhPanel } from './TaiChinhPanel'
import { DongSuCoSheet, GhiSuCoSheet } from './TheoDoiPanel'
import { ChanDonSoan } from './chan-don-soan'
import { DauDonSoan } from './dau-don-soan'
import { nhanNgoaiLenh } from '@/lib/po-muc-dich'
import { BangKiem, ChuaGuiNcc, DauDon, NhaCungCapTomTat } from './dau-don'
import { Props, STATUS_ICON, daysBetween, dmy, dmyAt, money } from './don-chung-tu.shared'
import { DongHang, NhuCau } from './dong-hang'
import { GiaoNhan } from './giao-nhan'
import { SuaDon } from './sua-don'
import { DongThoiGian, TaiLieu } from './lich-su'
import { BanNhap } from './ban-nhap'
import { HangChipPhu } from './chip-phu'
import { ChiPhi, PhatSinh } from './tai-chinh-khoi'
import { TongQuanSo } from './tong-quan'
import { TraoDoiKhung } from './trao-doi'
import { useDonChungTu } from './useDonChungTu'
import './bang-dong.css'

export type { AdjustmentLite, PoDoc, StatusLineLite } from './don-chung-tu.shared'

/**
 * MÀN CHỨNG TỪ ĐƠN MUA — phần GHÉP BỐ CỤC.
 *
 * Tách 28/09/2026 (bước 3 kế hoạch chất lượng UI) từ một file 4.384 dòng:
 *  · `don-chung-tu.shared.tsx` — kiểu, hằng, ô lưới (ViewCell/EditCell);
 *  · `useDonChungTu.tsx`       — toàn bộ trạng thái + xử lý;
 *  · `dau-don.tsx`, `dong-hang.tsx`, `giao-nhan.tsx`, `tai-chinh-khoi.tsx`,
 *    `lich-su.tsx`, `trao-doi.tsx` — khối giao diện theo mục menu.
 * Soi bằng mắt: `/design-lab/chup/don-ct-*` dựng 9 cảnh của màn này với dữ liệu đóng băng.
 */
export function DonChungTuScreen(p: Props) {
  const d = useDonChungTu(p)
  const {
    router,
    muc,
    pickMuc,
    po,
    me,
    today,
    editing,
    adjusting,
    drafting,
    viewMode,
    sentSheet,
    setSentSheet,
    sentNote,
    setSentNote,
    costs,
    phiOpen,
    setPhiOpen,
    phiVoid,
    setPhiVoid,
    suCoOpen,
    setSuCoOpen,
    suCoClose,
    setSuCoClose,
    termsEdit,
    startEdit,
    dateEdit,
    perms,
    header,
    lines,
    setLines,
    busy,
    sheet,
    setSheet,
    paste,
    quickAdd,
    setQuickAdd,
    editMaterial,
    setEditMaterial,
    enrich,
    setEnrich,
    enrichBusy,
    nhap,
    askCancel,
    setAskCancel,
    reason,
    setReason,
    date,
    setDate,
    dense,
    template,
    totals,
    markSent,
    cancelEdit,
    runAction,
    sheetInvalid,
    holder,
    track,
    recvIdx,
    veKho,
    supplierOpt,
    moqWarn,
    marks,
    code,
    liveShipments,
    call,
    addFromPaste,
    onCreatedMaterial,
    confirmEnrich,
    goTo,
    trackLines,
    moneyRows,
    headActions,
    headMenu,
    nextItem,
    statusMoves,
    statusTone,
    daVeDu,
    lastReceipt,
    mucItems,
    hanText,
    vuong,
  } = d
  const nccBody = <NhaCungCapTomTat d={d} />
  const notesPanel = <TraoDoiKhung d={d} />
  const blkChecks = <BangKiem d={d} />
  const blkUnsent = <ChuaGuiNcc d={d} />
  const blkLines = <DongHang d={d} />
  const blkChiaLenh = <MucChiaLenh d={d} />
  const blkPhatSinh = <PhatSinh d={d} />
  const blkNhuCau = <NhuCau d={d} />
  const blkGiao = <GiaoNhan d={d} />
  const blkChiPhi = <ChiPhi d={d} />
  const blkDauDon = <DauDon d={d} />
  const blkTimeline = <DongThoiGian d={d} />
  const blkTaiLieu = <TaiLieu d={d} />

  // Chip đầu trang bấm được khi người này sửa được đơn và không đang ở chế độ sửa nào.
  const chipEdit =
    !!po && perms.canEdit && !editing && !termsEdit && po.status !== 'cancelled'

  const viewHead = po ? (
    <>
      <DocHead
        compact
        kind="Đơn đặt vật tư"
        code={code}
        sub={
          <>
            soạn {dmyAt(po.created_at)} · {po.assignee_name ?? '—'}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <>
            {headActions.map(({ key, it }) => (
              <Btn key={key} icon={it.icon} disabled={busy} onClick={it.run}>
                {it.label}
              </Btn>
            ))}
            {headMenu.length > 0 && (
              <Menu label="⋯" ariaLabel="Các việc khác của đơn" items={headMenu} />
            )}
          </>
        </div>
      </DocHead>
      <HeadChips>
        <HeadChip
          label="Nhà cung cấp"
          value={
            p.supplier?.code
              ? `${po.supplier_name} · ${p.supplier.code}`
              : po.supplier_name
          }
          onClick={() => router.push(`/mua-hang/ncc/${po.supplier_id}`)}
        />
        {daVeDu ? (
          <HeadChip
            label="Về đủ"
            value={
              lastReceipt ? `${dmy(lastReceipt.at)} · ${lastReceipt.code}` : 'đã về đủ'
            }
          />
        ) : (
          /* BẤM VÀO CHỖ MUỐN SỬA (B1, 28/09/2026): chip mở chế độ Sửa và đưa con
             trỏ vào đúng ô — thay cho ⋯ → Đổi hẹn giao ở tầng 3. */
          <HeadChip
            label="Hạn giao"
            value={hanText}
            onClick={chipEdit && dateEdit.ok ? () => startEdit('Hạn giao') : undefined}
          />
        )}
        <HeadChip
          label="Tổng thanh toán"
          value={money(totals.grandTotal, header.currency)}
        />
        <HeadChip
          label={po.production_order_id ? 'Lệnh SX' : 'Hạng mục'}
          value={[po.lsx_code, ...p.extraLsx.map((l) => l.code)].filter(Boolean).join(' + ') || nhanNgoaiLenh(po)} // prettier-ignore
          onClick={po.production_order_id ? () => router.push(`/mua-hang/yeu-cau/${po.production_order_id}`) : po.project_id ? () => router.push(`/mua-hang/hang-muc/${po.project_id}`) : undefined} // prettier-ignore
        />
        {p.links?.source && (
          <HeadChip
            label="Bổ sung cho"
            value={p.links.source.code}
            onClick={() => router.push(`/mua-hang/don/${p.links!.source!.id}`)}
          />
        )}
      </HeadChips>
      {/* Hàng chip PHỤ — Thanh toán·Nơi giao, hoặc 4 ô của đơn sàn (0279): chip-phu.tsx */}
      <HangChipPhu d={d} chipEdit={chipEdit} />
      <DocStatus
        status={PO_STATUS_LABEL[po.status as PoStatus] ?? po.status}
        icon={STATUS_ICON[po.status as PoStatus] ?? 'thongTin'}
        tone={statusTone}
        marks={marks}
        holder={holder && holder.who !== '—' ? { who: holder.who, what: holder.what, mine: holder.mine, days: holder.since ? daysBetween(holder.since, today) : null } : undefined} // prettier-ignore
        next={nextItem ? <PrimaryStep label={nextItem.label} icon={nextItem.icon} busy={busy} onClick={nextItem.run} why={nextItem.blocked} /> : undefined} // prettier-ignore
        moves={statusMoves}
      />
      {blkChecks}
      {blkUnsent}
      <DocBody>
        <DocMenu
          label="Nội dung đơn"
          items={mucItems}
          value={muc}
          onValueChange={pickMuc}
        >
          <DocMenuPanel value="tong-quan">
            <TongQuanSo d={d} />
            <div className="grid grid-cols-1 border-b border-[var(--line)] md:grid-cols-2">
              <div className="md:border-r md:border-[var(--line)]">
                <FastTab fixed title="Vướng gì" summary={[['Việc', vuong.length]]}>
                  {vuong.length === 0 ? (
                    <div className="text-k-body flex items-center gap-2 text-[var(--ink-2)]">
                      <Tag tone="done">Ổn</Tag> Không có gì vướng ở bước này.
                    </div>
                  ) : (
                    <ul className="m-0 flex list-none flex-col p-0">
                      {vuong.map((v) => (
                        <li
                          key={v.text}
                          className="text-k-body flex items-center gap-2.5 border-t border-[var(--hair)] py-2 first:border-t-0 first:pt-0"
                        >
                          <Tag tone={v.tone}>{v.tag}</Tag>
                          <span className="min-w-0 grow">{v.text}</span>
                          <GridBtn onClick={() => pickMuc(v.muc)}>{v.goLabel} ›</GridBtn>
                        </li>
                      ))}
                    </ul>
                  )}
                </FastTab>
              </div>
              <FastTab fixed title="Nhà cung cấp">
                {nccBody}
              </FastTab>
            </div>
            {blkDauDon}
          </DocMenuPanel>
          <DocMenuPanel value="dong-hang">
            {blkLines}
            {blkChiaLenh}
          </DocMenuPanel>
          <DocMenuPanel value="giao-nhan">{blkGiao}</DocMenuPanel>
          <DocMenuPanel value="tai-chinh">
            <TaiChinhPanel
              finance={p.finance ?? null}
              poId={po.id}
              orderedGross={totals.grandTotal}
              lineCount={lines.length}
              vatLabel={`VAT ${header.vat === '' ? 0 : header.vat}%`}
              termsPayment={po.terms_payment}
              termsInvoice={po.terms_invoice}
              canInvoice={!!p.canInvoice}
              onAskInvoice={() => pickMuc('trao-doi')}
              extra={
                <>
                  {blkPhatSinh}
                  {blkChiPhi}
                </>
              }
            />
          </DocMenuPanel>
          <DocMenuPanel value="trao-doi">
            <div id="trao-doi" className="max-w-3xl p-4">
              {notesPanel}
            </div>
          </DocMenuPanel>
          <DocMenuPanel value="lich-su">
            {blkTimeline}
            {blkTaiLieu}
          </DocMenuPanel>
        </DocMenu>
      </DocBody>
    </>
  ) : null

  return (
    <DocScreen dense={dense}>
      {viewMode && !termsEdit && (
        <Crumb
          path={[{ label: 'Đơn mua', href: '/mua-hang/don' }, code]}
          position={p.position ? [p.position.index, p.position.total] : undefined}
        />
      )}

      {viewMode && po && (termsEdit ? <SuaDon d={d} /> : viewHead)}

      {!viewMode && (
        <>
          {/* SOẠN: đầu đơn viết tay, bản vẽ "A gọn" 27/12/2026 — xem `dau-don-soan.tsx`. */}
          {drafting && <DauDonSoan d={d} />}
          {!drafting && (
            <DocHead
              compact
              kind="Đơn đặt vật tư"
              code={code}
              /*
          NHÃN "ĐANG SỬA" BẮT THEO VIỆC, KHÔNG BẮT THEO "ĐÃ CÓ ĐƠN LƯU".

          Bản cũ viết `po ? (tiêu đề thường) : (<Tag>Đang sửa</Tag>)` — tức nhãn
          chỉ hiện khi CHƯA có đơn nào lưu, nghĩa là chỉ ở màn tạo mới. Sửa một
          đơn nháp ĐÃ LƯU thì `po` có giá trị nên rơi vào nhánh đầu và đầu chứng
          từ trông y hệt lúc đọc: cùng tiêu đề, cùng trục trạng thái, chỉ khác ở
          chỗ các ô đã thành ô nhập. Chủ dự án báo 15/09/2026 "không rõ cảnh báo
          rằng đang trong trạng thái chỉnh sửa" — đúng, và đây là dòng gây ra.
        */
              sub={
                editing ? (
                  <>
                    <Tag tone="warn">
                      {p.mode === 'create'
                        ? 'Đang tạo · chưa lưu'
                        : 'Đang sửa · chưa lưu'}
                    </Tag>{' '}
                    {po?.supplier_name ?? supplierOpt?.name ?? 'chưa chọn nhà cung cấp'}
                  </>
                ) : (
                  <>
                    {po?.supplier_name} · soạn {dmyAt(po?.created_at)} bởi{' '}
                    {po?.assignee_name ?? '—'}
                  </>
                )
              }
            >
              {po && !editing && (
                <>
                  {/*
              MỐC THẬT CHO TỪNG BƯỚC — xem `marks` ở `StatusTrack`.

              Ba bước có cột lưu mốc (`approved_at`, `ordered_at`,
              `confirmed_at`); trống nghĩa là bước đó chưa từng chạy, và dải
              phải nói ra thay vì tick xanh. Hai bước "Chờ duyệt" và "Đang
              giao" không có cột nào — truyền `undefined` để dải không kết luận
              gì về chúng, đúng hơn là bịa ra một dấu ✓ hay một dấu hỏi.
            */}
                  <StatusTrack
                    label="Trạng thái đơn"
                    steps={[...PO_TRACK_STEPS]}
                    at={track.at}
                    tone={track.tone}
                    marks={[
                      dmyAt(po.created_at),
                      undefined,
                      po.approved_at ? dmy(po.approved_at) : null,
                      po.ordered_at ? dmy(po.ordered_at) : null,
                      po.confirmed_at ? dmy(po.confirmed_at) : null,
                      undefined,
                    ]}
                    terminal={track.terminal}
                  />
                  <StatusTrack
                    label="Nhận hàng"
                    steps={['Chưa', 'Một phần', 'Đủ']}
                    at={recvIdx}
                    tone={receiptTrackTone(recvIdx)}
                  />
                  {/* VỀ ĐƯỢC BAO NHIÊU — con số, không phải ba cái chip.

                Trục "Nhận hàng" chỉ nói Chưa / Một phần / Đủ. "Một phần" là 1
                trong 4 dòng hay 39 trong 40 dòng thì cũng cùng một chữ, mà hai
                tình huống đó quyết định khác hẳn nhau: một cái phải gọi NCC
                ngay, một cái chờ nốt là xong. Chủ dự án hỏi đúng câu này —
                "có về hàng chưa, về được bao nhiêu".

                Đếm theo DÒNG chứ không theo số lượng cộng dồn: cộng 1.950 cái
                nút với 8.504 con sò ra một con số vô nghĩa. Dòng đã chốt thiếu
                tính là xong, cùng luật với `qty_open` mà sổ kho dùng. */}
                  {veKho && (
                    <div>
                      <div className="k-track-lab">Về kho</div>
                      <CoverageBar
                        ratio={veKho.ratio}
                        label={`${veKho.du}/${veKho.tong} dòng`}
                      />
                    </div>
                  )}
                </>
              )}
            </DocHead>
          )}

          {/* Nút thông minh — chép Odoo. Số đếm là lời hứa: bấm ra đúng chừng ấy. */}
          {po && !editing && (
            <SmartLinks
              items={[
                { label: 'đợt giao', count: liveShipments.length, onClick: () => goTo('dot-giao'), title: 'Kế hoạch giao NCC hẹn' }, // prettier-ignore
                { label: 'phiếu kho', count: p.warehouseDocs.length, onClick: () => goTo('kho'), title: 'Phiếu nhập / trả đã ghi vào đơn' }, // prettier-ignore
                ...(costs.length > 0 ? [{ label: 'phiếu phí', count: costs.length, onClick: () => goTo('chi-phi'), title: 'Phí vận chuyển / bốc xếp gắn đơn này (kể cả phiếu đã huỷ)' }] : []), // prettier-ignore
                { label: 'lệnh SX', count: (po.production_order_id ? 1 : 0) + p.extraLsx.length, onClick: () => po.production_order_id && router.push(`/mua-hang/yeu-cau/${po.production_order_id}`), disabled: !po.production_order_id }, // prettier-ignore
                { label: 'trao đổi', count: null, onClick: () => goTo('trao-doi'), title: 'Ghi chú và mốc máy ghi trên đơn này' }, // prettier-ignore
                { label: 'tài liệu', count: null, onClick: () => goTo('tai-lieu'), title: 'Báo giá, hợp đồng, chứng từ giao nhận' }, // prettier-ignore
              ]}
            />
          )}

          {holder && !editing && (
            <HolderBar
              mine={holder.mine}
              who={holder.who}
              what={holder.what}
              age={holder.since ? `${daysBetween(holder.since, today)} ngày` : undefined}
            />
          )}
          {blkChecks}
          {drafting && p.sourcePo && (
            <NoticeBar tone="warn" tag="Đơn bổ sung">
              Bổ sung cho <b>{p.sourcePo.code}</b> — dòng mồi sẵn là phần NCC còn giao
              thiếu. Đổi nhà cung cấp được ở Đầu đơn nếu NCC cũ không giao nổi.
            </NoticeBar>
          )}
          {drafting && moqWarn && (
            <NoticeBar tone="warn" tag="MOQ">
              {moqWarn}
            </NoticeBar>
          )}
          {drafting && <BanNhap nhap={nhap} />}
          {blkUnsent}
        </>
      )}

      {!viewMode && (
        <DocBody
          wideAside={!!po}
          // Lúc soạn: bỏ cột phải 268px (tiền đã ở thanh chốt đáy) — lưới chiếm trọn bề ngang.
          aside={
            drafting ? undefined : (
              <FactBox>
                <FactSection title="Tiền">
                  <FactKv rows={moneyRows} />
                </FactSection>
                <FactSection title="Nhà cung cấp">{nccBody}</FactSection>
                {/*
              TRAO ĐỔI Ở CỘT PHẢI (duyệt 26/09/2026 — chép chatter Odoo 17). Trước
              đó là khối gập thứ 6 ở thân, đỉnh y≈981: mở đơn ra không thấy ai đã
              nói gì, và cả hệ thống mới có 1 ghi chú. Mở sẵn lọc "Ghi chú" — mốc
              máy đã có khối "Dòng thời gian" riêng. "Gửi nhà cung cấp" đổi thành
              "Đã báo NCC · ghi lại": hệ thống KHÔNG gửi gì cho NCC, nhãn cũ nói sai.
            */}
                {po && (
                  <div id="trao-doi">
                    <FactSection title="Trao đổi">{notesPanel}</FactSection>
                  </div>
                )}
              </FactBox>
            )
          }
        >
          {/* Lúc SOẠN chỉ còn việc soạn (duyệt 30/09/2026): dòng hàng → nhu cầu lệnh (khi còn
              thiếu) → chia đợt (khi bấm). Khối chỉ để XEM thì ẩn. */}
          {blkLines}
          {blkChiaLenh}
          {blkNhuCau}
          {(d.shipCols.length > 0 || d.dotMo) && blkGiao}
          {blkDauDon}
        </DocBody>
      )}

      {drafting && <ChanDonSoan d={d} />}

      {viewMode && !termsEdit && (
        <StatusBar
          left={[
            <>
              <b>{me.name}</b> · Mua hàng
            </>,
            PO_NEXT_HINT[(po?.status ?? 'draft') as PoStatus] ?? '',
          ]}
          right={`${po?.code} · ${PO_STATUS_LABEL[po?.status as PoStatus] ?? po?.status}`}
        />
      )}

      {askCancel && (
        <Sheet
          open
          onClose={() => setAskCancel(false)}
          stakes="nang"
          title={
            adjusting
              ? 'Bỏ điều chỉnh?'
              : p.mode === 'create'
                ? 'Bỏ đơn đang soạn?'
                : 'Bỏ các thay đổi?'
          }
          subtitle={
            adjusting || termsEdit
              ? 'Các thay đổi chưa lưu sẽ mất — đơn giữ nguyên bản đang chạy.'
              : `${lines.length} dòng đang gõ sẽ mất. Bản nháp tự lưu cũng bị xoá.`
          }
          footer={
            <SheetActions
              stakes="nang"
              onCancel={() => setAskCancel(false)}
              onConfirm={cancelEdit}
              cancelLabel={adjusting ? 'Sửa tiếp' : 'Soạn tiếp'}
              confirmLabel={
                adjusting
                  ? 'Bỏ điều chỉnh'
                  : p.mode === 'create'
                    ? 'Bỏ đơn'
                    : 'Bỏ thay đổi'
              }
            />
          }
        >
          <Consequence>
            {adjusting
              ? 'Chưa có gì vào sổ: đơn, Kho và NCC vẫn theo bản đang chạy.'
              : 'Muốn giữ lại để làm tiếp sau thì bấm “Soạn tiếp” rồi Lưu — đơn lưu ở nháp, chưa gửi ai.'}
          </Consequence>
        </Sheet>
      )}
      {sentSheet != null && po && (
        <Sheet
          open
          onClose={() => setSentSheet(null)}
          stakes="nhe"
          title={`Ghi đã gửi NCC bản điều chỉnh lần ${sentSheet}`}
          subtitle={`${po.code} · ${po.supplier_name}`}
          footer={
            <SheetActions
              stakes="nhe"
              busy={busy}
              onCancel={() => setSentSheet(null)}
              onConfirm={() => void markSent()}
              confirmLabel="Ghi đã gửi"
            />
          }
        >
          <Field label="Gửi qua đâu (tuỳ chọn)">
            <TextInput
              label="Gửi qua đâu"
              value={sentNote}
              onCommit={setSentNote}
              placeholder="Zalo anh Nguyên · email · in giấy gửi xe…"
            />
          </Field>
          <Consequence>
            Ghi mốc lên dòng thời gian đơn, tắt nhắc “chưa tới NCC”.
          </Consequence>
        </Sheet>
      )}
      {
        paste &&
        <DanExcelSheet don={d} template={template} currency={header.currency} onClose={() => d.setPaste(false)} onConfirm={addFromPaste} /> // prettier-ignore
      }
      {
        editing &&
        <QuickAddMaterial open={quickAdd} onOpenChange={setQuickAdd} template={template} onCreated={onCreatedMaterial} /> // prettier-ignore
      }
      {editing && editMaterial && (
        // Panel kit dùng chung với danh mục (29/09/2026); dòng cùng vật tư hút lại số mới.
        <SuaVatTuSheet
          key={editMaterial}
          id={editMaterial}
          onClose={() => setEditMaterial(null)}
          onSaved={(m) => {
            setLines((ls) => { const nhieu = ls.filter((l) => l.material_id === m.id).length > 1; return ls.map((l) => (l.material_id === m.id ? refreshLineFromMaterial(template, l, m, nhieu) : l)) }) // prettier-ignore
            invalidateMaterialPickCache()
            setEditMaterial(null)
          }}
        />
      )}
      {enrich && (
        <CapNhatDanhMucSheet
          items={enrich.items}
          busy={enrichBusy}
          onSkip={() => { const d = enrich.dest; setEnrich(null); router.replace(d); router.refresh() }} // prettier-ignore
          onConfirm={(picked) => void confirmEnrich(picked)}
        />
      )}
      {phiOpen && po && (
        <GhiPhiSheet
          po={{ id: po.id, code: po.code, supplierId: po.supplier_id, supplierName: po.supplier_name }} // prettier-ignore
          me={p.me}
          payers={p.payers ?? []}
          busy={busy}
          onClose={() => setPhiOpen(false)}
          onSubmit={(body) =>
            call('/api/dept/supply/po-costs', 'POST', body, 'Đã ghi phiếu chi phí')
          }
        />
      )}
      {suCoOpen && po && (
        <GhiSuCoSheet
          lines={trackLines}
          busy={busy}
          onClose={() => setSuCoOpen(false)}
          onSubmit={(x) =>
            call(`/api/dept/supply/pos/${po.id}/issues`, 'POST', x, 'Đã ghi sự cố')
          }
        />
      )}
      {suCoClose && (
        <DongSuCoSheet
          issue={suCoClose}
          busy={busy}
          dongDon={trackLines}
          onClose={() => setSuCoClose(null)}
          onSubmit={
            (resolution, po_line_id) =>
            call(`/api/dept/supply/po-issues/${suCoClose.id}/resolve`, 'POST', { resolution, po_line_id }, 'Đã đóng sự cố') // prettier-ignore
          }
        />
      )}
      {phiVoid && (
        <HuyPhiSheet
          cost={phiVoid}
          busy={busy}
          onClose={() => setPhiVoid(null)}
          onSubmit={(reason) =>
            call(
              `/api/dept/supply/po-costs/${phiVoid.id}/void`,
              'POST',
              { reason },
              'Đã huỷ phiếu chi phí',
            )
          }
        />
      )}
      {sheet && po && sheet.action.id !== 'place_san' && (
        <Sheet
          open
          onClose={() => setSheet(null)}
          title={`${sheet.action.label} · ${po.code}`}
          stakes={sheet.action.stakes}
          footer={
            <SheetActions
              stakes={sheet.action.stakes}
              busy={busy}
              onCancel={() => setSheet(null)}
              onConfirm={() => void runAction(sheet.action)}
              confirmLabel={sheet.action.confirmLabel ?? sheet.action.label}
              /**
               * `sheetInvalid` trước đây chỉ hiện DÒNG CHỮ nhắc mà không khoá
               * nút: bấm được, rồi zod ở biên trả 400 và người dùng nhận toast
               * "Không làm được". Đúng thứ luật kiểm của sổ thiết kế cấm —
               * hành động bị chặn phải nói vướng gì NGAY TẠI CHỖ, không cho
               * bấm rồi mới báo lỗi.
               */
              disabled={sheetInvalid}
            />
          }
        >
          {sheet.action.consequence && (
            <Consequence>{sheet.action.consequence}</Consequence>
          )}
          {sheet.action.needDate && (
            <label className="mb-3 block">
              <span className="text-k-label mb-1 block font-bold tracking-[.07em] text-[var(--ink-3)] uppercase">
                Ngày giao mới
              </span>
              <DateInput value={date} onChange={setDate} label="Ngày giao mới" />
            </label>
          )}
          {(sheet.action.needReason || sheet.action.optReason) && (
            <label className="block">
              <span className="text-k-label mb-1 block font-bold tracking-[.07em] text-[var(--ink-3)] uppercase">
                {sheet.action.reasonLabel}
              </span>
              <TextArea value={reason} onChange={setReason} rows={3} />
              <span className="text-k-sm mt-1 block leading-relaxed text-[var(--ink-3)]">
                {sheet.action.reasonHint}
              </span>
            </label>
          )}
          {sheetInvalid && (
            <p className="text-k-sm mt-3 font-semibold text-[var(--warn)]">
              {sheet.action.needDate && !date
                ? 'Chọn ngày giao mới trước đã.'
                : 'Viết một câu — người sau đọc để khỏi hỏi lại.'}
            </p>
          )}
          {sheet.action.id === 'delete' && (
            <Affected
              items={[
                {
                  code: po.code,
                  label: po.supplier_name,
                  amount: money(totals.grandTotal, po.currency),
                },
              ]}
            />
          )}
        </Sheet>
      )}
    </DocScreen>
  )
}
