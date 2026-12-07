/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Branded, meaningful error pages (404 / 500).
 * - NotFoundPage: rendered by the router catch-all for unknown URLs.
 * - ServerErrorPage: rendered by the root ErrorBoundary when the UI crashes,
 *   and mirrored as static public/500.html for web-server level errors.
 */

const QUICK_LINKS = [
  { href: '/home', label: 'Go to Home', primary: true },
  { href: '/listing', label: 'Find Caregivers', primary: false },
  { href: '/login', label: 'Login', primary: false },
  { href: '/admin', label: 'Admin', primary: false },
];

function ErrorShell({
  code,
  emoji,
  iconClass,
  title,
  description,
  children,
}: {
  code: string;
  emoji: string;
  iconClass: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-bg-primary flex flex-col items-center justify-center p-6 text-center select-none">
      <div className={`w-20 h-20 rounded-3xl flex items-center justify-center text-4xl mb-5 ${iconClass}`}>
        <span role="img" aria-hidden="true">{emoji}</span>
      </div>

      <p className="font-heading text-7xl font-black text-primary/10 tracking-tighter leading-none">
        {code}
      </p>

      <h1 className="font-heading text-xl font-bold text-text-primary mt-3">{title}</h1>
      <p className="text-xs text-text-secondary mt-2 max-w-sm leading-relaxed">{description}</p>

      {children}

      <nav className="mt-8 flex flex-wrap items-center justify-center gap-2" aria-label="Quick links">
        {QUICK_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            className={
              link.primary
                ? 'h-11 px-6 rounded-xl bg-primary text-white text-xs font-bold flex items-center justify-center transition-all hover:bg-blue-800 active:scale-95 shadow-sm shadow-primary/20'
                : 'h-11 px-5 rounded-xl bg-white border border-border-primary text-text-primary text-xs font-bold flex items-center justify-center transition-all hover:bg-slate-50 active:scale-95'
            }
          >
            {link.label}
          </a>
        ))}
      </nav>

      <button
        onClick={() => window.history.back()}
        className="mt-4 text-xs text-text-secondary underline underline-offset-4 hover:text-primary transition-colors"
      >
        ← Go back to the previous page
      </button>
    </div>
  );
}

export function NotFoundPage() {
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  return (
    <ErrorShell
      code="404"
      emoji="🧭"
      iconClass="bg-primary/10"
      title="Page not found"
      description="The page you're looking for may have been moved, renamed, or never existed. Check the address, or use the links below to find your way."
    >
      {path && path !== '/' && (
        <p className="mt-4 inline-block max-w-full truncate rounded-lg bg-slate-100 border border-border-primary px-3 py-1.5 text-[11px] font-mono text-text-secondary">
          {path}
        </p>
      )}
    </ErrorShell>
  );
}

export function ServerErrorPage({ error }: { error?: Error | unknown }) {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : error ? String(error) : '';
  return (
    <ErrorShell
      code="500"
      emoji="🛠️"
      iconClass="bg-emergency/10"
      title="Something went wrong on our side"
      description="An unexpected error interrupted this page. It's not something you did — please try reloading. If the problem persists, contact support."
    >
      {detail && (
        <details className="mt-4 max-w-md w-full text-left">
          <summary className="text-[11px] font-bold text-text-secondary cursor-pointer select-none hover:text-primary">
            Technical details
          </summary>
          <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-slate-100 border border-border-primary p-3 text-[11px] font-mono text-text-secondary">
            {detail}
          </pre>
        </details>
      )}
      <button
        onClick={() => window.location.reload()}
        className="mt-6 h-11 px-6 rounded-xl bg-emergency text-white text-xs font-bold transition-all hover:bg-red-700 active:scale-95 shadow-sm shadow-emergency/20"
      >
        Reload page
      </button>
    </ErrorShell>
  );
}
