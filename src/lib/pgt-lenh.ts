import type { TheoDv } from './pgt-list'
import { vuongCua, type TheoLenhPhieu, type Vuong } from './pgt-theo-lenh'

/**
 * TRANG GIAO NHẬN CỦA MỘT LỆNH (`/thongke/giao-nhan/lenh/[id]`, bản vẽ
 * https://claude.ai/artifact/97Zyer67kqdS7MdXHLxVyR màn 2, duyệt Q1–Q5
 * 04/12/2026). Dải đường đi: mỗi chặng (công đoạn GIAO) một ô — xong · đã giao
 * · đã nhận · còn chưa giao — và câu vướng của chặng bằng CHÍNH `vuongCua` của
 * tab Theo lệnh. Số xong / giao / còn lấy từ dòng nguồn lưới Lập phiếu (máy chủ
 * gom sẵn theo đơn vị); số nhận cộng từ phiếu. Thuần, có test.
 */

/** Một chặng theo dòng nguồn (máy chủ gom từ `tinhNguon`, theo đơn vị). */
export type ChangNguon = {
  stage: string
  /** Công đoạn nhận gợi ý (kế tiếp hay gặp nhất). */
  next_stage: string | null
  xong: TheoDv
  giao: TheoDv
  con: TheoDv
  ghi_cuoi: string | null
  giao_cuoi: string | null
}

export type LenhPhieu = TheoLenhPhieu & {
  /** null = chưa nhận. */
  nhan: TheoDv | null
  reversed_by_no: string | null
}

export type ChangTrang = 'vuong' | 'deu' | 'chua_phieu' | 'chua_toi'

export type Chang<P extends LenhPhieu = LenhPhieu> = {
  stage: string
  /** Công đoạn nhận: phiếu hay giao tới nhất, chưa có phiếu thì gợi ý nguồn. */
  to_stage: string | null
  xong: TheoDv
  giao: TheoDv
  nhan: TheoDv
  con: TheoDv
  /** Phiếu đi từ chặng (gồm huỷ / đảo), mới trước — bảng gom theo chặng bày đủ. */
  phieu: P[]
  /** Phiếu tính số: bỏ huỷ, phiếu đảo, phiếu đã bị đảo. */
  hieu_luc: number
  cho_nhan: number
  vuong: Vuong | null
  trang: ChangTrang
}

const r3 = (x: number) => Math.round(x * 1000) / 1000
const coSo = (xs: TheoDv) => xs.some(([, q]) => Math.abs(q) > 0.0005)

export function congDv(xs: TheoDv[]): TheoDv {
  const m = new Map<string, number>()
  for (const x of xs) for (const [u, q] of x) m.set(u, r3((m.get(u) ?? 0) + q))
  return [...m]
}

export function dsChang<P extends LenhPhieu>(
  nguon: ChangNguon[],
  phieu: P[],
  stages: string[],
  today: string,
): Chang<P>[] {
  const thuTu = (s: string) => {
    const i = stages.indexOf(s)
    return i < 0 ? 999 : i
  }
  const tat = [
    ...new Set([...nguon.map((n) => n.stage), ...phieu.map((p) => p.from_stage)]),
  ]
  tat.sort((a, b) => thuTu(a) - thuTu(b))
  return tat.map((stage) => {
    const n = nguon.find((x) => x.stage === stage)
    const ps = phieu
      .filter((p) => p.from_stage === stage)
      .sort(
        (a, b) =>
          b.entry_date.localeCompare(a.entry_date) || b.doc_no.localeCompare(a.doc_no),
      )
    // Phiếu đảo là số ÂM của phiếu gốc — bỏ cả hai thì số giao / nhận vẫn đúng.
    const hl = ps.filter(
      (p) => p.status !== 'da_huy' && !p.reverses_doc_id && !p.reversed_by_no,
    )
    const den = new Map<string, number>()
    for (const p of hl) den.set(p.to_stage, (den.get(p.to_stage) ?? 0) + 1)
    const toNhieu = [...den].sort((a, b) => b[1] - a[1])[0]?.[0]
    const con = n?.con ?? []
    const vuong = vuongCua(
      hl,
      coSo(con)
        ? [
            {
              stage,
              ton: con,
              ghi_cuoi: n?.ghi_cuoi ?? null,
              giao_cuoi: n?.giao_cuoi ?? null,
            },
          ]
        : [],
      today,
    )
    const xong = n?.xong ?? []
    const giao = n?.giao ?? []
    const trang: ChangTrang = vuong
      ? 'vuong'
      : hl.length
        ? 'deu'
        : coSo(xong) || coSo(giao)
          ? 'chua_phieu'
          : 'chua_toi'
    return {
      stage,
      to_stage: toNhieu ?? n?.next_stage ?? null,
      xong,
      giao,
      nhan: congDv(hl.filter((p) => p.status === 'da_nhan').map((p) => p.nhan ?? [])),
      con,
      phieu: ps,
      hieu_luc: hl.length,
      cho_nhan: hl.filter((p) => p.status === 'da_giao').length,
      vuong,
      trang,
    }
  })
}
