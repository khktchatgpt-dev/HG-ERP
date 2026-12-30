'use client'

import { Fragment } from 'react'
import {
  cartonPriceSuggest,
  cartonPriceWarn,
  HAI_GIA,
  lineAmount,
  lineQty2,
  lineUnit2Label,
  LSX_DEMAND_TEMPLATES,
  tongM3,
  type Line,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import {
  CellHint,
  FastTab,
  Grid,
  GridBody,
  GridBtn,
  GridCheck,
  GridFoot,
  GridHead,
  GridRow,
  GridSep,
  LineStatus,
  Td,
  Th,
} from '@/components/kit'
import { poField } from '@/lib/po-fields'
import { underDemand } from '@/lib/po-guards'
import { fmtMoney, packCount, roundMoney, roundUpToPack, tongM3Don } from '@/lib/po-line'
import { suggestOrderQty, type PoTemplate } from '@/lib/po-template'
import { priceDrift } from '@/lib/po-tracking'
import { NhuCauGrid } from './SoanDonPanels'
import { HaiGiaO, HaiGiaXem } from './hai-gia'
import { GiaVndTd, laNgoaiTe } from './ty-gia-don'
import { ChiaLenhFoot, ChiaLenhTd, ChiaLenhTh } from './chia-lenh'
import { fmtNum, money, numStr, rowKey, signed, toNum } from './don-chung-tu.shared'
import { EditCell, ViewCell } from './o-dong'
import { TrungDong } from './trung-dong'
import { ThanhLuoi } from './thanh-luoi'
import { ChiTietDong } from './chi-tiet-dong'
import { COT, KhungDong, rongLuoi, rongO } from './khung-dong'
import { laDvtDem, OSo } from './o-so'
import { GhiChuTd, GhiChuTh, gridMinWidth } from './ghi-chu-dong'
import { THUOC_SP_COL_WIDTH, ThuocSpTd, ThuocSpTh } from './thuoc-sp-dong'
import { OChuNo } from './o-chu-no'
import { ODvt } from './quy-doi-dong'
import { Cu, DongDaBo } from './dong-da-bo'
import { DoiVatTu } from './doi-vat-tu'
import { khacO, laOChu } from './thay-doi'
import { useTonKhiMua } from './ton-vat-tu'
import type { DonCtx } from './useDonChungTu'

/** Khối `blkLines` của màn chứng từ đơn mua. */
export function DongHang({ d }: { d: DonCtx }) {
  const {
    viewMode,
    lines,
    issues,
    totals,
    header,
    editing,
    editAct,
    start,
    goTo,
    po,
    sel,
    gridKeys,
    gridFields,
    adjusting,
    statusById,
    goc,
    chiGia,
    lockedLine,
    curIdx,
    setPick,
    setSel,
    patch,
    template,
    setField,
    suggestByMat,
    qtyByMat,
    capLeft,
    adjRow,
  } = d
  // Đơn đã về đủ đổi được giá và ô chữ (0280, 0335): ô khác bày như lúc xem, không cho gõ rồi mới chặn.
  const suaO = editing && !chiGia
  const dO: DonCtx = chiGia ? { ...d, editing: false } : d
  // Sửa đơn đã duyệt: cột Thuộc SP chỉ bày khi đơn có dùng; chưa dùng thì gõ ở Chi tiết dòng.
  const coSp = !adjusting || lines.some((l) => l.for_product)
  const coNhan = adjusting && d.p.statusLines.some((s) => Number(s.qty_received ?? 0) > 0)
  const coPhieu = new Set(d.p.rangBuoc?.dongCoHang)
  const chonDuoc = adjusting ? lines.filter((l) => !lockedLine(l)) : lines
  // Mẫu có hai cột giá (ĐVT + kg/m³/m²) — xem `HAI_GIA`.
  const haiCot = HAI_GIA[template]
  const ton = useTonKhiMua(d)
  // Tổng m³ cả đơn (xốp / gỗ) — cùng số in ở chân phiếu.
  const m3Don = (template === 'foam' || template === 'wood') ? tongM3Don(lines.map((l) => ({ qty_ordered: Number(l.qty) || 0, qty2: lineQty2(template, l) ?? tongM3(l), unit2: lineQty2(template, l) == null ? 'm³' : lineUnit2Label(template, l), line_kind: l.fee ? 'phi' : null }))) : null // prettier-ignore
  // Bề rộng cột chỉ ghim lúc soạn / sửa (`khung-dong`); chế độ xem giữ cách chia cũ.
  // SL đặt và Thành tiền chữ đỏ đậm lúc soạn (chủ dự án 27/12/2026).
  const quanTrong = editing ? ('stop' as const) : undefined
  const w = (n: number) => (editing ? n : undefined)
  const khung = (than: React.ReactNode) =>
    editing ? (
      <KhungDong
        soDong={lines.length}
        thieu={issues.length}
        congCu={chiGia ? null : <ThanhLuoi d={d} ton={ton} />}
      >
        {than}
      </KhungDong>
    ) : (
      <FastTab
        fixed={viewMode}
        id="dong-hang"
        title="Dòng đơn hàng"
        defaultOpen
        flush
        summary={[
          ['Số dòng', <span key="a" className="num">{lines.length}</span>], // prettier-ignore
          ['Thiếu số', <span key="b" className={issues.length ? 'num k-t-warn' : 'num'}>{issues.length}</span>], // prettier-ignore
          ...(m3Don == null ? [] : [['Tổng m³', <span key="m" className="num">{m3Don.toLocaleString('vi-VN', { maximumFractionDigits: 6 })}</span>] as [string, React.ReactNode]]), // prettier-ignore
          ['Tổng', <span key="c" className="num">{money(totals.grandTotal, header.currency)}</span>], // prettier-ignore
        ]}
        actions={
          d.termsEdit ? undefined : (
            <>
              <GridBtn
                disabled={!editAct || !!editAct.blocked}
                title={editAct?.blocked}
                onClick={() => editAct && start(editAct)}
              >
                {editAct?.id === 'adjust' ? 'Sửa dòng hàng' : 'Chỉnh sửa vật tư'}
              </GridBtn>
              <GridSep />
              <GridBtn
                onClick={() => goTo('dot-giao')}
                disabled={!po}
                title="Đợt giao, ma trận nhận và các nút nhận hàng"
              >
                Giao &amp; nhận hàng
              </GridBtn>
            </>
          )
        }
      >
        {than}
      </FastTab>
    )
  return khung(
    <>
      <TrungDong d={d} />

      {/* Đơn đang soạn chưa có dòng: câu mời thêm vật tư là đủ, không bày bảng rỗng + "Cộng 0 dòng". */}
      <div
        onKeyDown={editing ? gridKeys : undefined}
        hidden={editing && lines.length === 0 && goc.length === 0}
        className={coSp ? undefined : 'khong-sp'}
      >
        {/* Ô GỌN (Đm/sp) không cộng bề rộng tối thiểu: nó lấy chỗ của cột tên vật tư
                (co giãn) để cột tiền vẫn trong màn ở 1280 — đo 26/09/2026. */}
        <Grid
          minWidth={
            editing
              ? rongLuoi(gridFields, { gia2: !!haiCot, giaVnd: laNgoaiTe(header), lenh: d.nhieuLenh, daNhan: coNhan, thuocSp: coSp }) // prettier-ignore
              : gridMinWidth(gridFields.filter((f) => !f.compact).length) +
                THUOC_SP_COL_WIDTH
          }
        >
          <GridHead>
            <Th width={w(COT.chon) ?? 30}>
              {suaO && chonDuoc.length > 0 && (
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả dòng"
                  checked={sel.length === chonDuoc.length}
                  onChange={() =>
                    setSel(sel.length === chonDuoc.length ? [] : chonDuoc.map(rowKey))
                  }
                />
              )}
            </Th>
            <Th width={w(COT.stt) ?? 36}>#</Th>
            {coSp && <ThuocSpTh width={w(COT.thuocSp)} />}
            {/* Đơn gộp lệnh có thêm cột Lệnh: giữ chỗ cho tên vật tư (đo 10/10: tự co về 191px). */}
            <Th width={d.nhieuLenh && !editing ? 240 : undefined}>Mã · tên vật tư</Th>
            {gridFields.map((f) => (
              <Th
                key={f.key}
                width={w(rongO(f))}
                num={f.align === 'right' || f.kind !== 'text'}
              >
                {f.label}
              </Th>
            ))}
            <Th width={w(COT.dvt)}>ĐVT</Th>
            {coNhan && (
              <Th num width={COT.daNhan}>
                Đã nhận
              </Th>
            )}
            <Th num width={w(COT.sl)}>
              <span className="bdh-do">SL đặt</span>
            </Th>
            <Th num width={w(COT.gia)}>
              Đơn giá
            </Th>
            {haiCot && (
              <Th num width={w(COT.gia)}>
                Đơn giá /{haiCot.dv}
              </Th>
            )}
            {laNgoaiTe(header) && (
              <Th num width={w(COT.gia)}>
                Đơn giá VND
              </Th>
            )}
            <Th num width={w(COT.tien)}>
              <span className="bdh-do">Thành tiền</span>
            </Th>
            {d.nhieuLenh && <ChiaLenhTh />}
            <GhiChuTh width={w(COT.ghiChu)} />
            {!editing && <Th>Trạng thái</Th>}
          </GridHead>
          <GridBody>
            {lines.map((l, i) => {
              const why = issues.find((x) => x.index === i)?.why ?? null
              const st = statusById.get(l.po_line_id ?? '')
              const cu = adjusting && l.po_line_id ? goc.find((x) => x.po_line_id === l.po_line_id) : undefined // prettier-ignore
              const khoaBo = adjusting ? (chiGia ? 'đơn đã về đủ' : lockedLine(l)) : null
              const chg = adjRow.get(i)
              const got = adjusting && l.po_line_id ? (st?.qty_received ?? 0) : 0
              const underGot = adjusting && l.qty !== '' && Number(l.qty) < got - 1e-9
              const kind: 'idle' | 'part' | 'done' | 'short' = !st
                ? 'idle'
                : st.closed_short_at
                  ? 'short'
                  : st.qty_open <= 0
                    ? 'done'
                    : st.qty_received > 0
                      ? 'part'
                      : 'idle'
              return (
                <Fragment key={rowKey(l)}>
                  <DongDaBo d={d} truoc={i} coSp={coSp} coNhan={coNhan} />
                  <GridRow selected={i === curIdx} onClick={() => setPick(i)}>
                    {khoaBo ? (
                      <td className="k-c-k" title={`Không bỏ được: ${khoaBo}`}>
                        <input
                          type="checkbox"
                          disabled
                          aria-label={`Không bỏ được dòng ${l.code || l.name}: ${khoaBo}`}
                        />
                      </td>
                    ) : (
                      <GridCheck
                        checked={sel.includes(rowKey(l))}
                        label={`Chọn dòng ${l.code || l.name}`}
                        onChange={() =>
                          setSel((s) =>
                            s.includes(rowKey(l))
                              ? s.filter((x) => x !== rowKey(l))
                              : [...s, rowKey(l)],
                          )
                        }
                      />
                    )}
                    <Td num tone={why ? 'warn' : undefined}>
                      {i + 1}
                    </Td>
                    {coSp && <ThuocSpTd d={d} l={l} i={i} cu={cu} />}
                    <Td>
                      {cu && !l.is_free && cu.material_id !== l.material_id && (
                        <Cu>
                          {cu.code} · {cu.name}
                        </Cu>
                      )}
                      {cu && suaO && !l.is_free && !coPhieu.has(l.po_line_id ?? '') && (
                        <DoiVatTu d={d} i={i} ton={ton} />
                      )}
                      {l.is_free && suaO ? (
                        <OChuNo
                          label={l.fee ? 'Tên phí / dịch vụ' : 'Tên hàng'}
                          value={l.name}
                          onCommit={(v) => patch(i, { name: v })}
                          placeholder={
                            l.fee
                              ? 'Phí / dịch vụ: công dán + keo bồi, phí in bản, phí giao hàng…'
                              : 'Tên hàng (dòng tự do)'
                          }
                        />
                      ) : (
                        // Ô tên có trần 340px (29/09): tên dài từng đẩy SL/giá khỏi màn.
                        // prettier-ignore
                        <span className={editing ? 'bdh-ten block truncate' : 'block max-w-[340px] truncate'} title={`${l.code ? `${l.code} · ` : ''}${l.name}`}>{l.code && !l.is_free && !editing ? <a href={`/mua-hang/vat-tu/${l.material_id}`} className="num k-strong text-[var(--act)] hover:underline" title={`Hồ sơ ${l.code} — NCC đã bán, giá, lịch sử mua`}>{l.code}</a> : <span className="num k-strong">{l.code}</span>}{l.code ? ' · ' : ''}{l.name}{l.is_free && <span className="text-[var(--ink-3)]"> · {l.fee ? 'phí / dịch vụ' : 'tự do'}</span>}{adjusting && !l.po_line_id && <span className="bdh-moi">Mới</span>}</span>
                      )}
                    </Td>
                    {gridFields.map((f) => (
                      <Td key={f.key} num={f.kind !== 'text'}>
                        {cu && !l.fee && khacO(f, l, cu) && (
                          <Cu>
                            <ViewCell f={f} l={cu} template={template} />
                          </Cu>
                        )}
                        {/* Dòng phí / dịch vụ (0234) không có thông số của mẫu. */}
                        {l.fee ? (
                          <span className="text-[var(--ink-empty)]">—</span>
                        ) : suaO || (chiGia && laOChu(f)) ? (
                          <EditCell
                            f={f}
                            l={l}
                            template={template}
                            onField={(v) => setField(i, f, v)}
                            onPatch={(part) => patch(i, part)}
                          />
                        ) : (
                          <ViewCell f={f} l={l} template={template} />
                        )}
                      </Td>
                    ))}
                    <Td>
                      {suaO && l.is_free ? (
                        <OChuNo
                          label="ĐVT"
                          minWidth={90}
                          value={l.unit}
                          onCommit={(v) => patch(i, { unit: v })}
                        />
                      ) : suaO ? (
                        <ODvt d={d} l={l} i={i} />
                      ) : (
                        l.unit
                      )}
                    </Td>
                    {coNhan && <Td num>{got > 0 ? fmtNum(got) : null}</Td>}
                    <Td num tone={why?.includes('SL') ? 'warn' : quanTrong}>
                      {adjusting && <span className="bdh-sl" />}
                      {suaO ? (
                        <>
                          {cu && cu.qty !== l.qty && (
                            <Cu>{fmtNum(Number(cu.qty) || 0)}</Cu>
                          )}
                          <OSo
                            label="SL đặt"
                            nghin={laDvtDem(l.unit)}
                            value={numStr(l.qty)}
                            onCommit={(v) => patch(i, { qty: toNum(v) })}
                          />
                          {underGot && (
                            <span className="bdh-loi">
                              <CellHint
                                tone="warn"
                                title='Không đặt thấp hơn số Kho đã nhận. NCC không giao nữa thì dùng "Chốt thiếu" ở khối Giao & nhận hàng.'
                              >
                                đã nhận {fmtNum(got)}
                              </CellHint>
                            </span>
                          )}
                          {(() => {
                            // Ô còn TRỐNG mới mời; đã gõ số thì gợi ý là nhiễu.
                            if (l.qty !== '') return null
                            const short = l.qty_demand !== '' ? suggestOrderQty(Number(l.qty_demand), Number(l.qty_on_hand) || 0, dmNhan(template, l)) : null // prettier-ignore
                            // Gợi ý theo MÃ (nhu cầu lệnh) trừ SL các dòng cùng mã khác đã đặt — mã
                            // nằm nhiều dòng thì không mời đặt lại đủ số ở từng dòng (07/10/2026).
                            const theoMa = suggestByMat.get(l.material_id)
                            const raw =
                              short ??
                              (theoMa == null
                                ? null
                                : theoMa - (qtyByMat.get(l.material_id) ?? 0))
                            if (raw == null || raw <= 0) return null
                            const use = roundUpToPack(raw, l.pack_size)
                            return (
                              <CellHint
                                onClick={() => patch(i, { qty: use })}
                                title={`${short != null ? (dmNhan(template, l) != null ? `SL đơn hàng × Đm/sp (${fmtNum(Number(l.dm_per_sp))}) − tồn kho` : 'SL cần cho lệnh − tồn kho') : 'Đề xuất từ nhu cầu của lệnh'}${use !== raw ? ` (${fmtNum(raw)} làm tròn lên nguyên ${l.pack_unit || 'bao'})` : ''} — bấm để dùng`} // prettier-ignore
                              >
                                dùng {fmtNum(use)} ↩
                              </CellHint>
                            )
                          })()}
                        </>
                      ) : (
                        Number(l.qty || 0).toLocaleString('vi-VN')
                      )}
                      {(() => {
                        /*
                          ĐẶT ÍT HƠN NHU CẦU (P1, 27/09/2026) — màn cũ tô hổ phách ô
                          này để người duyệt thấy đơn không phủ hết lệnh; màn soạn
                          mới làm rơi mất. Nhu cầu tính CÙNG phép với gợi ý "dùng N"
                          (SL đơn hàng × Đm/sp − tồn) — một nguồn số. Chỉ nhắc, không
                          chặn: giao đợt khác / dùng hàng thay thế là chủ đích hợp lệ.
                        */
                        if (l.qty === '' || l.qty_demand === '') return null
                        const dm = dmNhan(template, l)
                        const need = suggestOrderQty(Number(l.qty_demand), Number(l.qty_on_hand) || 0, dm) // prettier-ignore
                        const gap = underDemand(Number(l.qty), need)
                        if (gap == null) return null
                        // Bày PHÉP TÍNH: Đm chép nhầm từ đơn trước lộ ra ngay ở đây (22/10/2026).
                        const ton = Number(l.qty_on_hand) || 0
                        const phep = `${fmtNum(Number(l.qty_demand))}${dm != null ? ` × Đm ${fmtNum(dm)}` : ''}${ton > 0 ? ` − tồn ${fmtNum(ton)}` : ''}` // prettier-ignore
                        return (
                          <CellHint
                            tone="warn"
                            title={`Cần ${fmtNum(need ?? 0)} = ${phep}${dm != null ? ' (SL đơn hàng là số SP)' : ''}. Đặt ít hơn thì lệnh chưa đủ vật tư — chủ đích (giao đợt khác, hàng thay thế) thì cứ đặt, chỉ nhắc. Số này sai thì sửa SL đơn hàng / Đm/sp.`} // prettier-ignore
                          >
                            {' '}
                            {/* prettier-ignore */}⚠ thiếu {fmtNum(gap)} so với cần {phep}
                          </CellHint>
                        )
                      })()}
                      {(() => {
                        // So TỔNG các dòng cùng mã với trần — hai dòng mỗi dòng vừa trần
                        // mà cộng lại vượt thì vẫn phải nhắc (07/10/2026).
                        const cap = capLeft.get(l.material_id)
                        const tong = qtyByMat.get(l.material_id) ?? 0
                        if (cap == null || l.qty === '' || tong <= cap) return null
                        return (
                          <CellHint
                            tone="warn"
                            title="Trần tồn trừ tồn hiện có và lượng đã đặt chưa về. Vượt trần là chủ đích thì cứ đặt — chỉ nhắc, không chặn."
                          >
                            {' '}
                            {/* prettier-ignore */}⚠ vượt trần · thêm được {fmtNum(cap)}
                            {tong !== Number(l.qty)
                              ? ` (các dòng mã này cộng ${fmtNum(tong)})`
                              : ''}
                          </CellHint>
                        )
                      })()}
                      {(() => {
                        // Quy đổi ĐÓNG GÓI MUA — đúng phép chia nhân viên vẫn
                        // tự bấm trong Excel (13.596 con ÷ 500 → 28 bì).
                        const packs =
                          l.qty !== '' ? packCount(Number(l.qty), l.pack_size) : null
                        if (packs == null) return null
                        return (
                          <CellHint
                            title={`Mua theo kiện: 1 ${l.pack_unit} = ${fmtNum(l.pack_size ?? 0)} ${l.unit}`}
                          >
                            {' '}
                            {/* prettier-ignore */}
                            {Number.isInteger(packs) ? '=' : '≈'} {fmtNum(packs)}{' '}
                            {l.pack_unit}
                          </CellHint>
                        )
                      })()}
                    </Td>
                    <Td num tone={why?.includes('giá') ? 'warn' : undefined}>
                      {adjusting && <span className="bdh-gia" />}
                      {editing ? (
                        <>
                          {cu && cu.price !== l.price && (
                            <Cu>
                              {haiCot ? (
                                <HaiGiaXem theo="dvt" l={cu} template={template} currency={header.currency} /> // prettier-ignore
                              ) : (
                                fmtNum(Number(cu.price) || 0)
                              )}
                            </Cu>
                          )}
                          {haiCot ? (
                            <HaiGiaO
                              label="Đơn giá"
                              theo="dvt"
                              l={l}
                              template={template}
                              currency={header.currency}
                              onPatch={(part) => patch(i, part)}
                            />
                          ) : (
                            <OSo
                              label="Đơn giá"
                              nghin={!laNgoaiTe(header)}
                              value={numStr(l.price)}
                              onCommit={(v) => patch(i, { price: toNum(v) })}
                            />
                          )}
                          {(() => {
                            // GIÁ LỆCH LẦN MUA TRƯỚC ≥ 5% (P3, 27/09/2026) — cùng ngưỡng màn duyệt
                            // của Giám đốc đang tô. Chỉ nhắc: tăng giá có thể hợp lệ, nhưng người
                            // mua phải thấy trước khi gửi, không phải Giám đốc thấy lúc duyệt.
                            const d = priceDrift(l.price === '' ? null : Number(l.price), l.last_price) // prettier-ignore
                            if (d == null) return null
                            return (
                              <CellHint
                                tone="warn"
                                title={`Giá mua lần trước ${fmtNum(l.last_price ?? 0)}`}
                              >
                                {d > 0 ? '▲' : '▼'} {Math.abs(d)}% so với lần trước
                              </CellHint>
                            )
                          })()}
                          {(() => {
                            // Mẫu bao bì tính theo m²: máy dựng sẵn giá thùng
                            // để người mua đối chiếu với giá NCC chào. Lệch xa
                            // (lọt lòng ghi cm…) thì CẢNH BÁO, không mời bấm.
                            const canh = cartonPriceWarn(template, l)
                            if (canh) return <CellHint tone="warn" title={canh.why}>⚠ {canh.text}</CellHint> // prettier-ignore
                            const goi = cartonPriceSuggest(template, l)
                            if (goi == null || goi <= 0 || Number(l.price) === goi) return null // prettier-ignore
                            return (
                              <CellHint
                                onClick={() => patch(i, { price: goi })}
                                title="m²/thùng × đơn giá/m² + phí bản in — bấm để dùng"
                              >
                                dùng {fmtNum(goi)} ↩
                              </CellHint>
                            )
                          })()}
                        </>
                      ) : l.price === '' ? (
                        <span className="k-t-warn">—</span>
                      ) : haiCot ? (
                        <HaiGiaXem theo="dvt" l={l} template={template} currency={header.currency} /> // prettier-ignore
                      ) : (
                        Number(l.price).toLocaleString('vi-VN')
                      )}
                    </Td>
                    {haiCot && (
                      <Td num>
                        {editing ? (
                          <HaiGiaO
                            label={`Đơn giá /${haiCot.dv}`}
                            theo="dv2"
                            l={l}
                            template={template}
                            currency={header.currency}
                            onPatch={(part) => patch(i, part)}
                          />
                        ) : l.price === '' ? (
                          <span className="k-t-warn">—</span>
                        ) : (
                          <HaiGiaXem theo="dv2" l={l} template={template} currency={header.currency} /> // prettier-ignore
                        )}
                      </Td>
                    )}
                    <GiaVndTd h={header} l={l} />
                    <Td num tone={quanTrong}>
                      {chg?.kind === 'changed' &&
                        chg.amount_after !== chg.amount_before && (
                          <s
                            className="bdh-cu tien"
                            title={`Chênh vì giá ${signed(chg.by_price, header.currency)}, vì lượng ${signed(chg.by_qty, header.currency)}`}
                          >
                            {fmtMoney(chg.amount_before, header.currency)}
                          </s>
                        )}
                      {adjusting && <span className="bdh-tien" />}
                      {l.price === '' ? (
                        <span className="k-flag">chưa có giá</span>
                      ) : (
                        fmtMoney(
                          roundMoney(lineAmount(template, l), header.currency),
                          header.currency,
                        )
                      )}
                    </Td>
                    {d.nhieuLenh && <ChiaLenhTd d={d} l={l} i={i} />}
                    <GhiChuTd d={d} l={l} i={i} cu={cu} />
                    {!editing && (
                      <Td>
                        <LineStatus kind={kind}>
                          {
                            {
                              idle: 'Chưa nhận',
                              part: 'Một phần',
                              done: 'Đủ',
                              short: 'Đóng thiếu',
                            }[kind]
                          }
                        </LineStatus>
                      </Td>
                    )}
                  </GridRow>
                </Fragment>
              )
            })}
            <DongDaBo d={d} truoc={lines.length} coSp={coSp} coNhan={coNhan} />
          </GridBody>
          <GridFoot>
            <Td colSpan={4 + gridFields.length + (coSp ? 1 : 0) + (coNhan ? 1 : 0)}>
              Cộng {lines.length} dòng
              {editing && (haiCot || gridFields.some((f) => f.kind === 'calc')) && (
                <i className="bdh-chu-thich">số nghiêng: máy tự tính, gõ đè được</i>
              )}
              {issues.length > 0 && !editing ? ` · ${issues.length} thiếu số` : ''}
            </Td>
            <Td num tone={quanTrong}>
              {lines.reduce((s, l) => s + Number(l.qty || 0), 0).toLocaleString('vi-VN')}
            </Td>
            <Td />
            {haiCot && <Td />}
            {laNgoaiTe(header) && <Td />}
            <Td num tone={quanTrong}>
              {fmtMoney(roundMoney(totals.subtotal, header.currency), header.currency)}
            </Td>
            {d.nhieuLenh && <ChiaLenhFoot />}
            <Td />
            {!editing && <Td />}
          </GridFoot>
        </Grid>
      </div>

      <ChiTietDong d={dO} ton={ton} />
    </>,
  )
}

/** Khối `blkNhuCau` của màn chứng từ đơn mua. */
export function NhuCau({ d }: { d: DonCtx }) {
  const {
    drafting,
    header,
    pending,
    lsxLabel,
    addFromNeeds,
    needs,
    needsLoading,
    usedIds,
    mauDaChon,
  } = d
  return (
    <>
      {/* ══ 1a. NHU CẦU CỦA LỆNH — chỉ khi đang soạn đơn theo lệnh ═══════ */}
      {drafting && header.poType === 'lsx' && header.lsxId && pending.length > 0 && (
        <FastTab
          id="nhu-cau"
          title="Nhu cầu của lệnh"
          flush
          defaultOpen={pending.length > 0}
          summary={[
            ['Lệnh', <span key="a" className="num">{lsxLabel ?? '—'}</span>], // prettier-ignore
            ['Còn thiếu', <span key="b" className={pending.length ? 'num k-t-warn' : 'num'}>{pending.length}</span>], // prettier-ignore
          ]}
          actions={
            <GridBtn
              disabled={pending.length === 0 || !mauDaChon}
              onClick={() => void addFromNeeds(pending)}
            >
              {mauDaChon ? '+ Thêm tất cả còn thiếu' : 'Chọn mẫu đơn trước khi thêm'}
            </GridBtn>
          }
        >
          <NhuCauGrid
            needs={needs}
            loading={needsLoading}
            usedIds={usedIds}
            onAdd={(l) => void addFromNeeds(l)}
          />
        </FastTab>
      )}
    </>
  )
}

/**
 * Định mức đem NHÂN vào gợi ý SL đặt. Mẫu tính "SL theo LSX × Định mức SP = SL đơn
 * hàng" (mây) đã nhân sẵn trong SL đơn hàng — trả null để không nhân lần hai.
 */
function dmNhan(template: PoTemplate, l: Line): number | null {
  // Mẫu không có cột Đm: số chép ngầm từ đơn trước không được nhân vào nhu cầu.
  if (LSX_DEMAND_TEMPLATES.has(template) || !poField(template, 'dm') || l.dm_per_sp === '') return null // prettier-ignore
  return Number(l.dm_per_sp)
}
