'use client'

import { Fragment, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { useRouterBao } from '@/lib/tai-trang'
import { cx, dm, fmt, type DiemPayload, type SoPayload } from './gia-cong.shared'

type Form = {
  short_name: string
  company_name: string
  contact_name: string
  contact_phone: string
  note: string
}
const RONG: Form = {
  short_name: '',
  company_name: '',
  contact_name: '',
  contact_phone: '',
  note: '',
}
const tuDiem = (d: DiemPayload): Form => ({
  short_name: d.short_name ?? d.label,
  company_name: d.name,
  contact_name: d.contact_name ?? '',
  contact_phone: d.contact_phone ?? '',
  note: d.note ?? '',
})
const nul = (s: string) => (s.trim() ? s.trim() : null)

/**
 * Màn 5 · Điểm gia công (B2-7/B2-10): Thống kê tự thêm, sửa, ngừng dùng. Ngừng
 * bị chặn khi điểm còn hàng / phương án mở — câu chặn bày TẠI CHỖ, cùng hàm máy
 * chủ dùng (`chanNgungDiem`). MST / ngân hàng vẫn ở danh mục NCC của Cung ứng.
 */
export function BangDiem({ data }: { data: SoPayload }) {
  const router = useRouterBao()
  const [xem, setXem] = useState<'dung' | 'ngung'>('dung')
  const [sua, setSua] = useState<string | null>(null)
  const [f, setF] = useState<Form>(RONG)
  const [loi, setLoi] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ds = data.diem.filter((d) => d.is_active === (xem === 'dung'))
  const nDung = data.diem.filter((d) => d.is_active).length

  const mo = (id: string | 'moi') => {
    setSua(id)
    setLoi(null)
    const d = data.diem.find((x) => x.id === id)
    setF(d ? tuDiem(d) : RONG)
  }
  const luu = async () => {
    if (f.short_name.trim().length < 2) return setLoi('Tên gọi ít nhất 2 ký tự')
    setBusy(true)
    setLoi(null)
    try {
      if (sua === 'moi')
        await api('/api/dept/production/diem-gia-cong', {
          method: 'POST',
          body: {
            short_name: f.short_name.trim(),
            company_name: nul(f.company_name),
            contact_name: nul(f.contact_name),
            contact_phone: nul(f.contact_phone),
          },
        })
      else
        await api(`/api/dept/production/diem-gia-cong/${sua}`, {
          method: 'PATCH',
          body: {
            short_name: f.short_name.trim(),
            company_name: nul(f.company_name),
            contact_name: nul(f.contact_name),
            contact_phone: nul(f.contact_phone),
            note: nul(f.note),
          },
        })
      setSua(null)
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  const doiTrangThai = async (d: DiemPayload) => {
    setBusy(true)
    setLoi(null)
    try {
      await api(`/api/dept/production/diem-gia-cong/${d.id}`, {
        method: 'POST',
        body: { active: !d.is_active },
      })
      setSua(null)
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  const o = (k: keyof Form, lb: string, w: number) => (
    <label className="c">
      {lb}
      <input
        className="sx-in"
        value={f[k]}
        style={{ width: w }}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
        aria-label={lb}
      />
    </label>
  )
  const hangSua = (d: DiemPayload | null) => (
    <tr className="gc-sua">
      <td colSpan={8}>
        <div className="sx-hc" style={{ borderBottom: 0, padding: '4px 0' }}>
          {o('short_name', 'Tên gọi', 130)}
          {o('company_name', 'Công ty', 220)}
          {o('contact_name', 'Liên hệ', 130)}
          {o('contact_phone', 'Điện thoại', 110)}
          {d && o('note', 'Ghi chú', 180)}
          <button type="button" className="sx-btn p" disabled={busy} onClick={luu}>
            {busy ? 'Đang lưu…' : d ? 'Lưu' : 'Thêm điểm'}
          </button>
          <button type="button" className="sx-btn" onClick={() => setSua(null)}>
            Bỏ
          </button>
          {d && (
            <button
              type="button"
              className="sx-btn"
              disabled={busy || (d.is_active && !!d.chan_ngung)}
              onClick={() => doiTrangThai(d)}
            >
              {d.is_active ? 'Ngừng dùng' : 'Dùng lại'}
            </button>
          )}
        </div>
        {d?.is_active && d.chan_ngung && (
          <div className="stop gc-chan">{d.chan_ngung}</div>
        )}
        {loi && <div className="stop gc-chan">{loi}</div>}
      </td>
    </tr>
  )

  return (
    <>
      <div className="sx-hc">
        <div className="tb3-seg" role="group" aria-label="Đang dùng / ngừng dùng">
          <button
            type="button"
            className={cx(xem === 'dung' && 'on')}
            onClick={() => setXem('dung')}
          >
            Đang dùng {nDung}
          </button>
          <button
            type="button"
            className={cx(xem === 'ngung' && 'on')}
            onClick={() => setXem('ngung')}
          >
            Ngừng dùng {data.diem.length - nDung}
          </button>
        </div>
        {data.can_edit && (
          <button type="button" className="sx-btn" onClick={() => mo('moi')}>
            ＋ Thêm điểm
          </button>
        )}
        <span className="mut">
          MST, tài khoản ngân hàng, đơn gia công: danh mục NCC của Cung ứng
        </span>
      </div>
      <div className="sx-grid">
        <table className="sx-tb" style={{ minWidth: 960 }}>
          <colgroup>
            <col style={{ width: 200 }} />
            <col />
            <col style={{ width: 170 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 104 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 70 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Tên gọi</th>
              <th>Công ty</th>
              <th>Liên hệ</th>
              <th>Lệnh đang làm</th>
              <th className="r">Phương án mở</th>
              <th className="r">Ở điểm</th>
              <th>Nhận cuối</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {sua === 'moi' && hangSua(null)}
            {ds.length === 0 && (
              <tr>
                <td colSpan={8} className="mut o-rong">
                  {xem === 'dung' ? (
                    <>
                      <b>Chưa có điểm gia công nào.</b> Bấm &ldquo;＋ Thêm điểm&rdquo;.
                    </>
                  ) : (
                    <b>Không điểm nào đang ngừng dùng.</b>
                  )}
                </td>
              </tr>
            )}
            {ds.map((d) => (
              <Fragment key={d.id}>
                <tr className={cx('d', sua === d.id && 'on')}>
                  <td>
                    <b>{d.label}</b>
                  </td>
                  <td title={d.note ?? undefined}>{d.name}</td>
                  <td>
                    {[d.contact_name, d.contact_phone].filter(Boolean).join(' · ') || (
                      <span className="empty">—</span>
                    )}
                  </td>
                  <td className="ma">
                    {d.lenh.join(', ') || <span className="empty">—</span>}
                  </td>
                  <td className="r num">
                    {d.phuong_an_mo || <span className="empty">0</span>}
                  </td>
                  <td className="r num b">
                    {d.o_diem ? fmt(d.o_diem) : <span className="empty">0</span>}
                  </td>
                  <td className="num">
                    {dm(d.lan_nhan_cuoi) || <span className="empty">—</span>}
                  </td>
                  <td>
                    {data.can_edit && (
                      <button type="button" className="lnk" onClick={() => mo(d.id)}>
                        Sửa
                      </button>
                    )}
                  </td>
                </tr>
                {sua === d.id && hangSua(d)}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={8}>
                {ds.length} điểm{' '}
                <span className="mut">
                  · điểm còn hàng hoặc phương án mở thì chưa ngừng dùng được
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
