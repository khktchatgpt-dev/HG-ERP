'use client'

import {
  lineAmount,
  lineBasis,
  lineQty2,
  lineUnit2Label,
  type Line,
} from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { Field, FieldGroup, GridBtn, LineDetail, Pick } from '@/components/kit'
import { fmtMoney, roundMoney } from '@/lib/po-line'
import type { TonKhiMua } from '@/lib/ton-khi-mua'
import { dmy, money, rowKey } from './don-chung-tu.shared'
import { EditCell, ViewCell } from './o-dong'
import { OChuNo } from './o-chu-no'
import { lineDetailSummary } from './soan-don'
import { laOChu } from './thay-doi'
import { QuyDoiDong } from './quy-doi-dong'
import type { DonCtx } from './useDonChungTu'

/** CHI TIẾT DÒNG ĐANG CHỌN dưới lưới dòng hàng (tách khỏi dong-hang.tsx 27/12/2026). */
export function ChiTietDong({ d, ton }: { d: DonCtx; ton: TonKhiMua | null }) {
  const { cur, curIdx, detailOpen, setDetailOpen, detailFields, editing, template } = d
  const { setField, patch, meta, header, setEditMaterial, saveToCatalog, dangLuuDm } = d
  if (!cur)
    return (
      <div className={editing ? 'bdh-trong' : 'k-ft-note'}>
        Chưa có dòng nào.{' '}
        {editing && !d.mauDaChon
          ? 'Chọn mẫu đơn ở ô phía trên trước — rồi mới thêm vật tư.'
          : editing
            ? 'Gõ mã vật tư ở ô tìm phía trên rồi Enter.'
            : 'Bấm Sửa để thêm dòng.'}
      </div>
    )
  return (
    <LineDetail
      index={curIdx + 1}
      code={cur.code || cur.name || '(dòng tự do)'}
      open={detailOpen}
      onToggle={() => setDetailOpen(!detailOpen)}
      // Lúc gấp vẫn phải biết bên trong có gì — không có câu này thì
      // khay thành hộp kín và người dùng mở ra ở MỌI dòng để kiểm,
      // tức tệ hơn lúc chưa gấp.
      summary={detailOpen ? null : lineDetailSummary(cur, detailFields)}
    >
      <FieldGroup title="Thông số theo mẫu">
        {d.adjusting && (
          <Field label="Thuộc SP">
            <OChuNo
              label={`Thuộc sản phẩm, dòng ${curIdx + 1}`}
              value={cur.for_product ?? ''}
              placeholder="Tên SP…"
              maxLength={200}
              minWidth={220}
              onCommit={(v) => patch(curIdx, { for_product: v.trim().slice(0, 200) })}
            />
          </Field>
        )}
        {detailFields.length === 0 && (
          <Field label="—">Mẫu này không có thông số riêng</Field>
        )}
        {detailFields.map((f) => (
          <Field key={f.key} label={f.label}>
            {editing || (d.chiGia && laOChu(f)) ? (
              <EditCell
                f={f}
                l={cur}
                template={template}
                onField={(v) => setField(curIdx, f, v)}
                onPatch={(part) => patch(curIdx, part)}
              />
            ) : (
              <ViewCell f={f} l={cur} template={template} />
            )}
          </Field>
        ))}
      </FieldGroup>
      <FieldGroup title="Số lượng &amp; giá">
        <Field
          label={
            lineQty2(template, cur) == null
              ? 'Tổng quy đổi'
              : `Tổng ${lineUnit2Label(template, cur)} ${lineBasis(template, cur) === 'unit2' ? 'tính tiền' : 'quy đổi'}`
          }
        >
          <span className="num">
            {(() => {
              const v = lineQty2(template, cur)
              return v == null
                ? '—'
                : `${v.toLocaleString('vi-VN')} ${cur.unit2_label || meta.priceUnit || ''}`
            })()}
          </span>
        </Field>
        <Field label="Nhu cầu lệnh">
          <span className="num">
            {cur.qty_demand === '' ? '—' : Number(cur.qty_demand).toLocaleString('vi-VN')}
          </span>
        </Field>
        <Field label="Tồn kho lúc soạn">
          <span className="num">
            {cur.on_hand == null ? 'chưa có sổ kho' : cur.on_hand.toLocaleString('vi-VN')}
          </span>
        </Field>
        {editing && ton && cur.material_id && (
          <>
            <Field label="Lệnh khác còn cần">
              <span className="num">
                {(ton.giu[cur.material_id] ?? 0).toLocaleString('vi-VN')}
              </span>
            </Field>
            <Field label="Đang về">
              <span className="num">
                {ton.ve[cur.material_id]
                  ? `${ton.ve[cur.material_id].qty.toLocaleString('vi-VN')} · ${ton.ve[cur.material_id].don}${ton.ve[cur.material_id].eta ? ` · ${dmy(ton.ve[cur.material_id].eta)}` : ''}`
                  : 'không có'}
              </span>
            </Field>
          </>
        )}
        <Field label="Mua theo kiện">
          {cur.pack_size ? (
            <span className="num">
              1 {cur.pack_unit} = {cur.pack_size} {cur.unit}
            </span>
          ) : (
            '—'
          )}
        </Field>
        {/* NCC BÁO GIÁ THEO ĐƠN VỊ NÀO — chỗ quyết định tiền của dòng
                    nhôm/sơn: cùng một con số 62.000 mà "theo cây" với "theo kg"
                    lệch nhau vài lần. Bản cũ cho chọn ngay trên lưới; ở đây nằm
                    tại chi tiết dòng để lưới giữ 11 cột. */}
        <Field label="Giá theo">
          {editing && lineQty2(template, cur) != null ? (
            <Pick
              label="Giá theo đơn vị"
              width={
                180
              } /* nhãn "Mặc định của mẫu …" dài — không ghim thì ô đè sang cột "Tương đương" */
              value={cur.price_per || 'mac-dinh'}
              onChange={
                (v) =>
                        patch(curIdx, { price_per: (v === 'mac-dinh' ? '' : v) as Line['price_per'] }) // prettier-ignore
              }
              options={[
                { value: 'mac-dinh', label: `Mặc định của mẫu ${meta.label.toLowerCase()}` }, // prettier-ignore
                { value: 'unit', label: `Theo ${cur.unit || 'ĐVT'}` },
                { value: 'unit2', label: `Theo ${lineUnit2Label(template, cur)}` }, // prettier-ignore
              ]}
            />
          ) : cur.price_per === 'unit2' ? (
            lineUnit2Label(template, cur)
          ) : cur.price_per === 'unit' ? (
            cur.unit || 'ĐVT'
          ) : (
            'mặc định của mẫu'
          )}
        </Field>
        {/* Giá ở đơn vị CÒN LẠI — số để so với báo giá của NCC, không
                    dùng để tính tiền. Chỉ dựng khi đủ SL, giá và hệ số quy đổi.
                    Chiều quy đổi theo CƠ SỞ TIỀN THẬT của dòng (`lineBasis`), không
                    theo ô "Giá theo": xốp m³ / kính m² để "mặc định của mẫu" là
                    tiền đã theo m³ — đọc ô chọn thì đảo chiều, ra 53 triệu/tấm. */}
        {(() => {
          const q2 = lineQty2(template, cur)
          const sl = cur.qty === '' ? 0 : Number(cur.qty)
          const gia = cur.price === '' ? 0 : Number(cur.price)
          if (q2 == null || q2 <= 0 || sl <= 0 || gia <= 0) return null
          const theoUnit2 = lineBasis(template, cur) === 'unit2'
          const quy = theoUnit2 ? (gia * q2) / sl : (gia * sl) / q2
          const nhan = theoUnit2 ? cur.unit || 'đvt' : lineUnit2Label(template, cur)
          return (
            <Field label="Tương đương">
              <span
                className="num"
                title="Số để đối chiếu báo giá của NCC — không dùng để tính tiền"
              >
                {' '}
                {/* prettier-ignore */}≈{' '}
                {fmtMoney(roundMoney(quy, header.currency), header.currency)} / {nhan}
              </span>
            </Field>
          )
        })()}
        <Field label="Thành tiền">
          <b className="num">
            {cur.price === '' ? '—' : money(lineAmount(template, cur), header.currency)}
          </b>
        </Field>
      </FieldGroup>
      {editing && !cur.is_free && (
        <FieldGroup title="Danh mục vật tư">
          <Field label="Hồ sơ">
            <span className="flex flex-wrap gap-1">
              <QuyDoiDong d={d} l={cur} i={curIdx} className="bdh-nut">
                Đơn vị và cách tính tiền
              </QuyDoiDong>
              <GridBtn
                onClick={() => setEditMaterial(cur.material_id)}
                title="Sửa quy cách, nhóm, barem của vật tư này trong danh mục"
              >
                Sửa danh mục vật tư
              </GridBtn>
              {
                cur.weight_per_m !== '' && cur.catalog_kg_m == null &&
                        <GridBtn disabled={dangLuuDm(cur.material_id, 'kgm')} onClick={() => void saveToCatalog(cur.material_id, 'kgm', Number(cur.weight_per_m))}>{dangLuuDm(cur.material_id, 'kgm') ? 'Đang lưu…' : 'Lưu kg/m vào danh mục'}</GridBtn> // prettier-ignore
              }
              {
                cur.weight_per_unit !== '' && cur.catalog_kg_unit == null &&
                        <GridBtn disabled={dangLuuDm(cur.material_id, 'kgunit')} onClick={() => void saveToCatalog(cur.material_id, 'kgunit', Number(cur.weight_per_unit))}>{dangLuuDm(cur.material_id, 'kgunit') ? 'Đang lưu…' : 'Lưu kg/đv vào danh mục'}</GridBtn> // prettier-ignore
              }
              {cur.spec.trim() !== '' && (
                <GridBtn
                  title="Ghi quy cách đang gõ vào hồ sơ vật tư — lần đặt sau tự điền"
                  disabled={dangLuuDm(cur.material_id, 'spec')}
                  onClick={() => void saveToCatalog(cur.material_id, 'spec', cur.spec.trim(), rowKey(cur))} // prettier-ignore
                >
                  {dangLuuDm(cur.material_id, 'spec')
                    ? 'Đang lưu…'
                    : 'Lưu quy cách vào danh mục'}
                </GridBtn>
              )}
            </span>
          </Field>
        </FieldGroup>
      )}
      {/* Ghi chú dòng: cột "Ghi chú" trên lưới (ghi-chu-dong.tsx, 30/09/2026). */}
      {cur.is_free && (
        <FieldGroup title="Loại dòng">
          <Field label="Loại dòng">Dòng tự do — không trừ kho</Field>
        </FieldGroup>
      )}
    </LineDetail>
  )
}
