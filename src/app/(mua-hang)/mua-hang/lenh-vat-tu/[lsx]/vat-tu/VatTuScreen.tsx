'use client'

import '../../vtl.css'
import Link from 'next/link'
import { useState } from 'react'
import { useRouterBao } from '@/lib/tai-trang'
import { soVtl } from '@/lib/vat-tu-theo-lenh'
import { ThanhCheDo, ThanhDon, ThanhViec, useCao, usePhimLuoi } from '../../o-luoi'
import {
  duongBangKe,
  duongExcel,
  duongHoSoSp,
  duongIn,
  duongVatTu,
  GOC,
} from '../../vtl.shared'
import { TabNgoai } from '../tab-khac'
import { DaiGanMa } from './gan-ma'
import { DaiHenLai } from './hen-lai'
import { DaiKhongDatNhieu } from './khong-dat-nhieu'
import { LuoiCanDat } from './luoi-can-dat'
import { LuoiHangVe } from './luoi-hang-ve'
import { LuoiVatTu } from './luoi-vat-tu'
import { ghiVuaMo, useVatTu, type VatTuCtx, type VatTuProps } from './useVatTu'

/**
 * VẬT TƯ THEO LỆNH · màn ② VẬT TƯ CỦA SẢN PHẨM (/mua-hang/lenh-vat-tu/[lsx]/vat-tu) —
 * CSS riêng của khu, không kit. Bản vẽ 7 duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB
 *
 * Câu màn trả lời: sản phẩm này (hay cả lệnh) còn vật tư nào phải đặt, cái nào đang chờ
 * về, cái nào trễ hẹn. Mỗi vật tư một hàng; chọn sản phẩm bằng ô ‹ › ở đầu trang (sản
 * phẩm của lệnh, rồi Cả lệnh, rồi đơn ngoài bảng kê). Đơn mua và phiếu nhập của một vật
 * tư KHÔNG bày ở đây — bấm hàng mở trang riêng của vật tư đó (màn ③).
 *
 * Bản rà 8 bước 1 (duyệt 25/12/2026): ô lọc "Chưa gắn mã" đứng riêng — dòng chưa có mã kho
 * chưa dò được đơn, không tính là còn phải đặt; ô "Còn phải đặt" mở thêm hàng VIỆC (đặt
 * thêm · gửi đơn nháp · xem tồn kho), ba số cộng lại bằng số của ô.
 *
 * Bản rà 8 bước 3 (duyệt 25/12/2026): BỐN CHẾ ĐỘ XEM thay dải ô tình trạng — Cần đặt (việc
 * lên đơn: thiếu %, việc, nhà cung cấp gần nhất) · Gắn mã · Hàng về (việc đôn hàng: mỗi vật
 * tư trên mỗi đơn còn chưa về là một dòng, gom theo nhà cung cấp, trễ nhiều nhất trước) ·
 * Tất cả (bộ cột theo dõi đầy đủ; các ô tình trạng còn lại nằm trong một ô chọn). Mỗi chế
 * độ một lưới riêng; bấm tiêu đề cột để xếp; máy nhớ chế độ đang dùng (`lib/che-do-vat-tu`).
 *
 * Việc làm được từ màn này: tick dòng rồi "Đặt thêm" — mở trang Soạn đơn mua đã điền
 * sẵn lệnh, mã và số còn thiếu; và "Gắn mã" ở ô Mã của hàng chưa có mã (bản rà 8 bước 2,
 * duyệt 25/12/2026 — `gan-ma.tsx`, ghi qua đường lưu của Bảng kê mua). Rà, sửa định mức,
 * khai quy đổi, gắn riêng từng dòng vẫn là việc của trang Bảng kê mua.
 *
 * Bản rà 8 bước 4–8 (26/12/2026): ô "Người mua" lọc phần của một người ở mọi chế độ (lấy
 * từ người phụ trách đơn, không có bảng phân công); ở Hàng về mỗi hàng có nút "Hẹn lại" —
 * ghi ngày hẹn mới + lý do bằng đường dời hẹn của trang đơn (`hen-lai.tsx`); tick nhiều
 * hàng rồi "Không phải đặt" với một lý do (`khong-dat-nhieu.tsx`), ô lọc "Tồn kho đủ bù";
 * bàn phím ↑ ↓ Space Enter / trên lưới (`usePhimLuoi`).
 *
 * Thay cho dải tab "mỗi sản phẩm một tờ" + ngăn chi tiết dưới lưới của bản vẽ 3 / 5
 * (chủ dự án 25/12/2026: "cứ gom hết vào 1 màn", "thiếu tính năng đi kèm").
 *
 * Sắt, nhôm KHÔNG có tờ riêng (24/12/2026): khung không lấy số cần từ định mức, nên sắt,
 * nhôm đã đặt nằm trong "Đơn ngoài bảng kê" như mọi mã khác. Đừng dựng lại.
 */
// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const CHAN = 'Đơn nháp không tính vào Đã đặt · Khung, gỗ không lấy số cần từ định mức'
const CHAN_VE =
  'Chỉ đơn đã gửi của vật tư có số cần · đơn của mã ngoài bảng kê xem ở Đơn mua & lịch về'
const GOI_DON_MUA =
  'Mọi đơn mua của lệnh: trạng thái, ngày hẹn, đã về — gồm cả đơn của mã ngoài bảng kê'
const PHIM = '↑ ↓ chọn hàng · Space tick · Enter mở · / tìm'
const PHIM_VE = '↑ ↓ chọn hàng · Enter mở · / tìm'
const PHIM_GOI = 'Phím tắt trên lưới'
const CHUA_CHON =
  'Chưa chọn dòng nào. Tick ô đầu hàng của vật tư cần đặt (hoặc ô trên tiêu đề để chọn cả các dòng đang bày), rồi bấm Đặt thêm.'
const CHUA_MA =
  'Vật tư chưa gắn mã kho thì chưa dò được đơn mua — chưa biết đã đặt hay chưa.'
const CHUA_MA_SUA =
  'Chưa gắn mã kho thì chưa dò được đơn mua — bấm Gắn mã ở cột Mã để gắn ngay tại đây.'
const RONG_SP = 'Sản phẩm chưa có bảng kê mua. Xem số đặt và số về của lệnh ở '
const RONG_LAP = 'Lập bảng kê mua cho sản phẩm này ›'
const RONG_HS_TRONG = 'Sản phẩm chưa có bảng kê mua, hồ sơ cũng chưa có định mức'
const RONG_HS_KHAC = 'Định mức hồ sơ của sản phẩm mới có khung, gỗ, chưa có vật tư mua'
const RONG_HS_TIEP =
  'Số cần hiện khi hồ sơ sản phẩm có định mức vật tư mua hoặc khi có bảng kê mua. Số đặt và số về của lệnh ở '

export function VatTuScreen(props: VatTuProps) {
  const d = useVatTu(props)
  const router = useRouterBao()
  const { goc, cao } = useCao()
  const [hoi, setHoi] = useState(false)

  const coBk = d.lenh.coBangKe
  const sp = d.spDang
  const tenNgoai = !d.coTo
    ? 'Đơn đã đặt cho lệnh'
    : coBk
      ? 'Đơn ngoài bảng kê'
      : 'Đơn ngoài định mức'
  const tieuDe = sp ? sp.ten : d.to === 'lenh' ? 'cả lệnh' : tenNgoai
  const soHs = sp ? sp.soDong - sp.soBk : 0
  const boiCanh = (
    sp
      ? [
          sp.code,
          sp.maKhach ? `mã khách ${sp.maKhach}` : '',
          `phải làm ${soVtl(sp.sl)}${sp.dvt ? ` ${sp.dvt.toLowerCase()}` : ''}`,
          `${sp.soDong} vật tư`,
          soHs > 0 ? `${soHs} dòng theo định mức hồ sơ` : '',
        ]
      : d.to === 'lenh'
        ? [`${d.sp.length} sản phẩm`, `${d.vatTu.length} vật tư, cộng mọi sản phẩm`]
        : [
            `${d.ngoai.length} mã`,
            coBk
              ? 'có đơn trong lệnh, không nằm trong bảng kê mua'
              : 'đã có đơn cho lệnh',
          ]
  )
    .filter(Boolean)
    .join(' · ')
  // Lối sang trang Bảng kê mua: lệnh đã có bảng kê thì ai cũng vào xem được; chưa có thì
  // chỉ người lập được (Cung ứng) mới thấy lối "Lập".
  const loiBk = coBk
    ? 'Bảng kê mua ›'
    : d.duocSua && d.sp.length > 0
      ? 'Lập bảng kê mua ›'
      : null
  const coLuoi = d.to !== 'ngoai' && d.coTo && (!sp || sp.soDong > 0)
  const ve = d.cheDo === 've'
  usePhimLuoi({
    bat: coLuoi,
    ids: d.idBay,
    tro: d.phim,
    tuDau: d.phimDau,
    setTro: d.setPhim,
    mo: (id) => {
      const v = d.vatTuCuaHang(id)
      if (!v) return
      ghiVuaMo(d.lenh.id, v.key)
      router.push(duongVatTu(d.lenh.id, v.key, d.locUrl))
    },
    tick:
      d.duocSua && !ve
        ? (id) => {
            const v = d.vatTuCuaHang(id)
            if (v) d.doiTick(v.key)
          }
        : undefined,
  })

  return (
    <div className="vtl vtl" ref={goc} style={{ height: cao }}>
      <div className="v-ph">
        <div>
          <div className="crumb">
            {'Cung ứng › Vật tư theo lệnh › '}
            <Link href={`${GOC}/${d.lenh.id}`} title="Tổng quan vật tư của lệnh">
              {d.lenh.code}
            </Link>
            {' › Vật tư'}
          </div>
          <div className="dong">
            <h1 className="an">{`Vật tư của ${tieuDe} — lệnh ${d.lenh.code}`}</h1>
            <ChonSp d={d} tenNgoai={tenNgoai} />
            <span className="ctx" title={boiCanh}>
              {boiCanh}
            </span>
          </div>
        </div>
        <div className="v-ap">
          {d.duocSua &&
            coLuoi &&
            !ve &&
            (d.duongDat ? (
              <Link
                className="b chinh pc"
                href={d.duongDat}
                title="Mở trang Soạn đơn mua, điền sẵn lệnh, mã và số còn thiếu của các dòng đã chọn"
              >
                {`Đặt thêm ${d.datDuoc.length} dòng`}
              </Link>
            ) : (
              <button
                type="button"
                className="b khoa pc"
                aria-disabled
                onClick={() => setHoi(true)}
              >
                Đặt thêm
              </button>
            ))}
          <a
            className="b"
            href={coLuoi ? duongExcel(d.lenh.id, d.locUrl) : duongExcel(d.lenh.id)}
            download
            title={
              coLuoi
                ? 'Tải file Excel của đúng những hàng đang bày (chế độ và bộ lọc đang chọn). Bản đủ của cả lệnh tải ở màn Tổng quan'
                : 'Tải file Excel của cả lệnh: tờ Cả lệnh, mỗi sản phẩm một tờ, đơn ngoài bảng kê'
            }
          >
            Excel
          </a>
          {coLuoi && (
            <a
              className="b pc"
              href={duongIn(d.lenh.id, d.locUrl)}
              target="_blank"
              rel="noreferrer"
              title={
                ve
                  ? 'Mở trang in danh sách đôn hàng: đúng những dòng đang bày, gom theo nhà cung cấp, kèm ghi chú mới nhất'
                  : 'Mở trang in bảng họp: đúng những hàng đang bày, kèm ghi chú mới nhất và chỗ viết tay'
              }
            >
              In
            </a>
          )}
          {coLuoi && ve && (
            <Link
              className="b"
              href={`/mua-hang/yeu-cau/${d.lenh.id}`}
              title={GOI_DON_MUA}
            >
              Đơn mua & lịch về ›
            </Link>
          )}
          {sp?.hs && soHs > 0 && (
            <Link
              className="b"
              href={duongHoSoSp(sp.id)}
              title="Định mức vật tư mua khai ở hồ sơ sản phẩm"
            >
              Hồ sơ ›
            </Link>
          )}
          {loiBk && (
            <Link
              className="b"
              // Người lập được thì mở đúng sản phẩm đang xem, kể cả chưa có dòng (để lập);
              // người chỉ xem thì chỉ mở sản phẩm đã có bảng kê.
              href={duongBangKe(d.lenh.id, {
                sp: sp && (sp.soBk > 0 || d.duocSua) ? sp.id : null,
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

      {coLuoi && (
        <ThanhCheDo
          cheDo={d.cheDo}
          setCheDo={d.setCheDo}
          dem={{
            dat: d.dem.loc.con,
            ma: d.dem.loc.chua_ma,
            ve: d.demVe.vatTu,
            tat: d.hang.length,
          }}
          xem={d.xem}
          setXem={d.setXem}
          demLoc={d.dem.loc}
          nhom={d.nhom}
          setNhom={d.setNhom}
          dsNhom={d.dsNhom}
          q={d.q}
          setQ={d.setQ}
          nhanTim="Tìm mã, tên, số đơn, nhà cung cấp"
          tre={
            d.cheDo === 'tat'
              ? { bat: d.tre, n: d.soTre, doi: () => d.setTre(!d.tre) }
              : undefined
          }
          mua={{ chon: d.mua, ds: d.dsMua, doi: d.setMua }}
          duBu={
            d.cheDo === 'dat'
              ? { bat: d.duBu, n: d.dem.duBu, doi: () => d.setDuBu(!d.duBu) }
              : undefined
          }
        />
      )}
      {coLuoi && ve && d.demVe.don > 0 && (
        <ThanhDon hen={d.henLoc} setHen={d.setHenLoc} dem={d.demVe} />
      )}
      {coLuoi && d.cheDo === 'dat' && d.dem.loc.con > 0 && (
        <ThanhViec
          viec={d.viec}
          setViec={d.setViec}
          dem={d.dem.viec}
          tong={d.dem.loc.con}
        />
      )}
      {coLuoi && d.cheDo === 'ma' && d.dem.loc.chua_ma > 0 && (
        <div className="v-chon" role="note">
          <span>{d.duocSua ? CHUA_MA_SUA : CHUA_MA}</span>
          {d.dongChuaMa.n > 0 && (
            <Link
              className="lk"
              href={duongBangKe(d.lenh.id, { sp: d.dongChuaMa.sp, ra: 'chua_ma' })}
              title="Mở trang Bảng kê mua, ô lọc Chưa có mã — gắn mã riêng từng dòng, khai quy đổi"
            >
              {/* Không kèm số: ô lọc bên đó đếm DÒNG bảng kê (gồm cả dòng không so được),
                  khác số vật tư của ô này — hai số cạnh nhau cho một việc là gây ngờ. */}
              {d.duocSua ? 'Bảng kê mua ›' : 'Gắn mã ở Bảng kê mua ›'}
            </Link>
          )}
        </div>
      )}

      {coLuoi && !ve && (
        <DaiGanMa g={d.gm} lenhId={d.lenh.id} datTheoMa={d.datTheoMa} locUrl={d.locUrl} />
      )}
      {coLuoi && ve && <DaiHenLai h={d.hl} />}
      {coLuoi && !ve && <DaiKhongDatNhieu k={d.kdn} />}
      {coLuoi && !ve && d.chon.length > 0 && !d.kdn.mo && (
        <div className="v-chon" role="status">
          <span>
            {'Đã chọn '}
            <b>{d.chon.length}</b>
            {' vật tư · '}
            <b>{d.datDuoc.length}</b>
            {' đặt thêm được'}
          </span>
          {d.khongDat.length > 0 && (
            <span
              className="kd"
              title={d.khongDat.map((k) => `${k.v.ten}: ${k.lyDo}`).join('\n')}
            >
              {`${d.khongDat.length} không đặt được — ${d.khongDat[0].v.ten}: ${d.khongDat[0].lyDo}`}
              {d.khongDat.length > 1 ? ` (+${d.khongDat.length - 1})` : ''}
            </span>
          )}
          <span className="day" />
          {d.kdn.duoc.length > 0 && (
            <button
              type="button"
              className="lk"
              onClick={d.kdn.moRa}
              title="Lệnh này không phải đặt các vật tư đã chọn (dùng tồn kho, khách cấp…) — ghi một lý do cho cả loạt"
            >
              {`Không phải đặt ${d.kdn.duoc.length} vật tư`}
            </button>
          )}
          <button type="button" className="lk" onClick={d.boTick}>
            Bỏ chọn
          </button>
        </div>
      )}
      {coLuoi && !ve && hoi && d.chon.length === 0 && (
        <div className="v-chon vuong" role="alert">
          <span>{CHUA_CHON}</span>
          <span className="day" />
          <button type="button" className="lk" onClick={() => setHoi(false)}>
            Đã hiểu
          </button>
        </div>
      )}

      {coLuoi &&
        (ve ? (
          <LuoiHangVe d={d} />
        ) : d.cheDo === 'dat' ? (
          <LuoiCanDat d={d} />
        ) : (
          <LuoiVatTu d={d} />
        ))}
      {d.to !== 'ngoai' && d.coTo && sp && sp.soDong === 0 && <SpRong d={d} />}
      {(d.to === 'ngoai' || !d.coTo) && <TabNgoai d={d} />}

      <div className="v-st" aria-live="polite">
        <span>{`Số đặt, số về, tồn kho tới ${d.capNhat}`}</span>
        <span className="l">{coLuoi && ve ? CHAN_VE : CHAN}</span>
        {coLuoi && (
          <span className="l pc phim" title={PHIM_GOI}>
            {ve || !d.duocSua ? PHIM_VE : PHIM}
          </span>
        )}
      </div>
    </div>
  )
}

/** Ô chọn đang xem gì: ‹ [sản phẩm | Cả lệnh | đơn ngoài bảng kê] › + vị trí "2/6". */
function ChonSp({ d, tenNgoai }: { d: VatTuCtx; tenNgoai: string }) {
  // Lệnh chưa có số cần: không có gì để chọn ngoài danh sách đơn đã đặt.
  const ds = d.coTo ? [...d.sp.map((s) => s.id), 'lenh', 'ngoai'] : ['ngoai']
  const i = ds.indexOf(d.coTo ? d.to : 'ngoai')
  const truoc = ds[i - 1]
  const sau = ds[i + 1]
  const iSp = d.sp.findIndex((s) => s.id === d.to)
  const nut = (den: string | undefined, nhan: string, chu: string) =>
    den ? (
      <button type="button" className="b" aria-label={nhan} onClick={() => d.setTo(den)}>
        {chu}
      </button>
    ) : (
      <span className="b tat" aria-hidden>
        {chu}
      </span>
    )
  return (
    <>
      <span className="buoc">
        {nut(truoc, 'Sản phẩm trước', '‹')}
        <select
          className="sel"
          value={d.coTo ? d.to : 'ngoai'}
          aria-label="Chọn sản phẩm"
          onChange={(e) => d.setTo(e.target.value)}
        >
          {d.coTo && (
            <optgroup label="Sản phẩm">
              {d.spCua.map((s, k) => (
                <option key={s.id} value={s.id}>
                  {d.tenGon[k]}
                  {/* Đang lọc người mua thì số là của người đó; "chưa có số cần" xét trên cả sản phẩm. */}
                  {(s.soDongGoc ?? s.soDong) === 0
                    ? ' · chưa có số cần'
                    : s.loc.con > 0
                      ? ` · ${s.loc.con} còn phải đặt`
                      : s.loc.chua_ma > 0
                        ? ` · ${s.loc.chua_ma} chưa gắn mã`
                        : ''}
                </option>
              ))}
            </optgroup>
          )}
          {d.coTo && <option value="lenh">{`Cả lệnh · ${d.vatTu.length} vật tư`}</option>}
          <option value="ngoai">{`${tenNgoai} · ${d.ngoai.length} mã`}</option>
        </select>
        {nut(sau, 'Sản phẩm sau', '›')}
      </span>
      {iSp >= 0 && <span className="vt-tt m">{`${iSp + 1}/${d.sp.length}`}</span>}
    </>
  )
}

/** Sản phẩm chưa có số cần: nói vì sao và việc làm tiếp. */
function SpRong({ d }: { d: VatTuCtx }) {
  const sp = d.spDang!
  const den = d.vatTu.length > 0 ? 'lenh' : 'ngoai'
  return (
    <div className="v-luoi">
      <div className="v-rong">
        <div className="ly">
          {!sp.hs
            ? 'Sản phẩm này chưa có bảng kê mua'
            : sp.hs.tong === 0
              ? RONG_HS_TRONG
              : RONG_HS_KHAC}
        </div>
        <div>
          {sp.hs ? RONG_HS_TIEP : RONG_SP}
          <button type="button" className="lk" onClick={() => d.setTo(den)}>
            {den === 'lenh'
              ? 'Cả lệnh'
              : d.lenh.coBangKe
                ? 'Đơn ngoài bảng kê'
                : 'Đơn đã đặt cho lệnh'}
          </button>
          .
        </div>
        {sp.hs && (
          <div>
            <Link className="lk" href={duongHoSoSp(sp.id)}>
              {sp.hs.tong > 0
                ? `Hồ sơ sản phẩm · ${sp.hs.tong} dòng định mức ›`
                : 'Hồ sơ sản phẩm ›'}
            </Link>
          </div>
        )}
        {d.duocSua && (
          <div>
            <Link className="lk" href={duongBangKe(d.lenh.id, { sp: sp.id })}>
              {RONG_LAP}
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
