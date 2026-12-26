'use client'

import '../vtl.css'
import Link from 'next/link'
import { useEffect, type CSSProperties } from 'react'
import type { DemVe } from '@/lib/che-do-vat-tu'
import { CHUA_AI, type NguoiDem } from '@/lib/nguoi-mua-vat-tu'
import { useRouterBao } from '@/lib/tai-trang'
import {
  mucCuaO,
  type DemNhom,
  type TongQuanVtl,
  type TqHang,
} from '@/lib/tong-quan-vat-tu'
import { soVtl, tenTabVtl, VTL_VIEC_LABEL } from '@/lib/vat-tu-theo-lenh'
import { ChonLenh } from '../chon-lenh'
import { ChonNguoiMua, useCao } from '../o-luoi'
import {
  duongBangKe,
  duongExcel,
  duongHoSoSp,
  duongIn,
  duongTo as duongToGoc,
  GOC,
  lop,
  type LenhGon,
  type LocUrl,
} from '../vtl.shared'
import { xoaVuaMo } from './vat-tu/useVatTu'

/**
 * VẬT TƯ THEO LỆNH · màn ① TỔNG QUAN (/mua-hang/lenh-vat-tu/[lsx]) — CSS riêng của khu
 * (`vtl.css`, mục 10). Bản vẽ 7 duyệt 25/12/2026:
 * https://claude.ai/artifact/SG827M6sMpvVXvLqBXEBpB
 *
 * Câu màn trả lời: sản phẩm nào còn vướng vật tư, vướng ở nhóm nào. Ba phần:
 *   · dải SÁU Ô VIỆC (bản rà 8 bước 1, duyệt 25/12/2026:
 *     https://claude.ai/artifact/MX2ddoNwuoPuRqWy1Gnraj) — "còn phải đặt" tách theo việc
 *     của người mua: Đặt thêm · Gửi đơn nháp · Xem tồn kho (ba số cộng lại bằng ô Còn phải
 *     đặt của hàng Cả lệnh) · Gắn mã (vật tư chưa có mã kho, chưa dò được đơn) · hai ô đơn
 *     mua Trễ hẹn · Chưa ghi hẹn (bản rà 8 bước 3: đơn đã gửi còn hàng chưa về của vật tư
 *     có số cần — mở chế độ xem Hàng về của màn Vật tư). Mỗi ô là MỘT liên kết kèm con số,
 *     đếm bằng đúng hàm của trang nó dẫn tới (`lib/tong-quan-vat-tu`, `lib/che-do-vat-tu`);
 *     số 0 thì ô không bấm được, không tô màu;
 *   · bảng sản phẩm × nhóm vật tư — mỗi ô "còn phải đặt / tổng số vật tư của nhóm" + một
 *     chấm theo mức nặng nhất (ô chỉ còn dòng chưa gắn mã là chấm rỗng, không đỏ); bấm
 *     tên sản phẩm mở tờ của sản phẩm, bấm ô mở đúng nhóm; bốn cột cuối: Còn phải đặt ·
 *     Chưa mã · Chưa về · Trễ hẹn (hai cột sau đếm vật tư còn hàng chưa về, mở Hàng về);
 *   · hàng Cả lệnh ở chân — mỗi vật tư đếm một lần dù dùng ở nhiều sản phẩm, nên KHÔNG
 *     bằng tổng các hàng trên.
 * Ô "Người mua" (bản rà 8 bước 4) cạnh ô chọn lệnh: chọn một người là mọi số trên màn đếm
 * lại trên phần của người đó (máy chủ tính — `?mua=`), và mọi liên kết sang màn Vật tư
 * mang theo người đang chọn. Sản phẩm không có vật tư nào của người đó thì hàng ghi rõ vậy,
 * không ghi "chưa có số cần".
 *
 * Màn KHÔNG bày từng vật tư và không có nút sửa: đặt thêm, ghi chú, xuất Excel là các
 * bước sau của bản vẽ (B4, B5) — chưa có thì không đặt nút.
 */

export type TongQuanProps = {
  lenh: LenhGon & { ngayXuat: string | null; conNgay: number | null }
  dsLenh: LenhGon[]
  tq: TongQuanVtl
  /** Tiền tố chung của tên sản phẩm (thường là tên dòng hàng: "IBIZA"). */
  tienTo: string
  /** Tổng số lượng phải làm, cộng riêng từng đơn vị. */
  phaiLam: string
  /** Hàng chưa về của cả lệnh và của từng sản phẩm — số của chế độ xem Hàng về. */
  ve: { lenh: DemVe; sp: Record<string, DemVe> }
  /** Số mã có đơn trong lệnh mà bảng kê / định mức không dùng. */
  soNgoai: number
  capNhat: string
  /** Người xem lập được bảng kê mua — để bày lối "Lập bảng kê". */
  duocSua: boolean
  /** Người mua đang lọc (id người, hoặc `chua_ai`); null = mọi người. */
  mua: string | null
  /** Lựa chọn của ô Người mua: số vật tư cả lệnh của từng người. */
  dsMua: NguoiDem[]
}

const ngayVn = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Một ô của dải việc. */
type OViec = {
  k: string
  nhan: string
  n: number
  dv: string
  phu: string
  muc: 'stop' | 'warn' | ''
  href: string
  goi: string
}

/** Một ô của bảng: còn phải đặt / tổng. Nhóm sản phẩm không dùng thì ô trống. */
function ONhom({ o, href, ten }: { o: DemNhom | undefined; href: string; ten: string }) {
  if (!o) return <td className="oq" />
  const chuaSo = o.khongSo === o.n
  const goi = [
    `${ten}: ${o.n} vật tư`,
    o.phaiDat ? `${o.phaiDat} còn phải đặt` : '',
    o.chuaMa ? `${o.chuaMa} chưa gắn mã` : '',
    o.choVe ? `${o.choVe} chờ về` : '',
    o.khongSo ? `${o.khongSo} không so được` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <td className="oq">
      <Link href={href} title={goi} aria-label={goi}>
        <span className={lop('cham', mucCuaO(o))} />
        <b className={lop('m', o.phaiDat === 0 && 'z')}>{chuaSo ? '?' : o.phaiDat}</b>
        <span className="m ms">{`/${o.n}`}</span>
      </Link>
    </td>
  )
}

/** Ô tổng của một hàng: còn phải đặt / tổng số vật tư. */
function OCon({ con, tong, href }: { con: number; tong: number; href: string }) {
  return (
    <td className="oq tg">
      <Link href={href}>
        <b className={lop('m', con > 0 ? 'pd' : 'z')}>{con}</b>
        <span className="m ms">{`/${tong}`}</span>
      </Link>
    </td>
  )
}

/**
 * Ô số bấm được (Chưa mã, Chưa về, Trễ hẹn): có thì là liên kết sang đúng tập vật tư đó ở
 * màn Vật tư, 0 là gạch mờ. `doDam`: số là việc đã trễ — đỏ đậm.
 */
function OChoVe({
  n,
  href,
  goi,
  doDam,
}: {
  n: number
  href: string
  goi?: string
  doDam?: boolean
}) {
  return (
    <td className="oq">
      {n > 0 ? (
        <Link href={href} title={goi}>
          {doDam ? <b className="m pd">{n}</b> : <span className="m">{n}</span>}
        </Link>
      ) : (
        <span className="m z">—</span>
      )}
    </td>
  )
}

export function TongQuanScreen(p: TongQuanProps) {
  const { goc, cao } = useCao()
  const router = useRouterBao()
  const { lenh, tq } = p
  // Vào màn Vật tư từ đây là lượt xem mới: bỏ dấu "vật tư vừa mở" của lượt trước.
  useEffect(() => xoaVuaMo(lenh.id), [lenh.id])
  const coBk = lenh.coBangKe
  // Sản phẩm bị lọc trống vì người mua đang chọn vẫn là sản phẩm CÓ số cần.
  const co = tq.hang.some((h) => h.soDong > 0 || h.locRong)
  /** Đường sang màn Vật tư — luôn mang theo người mua đang chọn. */
  const to = (q: LocUrl) => duongToGoc(lenh.id, { ...q, mua: p.mua })
  const doiMua = (m: string | null) =>
    router.replace(m ? `${GOC}/${lenh.id}?mua=${m}` : `${GOC}/${lenh.id}`)
  const tenMua = p.mua ? (p.dsMua.find((x) => x.khoa === p.mua)?.ten ?? '') : ''

  const boiCanh = [
    p.tienTo,
    lenh.ngayXuat ? `xuất ${ngayVn(lenh.ngayXuat)}` : 'chưa có ngày xuất',
    lenh.conNgay == null
      ? ''
      : lenh.conNgay > 0
        ? `còn ${lenh.conNgay} ngày`
        : lenh.conNgay === 0
          ? 'xuất hôm nay'
          : `quá ngày xuất ${-lenh.conNgay} ngày`,
    `${tq.hang.length} sản phẩm`,
    p.phaiLam,
  ]
    .filter(Boolean)
    .join(' · ')

  const loiBk = coBk
    ? 'Bảng kê mua ›'
    : p.duocSua && tq.hang.length > 0
      ? 'Lập bảng kê mua ›'
      : null
  const donMua = `/mua-hang/yeu-cau/${lenh.id}`
  const ve = p.ve.lenh

  const toLenh = (q: { xem: string; viec?: string }) => to({ tab: 'lenh', ...q })
  const veLenh = 'Vật tư của cả lệnh · chế độ xem Hàng về · '
  const veNgoai =
    ' Chỉ đơn của vật tư có số cần — đơn của mã ngoài bảng kê xem ở Đơn mua & lịch về.'
  const conLai = 'Vật tư của cả lệnh · ô lọc Còn phải đặt · việc '
  const oViec: OViec[] = [
    {
      k: 'dat_them',
      nhan: VTL_VIEC_LABEL.dat_them,
      n: tq.lenh.viec.dat_them,
      dv: 'vật tư',
      phu: 'đặt thiếu, chưa có đơn',
      muc: 'stop',
      href: toLenh({ xem: 'con', viec: 'dat_them' }),
      goi: `${conLai}Đặt thêm — đã có mã kho mà số đặt trên đơn đã gửi chưa đủ số cần`,
    },
    {
      k: 'gui_nhap',
      nhan: VTL_VIEC_LABEL.gui_nhap,
      n: tq.lenh.viec.gui_nhap,
      dv: 'vật tư',
      phu: 'chưa gửi duyệt',
      muc: 'warn',
      href: toLenh({ xem: 'con', viec: 'gui_nhap' }),
      goi: `${conLai}Gửi đơn nháp — mới có đơn nháp, đơn nháp không tính vào Đã đặt`,
    },
    {
      k: 'xem_ton',
      nhan: VTL_VIEC_LABEL.xem_ton,
      n: tq.lenh.viec.xem_ton,
      dv: 'vật tư',
      phu: 'chưa đặt, kho có hàng',
      muc: 'warn',
      href: toLenh({ xem: 'con', viec: 'xem_ton' }),
      goi: `${conLai}Xem tồn kho — chưa có đơn nhưng kho đang có tồn của mã này`,
    },
    {
      k: 'chua_ma',
      nhan: 'Gắn mã',
      n: tq.lenh.chuaMa,
      dv: 'vật tư',
      phu: 'chưa dò được đơn',
      muc: '',
      href: toLenh({ xem: 'chua_ma' }),
      goi: 'Vật tư của cả lệnh · ô lọc Chưa gắn mã — chưa có mã kho nên chưa biết đã đặt hay chưa',
    },
    {
      k: 'qua_hen',
      nhan: 'Trễ hẹn',
      n: ve.donTre,
      dv: 'đơn',
      // Không có đơn trễ thì không đếm vật tư — "của 0 vật tư" là câu vô nghĩa.
      phu:
        ve.donTre > 0
          ? `của ${ve.vatTuTre} vật tư có số cần`
          : 'đơn của vật tư có số cần',
      muc: 'stop',
      href: to({ tab: 'lenh', che: 've', hen: 'tre' }),
      goi: `${veLenh}đơn Trễ hẹn: đơn đã gửi quá ngày hẹn giao mà chưa về đủ.${veNgoai}`,
    },
    {
      k: 'chua_hen',
      nhan: 'Chưa ghi hẹn',
      n: ve.donChuaHen,
      dv: 'đơn',
      phu: 'đơn đang chờ hàng',
      muc: 'warn',
      href: to({ tab: 'lenh', che: 've', hen: 'chua_hen' }),
      goi: `${veLenh}đơn Chưa ghi hẹn: đơn đã gửi đang chờ hàng mà chưa ghi ngày hẹn về.${veNgoai}`,
    },
  ]

  // Tổng bề rộng các cột số (Phải làm 56 · mỗi nhóm 60 · Còn phải đặt 70 · Chưa mã 42 ·
  // Chưa về 42 · Trễ hẹn 40); cột Sản phẩm lấy phần còn lại, tối thiểu 190px do `vtl.css`
  // đặt. Lệnh 10 nhóm là 1.040px — vừa khít khung lưới của màn 1280 khi menu mở (đo 25/12),
  // không cuộn ngang: thêm cột Trễ hẹn (bản rà 8 bước 3) lấy chỗ từ các cột bên cạnh, không
  // nới bảng. Cột nhóm 60px, lề chữ tiêu đề 2px: "MẶT BÀN" (53px) còn nằm trên một dòng, tên
  // nhóm dài nhất ("BỘ SỬA MẶT BÀN") xuống hai dòng, không ba.
  const cotSo = {
    '--tq-cot': `${56 + tq.nhom.length * 60 + 70 + 42 + 42 + 40}px`,
  } as CSSProperties
  // Tên trên hàng bỏ tiền tố chung (đã nằm ở dòng bối cảnh) — như tên trên tab của các tờ.
  const tenGon = tenTabVtl(
    tq.hang.map((h) => h.ten),
    40,
  )

  return (
    <div className="vtl vtl" ref={goc} style={{ height: cao }}>
      <div className="v-ph">
        <div>
          <div className="crumb">Cung ứng › Vật tư theo lệnh</div>
          <div className="dong">
            <h1 className="an">Tổng quan vật tư của lệnh {lenh.code}</h1>
            <ChonLenh lenh={lenh} dsLenh={p.dsLenh} />
            {co && <ChonNguoiMua chon={p.mua} ds={p.dsMua} doi={doiMua} />}
            <span className="ctx" title={boiCanh}>
              {boiCanh}
            </span>
          </div>
        </div>
        <div className="v-ap">
          <a
            className="b"
            href={duongExcel(lenh.id)}
            download
            title="Tải file Excel của cả lệnh: tờ Cả lệnh, mỗi sản phẩm một tờ, đơn ngoài bảng kê"
          >
            Excel
          </a>
          {co && (
            <a
              className="b pc"
              href={duongIn(lenh.id)}
              target="_blank"
              rel="noreferrer"
              title="Mở trang in bảng họp: mỗi sản phẩm một trang, có cột ghi chú để viết tay"
            >
              In bảng họp
            </a>
          )}
          <Link
            className="b"
            href={donMua}
            title="Các đơn mua của lệnh này: trạng thái, ngày hẹn, đã về"
          >
            Đơn mua & lịch về ›
          </Link>
          {loiBk && (
            <Link
              className="b"
              href={duongBangKe(lenh.id)}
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

      {co && (
        <div className="v-so6 viec" role="group" aria-label="Việc cần xử lý trên lệnh">
          {oViec.map((o) => {
            const than = (
              <>
                <div className="cap">{o.nhan}</div>
                <div className={lop('so', 'm', !o.n && 'z', o.n ? o.muc : '')}>
                  {o.n}
                  <span className="dv">{o.dv}</span>
                </div>
                <div className="phu">
                  {o.phu}
                  {o.n ? ' ›' : ''}
                </div>
              </>
            )
            return o.n ? (
              <Link key={o.k} className="o6" href={o.href} title={o.goi}>
                {than}
              </Link>
            ) : (
              <div key={o.k} className="o6" title={o.goi}>
                {than}
              </div>
            )
          })}
        </div>
      )}

      <div className="v-luoi">
        {!co ? (
          <div className="v-rong">
            <div className="ly">Lệnh này chưa có số cần vật tư</div>
            <div>
              {tq.hang.length === 0
                ? 'Dòng lệnh chưa gắn hồ sơ sản phẩm nên chưa có nơi khai định mức.'
                : 'Chưa có bảng kê mua, và hồ sơ sản phẩm chưa có định mức vật tư mua.'}
            </div>
            <div>
              <Link className="lk" href={duongToGoc(lenh.id, { tab: 'ngoai' })}>
                {`Đơn đã đặt cho lệnh (${p.soNgoai} mã) ›`}
              </Link>
            </div>
            {loiBk && (
              <div>
                <Link className="lk" href={duongBangKe(lenh.id)}>
                  {loiBk}
                </Link>
              </div>
            )}
          </div>
        ) : (
          <table className="v-g to-tq" style={cotSo}>
            <colgroup>
              <col />
              <col style={{ width: 56 }} />
              {tq.nhom.map((n) => (
                <col key={n} style={{ width: 60 }} />
              ))}
              <col style={{ width: 70 }} />
              <col style={{ width: 42 }} />
              <col style={{ width: 42 }} />
              <col style={{ width: 40 }} />
            </colgroup>
            <thead>
              <tr>
                <th className="g2 sp">Sản phẩm</th>
                <th>Phải làm</th>
                {tq.nhom.map((n) => (
                  <th key={n} className="nh" title={n}>
                    {n}
                  </th>
                ))}
                <th
                  className="tg"
                  title="Số vật tư đã có mã kho còn phải đặt / tổng số vật tư — chưa gắn mã không tính"
                >
                  Còn phải đặt
                </th>
                <th title="Số vật tư chưa gắn mã kho — chưa dò được đơn nên chưa biết đã đặt hay chưa">
                  Chưa mã
                </th>
                <th title="Số vật tư còn hàng chưa về trên đơn đã gửi — bấm số để mở chế độ xem Hàng về">
                  Chưa về
                </th>
                <th title="Trong đó: số vật tư có đơn đã quá ngày hẹn giao">Trễ hẹn</th>
              </tr>
            </thead>
            <tbody>
              {tq.hang.map((h, i) => (
                <HangSp key={h.id} h={h} ten={tenGon[i]} p={p} tenMua={tenMua} />
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className="g2 sp">
                  <Link href={to({ tab: 'lenh' })}>Cả lệnh</Link>
                  <span className="ghi">
                    {p.mua
                      ? `phần của ${tenMua} · mỗi vật tư một lần`
                      : 'mỗi vật tư một lần'}
                  </span>
                </td>
                <td />
                {tq.nhom.map((n) => (
                  <ONhom
                    key={n}
                    o={tq.lenh.o[n]}
                    ten={`Cả lệnh · ${n}`}
                    href={to({ tab: 'lenh', nhom: n })}
                  />
                ))}
                <OCon
                  con={tq.lenh.con}
                  tong={tq.lenh.tong}
                  href={to({ tab: 'lenh', xem: 'con' })}
                />
                <OChoVe
                  n={tq.lenh.chuaMa}
                  href={to({ tab: 'lenh', xem: 'chua_ma' })}
                  goi="Cả lệnh · ô lọc Chưa gắn mã"
                />
                <OChoVe
                  n={ve.vatTu}
                  href={to({ tab: 'lenh', che: 've' })}
                  goi={`Cả lệnh · Hàng về: ${ve.vatTu} vật tư, ${ve.don} đơn còn hàng chưa về`}
                />
                <OChoVe
                  n={ve.vatTuTre}
                  href={to({ tab: 'lenh', che: 've', hen: 'tre' })}
                  goi={`Cả lệnh · Hàng về · ${ve.donTre} đơn trễ hẹn`}
                  doDam
                />
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <div className="v-st" aria-live="polite">
        <span>{`Số đặt, số về tới ${p.capNhat}`}</span>
        {co && (
          <span className="l chu">
            {'Ô: còn phải đặt / tổng vật tư'}
            <span className="cham stop" />
            {'chưa đặt, đặt thiếu'}
            <span className="cham wait" />
            {'kho có tồn, đơn nháp'}
            <span className="cham" />
            {'chưa gắn mã, không so'}
            <span className="cham run" />
            {'chờ về'}
            <span className="cham done" />
            {'đủ'}
          </span>
        )}
      </div>
    </div>
  )
}

function HangSp({
  h,
  ten,
  p,
  tenMua,
}: {
  h: TqHang
  ten: string
  p: TongQuanProps
  tenMua: string
}) {
  const lsx = p.lenh.id
  const ve = p.ve.sp[h.id]
  const duongTo = (id: string, q: LocUrl) => duongToGoc(id, { ...q, mua: p.mua })
  const oTen = (
    <th scope="row" className="g2 sp">
      <Link href={duongTo(lsx, { sp: h.id })} title={`${h.ten} · ${h.code}`}>
        {ten}
      </Link>
    </th>
  )
  const sl = (
    <td className="n m" title={h.dvt ?? undefined}>
      {soVtl(h.sl)}
    </td>
  )
  if (h.locRong)
    return (
      <tr>
        {oTen}
        {sl}
        <td className="chua" colSpan={p.tq.nhom.length + 4}>
          {p.mua === CHUA_AI
            ? 'Không có vật tư nào chưa có người mua'
            : `Không có vật tư nào của ${tenMua}`}
        </td>
      </tr>
    )
  if (h.soDong === 0)
    return (
      <tr>
        {oTen}
        {sl}
        <td className="chua" colSpan={p.tq.nhom.length + 4}>
          {'Chưa có số cần — '}
          {p.duocSua ? (
            <Link className="lk" href={duongBangKe(lsx, { sp: h.id })}>
              Lập bảng kê mua ›
            </Link>
          ) : (
            <Link className="lk" href={duongHoSoSp(h.id)}>
              Hồ sơ sản phẩm ›
            </Link>
          )}
        </td>
      </tr>
    )
  return (
    <tr>
      {oTen}
      {sl}
      {p.tq.nhom.map((n) => (
        <ONhom key={n} o={h.o[n]} ten={n} href={duongTo(lsx, { sp: h.id, nhom: n })} />
      ))}
      <OCon con={h.con} tong={h.soDong} href={duongTo(lsx, { sp: h.id, xem: 'con' })} />
      <OChoVe
        n={h.chuaMa}
        href={duongTo(lsx, { sp: h.id, xem: 'chua_ma' })}
        goi={`${h.ten} · ô lọc Chưa gắn mã`}
      />
      <OChoVe
        n={ve.vatTu}
        href={duongTo(lsx, { sp: h.id, che: 've' })}
        goi={`${h.ten} · Hàng về: ${ve.vatTu} vật tư, ${ve.don} đơn còn hàng chưa về`}
      />
      <OChoVe
        n={ve.vatTuTre}
        href={duongTo(lsx, { sp: h.id, che: 've', hen: 'tre' })}
        goi={`${h.ten} · Hàng về · ${ve.donTre} đơn trễ hẹn`}
        doDam
      />
    </tr>
  )
}
