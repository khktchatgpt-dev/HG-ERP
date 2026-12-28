'use client'

import { useRef, type ReactNode } from 'react'
import Image from 'next/image'
import { Btn } from '@/components/kit'
import type { ChiTietMa } from '@/modules/core/exec/chi-tiet-ma.service'
import { CHU_NGAY, ngayGon, so } from '../../chung'

/** Thông tin sản phẩm ở đầu màn: ảnh, khách, kích thước, vật liệu, ngày giao. */
const ChuaKhai = () => <span className="text-[var(--ink-3)]">chưa khai</span>

function O({ ten, children }: { ten: string; children: ReactNode }) {
  return (
    <div className="text-k-body grid min-w-0 grid-cols-[92px_minmax(0,1fr)] gap-2">
      <dt className="text-[var(--ink-3)]">{ten}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  )
}

function Anh({ d }: { d: ChiTietMa }) {
  const hop = useRef<HTMLDialogElement>(null)
  const khung =
    'grid size-[96px] shrink-0 place-items-center overflow-hidden border border-[var(--line)] bg-white'
  if (!d.tt.anh)
    return (
      <div className={`${khung} text-k-sm text-center text-[var(--ink-3)]`}>
        Chưa có ảnh
      </div>
    )
  return (
    <>
      <button
        type="button"
        aria-label={`Xem ảnh lớn của ${d.code}`}
        className={`${khung} cursor-zoom-in`}
        onClick={() => hop.current?.showModal()}
      >
        <Image
          src={d.tt.anh}
          alt=""
          width={84}
          height={84}
          className="size-full object-contain"
        />
      </button>
      <dialog
        ref={hop}
        aria-label={`Ảnh ${d.code}`}
        className="m-auto w-[min(92vw,880px)] rounded-[var(--radius)] bg-[var(--surface-card)] p-3 backdrop:bg-black/70"
        onClick={(e) => e.target === hop.current && hop.current.close()}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <b className="text-k-lg min-w-0 break-words">
            {d.code} · {d.ten}
          </b>
          <Btn onClick={() => hop.current?.close()}>Đóng</Btn>
        </div>
        <Image
          src={d.tt.anh}
          alt={`${d.code} ${d.ten}`}
          width={880}
          height={660}
          loading="lazy"
          className="h-[70vh] w-full bg-white object-contain"
        />
      </dialog>
    </>
  )
}

export function ThongTin({ d }: { d: ChiTietMa }) {
  const { tt } = d
  const coNgay = tt.giao.some((g) => g.ngay)
  return (
    <div className="flex shrink-0 gap-4 bg-[var(--surface-card)] px-[var(--gutter)] py-2.5">
      <Anh d={d} />
      <dl className="flex min-w-0 flex-1 flex-col gap-0.5">
        <O ten="Khách">
          <b className="font-semibold">{tt.khach ?? <ChuaKhai />}</b>
        </O>
        <O ten="D × R × C">
          <span className={CHU_NGAY}>{tt.kich_thuoc ?? <ChuaKhai />}</span>
        </O>
        {tt.ho_so_ten && <O ten="Hồ sơ">{tt.ho_so_ten}</O>}
        <O ten="Vật liệu">
          {tt.vat_lieu.length ? (
            tt.vat_lieu.map((v) => (
              <div key={v.ten}>
                <span className="text-[var(--ink-2)]">{v.ten}:</span> {v.mo_ta}
              </div>
            ))
          ) : (
            <ChuaKhai />
          )}
        </O>
        <O ten="Ngày giao">
          {coNgay ? (
            <ul className={`${CHU_NGAY} flex flex-wrap gap-x-4`}>
              {tt.giao.map((g) => (
                <li key={g.ngay ?? 'chua'} className="whitespace-nowrap">
                  <b className="font-semibold">
                    {g.ngay ? ngayGon(g.ngay, d.today) : 'Chưa có ngày'}
                  </b>
                  : {so(g.sl)}
                </li>
              ))}
            </ul>
          ) : (
            <ChuaKhai />
          )}
        </O>
        <O ten="Hạn cả lệnh">
          <span className={CHU_NGAY}>
            {tt.han ? ngayGon(tt.han, d.today) : <ChuaKhai />}
          </span>
        </O>
        {d.chua_co_so.length > 0 && <O ten="Chưa ghi sổ">{d.chua_co_so.join(', ')}</O>}
      </dl>
    </div>
  )
}
