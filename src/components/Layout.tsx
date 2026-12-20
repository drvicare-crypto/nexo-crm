import type { ReactNode } from 'react';

export type View =
  | 'panel'
  | 'contactos'
  | 'conversaciones'
  | 'pipeline'
  | 'integraciones'
  | 'asistente';

interface NavItem {
  id: View;
  icon: string;
  label: string;
  hint: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'panel', icon: '▦', label: 'Panel general', hint: 'Indicadores del negocio' },
  { id: 'contactos', icon: '☺', label: 'Contactos', hint: 'Clientes y prospectos' },
  { id: 'conversaciones', icon: '✉', label: 'Conversaciones', hint: 'Bandeja de entrada' },
  { id: 'pipeline', icon: '▤', label: 'Pipeline comercial', hint: 'Oportunidades por etapa' },
  { id: 'integraciones', icon: '◈', label: 'Integraciones', hint: 'Canales, n8n, MCP y API' },
  { id: 'asistente', icon: '✦', label: 'Asistente IA', hint: 'Solo responde con datos del CRM' },
];

interface LayoutProps {
  view: View;
  onNavigate: (view: View) => void;
  /** 'supabase' = datos compartidos en la nube · 'local' = solo este navegador */
  storageMode: 'supabase' | 'local';
  storageError: string;
  onDismissStorageError: () => void;
  children: ReactNode;
}

export default function Layout({
  view,
  onNavigate,
  storageMode,
  storageError,
  onDismissStorageError,
  children,
}: LayoutProps) {
  const current = NAV_ITEMS.find((item) => item.id === view);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">N</div>
          <div>
            <p className="brand-name">Nexo CRM</p>
            <p className="brand-subtitle">Gestión comercial</p>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                view === item.id ? 'nav-item nav-item-active' : 'nav-item'
              }
              onClick={() => onNavigate(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span className="nav-text">
                <span className="nav-label">{item.label}</span>
                <span className="nav-hint">{item.hint}</span>
              </span>
            </button>
          ))}
        </nav>

        <p className="sidebar-note">
          {storageMode === 'supabase'
            ? 'Datos compartidos guardados en Supabase (nube). Los cambios se ven en todas las visitas al recargar.'
            : 'Datos guardados solo en este navegador (LocalStorage).'}
        </p>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{current?.label}</h1>
            <p className="topbar-subtitle">{current?.hint}</p>
          </div>
          <span
            className="demo-badge"
            title={
              storageMode === 'supabase'
                ? 'Datos de demostración compartidos en Supabase'
                : 'Esta versión no se conecta a servicios externos'
            }
          >
            {storageMode === 'supabase'
              ? '● Demo · datos en Supabase'
              : '● Modo demostración local'}
          </span>
        </header>

        {storageError !== '' && (
          <div className="alert alert-error storage-alert" role="alert">
            <span>{storageError}</span>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={onDismissStorageError}
            >
              Entendido
            </button>
          </div>
        )}

        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}
