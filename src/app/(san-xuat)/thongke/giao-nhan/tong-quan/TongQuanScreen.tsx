'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import {
  ApNhom,
  ApNut,
  DauTrang,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { useRouterBao } from '@/lib/tai-trang'
import { trongTab, type DsTab } from '@/lib/pgt-list'
import { bangCongDoan } from '@/lib/ton-btp'
import type { LuanChuyenPayload } from '@/modules/dept/production/transfer-docs.service'
import { cx, dmy, fmt } from '../giao-nhan.shared'

/**
 * TỔNG QUAN GIAO NHẬN — GĐ1·2 đặc tả ERP-MFG-WIP-TRF-01 (bản vẽ
 * M8h3HuCyrx1xrPeQJDJZSC v3 màn 3, duyệt 10/12/2026). Khuôn A: "giao nhận hôm
 * nay đang vướng ở đâu?". KHÔNG kit — khung `_erp` của Sản xuất.
 *
 * Số không tự đếm: ô phiếu = CHÍNH `trongTab` của danh sách phiếu (bấm ô mở tab
 * đó, ra đúng số dòng); bảng công đoạn = Σ dòng Tồn BTP (`bangCongDoan`), cột Chờ
 * giao = tổng tab Chờ giao. Không cộng dọc khác đơn vị.
 */
export function TongQuanScreen({ p }: { p: LuanChuyenPayload }) {
  const router = useRouterBao()
  const lsxChon = p.ky.lsx
  const q = lsxChon ? `&lsx=${lsxChon}` : ''
  const dem = (t: DsTab) =>
    p.rows.filter((r) => trongTab(r, t, null, 'ca', p.today)).length
  const stageLabel = (c: string) => p.stages.find((s) => s.code === c)?.label ?? c

  const bang = useMemo(() => {
    const cho = new Map<string, number>()
    for (const r of p.rows)
      if (trongTab(r, 'cho_nhan', null, 'ca'))
        cho.set(r.from_stage, (cho.get(r.from_stage) ?? 0) + 1)
    return bangCongDoan(
      p.ton,
      p.stages.map((s) => s.code),
      cho,
    )
  }, [p.rows, p.ton, p.stages])

  const o = [
    {
      d: 'Hàng chờ giao',
      v: p.cho_giao.length,
      s: 'lệnh × công đoạn còn hàng xong chưa giao',
      href: `/thongke/giao-nhan?muc=giao&tab=cho_giao${q}`,
      tone: 'w',
    },
    {
      d: 'Phiếu chờ nhận',
      v: dem('cho_nhan'),
      s: 'đã giao, tổ nhận chưa xác nhận',
      href: `/thongke/giao-nhan?muc=nhan&tab=cho_nhan${q}`,
      tone: 'w',
    },
    {
      d: 'Chờ nhận quá 1 ngày',
      v: dem('nhan_tre'),
      s: 'phiếu nằm chờ từ hôm kia trở về trước',
      href: `/thongke/giao-nhan?muc=nhan&tab=nhan_tre${q}`,
      tone: 's',
    },
    {
      d: 'Phiếu có chênh lệch',
      v: dem('co_chenh'),
      s: 'nhận khác số giao · 30 ngày',
      href: `/thongke/giao-nhan?muc=chenh&tab=co_chenh${q}`,
      tone: 's',
    },
    {
      d: 'Phiếu đã nhận',
      v: dem('da_nhan'),
      s: '30 ngày',
      href: `/thongke/giao-nhan?muc=nhan&tab=da_nhan${q}`,
      tone: '',
    },
  ]

  return (
    <SxKhung bare label="Tổng quan giao nhận">
      <div className="sx-body">
        <DauTrang
          crumb="Luân chuyển BTP"
          title="Tổng quan giao nhận"
          ctx={<>hôm nay {dmy(p.today)}</>}
          actions={
            <>
              <ApNhom>
                <ApNut href="/thongke/giao-nhan/ton">Tồn BTP</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut
                  primary
                  href={
                    lsxChon
                      ? `/thongke/giao-nhan/moi?lsx=${lsxChon}`
                      : '/thongke/giao-nhan/moi'
                  }
                >
                  ＋ Lập phiếu giao
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <div className="sx-hc">
          <label className="c">
            Lệnh
            <select
              value={lsxChon ?? ''}
              onChange={(e) =>
                router.replace(
                  e.target.value
                    ? `/thongke/giao-nhan/tong-quan?lsx=${e.target.value}`
                    : '/thongke/giao-nhan/tong-quan',
                )
              }
              aria-label="Lọc lệnh"
            >
              <option value="">tất cả lệnh đang chạy</option>
              {p.lsx
                .filter((l) => !l.closed)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code}
                  </option>
                ))}
            </select>
          </label>
        </div>

        <div className="sx-tiles">
          {o.map((x) => (
            <Link
              key={x.d}
              href={x.href}
              className={cx('sx-tile', x.v === 0 ? 'zero' : x.tone)}
            >
              <span className="d">{x.d}</span>
              <span className="v">{fmt(x.v)}</span>
              <span className="s">{x.s}</span>
            </Link>
          ))}
        </div>

        <div className="sx-grid">
          <table className="sx-tb sx-ds" style={{ minWidth: 900 }}>
            <colgroup>
              <col style={{ width: 180 }} />
              <col style={{ width: 70 }} />
              <col />
              <col />
              <col />
              <col />
              <col style={{ width: 120 }} />
              <col style={{ width: 100 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Công đoạn</th>
                <th>ĐVT</th>
                <th className="r" title="Σ đạt chính thức ở công đoạn, lệnh đang chạy">
                  Hoàn thành SX
                </th>
                <th className="r" title="Làm xong chưa giao — cùng số tab Chờ giao">
                  Chờ giao
                </th>
                <th className="r" title="Phiếu đã giao, tổ nhận chưa xác nhận">
                  Đang giao đi
                </th>
                <th className="r" title="Chờ giao + đang giao đi">
                  Tồn tại công đoạn
                </th>
                <th className="r" title="Số phiếu đi từ công đoạn này còn chờ nhận">
                  Phiếu chờ nhận
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {bang.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="mut"
                    style={{ height: 60, textAlign: 'center' }}
                  >
                    Chưa công đoạn nào có hàng làm xong ở lệnh đang chạy — ghi sản lượng
                    xong thì số hiện ở đây
                  </td>
                </tr>
              )}
              {bang.map((r, i) => {
                const dau = i === 0 || bang[i - 1].stage !== r.stage
                return (
                  <tr
                    key={`${r.stage}|${r.unit}`}
                    className="d"
                    style={{ cursor: 'pointer' }}
                    onClick={() =>
                      router.push(
                        `/thongke/giao-nhan/ton?cd=${r.stage}${lsxChon ? `&lsx=${lsxChon}` : ''}`,
                      )
                    }
                  >
                    <td>{dau ? stageLabel(r.stage) : ''}</td>
                    <td>{r.unit || <span className="mut">—</span>}</td>
                    <td className="r num">{fmt(r.done)}</td>
                    <td className={cx('r num', r.cho_giao > 0 && 'warn')}>
                      {fmt(r.cho_giao)}
                    </td>
                    <td className="r num">{fmt(r.dang_giao)}</td>
                    <td className="r num">{fmt(r.ton)}</td>
                    <td className="r num">
                      {r.phieu_cho == null ? '' : fmt(r.phieu_cho)}
                    </td>
                    <td>
                      {dau && (
                        <Link
                          className="lnk"
                          href={`/thongke/giao-nhan/ton?cd=${r.stage}${lsxChon ? `&lsx=${lsxChon}` : ''}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          Tồn ›
                        </Link>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={8}>
                  {new Set(bang.map((r) => r.stage)).size} công đoạn
                  <span className="mut" style={{ fontWeight: 400 }}>
                    {' '}
                    · không cộng dọc: phôi đếm chi tiết, từ công đoạn ghép đếm cụm
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <ThanhTT
          left="Bấm ô đếm mở danh sách phiếu đúng tab · bấm dòng công đoạn mở Tồn BTP đã lọc"
          right="Lệnh đang chạy · lỗi chờ xử lý có ở bước phiếu nhận (GĐ1·4)"
        />
      </div>
    </SxKhung>
  )
}
