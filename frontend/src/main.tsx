import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { config } from './lib/environment'
import { ErrorBoundary } from './components/ErrorBoundary'

const App = lazy(() => import('./App'))
const { errors } = config

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {errors.length ? (
        <main role="alert" className="mx-auto max-w-xl p-10">
          <h1 className="text-xl font-bold">JetContext needs configuration</h1>
          <p>Check {errors.join(', ')} and rebuild the frontend.</p>
        </main>
      ) : (
        <Suspense fallback={<p>Loading JetContext...</p>}><App /></Suspense>
      )}
    </ErrorBoundary>
  </StrictMode>,
)
