'use client'

import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import type { DinhHinhProps } from '@/app/(san-xuat)/thongke/lsx/[id]/dinh-hinh/dinh-hinh.shared'
import { LuoiSp } from './luoi-sp'
import { useLoTrinhSp } from './useLoTrinhSp'

export type LenhChon = {
  id: string
  code: string
  customer_name: string
  ship_date: string | null
}

export type LoTrinhSpProps = {
  /** Lệnh đang chạy, xếp theo hạn xuất — ô chọn Lệnh + ‹ ›. */
  lenhs: LenhChon[]
  /** Lệnh đang mở; null = không có lệnh nào đang chạy. */
  lenh: DinhHinhProps | null
  /** Bảng chi tiết vừa tự nạp lúc mở (lệnh cũ có định mức mà chưa có bảng). */
  autoNap: { added: number; missing: string[] } | null
  /** mã → công đoạn hồ sơ SP khai (ô ◐ + "Áp theo hồ sơ SP", B4). */
  hoSo: Record<string, string[]>
  /** `?ap=<mã>`: tới từ ô ◐ của lưới gộp — nhắc áp cho mã đó. */
  ap: string | null
  /** "Thống kê › Thiết lập" / "Sản xuất › Thiết lập" — theo khu đang đứng. */
  crumb: string
}

const ddmm = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '—'

/**
 * LỘ TRÌNH CÔNG ĐOẠN — lưới mã SP × công đoạn (bản vẽ 21/12/2026
 * https://claude.ai/artifact/9H2dqyyoyk7jCZF21G48Ut, duyệt Q1–Q9). Thay ma trận
 * cụm / chi tiết của bản 04/11: chủ dự án 21/12 "chỉ cần hiện các công đoạn, tên và
 * mã SP — có thì đánh dấu có, không thì không". Cụm / chi tiết nằm ở cấu hình công
 * đoạn (bậc đếm), lib/lo-trinh-sp dịch ô ↔ lộ trình từng dòng.
 */
export function LoTrinhSpScreen(props: LoTrinhSpProps) {
  if (!props.lenh)
    return (
      <SxKhung bare label="Lộ trình theo sản phẩm">
        <div className="sx-body">
          <DauTrang
            crumb={props.crumb}
            title="Lộ trình theo sản phẩm"
            ctx="SP nào đi qua công đoạn nào"
          />
          <Rong
            tieuDe="Không có lệnh nào đang chạy"
            lyDo="Chỉ lệnh đã duyệt hoặc đang chạy mới cần khai lộ trình."
            tiep={
              <Link href="/thongke/lenh" className="lnk">
                Xem Lệnh sản xuất
              </Link>
            }
          />
        </div>
      </SxKhung>
    )
  return <MotLenh key={props.lenh.lsx.id} {...props} lenh={props.lenh} />
}

function MotLenh({
  lenhs,
  lenh,
  autoNap,
  hoSo,
  ap,
  crumb,
}: LoTrinhSpProps & { lenh: DinhHinhProps }) {
  const router = useRouterBao()
  const v = useLoTrinhSp(lenh, hoSo)
  const { d, p, nDoi } = v
  const i = lenhs.findIndex((l) => l.id === p.lsx.id)
  const cur = lenhs[i] ?? null
  const di = (id: string | undefined) => {
    if (id === undefined) return
    if (nDoi > 0 && !window.confirm(`Bỏ ${nDoi} ô chưa lưu và rời lệnh này?`)) return
    router.push(id ? `/thiet-lap/lo-trinh?lsx=${id}` : '/thiet-lap/lo-trinh')
  }
  const apMa = ap && v.hangs.some((h) => h.ma === ap) ? ap : null
  const trong = v.hangs.every((h) => h.chuaBang)

  return (
    <SxKhung bare label={`Lộ trình theo sản phẩm ${p.lsx.code}`}>
      <div className="sx-body">
        <DauTrang
          crumb={crumb}
          title="Lộ trình theo sản phẩm"
          ctx="SP nào đi qua công đoạn nào"
          actions={
            <>
              <ApNhom>
                <ApNut href="/thiet-lap/lo-trinh">‹ Mọi lệnh</ApNut>
                <ApNut href={`/thongke/lsx/${p.lsx.id}`}>Hồ sơ lệnh</ApNut>
              </ApNhom>
              {d.editable && (
                <ApNhom>
                  {v.nLech > 0 && (
                    <button
                      type="button"
                      className="sx-btn"
                      aria-disabled={d.busy || undefined}
                      title="Thêm mọi công đoạn hồ sơ SP khai mà lệnh chưa có (ô ◐) vào bản nháp"
                      onClick={() => v.apHoSo()}
                    >
                      Áp theo hồ sơ SP · {v.nLech} ô
                    </button>
                  )}
                  <button
                    type="button"
                    className="sx-btn"
                    aria-disabled={!(d.dirty || nDoi > 0) || d.busy || undefined}
                    onClick={() => (d.dirty || nDoi > 0) && !d.busy && v.boThayDoi()}
                  >
                    Bỏ thay đổi
                  </button>
                  <button
                    type="button"
                    className="sx-btn p"
                    aria-disabled={nDoi === 0 || !!v.chanLuu || d.busy || undefined}
                    aria-busy={d.busy || undefined}
                    title="Lưu xong ghi cả về hồ sơ SP — lệnh mới tự theo"
                    onClick={v.luu}
                  >
                    {d.taiLai ? 'Đang cập nhật…' : d.busy ? 'Đang lưu…' : 'Lưu lộ trình'}
                  </button>
                  {v.chanLuu && (
                    <span className="sx-why">
                      Chưa lưu được: {v.chanLuu} —{' '}
                      <Link className="lnk" href={`/thongke/lsx/${p.lsx.id}/dinh-hinh`}>
                        sửa ở Bảng chi tiết
                      </Link>
                    </span>
                  )}
                </ApNhom>
              )}
            </>
          }
        />
        {apMa && v.nLech > 0 && d.editable && (
          <div className="sx-note">
            <span>
              <b>{apMa}</b> khác hồ sơ SP (ô ◐: hồ sơ có, lệnh chưa).
            </span>
            <button type="button" className="lnk" onClick={() => v.apHoSo(apMa)}>
              Áp theo hồ sơ SP cho {apMa}
            </button>
            <span className="mut">rồi Lưu lộ trình</span>
          </div>
        )}
        <div className="sx-hc">
          <label htmlFor="lt-lenh" className="mut">
            Lệnh
          </label>
          <span className="c">
            <select
              id="lt-lenh"
              value={p.lsx.id}
              onChange={(e) => di(e.target.value)}
              style={{ width: 240 }}
            >
              <option value="">Tất cả lệnh (lưới gộp)</option>
              {lenhs.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} · {l.customer_name}
                </option>
              ))}
            </select>
          </span>
          <button
            type="button"
            className="c lt-nav"
            aria-label="Lệnh trước"
            aria-disabled={i <= 0 || undefined}
            onClick={() => i > 0 && di(lenhs[i - 1]?.id)}
          >
            ‹
          </button>
          <button
            type="button"
            className="c lt-nav"
            aria-label="Lệnh sau"
            aria-disabled={i < 0 || i >= lenhs.length - 1 || undefined}
            onClick={() => i >= 0 && i < lenhs.length - 1 && di(lenhs[i + 1]?.id)}
          >
            ›
          </button>
          <span className="mut">
            <b className="num" style={{ color: 'var(--sx-ink)' }}>
              {v.hangs.length}
            </b>{' '}
            mã · xuất <span className="num">{ddmm(cur?.ship_date ?? null)}</span>
          </span>
          <label htmlFor="lt-tim" className="mut lt-tim">
            Tìm
          </label>
          <span className="c">
            <input
              id="lt-tim"
              value={v.tim}
              onChange={(e) => v.setTim(e.target.value)}
              placeholder="Mã hoặc tên SP"
              style={{ width: 200 }}
            />
          </span>
        </div>

        {autoNap && autoNap.added > 0 && (
          <div className="sx-note ok">
            <span>
              <b>Bảng chi tiết đã tự nạp từ định mức Kỹ thuật lúc mở.</b> Mọi mã đang theo
              lộ trình mặc định — chỉ đổi ô nào khác mặc định rồi Lưu.
            </span>
          </div>
        )}
        {p.lsxClosed && (
          <div className="sx-note">
            <b>Lệnh đã kết thúc</b> — lưới chỉ để tra cứu.
          </div>
        )}
        {!p.lsxClosed && !p.canEdit && (
          <div className="sx-note">
            <b>Chỉ xem</b> — sửa lộ trình cần quyền định hình bảng chi tiết.
          </div>
        )}
        {d.loi && (
          <div className="sx-err" role="alert">
            Chưa lưu được — lộ trình trên màn CHƯA ghi vào lệnh: {d.loi}
          </div>
        )}
        {v.baoO && (
          <div className="sx-note">
            <span>{v.baoO}</span>
            <button
              type="button"
              className="lnk mut"
              style={{ marginLeft: 'auto' }}
              onClick={() => v.setBaoO(null)}
            >
              Đóng
            </button>
          </div>
        )}

        {trong ? (
          <Rong
            tieuDe="Lệnh này chưa có sản phẩm nào có bảng chi tiết"
            lyDo="Lộ trình chạy trên bảng chi tiết của từng SP. Kỹ thuật nạp định mức xong là có lộ trình mặc định (khung: Phôi → Hàn → Nguội → Sơn) — lúc đó mới cần sửa ở đây."
            tiep={
              <Link href={`/thongke/lsx/${p.lsx.id}`} className="lnk">
                Xem SP chờ định mức ở Hồ sơ lệnh ›
              </Link>
            }
          />
        ) : v.hien.length === 0 ? (
          <Rong
            tieuDe={`Không mã nào khớp "${v.tim}"`}
            lyDo="Ô Tìm lọc theo mã hoặc tên SP của lệnh đang mở."
            tiep={
              <button type="button" className="lnk" onClick={() => v.setTim('')}>
                Xoá ô Tìm
              </button>
            }
          />
        ) : (
          <LuoiSp v={v} />
        )}

        <ThanhTT
          left={
            d.busy ? (
              d.taiLai ? (
                'Đang cập nhật lộ trình…'
              ) : (
                'Đang lưu…'
              )
            ) : nDoi > 0 ? (
              <span className="lt-doi">
                Đổi {nDoi} ô ở {v.doi.ma} mã — chưa lưu
              </span>
            ) : v.daLuu ? (
              <span className="lt-luu">{v.daLuu}</span>
            ) : (
              <>
                Chưa đổi gì
                {v.choDinhMuc > 0 && ` · ${v.choDinhMuc} mã chờ định mức, chưa khai được`}
              </>
            )
          }
          right="✓ qua · ▪ một phần · ◐ hồ sơ có, lệnh chưa · – không áp · xám = mọi mã qua"
        />
      </div>
    </SxKhung>
  )
}
