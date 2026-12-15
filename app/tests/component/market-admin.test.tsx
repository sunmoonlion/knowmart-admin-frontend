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
      if (path.includes('/qualifications')) {
        const assigned = calls.some((c) => (c.body as { action: string }).action === 'claim')
        const row = {
          id: 'q1',
          publisher_id: 'p1',
          generation: 1,
          revision: assigned ? 2 : 1,
          stage: 'approved',
          kind: 'license',
          received_at: '2026-11-30T01:02:03Z',
          assigned,
        }
        if (method === 'POST') {
          calls.push({ method, path, body: JSON.parse(String(init.body)) })
          return json({
            receipt: 'confirmed',
            revision: row.revision + 1,
            stage: assigned ? 'revoked' : 'approved',
          })
        }
        if (path.endsWith('/q1'))
          return json({
            ...row,
            publisher: { name: '测试机构', kind: 'organization' },
            license: { license_name: '许可证', license_no: '9', category: { name: '证券' } },
            documents: [],
            history: [],
          })
        return json({
          items: String(input).includes('view=approved') ? [row] : [],
          total: 1,
          page: 1,
          more: false,
          at: row.received_at,
        })
      }
      if (method !== 'GET') {
        calls.push({ method, path, body: JSON.parse(String(init.body ?? 'null')) })
        return json(null, 204)
      }
      if (path.endsWith('/queue')) {
        return json({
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

  it('审核员领取已审证照后核对，填写理由后才能撤销这一项', async () => {
    page(<QualificationReview actor="reviewer" supervisor={false} csrfToken="csrf" />)
    fireEvent.click(
      await screen.findByRole('button', { name: messages.marketAdmin.approvedPublishers }),
    )
    fireEvent.click(await screen.findByRole('button', { name: '领取' }))
    expect(await screen.findByText(/许可证/)).toBeVisible()
    const revoke = screen.getByRole('button', { name: messages.marketAdmin.revoke })
    expect(revoke).toBeDisabled()
    fireEvent.change(screen.getByLabelText(messages.marketAdmin.revokeNote), {
      target: { value: '证照伪造' },
    })
    fireEvent.click(revoke)
    await waitFor(() =>
      expect(calls).toEqual(
        ['claim', 'revoke'].map((action, i) => ({
          path: '/api/admin/v1/knowmart/market/qualifications/q1',
          method: 'POST',
          body: {
            operation: expect.any(String),
            action,
            revision: i + 1,
            generation: 1,
            ...(i ? { note: '证照伪造' } : {}),
          },
        })),
      ),
    )
    expect(await screen.findByText(/已记录「撤销」/)).toBeVisible()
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
