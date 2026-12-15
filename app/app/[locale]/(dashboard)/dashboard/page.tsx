import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { QualificationReview } from '@/components/market-admin/qualification-desk'
import { canPerform } from '@/lib/staff-access'
import { LogoutButton } from '@/components/auth/logout-button'
import { requireBrowserSession } from '@/lib/server/auth-session'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('meta')

  return {
    title: t('workspaceTitle'),
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function DashboardPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const session = await requireBrowserSession(locale)
  const t = await getTranslations('auth')
  const tNav = await getTranslations('nav')

  return (
    <div data-route-class="authenticated-workspace">
      <div className="admin-page-heading">
        <h1 className="text-2xl font-semibold tracking-tight">{tNav('dashboard')}</h1>
        <p className="text-muted-foreground mt-2">{t('dashboardWelcome')}</p>
        <p className="text-muted-foreground mt-1 text-sm">
          {t('signedInAs', {
            name: session.user.display_name ?? session.user.email ?? session.user.actor_id,
          })}
        </p>
      </div>
      {canPerform(session.user.roles, 'qualification_queue') && (
        <section className="mt-6 space-y-3">
          <h2 className="text-xl font-semibold">{tNav('marketQualifications')}</h2>
          <QualificationReview
            actor={session.user.actor_id}
            csrfToken={session.csrf_token}
            supervisor={session.user.roles.includes('knowmart.manager')}
          />
        </section>
      )}
      <div className="mt-6">
        <LogoutButton
          csrfToken={session.csrf_token}
          locale={locale}
          label={t('logout')}
          errorLabel={t('logoutFailed')}
        />
      </div>
    </div>
  )
}
