import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

function renderFatalBootFallback(title: string, detail: string): void {
  try {
    const rootEl = document.getElementById('root') || document.body;
    if (!rootEl || rootEl.childElementCount > 0) return;

    const wrapper = document.createElement('div');
    wrapper.style.minHeight = '100vh';
    wrapper.style.display = 'flex';
    wrapper.style.alignItems = 'center';
    wrapper.style.justifyContent = 'center';
    wrapper.style.padding = '24px';
    wrapper.style.background = '#FFFFFF';
    wrapper.style.color = '#0A1642';
    wrapper.style.fontFamily = 'system-ui, -apple-system, sans-serif';

    const card = document.createElement('div');
    card.style.maxWidth = '640px';
    card.style.width = '100%';
    card.style.border = '2px solid #0A1642';
    card.style.borderRadius = '12px';
    card.style.padding = '20px';
    card.style.background = '#FFFFFF';

    const heading = document.createElement('h1');
    heading.style.margin = '0 0 8px 0';
    heading.style.fontSize = '16px';
    heading.style.color = '#0A1642';
    heading.textContent = title;

    const pre = document.createElement('pre');
    pre.style.margin = '12px 0';
    pre.style.padding = '12px';
    pre.style.borderRadius = '8px';
    pre.style.background = '#FEF2F2';
    pre.style.color = '#991B1B';
    pre.style.fontSize = '12px';
    pre.style.whiteSpace = 'pre-wrap';
    pre.style.wordBreak = 'break-word';
    pre.textContent = detail;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Recarregar página';
    btn.style.background = '#0A1642';
    btn.style.color = '#FFD700';
    btn.style.border = '0';
    btn.style.borderRadius = '6px';
    btn.style.padding = '8px 14px';
    btn.style.fontWeight = '600';
    btn.style.cursor = 'pointer';
    btn.addEventListener('click', () => window.location.reload());

    card.appendChild(heading);
    card.appendChild(pre);
    card.appendChild(btn);
    wrapper.appendChild(card);
    rootEl.appendChild(wrapper);
  } catch {
    // noop
  }
}

window.addEventListener('error', (event) => {
  const detail = event?.error?.stack || event?.message || 'Erro de inicialização não especificado.';
  renderFatalBootFallback('SOUSA Sphere · Erro fatal de inicialização', String(detail));
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  const detail =
    reason instanceof Error ? reason.stack || reason.message : String(reason ?? 'Promise rejeitada.');
  renderFatalBootFallback('SOUSA Sphere · Erro assíncrono na inicialização', detail);
});

// Em modo desenvolvimento, remove Service Workers antigos que podem servir módulos obsoletos no Preview
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  try {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => {
          void reg.unregister().catch(() => {});
        });
      })
      .catch(() => {});
  } catch {
    // noop
  }
}

// Tier 1 Google Maps Platform Demo Key Quota Defense
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

function mountRoot(): void {
  let rootEl = document.getElementById('root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'root';
    document.body.appendChild(rootEl);
  }

  try {
    createRoot(rootEl).render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    );
  } catch (err) {
    const detail = err instanceof Error ? err.stack || err.message : String(err);
    renderFatalBootFallback('SOUSA Sphere · Falha ao montar a raiz da interface', detail);
  }
}

mountRoot();


// Módulos services (follow/metrics/recommendations) no principal pós-login.
// Não altera login, ponte nem Perfil #1: só monta após autenticação real.
import { db, subscribeToAuth } from './lib/firebase';
import { wireSousaSphereModules } from '../services/wire_sousa_sphere_modules.js';

let sousaModules: { destroy: () => void } | null = null;
subscribeToAuth((user) => {
  sousaModules?.destroy();
  sousaModules = user ? wireSousaSphereModules({ db, user, targetUid: user.uid }) : null;
});
