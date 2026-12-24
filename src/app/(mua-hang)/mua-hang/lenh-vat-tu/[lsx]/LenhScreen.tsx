'use client'

import '../vtl.css'
import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { NGUON_HO_SO, tenGonVtl } from '@/lib/vat-tu-theo-lenh'
import { ChiTiet } from '../chi-tiet'
import { useCao } from '../o-luoi'
import { duongBangKe, duongHoSoSp, GOC, lop, nhanTab } from '../vtl.shared'
import { TabNgoai } from './tab-khac'
import { ToKhung } from './to-khung'
import { ToCaLenh } from './to-ca-lenh'
import { ToSanPham } from './to-san-pham'
import { useLenh, type LenhProps } from './useLenh'

/**
 * VẬT TƯ THEO LỆNH · trang THEO DÕI (/mua-hang/lenh-vat-tu/[lsx]) — lối ERP không kit.
 * Bản vẽ 3 duyệt 23/12/2026: https://claude.ai/artifact/C2Y45DeGwmSi9Q1qhqaSgr
 *
 * Câu màn trả lời: sản phẩm này cần gì, đã đặt bao nhiêu, về tới đâu, còn thiếu gì —
 * khi chưa có định mức của Kỹ thuật. Mở lệnh là vào thẳng tờ vật tư của sản phẩm
 * đầu; mỗi sản phẩm một tờ như sheet Excel, sau vạch ngăn là tờ Cả lệnh. "Đơn ngoài
 * bảng kê" là lối phụ ở góc phải đầu trang — ở 1280 có menu thì sáu tờ + Cả lệnh đã
 * chiếm trọn dải tờ. Nút Xuất của bản vẽ chưa gắn — làm cùng bước Excel.
 *
 * Trang này CHỈ XEM (bản vẽ 5, duyệt 23/12/2026:
 * https://claude.ai/artifact/8R1LGi1RVU45A5LKHMQNrQ — chủ dự án: "gộp hết vào 1 trang
 * nhưng các phần đảm nhận công việc khác nhau"). Rà và sửa bảng kê nằm ở trang riêng
 * `bang-ke/`; từ đây có ba lối sang: nút "Bảng kê mua ›" ở đầu trang (lệnh chưa có bảng
 * kê thì là "Lập bảng kê mua ›", chỉ người lập được mới thấy), số "Bảng kê chưa
 * rà" ở dải sản phẩm, và "Sửa ở Bảng kê mua ›" trên dòng đang mở (người sửa được).
 *
 * Số cần từ định mức hồ sơ (24/12/2026): loại vật tư nào bảng kê mua của sản phẩm chưa
 * có dòng thì lấy từ định mức hồ sơ (mọi loại vật tư mua, trừ khung và gỗ) — cùng tờ,
 * cùng cột; dải sản phẩm nói rõ nguồn và trỏ sang hồ sơ.
 *
 * Tờ Khung (24/12/2026): lối phụ thứ hai ở góc phải đầu trang — tổng khung theo quy cách
 * lấy từ bảng chi tiết của Thống kê, dưới là sắt, nhôm đã đặt cho lệnh. Chỉ để tham
 * khảo, không so cần – đặt (`to-khung.tsx`). Lệnh chưa có số cần vẫn mở được tờ này.
 */
// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const CHAN_HO_SO =
  'Đơn nháp không tính vào Đã đặt · Khung, gỗ không lấy số cần từ định mức'
const NHAC_KHUNG =
  'Tổng khung theo quy cách từ bảng chi tiết của Thống kê, và sắt, nhôm đã đặt cho lệnh'

export function LenhScreen(props: LenhProps) {
  const d = useLenh(props)
  const { goc, cao } = useCao()
  const router = useRouterBao()
  const dai = useRef<HTMLDivElement>(null)

  // Lệnh nhiều sản phẩm: tab đang mở phải nằm trong tầm nhìn của dải tab cuộn ngang.
  useEffect(() => {
    dai.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [d.to])

  const i = d.dsLenh.findIndex((l) => l.id === d.lenh.id)
  const truoc = d.dsLenh[i - 1]
  const sau = d.dsLenh[i + 1]
  const nhomLenh: [string, typeof d.dsLenh][] = [
    ['Có bảng kê mua', d.dsLenh.filter((l) => l.coBangKe)],
    ['Số cần theo định mức hồ sơ', d.dsLenh.filter((l) => !l.coBangKe && l.coHoSo)],
    ['Chưa có số cần', d.dsLenh.filter((l) => !l.coBangKe && !l.coHoSo)],
  ]
  // Lệnh chưa có số cần: không có tờ sản phẩm nào để mở — chỉ bày đơn đã đặt.
  const co = d.coTo
  // Có bảng kê mua thật mới có trang Bảng kê mua để sang.
  const coBk = d.lenh.coBangKe
  // Lối sang trang Bảng kê mua: lệnh đã có bảng kê thì ai cũng vào xem được; chưa có thì
  // chỉ người lập được (Cung ứng) mới thấy lối "Lập".
  const loiBk = coBk
    ? 'Bảng kê mua ›'
    : d.duocSua && d.sp.length > 0
      ? 'Lập bảng kê mua ›'
      : null
  const boiCanh = [
    co ? d.tienTo : '',
    `${d.sp.length} sản phẩm`,
    d.vatTu.length === 0
      ? 'chưa có số cần'
      : !coBk
        ? `${d.vatTu.length} vật tư theo định mức hồ sơ`
        : d.soSpHs > 0
          ? `${d.vatTu.length} vật tư · ${d.soSpHs} sản phẩm có dòng theo định mức hồ sơ`
          : `${d.vatTu.length} vật tư trong bảng kê mua`,
    d.dongKhongSp > 0 ? `${d.dongKhongSp} dòng lệnh chưa gắn hồ sơ sản phẩm` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="vtl vtl" ref={goc} style={{ height: cao }}>
      <div className="v-ph">
        <div>
          <div className="crumb">Cung ứng › Vật tư theo lệnh</div>
          <div className="dong">
            <h1 className="an">Vật tư theo lệnh {d.lenh.code}</h1>
            <span className="buoc">
              {truoc ? (
                <Link
                  className="b"
                  href={`${GOC}/${truoc.id}`}
                  aria-label={`Lệnh trước: ${truoc.code}`}
                  title={truoc.code}
                >
                  ‹
                </Link>
              ) : (
                <span className="b tat" aria-hidden>
                  ‹
                </span>
              )}
              <select
                className="sel m"
                value={d.lenh.id}
                aria-label="Chọn lệnh"
                onChange={(e) => router.push(`${GOC}/${e.target.value}`)}
              >
                {nhomLenh.map(
                  ([nhan, ds]) =>
                    ds.length > 0 && (
                      <optgroup key={nhan} label={nhan}>
                        {ds.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.code}
                          </option>
                        ))}
                      </optgroup>
                    ),
                )}
                {i < 0 && <option value={d.lenh.id}>{d.lenh.code}</option>}
              </select>
              {sau ? (
                <Link
                  className="b"
                  href={`${GOC}/${sau.id}`}
                  aria-label={`Lệnh sau: ${sau.code}`}
                  title={sau.code}
                >
                  ›
                </Link>
              ) : (
                <span className="b tat" aria-hidden>
                  ›
                </span>
              )}
            </span>
            <span className="ctx" title={boiCanh}>
              {boiCanh}
            </span>
          </div>
        </div>
        <div className="v-ap">
          <button
            type="button"
            className="b"
            aria-pressed={d.to === 'khung'}
            title={NHAC_KHUNG}
            onClick={() => d.setTo('khung')}
          >
            Khung
            <span className="m">{d.soQuyCach}</span>
          </button>
          {co && (
            <button
              type="button"
              className="b"
              aria-pressed={d.to === 'ngoai'}
              title={
                coBk
                  ? 'Mã có đơn trong lệnh mà bảng kê mua không dòng nào chọn'
                  : 'Mã có đơn trong lệnh mà định mức hồ sơ không dùng'
              }
              onClick={() => d.setTo('ngoai')}
            >
              {coBk ? 'Đơn ngoài bảng kê' : 'Đơn ngoài định mức'}
              <span className="m">{d.ngoai.length}</span>
            </button>
            )}
            {loiBk && (
              <Link
                className="b"
                // Người lập được thì mở đúng tờ đang xem, kể cả tờ chưa có dòng (để lập);
                // người chỉ xem thì chỉ mở tờ đã có bảng kê.
                href={duongBangKe(d.lenh.id, {
                  sp:
                    d.spDang && (d.spDang.soBk > 0 || d.duocSua) ? d.spDang.id : null,
                })}
                title={
                  coBk
                    ? 'Định mức mua, mã kho và việc rà của từng sản phẩm'
                    : 'Lập bảng kê cho loại vật tư mà hồ sơ sản phẩm chưa có định mức'
                }
              >
                {loiBk}
              </Link>
            )}
        </div>
      </div>

      <div className="v-tabs" role="tablist" aria-label="Tờ vật tư">
        <div
          className="cuon"
          role="presentation"
          ref={dai}
          onWheel={(e) => {
            if (e.deltaY) e.currentTarget.scrollLeft += e.deltaY
          }}
        >
          {!co && (
            <button
              type="button"
              role="tab"
              className="v-tab khac"
              aria-selected={d.to !== 'khung'}
              onClick={() => d.setTo('ngoai')}
            >
              Đơn đã đặt cho lệnh
              <span className="th">{d.ngoai.length}</span>
            </button>
          )}
          {co &&
            d.sp.map((s) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                className="v-tab"
                aria-selected={d.to === s.id}
                title={`${s.ten} · ${s.code}`}
                onClick={() => d.setTo(s.id)}
              >
                <span className="tn">{tenGonVtl(s.ten, d.tienTo)}</span>
                <span className={lop('th', s.soDong === 0 && 'z')}>
                  {nhanTab({ tong: s.soDong, thieu: s.thieu, khongSo: s.loc.khong_so })}
                </span>
              </button>
            ))}
        </div>
        {co && <span className="ngan" aria-hidden />}
        {co && (
          <button
            type="button"
            role="tab"
            className="v-tab khac"
            aria-selected={d.to === 'lenh'}
            title="Mỗi vật tư một dòng, cộng mọi sản phẩm của lệnh"
            onClick={() => d.setTo('lenh')}
          >
            Cả lệnh
            <span className="th">
              {nhanTab({
                tong: d.vatTu.length,
                thieu: d.demLenh.thieu,
                khongSo: d.demLenh.loc.khong_so,
              })}
            </span>
          </button>
        )}
      </div>

      {d.to === 'khung' && <ToKhung d={d} />}
      {co && d.laSp && <ToSanPham d={d} />}
      {co && d.to === 'lenh' && <ToCaLenh d={d} />}
      {d.to !== 'khung' && (!co || d.to === 'ngoai') && <TabNgoai d={d} />}

      {d.vtChon && (
        <ChiTiet
          v={d.vtChon}
          dong={d.dongChon}
          tienTo={d.tienTo}
          onDong={() => d.setChon(null)}
          thanh={
            d.dongChon?.nguonLoai === NGUON_HO_SO ? (
              <Link
                className="b"
                href={duongHoSoSp(d.dongChon.sp_id)}
                title="Định mức và mã kho của dòng này khai ở hồ sơ sản phẩm"
              >
                Hồ sơ sản phẩm ›
              </Link>
            ) : d.dongChon && d.duocSua ? (
              <Link
                className="b pc"
                href={duongBangKe(d.lenh.id, {
                  sp: d.dongChon.sp_id,
                  dong: d.dongChon.id,
                })}
              >
                Sửa ở Bảng kê mua ›
              </Link>
            ) : null
          }
        />
      )}

      <div className="v-st" aria-live="polite">
        <span>{`Số đặt, số về, tồn kho tới ${d.capNhat}`}</span>
        <span className="l">
          {d.soSpHs > 0 ? CHAN_HO_SO : 'Đơn nháp không tính vào Đã đặt'}
        </span>
      </div>
    </div>
  )
}
