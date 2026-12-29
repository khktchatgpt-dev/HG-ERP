'use client'

import { Lock } from 'lucide-react'
import { useState } from 'react'
import type { KhoaDk } from '@/lib/dau-don-mua'
import { tenNganNcc } from '@/lib/goi-y-ncc'
import { chanDoi, KHONG_VUONG } from '@/lib/po-doi-dau-don'
import { PO_CURRENCIES } from '@/lib/po-line'
import { ChonNhom, khop } from '../../_erp/chon-nhom'
import { ChonMau } from './chon-mau'
import { O } from './dau-don-soan'
import { dmy, numStr, toNum } from './don-chung-tu.shared'
import { Viec } from './dong-tin'
import { OChoViec } from './o-cho-viec'
import { OShop } from './o-shop'
import { doiTienTe, laNgoaiTe, TyGiaO } from './ty-gia-don'
import { OCau } from './o-cau'
import { OChietKhau } from './o-chiet-khau'
import { ONgay } from './o-ngay'
import type { DoiO } from './thay-doi'
import { useDauDonInfo } from './useDauDonInfo'
import type { DonCtx } from './useDonChungTu'

/*
  ĐẦU ĐƠN KHI SỬA ĐƠN ĐÃ DUYỆT (29/12/2026, bản vẽ "Khung bên phải") — đúng khổ và thứ tự
  ô của đầu đơn lúc soạn, để người dùng không phải học lại. Ô không đổi được có hình ổ
  khoá (rê chuột đọc lý do); ô đã đổi nền vàng, giá trị cũ gạch ngang cạnh nhãn.
*/

function OKhoa({ nhan, gt, vi }: { nhan: string; gt: string; vi: string }) {
  return (
    <O
      nhan={nhan}
      lop="khoa"
      tip={vi}
      phai={<Lock size={11} strokeWidth={2.2} role="img" aria-label={vi} />}
    >
      <span className="ddm-doc">{gt}</span>
    </O>
  )
}

const Cu = ({ x }: { x: DoiO | undefined }) =>
  x ? <s title={x.cu}>{x.cu || 'trống'}</s> : null

export function DauDonSua({ d, doi }: { d: DonCtx; doi: DoiO[] }) {
  const { p, header, setHeader, dateEdit, adjusting } = d
  const po = d.po!
  const theo = (k: string) => doi.find((x) => x.o === k)
  const lop = (k: string) => (theo(k) ? 'doi' : undefined)
  const phuDoi = ['note', 'contractNo', 'invoice', 'signerRole', 'discount'].some(theo)
  const [phu, setPhu] = useState(phuDoi || d.noteOver > 0)
  const mo = phu || d.noteOver > 0
  const coCk = header.discount !== '' && Number(header.discount) > 0
  const khoa = (o: 'ncc' | 'mau' | 'tien') => chanDoi(o, p.rangBuoc ?? KHONG_VUONG)
  const ncc = p.suppliers.find((s) => s.id === header.supplierId)
  const info = useDauDonInfo({
    ncc: header.supplierId,
    mau: d.template,
    lsx: header.poType === 'lsx' ? [header.lsxId, ...header.extraLsxIds].filter(Boolean).join(',') : '', // prettier-ignore
    tru: po.id,
  })

  const cau = (k: KhoaDk, nhan: string, ten: string, mep?: boolean) => (
    <OCau
      ten={ten}
      nhan={nhan}
      mep={mep}
      value={header.terms[k]}
      placeholder="Chưa ghi"
      cu={theo(k)?.cu}
      goiY={(info?.cau[k] ?? [])
        .filter((x) => x.t !== header.terms[k].trim())
        .map((x) => ({ t: x.t, nguon: x.ncc ? `NCC này, ${x.n} đơn` : `${x.n} đơn` }))}
      onChange={(v) => setHeader((h) => ({ ...h, terms: { ...h.terms, [k]: v } }))}
    />
  )

  return (
    <div className="ddm-than">
      <div className="ddm-luoi">
        <div className="ddm-h ddm-h1">
          <O
            nhan="Cho việc"
            chinh
            lop={lop('viec')}
            tip={theo('viec')?.moi}
            phai={<Cu x={theo('viec')} />}
          >
            <OChoViec
              header={header}
              setHeader={d.doiViec}
              lsxOptions={d.lsxOptions}
              hangMuc={d.hangMuc}
              onHangMucMoi={d.themHangMuc}
              doiDuoc
              toi={p.me.name}
            />
          </O>
          {khoa('ncc') ? (
            <OKhoa
              nhan="Nhà cung cấp"
              gt={tenNganNcc(po.supplier_name)}
              vi={khoa('ncc')!}
            />
          ) : (
            <O
              nhan="Nhà cung cấp"
              chinh
              lop={lop('supplierId')}
              tip={ncc?.name}
              phai={<Cu x={theo('supplierId')} />}
            >
              <ChonNhom
                label="Nhà cung cấp"
                value={header.supplierId}
                text={ncc ? tenNganNcc(ncc.name) : ''}
                placeholder="Gõ tên nhà cung cấp"
                listWidth={420}
                nhom={(q) => [{ title: 'Nhà cung cấp', rows: d.supplierOptions.filter((o) => !q || khop(q, o.label)) }]} // prettier-ignore
                onPick={d.chonNcc}
              />
            </O>
          )}
          {ncc?.is_marketplace && (
            <O nhan="Tên shop" lop={lop('shop')} phai={<Cu x={theo('shop')} />}>
              <OShop d={d} />
            </O>
          )}
          {khoa('mau') ? (
            <OKhoa nhan="Mẫu đơn" gt={d.meta.label} vi={khoa('mau')!} />
          ) : (
            <O
              nhan="Mẫu đơn"
              chinh
              lop={lop('template')}
              phai={<Cu x={theo('template')} />}
            >
              <ChonMau
                value={d.template}
                mau={header.mau}
                forms={p.forms}
                onChon={d.chonMau}
              />
            </O>
          )}
          {dateEdit.ok ? (
            <O
              nhan="Hạn giao"
              lop={lop('expectedAt')}
              phai={<Cu x={theo('expectedAt')} />}
            >
              <ONgay
                value={header.expectedAt}
                onChange={(v) => setHeader((h) => ({ ...h, expectedAt: v }))}
              />
            </O>
          ) : (
            <OKhoa
              nhan="Hạn giao"
              gt={dmy(po.expected_at) || 'chưa hẹn'}
              vi={dateEdit.why ?? ''}
            />
          )}
          {adjusting ? (
            <O
              nhan="Thuế VAT %"
              lop={lop('vat')}
              phai={
                <>
                  <Cu x={theo('vat')} />
                  {po.price_includes_vat && !theo('vat') && (
                    <span className="ddm-phai">giá đã gồm</span>
                  )}
                </>
              }
            >
              <input
                key={header.vat}
                aria-label="Thuế suất"
                inputMode="decimal"
                defaultValue={numStr(header.vat).replace('.', ',')}
                onBlur={(e) => {
                  const v = toNum(e.target.value)
                  if (v !== header.vat) setHeader((h) => ({ ...h, vat: v }))
                }}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </O>
          ) : (
            <OKhoa
              nhan="Thuế VAT %"
              gt={String(po.vat_rate ?? 0)}
              vi="Bước này không đổi thuế"
            />
          )}
          <O
            nhan={laNgoaiTe(header) ? 'Tiền tệ và tỷ giá' : 'Tiền tệ'}
            mep
            lop={[laNgoaiTe(header) && 'ddm-tygia', lop('currency') ?? lop('fxRate')]
              .filter(Boolean)
              .join(' ')}
            phai={<Cu x={theo('currency') ?? theo('fxRate')} />}
          >
            {khoa('tien') ? (
              <span className="ddm-doc" title={khoa('tien')!}>
                {header.currency}
              </span>
            ) : (
              <ChonNhom
                label="Tiền tệ"
                value={header.currency}
                text={header.currency}
                listWidth={200}
                nhom={(q) => [{ title: 'Tiền tệ', rows: PO_CURRENCIES.filter((c) => !q || khop(q, c)).map((c) => ({ value: c, label: c })) }]} // prettier-ignore
                // Quay về đúng loại tiền cũ thì trả luôn tỷ giá cũ.
                onPick={(v) =>
                  setHeader((h) => ({
                    ...doiTienTe(h, v),
                    ...(v === po.currency && v !== h.currency
                      ? { fxRate: po.fx_rate == null ? '' : Number(po.fx_rate) }
                      : {}),
                  }))
                }
              />
            )}
            {laNgoaiTe(header) && <TyGiaO header={header} setHeader={setHeader} />}
          </O>
        </div>
        <div className="ddm-h ddm-h2">
          {cau('payment', 'Thanh toán', 'Hình thức thanh toán')}
          {cau('lead_time', 'Thời gian giao', 'Thời gian giao hàng')}
          {cau('delivery_place', 'Nơi giao', 'Địa điểm giao hàng')}
          {cau('quality', 'Chất lượng', 'Tiêu chuẩn chất lượng', true)}
        </div>
        {mo && (
          <div className={['ddm-h', 'ddm-h3', coCk && 'ck'].filter(Boolean).join(' ')}>
            <OCau
              ten="Ghi chú đơn"
              nhan="Ghi chú đơn"
              value={header.note}
              placeholder="In lên phiếu"
              cu={theo('note')?.cu}
              loi={d.noteOver > 0 ? `dài quá ${d.noteOver} ký tự` : undefined}
              onChange={(v) => setHeader((h) => ({ ...h, note: v }))}
            />
            <O
              nhan="Số hợp đồng"
              lop={lop('contractNo')}
              phai={<Cu x={theo('contractNo')} />}
            >
              <input
                aria-label="Số hợp đồng"
                placeholder="Chưa có"
                value={header.contractNo}
                onChange={(e) => setHeader((h) => ({ ...h, contractNo: e.target.value }))}
              />
            </O>
            {cau('invoice', 'Hoá đơn', 'Chứng từ thanh toán')}
            <O
              nhan="Chữ ký giữa phiếu"
              lop={lop('signerRole')}
              phai={<Cu x={theo('signerRole')} />}
            >
              <input
                aria-label="Người ký"
                value={header.signerRole}
                onChange={(e) => setHeader((h) => ({ ...h, signerRole: e.target.value }))}
              />
            </O>
            {adjusting ? (
              <O
                nhan="Chiết khấu"
                mep
                lop={['ddm-ck', coCk && 'co', lop('discount')].filter(Boolean).join(' ')}
                phai={<Cu x={theo('discount')} />}
              >
                <OChietKhau
                  header={header}
                  amount={d.totals.discountAmount}
                  onChange={(x) => setHeader((h) => ({ ...h, ...x }))}
                />
              </O>
            ) : null}
          </div>
        )}
      </div>
      <div className="ddm-tin">
        <div>
          <Viec d={d} info={info} />
        </div>
        <button
          type="button"
          className="ddm-lk"
          aria-expanded={mo}
          onClick={() => setPhu(!mo)}
        >
          {mo ? 'Thu gọn' : 'Sửa ghi chú đơn, số hợp đồng, hoá đơn, chữ ký, chiết khấu'}
        </button>
      </div>
    </div>
  )
}
