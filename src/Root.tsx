import { lazy, Suspense } from 'react'
import { WORKSPACE_ENABLED } from './lib/site'

// Every page is its own chunk, so the landing page does not download the wallet and encryption code.
const App = lazy(() => import('./App'))
const LandingPage = lazy(() => import('./LandingPage'))
const DocsPage = lazy(() => import('./DocsPage'))
const VerifyPage = lazy(() => import('./VerifyPage'))
const WorkspacePage = lazy(() => import('./WorkspacePage'))
const WorkspaceDisabled = lazy(() => import('./WorkspaceDisabled'))
const PrivacyPage = lazy(() => import('./LegalPages').then((module) => ({ default: module.PrivacyPage })))
const TermsPage = lazy(() => import('./LegalPages').then((module) => ({ default: module.TermsPage })))

function Page() {
  const path = window.location.pathname
  if (path.startsWith('/app')) return <App />
  if (path.startsWith('/docs')) return <DocsPage />
  if (path.startsWith('/workspace')) return WORKSPACE_ENABLED ? <WorkspacePage /> : <WorkspaceDisabled />
  if (path.startsWith('/verify')) return <VerifyPage />
  if (path.startsWith('/privacy')) return <PrivacyPage />
  if (path.startsWith('/terms')) return <TermsPage />
  return <LandingPage />
}

export default function Root() {
  return (
    <Suspense fallback={<div className="route-loading" role="status" aria-label="Loading" />}>
      <Page />
    </Suspense>
  )
}
