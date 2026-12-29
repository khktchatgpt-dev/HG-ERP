'use client'

import './dau-don.css'
import { useState, type ReactNode } from 'react'
import { duNgay, type DauDonInfo, type KhoaDk } from '@/lib/dau-don-mua'
import { tenNganNcc } from '@/lib/goi-y-ncc'
import { PO_CURRENCIES } from '@/lib/po-line'
import { ChonNhom, khop } from '../../_erp/chon-nhom'
import { MenuBa, Nut } from '../../_erp/ui'
import { ChonMau } from './chon-mau'
import { dmy } from './don-chung-tu.shared'
import { DongTin } from './dong-tin'
import { OCau } from './o-cau'
import { OChietKhau } from './o-chiet-khau'
import { OChoViec } from './o-cho-viec'
import { ONgay } from './o-ngay'
import { OShop } from './o-shop'
import { GoiYThue, OThue } from './o-thue'
import { sangOKe } from './toi-o'
import { doiTienTe, laNgoaiTe, TyGiaO } from './ty-gia-don'
import { useDauDonInfo } from './useDauDonInfo'
import type { DonCtx } from './useDonChungTu'
import { moXemTruoc } from './xem-truoc'

/*
  ĐẦU ĐƠN LÚC SOẠN (27/12/2026, bản vẽ "A gọn", chủ dự án duyệt) — viết tay, không kit.

    · Dòng tên: còn thiếu gì (bấm là tới ô) — Thu gọn · Xem trước · Tạo đơn · ⋯
    · Một bảng ô sáu cột chung, cùng kiểu chữ với lưới dòng hàng bên dưới
    · Hàng 1: Cho việc · Nhà cung cấp · Mẫu đơn · Hạn giao · Thuế · Tiền tệ
    · Hàng 2: các câu in lên phiếu — trước đó nằm trong khối gập dưới lưới, không ai mở
    · Hàng 3 (mở khi cần): ghi chú, số HĐ, hoá đơn, chữ ký, chiết khấu
    · Dòng thông tin: việc này của ai, nhà cung cấp này đang nợ hàng gì (`DongTin`)
*/

/** Một ô: nhãn trên, nội dung dưới. */
export function O({
  nhan,
  chinh,
  thieu,
  mep,
  phai,
  lop,
  tip,
  children,
}: {
  nhan: string
  /** Ô phải có — dấu sao. */
  chinh?: boolean
  thieu?: boolean
  mep?: boolean
  phai?: ReactNode
  lop?: string
  tip?: string
  children: ReactNode
}) {
  // prettier-ignore
  const cls = ['ddm-o', chinh && 'chinh', thieu && 'thieu', mep && 'mep', lop].filter(Boolean).join(' ')
  return (
    <div className={cls} title={tip}>
      <div className="ddm-nhan">
        <span>
          {nhan}
          {chinh && <em> *</em>}
        </span>
        {phai}
      </div>
      <div className="ddm-gt">{children}</div>
    </div>
  )
}

/** "Còn thiếu …" bấm được — tới ô đầu tiên còn thiếu. */
function NhanThieu({ d }: { d: DonCtx }) {
  const chan = d.thieu.filter((x) => x.chanLuu)
  const ds = chan.length ? chan : d.thieu
  if (ds.length === 0) return null
  return (
    <button
      type="button"
      className="ddm-thieu"
      title="Bấm để tới ô còn thiếu"
      onClick={() => d.toiO(ds[0].o)}
    >
      {chan.length ? 'Chưa lưu được, còn thiếu ' : 'Muốn gửi duyệt còn thiếu '}
      <b>{ds.map((x) => x.ten).join(', ')}</b>
    </button>
  )
}

/** Dòng tên + các ô + dòng thông tin của đơn đang soạn. */
export function DauDonSoan({ d }: { d: DonCtx }) {
  const { p, po, header, template, supplierOpt, busy, problem } = d
  const [gon, setGon] = useState(false)
  const info = useDauDonInfo({
    ncc: header.supplierId,
    mau: d.mauDaChon ? template : null,
    lsx: header.poType === 'lsx' ? [header.lsxId, ...header.extraLsxIds].filter(Boolean).join(',') : '', // prettier-ignore
    tru: po?.id ?? null,
  })
  const viec =
    header.poType === 'lsx'
      ? p.lsxs.find((l) => l.id === header.lsxId)?.code
      : d.hangMuc.find((x) => x.id === header.projectId)?.name
  return (
    <div id="dau-don" className="ddm">
      <div className="ddm-ten">
        <h1>
          <span>Đơn mua</span> {d.code}
        </h1>
        {d.thieu.length > 0 ? (
          <NhanThieu d={d} />
        ) : (
          <span className="ddm-du">Đủ thông tin để gửi duyệt</span>
        )}
        <div className="ddm-nut">
          <Nut onClick={() => setGon((x) => !x)}>{gon ? 'Mở đầu đơn' : 'Thu gọn'}</Nut>
          <Nut
            onClick={
              () =>
              moXemTruoc({ poId: po?.id ?? null, header, template, lines: d.lines, shipCols: d.shipCols, supplierName: supplierOpt?.name ?? '—' }) // prettier-ignore
            }
          >
            Xem trước
          </Nut>
          <Nut
            chinh
            busy={busy}
            khoa={problem ? `Chưa lưu được: ${problem}` : undefined}
            onClick={() => void d.save()}
          >
            {p.mode === 'create' ? 'Tạo đơn' : 'Lưu'}
          </Nut>
          <MenuBa
            items={[
              {
                label: 'Trả mọi điều khoản về câu của mẫu',
                onClick: () => d.setHeader((h) => ({ ...h, terms: { ...d.tplTerms }, signerRole: d.tplSigner })), // prettier-ignore
              },
              {
                label: 'Huỷ — bỏ bản đang soạn',
                onClick: d.askCancelEdit,
                nguyHiem: true,
              },
            ]}
          />
        </div>
      </div>
      {gon ? (
        <div className="ddm-tomtat">
          <button type="button" className="ddm-lk ddm-mo" onClick={() => setGon(false)}>
            Mở ra
          </button>{' '}
          <b>{viec ?? 'chưa chọn việc'}</b>, {supplierOpt?.name ?? 'chưa chọn NCC'}, giao{' '}
          {header.expectedAt ? dmy(header.expectedAt) : 'chưa hẹn'}
        </div>
      ) : (
        <Than d={d} info={info} />
      )}
    </div>
  )
}

function Than({ d, info }: { d: DonCtx; info: DauDonInfo | null }) {
  const { p, header, setHeader, supplierOpt, template } = d
  const coCk = header.discount !== '' && Number(header.discount) > 0
  const [phu, setPhu] = useState<boolean | null>(null)
  const mo = phu ?? (coCk || d.noteOver > 0)
  const san = !!supplierOpt?.is_marketplace
  const nhac = d.lines.length > 0
  const du = duNgay(header.expectedAt, info?.lenh?.xuat, d.today)

  const cau = (k: KhoaDk, nhan: string, ten: string, mep?: boolean) => (
    <OCau
      ten={ten}
      nhan={nhan}
      mep={mep}
      value={header.terms[k]}
      mau={d.tplTerms[k]}
      placeholder="Chưa ghi"
      goiY={(info?.cau[k] ?? [])
        .filter((x) => x.t !== header.terms[k].trim())
        .map((x) => ({ t: x.t, nguon: x.ncc ? `NCC này, ${x.n} đơn` : `${x.n} đơn` }))}
      onChange={(v) => setHeader((h) => ({ ...h, terms: { ...h.terms, [k]: v } }))}
    />
  )
  const daCo = [
    header.note.trim() && 'ghi chú',
    header.contractNo && 'số HĐ',
    header.terms.invoice.trim() !== d.tplTerms.invoice.trim() && 'hoá đơn',
    coCk && 'chiết khấu',
  ].filter((x): x is string => !!x)

  return (
    <div className="ddm-than">
      <div className={['ddm-luoi', san && 'san'].filter(Boolean).join(' ')}>
        <div className="ddm-h ddm-h1">
          <O
            nhan="Cho việc"
            chinh
            thieu={nhac && !(header.poType === 'lsx' ? header.lsxId : header.projectId)}
          >
            <OChoViec
              header={header}
              setHeader={setHeader}
              lsxOptions={d.lsxOptions}
              hangMuc={d.hangMuc}
              onHangMucMoi={d.themHangMuc}
              doiDuoc
              toi={p.me.name}
              onXong={() => sangOKe('Cho việc')}
            />
          </O>
          <O
            nhan="Nhà cung cấp"
            tip={supplierOpt?.name}
            chinh
            thieu={(nhac && !header.supplierId) || supplierOpt?.can_order === false}
          >
            <ChonNhom
              label="Nhà cung cấp"
              value={header.supplierId}
              // Tên riêng trước mắt — "CÔNG TY TNHH …" chiếm hết ô; tên đủ ở tooltip và danh sách.
              text={supplierOpt ? tenNganNcc(supplierOpt.name) : ''}
              placeholder="Gõ tên nhà cung cấp"
              listWidth={420}
              nhom={(q) => [{ title: 'Nhà cung cấp', rows: d.supplierOptions.filter((o) => !q || khop(q, o.label)) }]} // prettier-ignore
              onPick={(v) => {
                d.chonNcc(v)
                sangOKe('Nhà cung cấp')
              }}
            />
          </O>
          {san && (
            <O nhan="Tên shop" thieu={nhac && !header.marketplaceShop?.trim()}>
              <OShop d={d} />
            </O>
          )}
          <O
            nhan="Mẫu đơn"
            chinh
            thieu={nhac && !d.mauDaChon}
            phai={
              d.mauDaChon && d.mauTuDong ? (
                <span className="ddm-phai" title="NCC này trước giờ chỉ dùng mẫu này">
                  theo NCC
                </span>
              ) : null
            }
          >
            <ChonMau
              value={d.mauDaChon ? template : null}
              mau={header.mau}
              forms={p.forms}
              goiY={d.mauGoiY}
              nccTen={supplierOpt?.name}
              onChon={(t, id) => {
                d.chonMau(t, id)
                sangOKe('Mẫu đơn')
              }}
            />
          </O>
          <O
            nhan="Hạn giao"
            phai={
              du && (
                <span className={`ddm-phai ${du.tone}`} title={du.tip}>
                  {du.chu}
                </span>
              )
            }
          >
            <ONgay
              value={header.expectedAt}
              onChange={(v) => setHeader((h) => ({ ...h, expectedAt: v }))}
            />
          </O>
          <O
            nhan="Thuế"
            mep
            phai={
              <GoiYThue
                vat={header.vat}
                inclVat={header.inclVat}
                macDinh={d.thueMd}
                className="ddm-phai"
              />
            }
          >
            <OThue
              vat={header.vat}
              inclVat={header.inclVat}
              onChon={d.chonThue}
              macDinh={d.thueMd}
              dem={p.thueDem}
              goiYNgoai
            />
          </O>
          <O
            nhan={laNgoaiTe(header) ? 'Tiền tệ và tỷ giá' : 'Tiền tệ'}
            mep
            lop={laNgoaiTe(header) ? 'ddm-tygia' : undefined}
          >
            <ChonNhom
              label="Tiền tệ"
              value={header.currency}
              text={header.currency}
              listWidth={200}
              nhom={(q) => [{ title: 'Tiền tệ', rows: PO_CURRENCIES.filter((c) => !q || khop(q, c)).map((c) => ({ value: c, label: c })) }]} // prettier-ignore
              onPick={(v) => {
                d.markDirty('currency')
                setHeader((h) => doiTienTe(h, v))
              }}
            />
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
              loi={d.noteOver > 0 ? `dài quá ${d.noteOver} ký tự` : undefined}
              onChange={(v) => setHeader((h) => ({ ...h, note: v }))}
            />
            <O nhan="Số hợp đồng">
              <input
                key={header.contractNo}
                aria-label="Số hợp đồng"
                placeholder="Chưa có"
                defaultValue={header.contractNo}
                onBlur={(e) =>
                  setHeader((h) => ({ ...h, contractNo: e.target.value.trim() }))
                }
              />
            </O>
            {cau('invoice', 'Hoá đơn', 'Chứng từ thanh toán')}
            <O nhan="Chữ ký giữa phiếu">
              <input
                aria-label="Người ký"
                value={header.signerRole}
                onChange={(e) => setHeader((h) => ({ ...h, signerRole: e.target.value }))}
              />
            </O>
            <O nhan="Chiết khấu" mep lop={coCk ? 'ddm-ck co' : 'ddm-ck'}>
              <OChietKhau
                header={header}
                amount={d.totals.discountAmount}
                onChange={(x) => setHeader((h) => ({ ...h, ...x }))}
              />
            </O>
          </div>
        )}
      </div>
      <DongTin d={d} info={info} mo={mo} onMo={() => setPhu(!mo)} daCo={daCo} />
    </div>
  )
}
