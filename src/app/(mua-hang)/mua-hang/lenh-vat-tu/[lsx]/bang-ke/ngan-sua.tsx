'use client'

import { useId, useRef } from 'react'
import {
  cauApChung,
  chuOQuyDoi,
  chuRa,
  gioGonVn,
  LY_DO_KHONG_SO,
  truongCua,
  type OKey,
} from '@/lib/bang-ke-mua-sua'
import { soVtl, tenGonVtl, type VtlDong, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'
import { PhepTinh } from '../../chi-tiet'
import { dvtGon, lop } from '../../vtl.shared'
import { CotDong, CotMa, type ViecO } from './cot-dong'
import type { BangKeCtx } from './useBangKe'

/**
 * RÀ VÀ SỬA một dòng trên trang BẢNG KÊ MUA. Ô nhập theo bản vẽ 4
 * (https://claude.ai/artifact/YCSJMgNZsrT3TeKCmXfFbg), chỗ đứng theo bản vẽ 5 (duyệt
 * 23/12/2026: https://claude.ai/artifact/8R1LGi1RVU45A5LKHMQNrQ) — rời trang Theo dõi
 * sang trang riêng. Ba mảnh của ngăn dưới lưới:
 *
 *   ThanhRa  — dấu "đã rà" + nút Sửa / Đã rà trên thanh của ngăn xem
 *   BaoNgan  — câu báo ngay dưới thanh: lỗi lúc ghi, lý do chưa lưu được
 *   NganSua  — ngăn ở chế độ sửa: dòng bảng kê · mã vật tư · số cần của lệnh
 *
 * Cột "Dòng bảng kê" là ô nhập (tên, quy cách, định mức, đơn vị, không so, ghi chú);
 * cột "Mã vật tư" gắn / bỏ mã và khai quy đổi — hai cột này dùng chung với ngăn Thêm vật
 * tư (`cot-dong.tsx`); cột "Số cần của lệnh" tính lại theo số đang gõ (số đang lưu ghi
 * ngay bên dưới) và DỪNG ở số cần — đặt và về xem ở trang Theo dõi. Mọi luật đọc ô, câu
 * chặn, câu "đổi gì" nằm ở `lib/bang-ke-mua-sua` — file này chỉ bày.
 *
 * XOÁ DÒNG (bước 3, Q7): liên kết ở chân cột "Dòng bảng kê"; bấm thì thanh hỏi lại hiện
 * ngay dưới thanh của ngăn — xoá gì, số cần của lệnh giảm bao nhiêu — rồi mới xoá. Nhật
 * ký giữ nội dung dòng đã xoá. Nút gắn lớp `pc`: khổ điện thoại chỉ xem nên ẩn.
 */

export function ThanhRa({ d, dong }: { d: BangKeCtx; dong: VtlDong }) {
  // Phần sau dấu chấm giữa mang lớp `pc`: khổ điện thoại chỉ giữ "✓ Đã rà" / "chưa rà"
  // để tên vật tư còn chỗ — ai rà, lúc nào đã có ở khối Lịch sử sửa.
  const ai = [dong.raBoi, gioGonVn(dong.raLuc)].filter(Boolean).join(' ')
  const dau = dong.daRa ? (
    <span className="ra">
      {'✓ Đã rà'}
      {ai && <span className="pc">{` · ${ai}`}</span>}
    </span>
  ) : (
    <span className="l cr">
      {'chưa rà'}
      {!d.duocSua && <span className="pc">{' · chỉ xem, Cung ứng sửa bảng kê'}</span>}
    </span>
  )
  if (!d.duocSua) return dau
  return (
    <>
      {dau}
      {dong.daRa && (
        <button type="button" className="b pc" disabled={d.ban} onClick={d.boRa}>
          Bỏ đã rà
        </button>
      )}
      <button type="button" className="b pc" disabled={d.ban} onClick={d.moSua}>
        Sửa
      </button>
      {!dong.daRa && (
        <button
          type="button"
          className="b nhan pc"
          disabled={d.ban}
          onClick={d.daRaNhanh}
        >
          {d.dongKe ? '✓ Đã rà, sang dòng kế' : '✓ Đã rà'}
        </button>
      )}
    </>
  )
}

export function BaoNgan({ d }: { d: BangKeCtx }) {
  const b = d.bao
  if (!b || b.id !== d.dongChon?.id) return null
  return (
    <div className={lop('v-chan', b.kieu === 'nhe' && 'nhe')} role="alert">
      <span>{b.chu}</span>
      {b.taiLai && (
        <button type="button" className="lk" disabled={d.ban} onClick={d.taiLai}>
          {d.dangSua ? 'Tải bản mới rồi sửa lại' : 'Tải bản mới'}
        </button>
      )}
    </div>
  )
}

/** Số cần đang lưu, kèm đơn vị — vế "Đang lưu" dưới bản xem trước. */
const canLuu = (v: VtlVatTu) =>
  v.can == null ? 'không so' : [soVtl(v.can), dvtGon(v)].filter(Boolean).join(' ')

export function NganSua({ d, dong, v }: { d: BangKeCtx; dong: VtlDong; v: VtlVatTu }) {
  const khung = useRef<HTMLDivElement>(null)
  const uid = useId()
  const n = d.nhapDang
  const doi = d.doiMa
  const dt = d.doiTruong
  if (!n || !doi || !dt) return null

  const o = n.o
  const truoc = truongCua(dong)
  const goiY = new Set(dong.ma.filter((m) => m.goiY).map((m) => m.id))
  const chuDoi = [...dt.chu, ...doi.chu]
  const coDoi = chuDoi.length > 0 || chuRa(dong.daRa, n.daRa) != null
  const luuDuoc = coDoi && d.chan.length === 0
  // Dòng của các sản phẩm khác (hoặc dòng khác cùng sản phẩm) gom chung vật tư này.
  const khac = v.phepTinh.filter((x) => x.need_id !== dong.id)
  const tenSp = [...new Set(v.phepTinh.map((x) => tenGonVtl(x.sp_ten, d.tienTo)))]
  const viecChung = cauApChung({
    gan: doi.gan.length,
    go: doi.go.length,
    truong: d.truongChung,
  })
  const aiHoi = [...new Set(v.hoi.map((h) => h.ai).filter(Boolean))]
  const sp = d.spDang
  const tenSpDang = sp ? tenGonVtl(sp.ten, d.tienTo) : ''
  const boiCanh = [tenSpDang, dong.nhom, dong.ten].filter(Boolean).join(' · ')
  const dsLyDo = [
    ...(truoc.khongSo && !(LY_DO_KHONG_SO as readonly string[]).includes(truoc.khongSo)
      ? [truoc.khongSo]
      : []),
    ...LY_DO_KHONG_SO,
  ]
  const x = d.xemTruoc
  const dangLuu = x
    ? v.phepTinh.length === 1
      ? `Đang lưu: cần ${canLuu(v)}`
      : `Đang lưu: ${tenSpDang} ${dong.canSp == null ? 'chưa có số' : soVtl(dong.canSp)} · cả lệnh ${canLuu(v)}`
    : null
  const cauXoa = d.hoiXoa === dong.id ? d.cauXoa : null

  /** Ô vừa đổi so với bản đang lưu viền xanh; ô đang bị câu chặn chỉ tới viền đỏ. */
  const viec: ViecO = {
    o,
    doi: dt.doi,
    saiO: d.chanBay?.o ?? null,
    datO: d.datO,
    roiO: d.roiO,
  }
  const toi = (k: OKey) =>
    khung.current?.querySelector<HTMLElement>(`[data-o="${k}"]`)?.focus()
  const bamLuu = () => {
    d.luuSua()
    if (d.chan.length > 0) toi(d.chan[0].o)
  }

  return (
    <>
      <div className="v-cth">
        <b>Sửa dòng bảng kê</b>
        <span className="l" title={boiCanh}>
          {boiCanh}
        </span>
        <span className="day" />
        {chuDoi.length > 0 && (
          <span className="doi" title={chuDoi.join(' · ')}>
            {chuDoi.join(' · ')}
          </span>
        )}
        <label className="tk">
          <input
            type="checkbox"
            checked={n.daRa}
            onChange={(e) => d.datDaRa(e.target.checked)}
          />
          Đã rà
        </label>
        <button
          type="button"
          className={lop('b', luuDuoc ? 'chinh' : 'khoa')}
          aria-disabled={!luuDuoc || undefined}
          disabled={d.ban}
          onClick={bamLuu}
        >
          Lưu
        </button>
        <button type="button" className="b" disabled={d.ban} onClick={d.huySua}>
          Huỷ
        </button>
      </div>
      {cauXoa ? (
        <div className="v-cth xn" role="alertdialog" aria-label="Xác nhận xoá dòng">
          <b className="ten" title={cauXoa.hoi}>
            {cauXoa.hoi}
          </b>
          <span className="l">
            {cauXoa.dau}
            {cauXoa.so && <span className="m">{cauXoa.so}</span>}
            {cauXoa.duoi}
          </span>
          <span className="day" />
          <button
            type="button"
            className="b chinh"
            disabled={d.ban}
            onClick={() => void d.xoaDong()}
          >
            Xoá dòng
          </button>
          <button type="button" className="b" disabled={d.ban} onClick={d.thoiXoa}>
            Không xoá
          </button>
        </div>
      ) : d.bao?.id === dong.id ? (
        <BaoNgan d={d} />
      ) : (
        d.chanBay && (
          <div className="v-chan" role="alert">
            <button type="button" className="lk" onClick={() => toi(d.chanBay!.o)}>
              {d.chanBay.chu}
            </button>
          </div>
        )
      )}
      <div className="v-ctw">
        <div className="v-ct sua" ref={khung}>
          <CotDong
            uid={uid}
            viec={viec}
            dsLyDo={dsLyDo}
            chan={
              sp && (
                <div className="v-fc">
                  <span className="l">
                    {'Áp cho '}
                    <span className="m">{sp.code}</span>
                    {' ở mọi lệnh'}
                  </span>
                  <button
                    type="button"
                    className="lk xoa pc"
                    disabled={d.ban}
                    onClick={d.hoiXoaDong}
                  >
                    Xoá dòng
                  </button>
                </div>
              )
            }
          />

          <CotMa
            uid={uid}
            viec={viec}
            ma={d.maNhap}
            goiY={goiY}
            dat={d.datTheoMa}
            qd={d.oQd}
            chuQd={chuOQuyDoi(o, truoc)}
            onGan={d.ganMa}
            onBo={d.boMa}
          >
            {khac.length > 0 && (
              <>
                <label className="tk dung">
                  <input
                    type="checkbox"
                    checked={n.apChung}
                    onChange={(e) => d.datApChung(e.target.checked)}
                  />
                  <span>
                    {`${viecChung} cả `}
                    <b>{v.soSp > 1 ? v.soSp : v.soDong}</b>
                    {v.soSp > 1 ? ' sản phẩm dùng vật tư này' : ' dòng cùng vật tư này'}
                  </span>
                </label>
                {v.soSp > 1 && <div className="ghi2 l thut">{tenSp.join(' · ')}</div>}
              </>
            )}
          </CotMa>

          <div>
            <div className="cap">
              Số cần của lệnh <span className="m">{d.lenh.code}</span>
            </div>
            <PhepTinh v={x ?? v} dong={dong} tienTo={d.tienTo} chiCan />
            {dangLuu && <div className="ghi2 l">{dangLuu}</div>}
            {v.hoi.length > 0 && (
              <>
                <div className="cap them">{['Cần hỏi', ...aiHoi].join(' · ')}</div>
                {v.hoi.map((h) => (
                  <div key={h.cau} className="ghi2 sat">
                    {h.cau}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
