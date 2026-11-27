// 供需市场的运营（SDD 0018 第十一节）：条目审核要写理由才能不通过；举报核实就下架；
// 小店停店、恢复要写理由（第 7 之二小节）
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ListingReview,
  QualificationReview,
  ReportsScreen,
  ShopsScreen,
} from '@/components/market-admin/market-admin'
import messages from '@/messages/zh-CN.json'

type Call = { method: string; path: string; body: unknown }
let calls: Call[] = []

beforeEach(() => {
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init: RequestInit = {}) => {
      const path = String(input).split('?')[0]
      const method = init.method ?? 'GET'
      const json = (body: unknown, status = 200) =>
        new Response(status === 204 ? null : JSON.stringify(body), {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      if (method !== 'GET') {
        calls.push({ method, path, body: JSON.parse(String(init.body ?? 'null')) })
        return json(null, 204)
      }
      if (path.endsWith('/queue')) {
        return json({
          publishers: [],
          approved_publishers: [
            {
              publisher_id: 'p1',
              name: '某某证券',
              kind: 'organization',
              licenses: [
                {
                  license_id: 'lic1',
                  category: { name: '证券 / 期货投资咨询' },
                  license_name: '许可证',
                  license_no: '9',
                },
              ],
            },
          ],
          licenses: [],
          experts: [],
          formal_listings: [
            {
              listing_id: 'fm1',
              title: '三表勾稽专家',
              purpose: '保证收益翻倍的分析方法',
              method_kind: 'expert',
              version: 1,
              category: { name: '经营管理咨询' },
              regulated_category: { name: '经营管理咨询' },
              price: '29.00',
              publisher: { name: '某某证券', kind: 'organization' },
              public_contract: {
                public_inputs: [{ name: 'rows', domain_label: '报表行' }],
                what_to_return: [{ name: 'report', domain_label: '核验回执' }],
              },
              flagged: ['保证收益', '翻倍'],
            },
          ],
          knowledge: [
            {
              listing_id: 'l1',
              title: '2024 行业数据',
              category: { name: '信息查询' },
              price: '50.00',
              description: '稳赚的数据',
              items: [{ name: '行业数据.xlsx' }],
              sample: '',
              rights_statement: '自己整理',
              flagged: ['稳赚'],
            },
          ],
        })
      }
      if (path.endsWith('/reports')) {
        return json({
          items: [
            {
              report_id: 'r1',
              target_kind: 'knowledge',
              target_id: 'l1',
              reason: '有收益承诺',
              status: 'open',
              note: null,
            },
          ],
        })
      }
      if (path.endsWith('/shops')) {
        return json({
          items: [
            {
              shop_id: 's1',
              name: '张三的数据铺',
              owner_subject: 'u-1',
              status: 'suspended',
              status_note: '屡次违规',
              publisher: { name: '张三工作室' },
              history: [{ kind: 'suspended', note: '屡次违规', at: '2026-10-29T00:00:00Z' }],
            },
          ],
        })
      }
      return json({ code: 'not_found' }, 404)
    }),
  )
})

afterEach(() => vi.unstubAllGlobals())

function page(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="zh-CN" messages={messages} timeZone="Asia/Shanghai">
        {node}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  )
}

describe('供需市场的运营', () => {
  it('条目审核：标出禁止类词；不通过要写理由', async () => {
    page(<ListingReview csrfToken="csrf" />)
    const section = within(await screen.findByRole('region', { name: '知识条目' }))
    expect(await section.findByText('出现了禁止类的词：稳赚')).toBeInTheDocument()
    const reject = section.getByRole('button', { name: '不通过' })
    expect(reject).toBeDisabled()
    fireEvent.change(section.getByLabelText('说明'), { target: { value: '有收益承诺' } })
    fireEvent.click(reject)
    await waitFor(() =>
      expect(calls).toEqual([
        {
          method: 'POST',
          path: '/api/admin/v1/knowmart/market/knowledge/l1/decision',
          body: { approve: false, note: '有收益承诺' },
        },
      ]),
    )
    const formalSection = within(
      await screen.findByRole('region', { name: messages.marketAdmin.formalListings }),
    )
    expect(formalSection.getByText('出现了禁止类的词：保证收益、翻倍')).toBeInTheDocument()
    fireEvent.click(formalSection.getByRole('button', { name: '通过' }))
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/admin/v1/knowmart/market/formal-methods/fm1/decision',
        body: { approve: true, note: '' },
      }),
    )
  })

  it('举报：核实就下架', async () => {
    page(<ReportsScreen csrfToken="csrf" />)
    fireEvent.click(await screen.findByRole('button', { name: '核实，下架' }))
    await waitFor(() =>
      expect(calls[0]).toEqual({
        method: 'POST',
        path: '/api/admin/v1/knowmart/market/reports/r1/decision',
        body: { uphold: true, note: '' },
      }),
    )
  })

  it('资质审核：审过的主体与证照可以撤销，要写理由（Fable 评审 P2-8）', async () => {
    page(<QualificationReview csrfToken="csrf-token-value-that-is-long-enough-1234" />)
    const block = within(
      await screen.findByRole('region', { name: messages.marketAdmin.approvedPublishers }),
    )
    const [whole, one] = await block.findAllByRole('button', { name: messages.marketAdmin.revoke })
    expect(one).toBeDisabled()
    const [, licenseNote] = block.getAllByLabelText(messages.marketAdmin.revokeNote)
    fireEvent.change(licenseNote!, { target: { value: '证照伪造' } })
    fireEvent.click(one!)
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'POST',
        path: '/api/admin/v1/knowmart/market/licenses/lic1/revocation',
        body: { note: '证照伪造' },
      }),
    )
    expect(whole).toBeDisabled()
  })

  it('小店处置：停了的店写理由才能恢复，留痕看得到', async () => {
    page(<ShopsScreen csrfToken="csrf" />)
    expect(await screen.findByText('停店理由：屡次违规')).toBeInTheDocument()
    expect(screen.getByText('停店：屡次违规', { exact: false })).toBeInTheDocument()
    const restore = screen.getByRole('button', { name: '恢复' })
    expect(restore).toBeDisabled()
    fireEvent.change(screen.getByLabelText('理由（店主看得到）'), { target: { value: '整改完' } })
    fireEvent.click(restore)
    await waitFor(() =>
      expect(calls).toEqual([
        {
          method: 'POST',
          path: '/api/admin/v1/knowmart/market/shops/s1/restoration',
          body: { note: '整改完' },
        },
      ]),
    )
  })
})
