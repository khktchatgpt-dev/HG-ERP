'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { khongDau } from '@/lib/cham-cong/ghep-ten'
import { ngayVn } from '@/lib/nhan-su/bien-dong'
import type { DongMaChuaGhep, NguoiNgan } from '@/lib/cham-cong/ma-chua-ghep'
import type { DsCtx } from './useNhanVienDs'

const NGAY_NHIN = 45

/**
 * TAB "MÃ MÁY CHƯA GHÉP" (B1 bản vẽ 15/12/2026 https://claude.ai/artifact/CZucH2kCPn9xD2kBTTKW7D,
 * bản ②, Q1 theo đề xuất) — thay trang Chấm công › Mã trên máy & ca. Câu hỏi: "Ai đang quẹt
 * máy mà chưa có hồ sơ — lượt của họ chưa vào bảng công?". Mỗi dòng nói sẵn việc nên làm:
 * số máy trùng mã một hồ sơ → ghép vào người đó; tên máy khớp → nút ghép từng người gợi ý;
 * không gì khớp → gõ tên để ghép, hoặc lập hồ sơ mới từ chính mã đó (hộp Tuyển vào điền sẵn).
 */
export function BangMaMay({ d }: { d: DsCtx }) {
  const [tim, setTim] = useState('')
  const [gan, setGan] = useState<Record<string, string>>({})
  const khoa = d.h.sua ? null : 'Phòng Nhân sự giữ quyền sửa hồ sơ'
  const dangLam = useMemo(() => d.h.nv.ds.filter((n) => n.active), [d.h.nv.ds])
  const nhan = (n: { code: string; hoTen: string }) => `${n.code} · ${n.hoTen}`
  const ds = useMemo(() => {
    const q = khongDau(tim)
    return d.ma.ds.filter((m) => !q || khongDau(`${m.ma} ${m.ten ?? ''}`).includes(q))
  }, [d.ma.ds, tim])

  /** Ô "Gán cho" gõ mã hoặc chọn "mã · họ tên" từ gợi ý — ra đúng một người, không đoán. */
  function nguoiGo(v: string | undefined): NguoiNgan | null {
    const s = (v ?? '').trim()
    if (!s) return null
    const n = dangLam.find((x) => nhan(x) === s || x.code === s)
    return n ? { id: n.id, code: n.code, hoTen: n.hoTen } : null
  }

  function ghep(m: DongMaChuaGhep, n: NguoiNgan | null, go?: string) {
    if (khoa) return d.setBao({ ok: false, text: khoa })
    if (!n)
      return d.setBao({
        ok: false,
        text: go?.trim()
          ? `"${go.trim()}" không phải nhân viên đang làm — chọn từ danh sách gợi ý`
          : `Gõ tên hoặc mã người cần ghép mã ${m.ma} trước`,
      })
    void d.ghepMa(m, n.id, n.hoTen)
  }

  if (d.ma.trangThai === 'dang' && !d.ma.ds.length)
    return (
      <div className="ns-grid">
        <div className="ns-rong">
          Đang đọc lượt quẹt {NGAY_NHIN} ngày để tìm mã chưa ghép…
        </div>
      </div>
    )
  if (d.ma.trangThai === 'loi')
    return (
      <div className="ns-grid">
        <div className="ns-rong">
          <b>Chưa tải được danh sách mã.</b>{' '}
          <button type="button" className="ns-lnk" onClick={d.taiLaiMa}>
            Thử lại
          </button>
        </div>
      </div>
    )
  if (!d.ma.ds.length)
    return (
      <div className="ns-grid">
        <div className="ns-rong">
          <b>Mọi mã có quẹt trong {NGAY_NHIN} ngày đều đã có hồ sơ.</b> Người mới thêm vào
          máy thì{' '}
          <Link className="ns-lnk" href="/hr/cham-cong/lay-du-lieu">
            lấy dữ liệu từ máy
          </Link>{' '}
          trước.
        </div>
      </div>
    )

  const tongLuot = ds.reduce((s, m) => s + m.luot, 0)
  return (
    <>
      <div className="ns-fb">
        <Search className="ico" aria-hidden />
        <input
          type="search"
          value={tim}
          onChange={(e) => setTim(e.target.value)}
          placeholder="Số trên máy hoặc tên trên máy"
          aria-label="Tìm mã trên máy"
        />
        <span className="sp">
          Ghép xong, lượt cũ của mã tự vào bảng công · người &quot;không chấm công&quot;
          chuyển sang quẹt máy
        </span>
      </div>
      <datalist id="ns-nv-gan">
        {dangLam.map((n) => (
          <option key={n.id} value={nhan(n)} />
        ))}
      </datalist>
      <div className="ns-grid">
        <table className="ns-tb ns-mm">
          <colgroup>
            <col style={{ width: 64 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 210 }} />
            <col style={{ width: 92 }} />
            <col style={{ width: 92 }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>Máy</th>
              <th>ID máy</th>
              <th>Tên trên máy</th>
              <th className="r">Lượt {NGAY_NHIN} ng.</th>
              <th>Quẹt cuối</th>
              <th>Ghép vào</th>
            </tr>
          </thead>
          <tbody>
            {ds.map((m) => (
              <tr key={m.id}>
                <td className="num">{m.may}</td>
                <td className="num">
                  <b>{m.ma}</b>
                </td>
                <td title={m.ten ?? undefined}>
                  {m.ten || <span className="e">(trống)</span>}
                </td>
                <td className="num r">{m.luot}</td>
                <td className="num">{ngayVn(m.cuoi).slice(0, 5)}</td>
                <td>
                  <span className="gh">
                    {m.trungMa ? (
                      <>
                        <span>
                          Số này là mã của <b>{nhan(m.trungMa)}</b>
                        </span>
                        <button
                          type="button"
                          className="ns-btn p"
                          aria-disabled={khoa || d.busy ? 'true' : undefined}
                          onClick={() => ghep(m, m.trungMa)}
                        >
                          Ghép vào người này
                        </button>
                      </>
                    ) : (
                      <>
                        {m.goiY.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            className="ns-btn p"
                            aria-disabled={khoa || d.busy ? 'true' : undefined}
                            title="Tên trên máy khớp họ tên"
                            onClick={() => ghep(m, g)}
                          >
                            Ghép: {nhan(g)}
                          </button>
                        ))}
                        <input
                          list="ns-nv-gan"
                          value={gan[m.id] ?? ''}
                          onChange={(e) => setGan({ ...gan, [m.id]: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') ghep(m, nguoiGo(gan[m.id]), gan[m.id])
                          }}
                          placeholder={
                            m.goiY.length ? 'người khác…' : 'Gõ tên / mã để ghép…'
                          }
                          aria-label={`Ghép mã ${m.ma} máy ${m.may} vào nhân viên`}
                        />
                        {gan[m.id]?.trim() && (
                          <button
                            type="button"
                            className="ns-btn"
                            aria-disabled={khoa || d.busy ? 'true' : undefined}
                            onClick={() => ghep(m, nguoiGo(gan[m.id]), gan[m.id])}
                          >
                            Ghép
                          </button>
                        )}
                        <button
                          type="button"
                          className={m.goiY.length ? 'ns-btn' : 'ns-btn p'}
                          aria-disabled={khoa ? 'true' : undefined}
                          onClick={() =>
                            khoa ? d.setBao({ ok: false, text: khoa }) : d.tuyenTu(m)
                          }
                        >
                          Lập hồ sơ mới từ ID này
                        </button>
                      </>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>{new Set(ds.map((m) => m.may)).size} máy</td>
              <td className="num">{ds.length} mã</td>
              <td>
                {ds.length < d.ma.ds.length
                  ? `khớp ô tìm / ${d.ma.ds.length}`
                  : 'chưa có hồ sơ'}
              </td>
              <td className="num r">{tongLuot}</td>
              <td />
              <td>
                Chỉ mã có quẹt {NGAY_NHIN} ngày gần nhất; mã cũ không quẹt nữa không bày
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
