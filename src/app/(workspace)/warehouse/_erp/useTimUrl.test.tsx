// @vitest-environment happy-dom
import { createContext, use, useEffect, useMemo, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { baoDangTai } from '@/lib/tai-trang'
import { TRE_TIM_MS, useTimUrl } from './useTimUrl'

/**
 * Ô TÌM GÕ-LÀ-RA KHÔNG ĐƯỢC ĐÁNH NHAU VỚI NGƯỜI GÕ (08/12/2026, chủ dự án: "gõ tìm
 * kiếm nhảy giá trị liên tục"). Đo trên màn thật: gõ "nhom hop 20x40" nhịp 0,42 s
 * mỗi phím → ô thành "nhoo20x40", vì kết quả của câu gửi TRƯỚC về sau khi câu SAU
 * đã gửi, và hook coi nó là "đổi từ ngoài" rồi chép đè lên ô.
 *
 * Bộ định tuyến GIẢ ở đây giữ đúng hai điều của Next mà lỗi phụ thuộc vào:
 *  · `replace` không đổi URL ngay — test tự cho từng lượt "về" (`ve`), theo thứ tự
 *    nào cũng được, hoặc cho nó "mất" (bị lượt khác chen, không bao giờ về);
 *  · `giuCho` = lượt chuyển tiếp (`useTransition`) còn treo tới khi lượt đó về. Tắt
 *    đi để thử trường hợp xấu: bộ định tuyến báo xong sớm trong khi dữ liệu còn bay.
 */
type Bay = { url: string; ve: () => void; mat: () => void }
const bay: Bay[] = []
let giuCho = true
let datUrl: (search: string) => void = () => {}
const Url = createContext(new URLSearchParams(''))

const cat = (url: string) => url.split('?')[1] ?? ''
const router = {
  replace: (url: string) => {
    let xong: () => void = () => {}
    const p = new Promise<void>((r) => (xong = r))
    bay.push({
      url,
      ve: () => {
        datUrl(cat(url))
        xong()
      },
      mat: xong,
    })
    return giuCho ? p : undefined
  },
  push: vi.fn(),
  refresh: vi.fn(),
}
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/warehouse/vat-tu',
  useSearchParams: () => use(Url),
}))

/** Màn thử: ô tìm + nút "Bỏ lọc" + một tab — đúng cách hai màn Kho đang gọi hook. */
function Man({ q: qUrl }: { q: string }) {
  const { q, setQ, dangTim, timNgay } = useTimUrl(qUrl)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        timNgay()
      }}
    >
      <input aria-label="tim" value={q} onChange={(e) => setQ(e.target.value)} />
      <output aria-label="trang-thai">{dangTim ? 'dang-tim' : 'ranh'}</output>
      <button
        type="button"
        onClick={() => {
          setQ('')
          baoDangTai('/warehouse/vat-tu')
        }}
      >
        Bỏ lọc
      </button>
    </form>
  )
}
function Gia({ dau }: { dau: string }) {
  const [search, setSearch] = useState(dau)
  useEffect(() => {
    datUrl = setSearch
  }, [])
  const params = useMemo(() => new URLSearchParams(search), [search])
  return (
    <Url.Provider value={params}>
      <Man q={params.get('q') ?? ''} />
    </Url.Provider>
  )
}

const o = () => screen.getByLabelText('tim') as HTMLInputElement
const ban = () => screen.getByLabelText('trang-thai').textContent
const go = (v: string) => fireEvent.change(o(), { target: { value: v } })
const troi = (ms: number) => act(async () => void vi.advanceTimersByTime(ms))
const ve = (i: number) => act(async () => bay[i].ve())
const dung = (dau = '') => render(<Gia dau={dau} />)

beforeEach(() => {
  vi.useFakeTimers()
  bay.length = 0
  giuCho = true
})
afterEach(async () => {
  // Thả hết lượt còn treo: React gộp MỌI lượt chuyển tiếp bất đồng bộ đang chạy làm
  // một, lượt bỏ lửng của ca trước sẽ giữ `isPending` của ca sau ở true mãi.
  await act(async () => bay.forEach((b) => b.mat()))
  cleanup()
  vi.useRealTimers()
})

describe('useTimUrl — ô tìm ghi lên URL', () => {
  it('ngừng gõ thì tự tìm; kết quả về thì hết "đang tìm"', async () => {
    dung()
    go('thep')
    expect(bay).toHaveLength(0)
    await troi(TRE_TIM_MS)
    expect(bay.map((b) => b.url)).toEqual(['/warehouse/vat-tu?q=thep'])
    expect(ban()).toBe('dang-tim')
    await ve(0)
    expect(o().value).toBe('thep')
    expect(ban()).toBe('ranh')
  })

  it('gõ chậm từng phím: kết quả câu cũ về KHÔNG đè chữ đang gõ, và mỗi lúc chỉ một lượt tìm', async () => {
    dung()
    go('n')
    await troi(420) // "n" đã gửi
    go('nh')
    await troi(420)
    go('nho')
    await troi(420)
    go('nhom')
    expect(bay.map((b) => b.url)).toEqual(['/warehouse/vat-tu?q=n'])
    await ve(0) // kết quả của "n" về muộn, lúc ô đã là "nhom"
    expect(o().value).toBe('nhom')
    expect(ban()).toBe('dang-tim')
    await troi(TRE_TIM_MS)
    expect(bay.map((b) => b.url)).toEqual([
      '/warehouse/vat-tu?q=n',
      '/warehouse/vat-tu?q=nhom',
    ])
    await ve(1)
    expect(o().value).toBe('nhom')
    expect(ban()).toBe('ranh')
  })

  it('lượt trước về lúc người dùng đã ngừng gõ lâu → gửi câu mới NGAY, không chờ thêm một nhịp', async () => {
    dung()
    go('n')
    await troi(TRE_TIM_MS)
    go('nhom')
    await troi(2000)
    expect(bay).toHaveLength(1)
    await ve(0)
    await troi(0)
    expect(bay.map((b) => b.url)).toEqual([
      '/warehouse/vat-tu?q=n',
      '/warehouse/vat-tu?q=nhom',
    ])
  })

  it('bộ định tuyến báo xong sớm (nhiều lượt cùng bay): kết quả cũ về lệch vẫn không đè ô gõ', async () => {
    giuCho = false
    dung()
    go('n')
    await troi(420)
    go('nh')
    await troi(420)
    go('nho')
    await troi(420)
    go('nhom')
    expect(bay.map((b) => b.url)).toEqual([
      '/warehouse/vat-tu?q=n',
      '/warehouse/vat-tu?q=nh',
      '/warehouse/vat-tu?q=nho',
    ])
    await ve(0)
    expect(o().value).toBe('nhom')
    await ve(1)
    expect(o().value).toBe('nhom')
    await ve(2)
    expect(o().value).toBe('nhom')
    await troi(TRE_TIM_MS)
    await ve(3)
    expect(bay[3].url).toBe('/warehouse/vat-tu?q=nhom')
    expect(o().value).toBe('nhom')
    expect(ban()).toBe('ranh')
  })

  it('Enter tìm ngay; đang có lượt bay thì câu mới đi ngay khi lượt đó về', async () => {
    dung()
    go('sat')
    fireEvent.submit(o().form!)
    expect(bay.map((b) => b.url)).toEqual(['/warehouse/vat-tu?q=sat'])
    go('sat vuong')
    fireEvent.submit(o().form!)
    expect(bay).toHaveLength(1)
    await ve(0)
    await troi(0)
    expect(bay[1].url).toBe('/warehouse/vat-tu?q=sat+vuong')
    await ve(1)
    await troi(TRE_TIM_MS * 3)
    expect(bay).toHaveLength(2) // không gửi trùng
  })

  it('URL đổi từ ngoài (Back, link ?q=) → ô gõ theo URL, không gửi lại', async () => {
    dung('q=thep')
    expect(o().value).toBe('thep')
    await act(async () => datUrl('q=NH-0591'))
    expect(o().value).toBe('NH-0591')
    await troi(TRE_TIM_MS * 3)
    expect(bay).toHaveLength(0)
  })

  it('đổi trang, sang tab mà `q` không đổi → chữ đang gõ dở còn nguyên', async () => {
    dung('q=thep')
    go('thep vuong')
    await act(async () => datUrl('q=thep&ro=all'))
    expect(o().value).toBe('thep vuong')
  })

  it('"Bỏ lọc" khi máy chủ chậm: ô tìm KHÔNG chen một lượt replace vào trước khi trang kia về', async () => {
    dung('q=thep&nhom=S%E1%BA%AFt')
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc' }))
    expect(o().value).toBe('')
    await troi(TRE_TIM_MS * 4) // máy chủ chưa trả, URL còn q=thep&nhom=…
    expect(bay).toHaveLength(0)
    await act(async () => datUrl(''))
    await troi(TRE_TIM_MS * 4)
    expect(bay).toHaveLength(0)
    expect(o().value).toBe('')
    expect(ban()).toBe('ranh')
  })

  it('gõ xong bấm tab ngay (chưa kịp gửi): chờ trang kia về rồi mới tìm, giữ tham số MỚI của URL', async () => {
    dung()
    go('thep')
    await troi(100)
    await act(async () => baoDangTai('/warehouse/vat-tu?ro=no_min')) // màn gọi router.push qua useRouterBao
    await troi(TRE_TIM_MS * 4)
    expect(bay).toHaveLength(0)
    await act(async () => datUrl('ro=no_min'))
    await troi(0)
    expect(bay.map((b) => b.url)).toEqual(['/warehouse/vat-tu?ro=no_min&q=thep'])
    expect(o().value).toBe('thep')
  })

  it('lượt tìm bị trang khác chen mất (không bao giờ về) → tự gửi lại, ô và bảng không lệch nhau mãi', async () => {
    dung()
    go('thep')
    await troi(TRE_TIM_MS)
    expect(bay).toHaveLength(1)
    await act(async () => {
      datUrl('ro=all') // lượt push của tab về trước, URL không có q
      bay[0].mat()
    })
    await troi(TRE_TIM_MS)
    expect(bay[1].url).toBe('/warehouse/vat-tu?ro=all&q=thep')
    await ve(1)
    expect(o().value).toBe('thep')
    expect(ban()).toBe('ranh')
  })

  it('gõ rồi xoá về đúng câu đang nằm trên URL → không gửi gì', async () => {
    dung('q=thep')
    go('thepx')
    await troi(100)
    go('thep')
    await troi(TRE_TIM_MS * 3)
    expect(bay).toHaveLength(0)
    expect(ban()).toBe('ranh')
  })
})
