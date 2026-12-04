import { NHAN_TRE_NGAY, soNgay, type TheoDv } from './pgt-list'

/**
 * TAB "THEO LỆNH" của Giao nhận — vẽ lại 04/12/2026 (bản vẽ
 * https://claude.ai/artifact/97Zyer67kqdS7MdXHLxVyR, duyệt Q1–Q5) sau khi ma
 * trận ô bị chê "nhìn vào chả biết gì về phiếu cả". Một hàng một lệnh đang
 * chạy, nói bằng CHỮ: vướng gì (một câu nặng nhất — Q3), phiếu gần nhất, còn
 * chưa giao. Số gom từ CHÍNH hàng tab Chờ giao + danh sách phiếu, không tính
 * lại. Thuần, có test.
 */

/** Tồn chưa giao nằm QUÁ ngần này ngày (kể từ lần giao / ghi sổ cuối) là vướng (Q2 03/12). */
export const TON_LAU_NGAY = 2

export type TheoLenhTon = {
  lsx_id: string
  stage: string
  ton: TheoDv
  ghi_cuoi: string | null
  giao_cuoi: string | null
}

export type TheoLenhPhieu = {
  id: string
  doc_no: string
  lsx_id: string
  from_stage: string
  to_stage: string
  from_team_id: string | null
  to_team_id: string | null
  status: 'da_giao' | 'da_nhan' | 'da_huy'
  reverses_doc_id: string | null
  chenh_dong: number
  chenh: TheoDv
  entry_date: string
}

export type TheoLenhLsx = {
  id: string
  code: string
  customer_name: string
  ship_date: string | null
  closed: boolean
}

/** Câu "vướng gì" — nặng nhất trước: nhận lệch › chờ nhận trễ › tồn nằm lâu (Q3). */
export type Vuong =
  | { kind: 'chenh'; phieu: TheoLenhPhieu }
  | { kind: 'tre'; phieu: TheoLenhPhieu; ngay: number }
  | { kind: 'ton'; stage: string; ton: TheoDv; ngay: number; da_giao: boolean }

export type TheoLenhHang = {
  lsx: TheoLenhLsx
  /** Phiếu của lệnh (không tính đã huỷ, không tính phiếu đảo). */
  phieu: number
  cho_nhan: number
  vuong: Vuong | null
  gan_nhat: TheoLenhPhieu | null
  /** Còn chưa giao theo công đoạn, đúng thứ tự công đoạn. */
  ton: { stage: string; ton: TheoDv }[]
}

/**
 * MỘT câu vướng nặng nhất của một tập phiếu + tồn (Q3): nhận lệch (mới nhất) ›
 * chờ nhận trễ (lâu nhất) › tồn nằm lâu (lâu nhất). Dùng chung cho hàng lệnh ở
 * tab Theo lệnh và ô chặng ở trang lệnh — hai chỗ một câu. `ps` đã bỏ huỷ / phiếu
 * đảo và xếp mới trước.
 */
export function vuongCua(
  ps: TheoLenhPhieu[],
  ts: Pick<TheoLenhTon, 'stage' | 'ton' | 'ghi_cuoi' | 'giao_cuoi'>[],
  today: string,
): Vuong | null {
  const lech = ps.find((p) => p.status === 'da_nhan' && p.chenh_dong > 0)
  if (lech) return { kind: 'chenh', phieu: lech }
  const tre = ps
    .filter((p) => p.status === 'da_giao')
    .map((p) => ({ p, ngay: soNgay(p.entry_date, today) }))
    .filter((x) => x.ngay > NHAN_TRE_NGAY)
    .sort((a, b) => b.ngay - a.ngay)[0]
  if (tre) return { kind: 'tre', phieu: tre.p, ngay: tre.ngay }
  const lau = ts
    .map((t) => {
      const moc = t.giao_cuoi ?? t.ghi_cuoi
      return { t, ngay: moc ? soNgay(moc, today) : 0 }
    })
    .filter((x) => x.ngay > TON_LAU_NGAY)
    .sort((a, b) => b.ngay - a.ngay)[0]
  if (lau)
    return {
      kind: 'ton',
      stage: lau.t.stage,
      ton: lau.t.ton,
      ngay: lau.ngay,
      da_giao: lau.t.giao_cuoi != null,
    }
  return null
}

const HANG: Record<Vuong['kind'], number> = { chenh: 0, tre: 1, ton: 2 }

export function dsTheoLenh(
  lsx: TheoLenhLsx[],
  ton: TheoLenhTon[],
  phieu: TheoLenhPhieu[],
  stages: string[],
  today: string,
): TheoLenhHang[] {
  const thuTu = (s: string) => {
    const i = stages.indexOf(s)
    return i < 0 ? 999 : i
  }
  const rows: TheoLenhHang[] = []
  for (const l of lsx) {
    if (l.closed) continue
    const ps = phieu
      .filter((p) => p.lsx_id === l.id && p.status !== 'da_huy' && !p.reverses_doc_id)
      .sort(
        (a, b) =>
          b.entry_date.localeCompare(a.entry_date) || b.doc_no.localeCompare(a.doc_no),
      )
    const ts = ton
      .filter((t) => t.lsx_id === l.id)
      .sort((a, b) => thuTu(a.stage) - thuTu(b.stage))
    const cho = ps.filter((p) => p.status === 'da_giao')

    const vuong = vuongCua(ps, ts, today)
    rows.push({
      lsx: l,
      phieu: ps.length,
      cho_nhan: cho.length,
      vuong,
      gan_nhat: ps[0] ?? null,
      ton: ts.map((t) => ({ stage: t.stage, ton: t.ton })),
    })
  }
  const k = (s: string | null) => s ?? '9999-99-99'
  return rows.sort(
    (a, b) =>
      (a.vuong ? HANG[a.vuong.kind] : 9) - (b.vuong ? HANG[b.vuong.kind] : 9) ||
      k(a.lsx.ship_date).localeCompare(k(b.lsx.ship_date)) ||
      a.lsx.code.localeCompare(b.lsx.code),
  )
}

/** Chip lọc (Q4): mặc định "Đang vướng". Đếm bằng CHÍNH các vị từ này. */
export const CHIP_TL = ['vuong', 'deu', 'chua_phieu', 'tat_ca'] as const
export type ChipTL = (typeof CHIP_TL)[number]
export function trongChipTL(r: TheoLenhHang, c: ChipTL): boolean {
  switch (c) {
    case 'vuong':
      return r.vuong != null
    case 'deu':
      return r.vuong == null && r.phieu > 0
    case 'chua_phieu':
      return r.phieu === 0
    case 'tat_ca':
      return true
  }
}
