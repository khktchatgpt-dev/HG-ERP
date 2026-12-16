// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ToastProvider } from '@/components/kit'
import { ToastProvider as UiToastProvider } from '@/components/ui/Toast'
import fixtures from '@/test/fixtures/don-chi-tiet.json'
import { poUpdateSchema } from '@/modules/dept/supply/pos.schema'
import { DonChungTuScreen } from './DonChungTuScreen'

/**
 * CỘT "THUỘC SP" (14/12/2026, bản vẽ KSMTZ7fhSnzuTyVyt818Uh Q1): gõ tên SP, Enter
 * ở ô trống chép tên dòng trên, lưu gửi `for_product` qua đúng luật server. Đơn GIẢ
 * dựng từ bản đóng băng — không đụng DB.
 */

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/mua-hang/don/x',
}))
const api = vi.fn()
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: (...a: unknown[]) => api(...a),
}))
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ notes: [] })))),
  )
  api.mockImplementation((url: string) =>
    Promise.resolve(
      url.includes('/needs?') ? { needs: [] } : { po: { id: 'x', code: 'x' } },
    ),
  )
})
afterEach(() => {
  cleanup()
  api.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type Props = Parameters<typeof DonChungTuScreen>[0]

function don(): Props {
  const p = structuredClone(fixtures['cho-duyet']) as unknown as Props
  return {
    ...p,
    mode: 'edit',
    po: { ...p.po!, status: 'draft' },
    lines: p.lines.slice(0, 3).map((l, i) => ({
      ...l,
      for_product: i === 0 ? 'Arm Chair' : null,
      lsx_split: [],
    })),
  }
}
const luu = () => api.mock.calls.filter(([u]) => String(u).includes('/supply/pos/'))

describe('màn đơn mua — cột Thuộc SP', () => {
  it('Enter ở ô trống chép tên SP dòng trên; gõ tên mới; lưu gửi for_product qua luật server', async () => {
    render(
      <UiToastProvider>
        <ToastProvider>
          <DonChungTuScreen {...don()} />
        </ToastProvider>
      </UiToastProvider>,
    )
    expect(screen.getByRole('columnheader', { name: 'Thuộc SP' })).toBeTruthy()
    const o = (n: number) => screen.getByRole('textbox', { name: `Thuộc SP dòng ${n}` }) as HTMLTextAreaElement // prettier-ignore
    expect(o(1).value).toBe('Arm Chair')

    fireEvent.focus(o(2))
    fireEvent.keyDown(o(2), { key: 'Enter' })
    fireEvent.blur(o(2))
    expect(o(2).value).toBe('Arm Chair')

    fireEvent.focus(o(3))
    fireEvent.change(o(3), { target: { value: 'Syrid Middle' } })
    fireEvent.blur(o(3))

    const truoc = luu().length
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await vi.waitFor(() => expect(luu().length).toBe(truoc + 1))
    const body = (
      luu().at(-1)![1] as { body: { lines: { for_product?: string | null }[] } }
    ).body
    expect(body.lines.map((l) => l.for_product)).toEqual([
      'Arm Chair',
      'Arm Chair',
      'Syrid Middle',
    ])
    const r = poUpdateSchema.safeParse(body)
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true)
  })
})
