import { BadRequest, Conflict, NotFound } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'
import { assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import {
  chanTrung,
  chuRa,
  chuThemDong,
  chuXoaDong,
  dongTrung,
  gioGonVn,
  soanDoiMa,
  soanDoiTruong,
  TRUONG_CHUNG,
  type LichSuDong,
  type TraMaKq,
  type TruongDong,
} from '@/lib/bang-ke-mua-sua'
import { chanLapLoai, loaiHoSoCo } from '@/lib/vat-tu-lenh-ho-so'
import { LY_DO_KHONG_SO_CHUNG } from '@/lib/vat-tu-theo-lenh'
import { bangKeMuaRepo, type NeedGoc, type TruongPatch } from './bang-ke-mua.repo'
import type { LuuDongInput, ThemDongInput, XoaDongInput } from './bang-ke-mua.schema'
import { poMaterialsRepo } from './po-materials.repo'
import { vatTuLenhRepo } from './vat-tu-lenh.repo'

/**
 * RÀ BẢNG KÊ MUA — phần SỬA của màn "Vật tư theo lệnh" (bản vẽ 4, duyệt
 * 23/12/2026: https://claude.ai/artifact/YCSJMgNZsrT3TeKCmXfFbg).
 *
 * Bước 1: gắn / gỡ mã vật tư cho một dòng bảng kê, đánh dấu đã rà, giữ lịch sử.
 * Bước 2: sửa tên, quy cách, định mức, đơn vị, quy đổi, "Không so", ghi chú.
 * Bước 3: thêm một dòng gõ tay, xoá một dòng (Q7: hỏi lại một câu, nhật ký giữ dòng).
 * Ai sửa (Q5): người soạn được đơn mua của Cung ứng — phòng khác chỉ xem.
 */

/** Thao tác gác phần sửa bảng kê mua — cùng quyền với soạn đơn mua (Q5). */
export const QUYEN_SUA_BANG_KE = 'supply.po.manage'

export const duocSuaBangKe = (user: User): Promise<boolean> =>
  canAction(user, QUYEN_SUA_BANG_KE)

const TRA_TOI_DA = 12

/** Câu chặn khi có người lưu trước: ai, lúc nào — để người bấm biết tải lại. */
async function cauBiSua(need: NeedGoc): Promise<string> {
  const ten = need.updated_by
    ? (await bangKeMuaRepo.tenNguoi([need.updated_by])).get(need.updated_by)
    : null
  const luc = gioGonVn(need.updated_at)
  return ten ? `${ten} vừa sửa dòng này lúc ${luc}.` : `Dòng này vừa được sửa lúc ${luc}.`
}

/** Dòng đang lưu → các trường sửa được, cùng hình với `truongCua` của màn. */
const truocCua = (n: NeedGoc): TruongDong => ({
  ten: n.name,
  quyCach: n.spec,
  dvt: n.unit ?? '',
  dm: n.qty_per_product,
  quyDoi:
    n.per_buy_unit != null ? { so: n.per_buy_unit, dvtMua: n.buy_unit ?? '' } : null,
  khongSo: n.no_compare ? n.no_compare_reason || LY_DO_KHONG_SO_CHUNG : null,
  ghiChu: n.note,
})

/** Trường đổi → cột phải ghi. Quy đổi và không so mỗi thứ là một cặp cột. */
function cotCua(d: Partial<TruongDong>): TruongPatch {
  const p: TruongPatch = {}
  if (d.ten !== undefined) p.name = d.ten
  if (d.quyCach !== undefined) p.spec = d.quyCach
  if (d.dvt !== undefined) p.unit = d.dvt
  if (d.dm !== undefined) p.qty_per_product = d.dm
  if (d.quyDoi !== undefined) {
    p.per_buy_unit = d.quyDoi?.so ?? null
    p.buy_unit = d.quyDoi?.dvtMua ?? null
  }
  if (d.khongSo !== undefined) {
    p.no_compare = d.khongSo != null
    p.no_compare_reason = d.khongSo
  }
  if (d.ghiChu !== undefined) p.note = d.ghiChu
  return p
}

export const bangKeMuaService = {
  /**
   * Ô tra mã: tìm trong danh mục vật tư (cùng bộ tìm + xếp hạng với ô chọn vật tư của
   * form soạn đơn), tồn lấy theo `qty_ok` như cột Tồn kho của chính màn này.
   */
  async traMa(q: string): Promise<TraMaKq[]> {
    const mats = await poMaterialsRepo.search({ q, limit: TRA_TOI_DA })
    const ton = await vatTuLenhRepo.ton(mats.map((m) => m.id))
    return mats.map((m) => ({
      id: m.id,
      code: m.code,
      ten: m.name,
      dvt: m.unit,
      ton: ton.get(m.id) ?? 0,
    }))
  },

  /**
   * MỘT lượt Lưu của một dòng bảng kê. Thứ tự ghi:
   *   1. giành phiên bản của dòng (ghi có điều kiện), kèm các trường đổi của chính
   *      dòng đó — trượt thì 409, chưa ghi gì;
   *   2. nối / gỡ mã ở dòng này và các dòng `ap_cho` (cùng lượt sửa, mỗi dòng ra
   *      việc của riêng nó — `soanDoiMa`);
   *   3. dấu đã rà — CHỈ dòng đang sửa, và sau khi mã đã ghi xong;
   *   4. trường chung (đơn vị, quy đổi, không so) ở các dòng `ap_cho`;
   *   5. nhật ký (nuốt lỗi).
   * Lượt chỉ đổi dấu đã rà hoặc chỉ sửa trường của một dòng là MỘT câu lệnh ghi.
   */
  async luuDong(
    user: User,
    needId: string,
    input: LuuDongInput,
  ): Promise<{ doi: number }> {
    await assertAction(user, QUYEN_SUA_BANG_KE)

    const khacIds = [...new Set(input.ap_cho)].filter((id) => id !== needId)
    const [dsNeed, dsThem] = await Promise.all([
      bangKeMuaRepo.needs([needId, ...khacIds]),
      bangKeMuaRepo.vatTu(input.them),
    ])
    const need = dsNeed.find((n) => n.id === needId)
    if (!need) throw NotFound('Dòng bảng kê này không còn — tải lại trang.')
    // Dòng `ap_cho` đã bị xoá thì bỏ qua: việc của dòng đang sửa vẫn làm được.
    const dong = [need, ...dsNeed.filter((n) => n.id !== needId)]

    if (dsThem.length !== new Set(input.them).size)
      throw BadRequest('Có mã vật tư không còn trong danh mục — tra lại mã.')
    const them = input.them.map((id) => {
      const m = dsThem.find((x) => x.id === id)!
      return { id, code: m.code }
    })

    const noi = await bangKeMuaRepo.noi(dong.map((n) => n.id))
    const viec = dong.map((n, i) => {
      const ma = soanDoiMa({
        truoc: noi.filter((x) => x.need_id === n.id),
        them,
        bo: input.bo,
      })
      // Dòng đang sửa nhận mọi trường; dòng của sản phẩm khác chỉ nhận trường chung.
      const tr = soanDoiTruong(
        truocCua(n),
        input.truong ?? {},
        i === 0 ? undefined : TRUONG_CHUNG,
      )
      return {
        n,
        gan: ma.gan,
        go: ma.go,
        chuMa: ma.chu,
        truong: tr.doi,
        chuTruong: tr.chu,
      }
    })
    const ra = chuRa(!!need.reviewed_at, input.da_ra)
    if (!ra && viec.every((v) => v.chuMa.length === 0 && v.chuTruong.length === 0))
      return { doi: 0 }

    // Chỉ chặn mã ngừng dùng khi nó sắp được gắn MỚI vào một dòng nào đó.
    const sapGan = new Set(viec.flatMap((v) => v.gan))
    const ngung = dsThem.filter((m) => sapGan.has(m.id) && !m.is_active)
    if (ngung.length > 0)
      throw BadRequest(
        `Mã ${ngung.map((m) => m.code).join(', ')} đã ngừng dùng — chọn mã khác.`,
      )

    const chinh = viec[0]
    const doiMaChinh = chinh.chuMa.length > 0
    const dauRa = ra
      ? input.da_ra
        ? { reviewed_at: new Date().toISOString(), reviewed_by: user.id }
        : { reviewed_at: null, reviewed_by: null }
      : null

    // 1 · giành phiên bản
    const moc = await bangKeMuaRepo.giuPhienBan(need.id, input.phien_ban, {
      updated_by: user.id,
      ...cotCua(chinh.truong),
      ...(dauRa && !doiMaChinh ? dauRa : {}),
    })
    if (!moc) {
      const nay = (await bangKeMuaRepo.needs([need.id]))[0]
      throw Conflict(await cauBiSua(nay ?? need), 'DA_DOI')
    }

    // 2 · nối / gỡ mã
    await bangKeMuaRepo.ganMa(
      viec.flatMap((v) => v.gan.map((id) => ({ need_id: v.n.id, material_id: id }))),
    )
    for (const v of viec) await bangKeMuaRepo.goMa(v.n.id, v.go)

    // 3 · dấu đã rà của dòng đang sửa, sau khi mã đã ghi
    if (dauRa && doiMaChinh)
      await bangKeMuaRepo.danhDauRa(need.id, { updated_by: user.id, ...dauRa })

    // 4 · dòng của sản phẩm khác: trường chung, hoặc chỉ ghi người vừa đổi mã
    const khac = viec.slice(1)
    for (const v of khac.filter((v) => v.chuTruong.length > 0))
      await bangKeMuaRepo.suaDong(v.n.id, { updated_by: user.id, ...cotCua(v.truong) })
    await bangKeMuaRepo.cham(
      khac
        .filter((v) => v.chuTruong.length === 0 && v.chuMa.length > 0)
        .map((v) => v.n.id),
      user.id,
    )

    // 5 · nhật ký
    const ghi = viec
      .map((v, i) => ({
        need_id: v.n.id,
        product_id: v.n.product_id,
        need_name: v.n.name,
        changes: [...v.chuTruong, ...v.chuMa, ...(i === 0 && ra ? [ra] : [])],
        actor_id: user.id,
      }))
      .filter((r) => r.changes.length > 0)
    await bangKeMuaRepo.ghiNhatKy(ghi)
    return { doi: ghi.length }
  },

  /**
   * THÊM một dòng vào bảng kê của một sản phẩm (bước 3). Điều kiện theo bản vẽ: có
   * nhóm, tên, ĐVT (schema). Sản phẩm CHƯA có dòng nào cũng thêm được (24/12/2026): đó
   * là cách Cung ứng lập bảng kê cho loại vật tư mà hồ sơ sản phẩm chưa có định mức.
   * Chặn của máy chủ:
   *   · sản phẩm phải còn trong thư viện;
   *   · không trùng tên + quy cách với dòng đã có của sản phẩm (`dongTrung`): thêm nữa
   *     là số cần bị tính hai lần;
   *   · không mở một LOẠI mà định mức hồ sơ của sản phẩm đang lo (`chanLapLoai`,
   *     24/12/2026): mỗi loại một nguồn, thêm một dòng là bảng kê thay hồ sơ cho cả loại.
   * Dòng mới đứng cuối bảng kê của sản phẩm; lưới gom theo nhóm nên nó nằm cuối nhóm.
   */
  async themDong(user: User, input: ThemDongInput): Promise<{ id: string }> {
    await assertAction(user, QUYEN_SUA_BANG_KE)

    const maIds = [...new Set(input.ma)]
    const [dsDong, dsMa, loaiHs, sp] = await Promise.all([
      bangKeMuaRepo.dongCuaSp(input.product_id),
      bangKeMuaRepo.vatTu(maIds),
      vatTuLenhRepo.hoSoLoai([input.product_id]),
      vatTuLenhRepo.tenSp([input.product_id]),
    ])
    if (!sp.has(input.product_id))
      throw NotFound('Sản phẩm này không còn trong thư viện — tải lại trang.')
    const chanLoai = chanLapLoai({
      nhom: input.nhom,
      nhomBangKe: dsDong.map((d) => d.nhom),
      hsLoai: loaiHoSoCo(loaiHs).get(input.product_id),
    })
    if (chanLoai) throw BadRequest(chanLoai, 'LOAI_HO_SO_LO')
    const t: TruongDong = input.truong
    const trung = dongTrung(dsDong, t.ten, t.quyCach)
    if (trung) throw BadRequest(chanTrung(trung).chu, 'DONG_TRUNG')
    if (dsMa.length !== maIds.length)
      throw BadRequest('Có mã vật tư không còn trong danh mục — tra lại mã.')
    const ngung = dsMa.filter((m) => !m.is_active)
    if (ngung.length > 0)
      throw BadRequest(
        `Mã ${ngung.map((m) => m.code).join(', ')} đã ngừng dùng — chọn mã khác.`,
      )

    const cot = cotCua(t)
    const id = await bangKeMuaRepo.chenDong({
      product_id: input.product_id,
      group_name: input.nhom,
      // Dòng đầu tiên của sản phẩm mở bảng kê: không có dòng nào để đứng sau.
      sort_order:
        dsDong.length > 0 ? Math.max(...dsDong.map((d) => d.sort_order)) + 1 : 1,
      name: t.ten,
      spec: cot.spec ?? null,
      unit: t.dvt,
      qty_per_product: cot.qty_per_product ?? null,
      buy_unit: cot.buy_unit ?? null,
      per_buy_unit: cot.per_buy_unit ?? null,
      no_compare: cot.no_compare ?? false,
      no_compare_reason: cot.no_compare_reason ?? null,
      note: cot.note ?? null,
      reviewed_at: input.da_ra ? new Date().toISOString() : null,
      reviewed_by: input.da_ra ? user.id : null,
      actor: user.id,
    })
    try {
      await bangKeMuaRepo.ganMa(maIds.map((m) => ({ need_id: id, material_id: m })))
    } catch (e) {
      // Dòng đã chèn mà mã chưa nối: bỏ dòng, để người bấm thử lại không ra hai dòng.
      await bangKeMuaRepo.xoaDong(id).catch(() => {})
      throw e
    }

    const ra = chuRa(false, input.da_ra)
    await bangKeMuaRepo.ghiNhatKy([
      {
        need_id: id,
        product_id: input.product_id,
        need_name: t.ten,
        changes: [
          ...chuThemDong(
            input.nhom,
            t,
            maIds.map((m) => dsMa.find((x) => x.id === m)!.code),
          ),
          ...(ra ? [ra] : []),
        ],
        actor_id: user.id,
      },
    ])
    return { id }
  },

  /**
   * XOÁ một dòng bảng kê (bước 3, Q7). Người bấm đã được hỏi lại một câu trên màn.
   * Xoá có điều kiện phiên bản: dòng vừa có người sửa thì 409, chưa xoá gì. Nhật ký ghi
   * SAU khi xoá, chụp đủ nội dung dòng (nhóm, quy cách, định mức, quy đổi, mã đã chọn) —
   * đủ để gõ lại đúng dòng đó; `need_id` để rỗng vì dòng không còn.
   */
  async xoaDong(user: User, needId: string, input: XoaDongInput): Promise<{ ok: true }> {
    await assertAction(user, QUYEN_SUA_BANG_KE)

    const [dsNeed, noi] = await Promise.all([
      bangKeMuaRepo.needs([needId]),
      bangKeMuaRepo.noi([needId]),
    ])
    const need = dsNeed[0]
    if (!need) throw NotFound('Dòng bảng kê này không còn — tải lại trang.')

    if (!(await bangKeMuaRepo.xoaDong(need.id, input.phien_ban))) {
      const nay = (await bangKeMuaRepo.needs([need.id]))[0]
      if (!nay) throw NotFound('Dòng bảng kê này không còn — tải lại trang.')
      throw Conflict(await cauBiSua(nay), 'DA_DOI')
    }

    await bangKeMuaRepo.ghiNhatKy([
      {
        need_id: null,
        product_id: need.product_id,
        need_name: need.name,
        changes: chuXoaDong(
          need.group_name,
          truocCua(need),
          noi.filter((x) => !x.goiY).map((x) => x.code),
        ),
        actor_id: user.id,
      },
    ])
    return { ok: true }
  },

  /**
   * Lịch sử sửa của các dòng (mới trước) + tên người — cho ngăn chi tiết. null khi
   * không đọc được nhật ký: màn ẩn khối lịch sử, phần còn lại không ảnh hưởng.
   */
  async lichSu(needIds: string[]): Promise<Record<string, LichSuDong[]> | null> {
    const rows = await bangKeMuaRepo.nhatKy(needIds)
    if (!rows) return null
    const ten = await bangKeMuaRepo.tenNguoi(
      rows.map((r) => r.actor_id).filter((x): x is string => !!x),
    )
    const out: Record<string, LichSuDong[]> = {}
    for (const r of rows) {
      const list = (out[r.need_id] ??= [])
      list.push({
        luc: r.created_at,
        ai: r.actor_id ? (ten.get(r.actor_id) ?? null) : null,
        doi: r.changes,
      })
    }
    return out
  },
}
