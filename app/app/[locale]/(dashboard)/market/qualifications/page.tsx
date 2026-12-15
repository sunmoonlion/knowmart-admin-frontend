import { rolesForPage } from '@/lib/staff-access'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

import { QualificationReview } from '@/components/market-admin/market-admin'
import { requireAnyRole } from '@/lib/server/auth-session'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav')
  return { title: t('marketQualifications'), robots: { index: false, follow: false } }
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const session = await requireAnyRole(locale, rolesForPage('market-qualifications'))
  const t = await getTranslations('marketAdmin')

  return (
    <div data-route-class="authenticated-workspace">
      <div className="admin-page-heading">
        <h1 className="text-2xl font-semibold tracking-tight">{t('qualificationsTitle')}</h1>
        <p className="text-muted-foreground mt-2">{t('qualificationsLead')}</p>
      </div>
      <div className="mt-6">
        <QualificationReview
          supervisor={session.user.roles.includes('knowmart.manager')}
          actor={session.user.actor_id}
          csrfToken={session.csrf_token}
        />
      </div>
    </div>
  )
}
