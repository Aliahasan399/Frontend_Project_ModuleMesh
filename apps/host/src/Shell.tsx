import { useEffect, useLayoutEffect, useMemo, useState, type ComponentType } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  Activity,
  BookOpen,
  Boxes,
  ChartNoAxesColumn,
  ChevronLeft,
  ChevronRight,
  Command,
  FlaskConical,
  FolderKanban,
  GitBranch,
  Layers,
  LayoutDashboard,
  Menu,
  PackageSearch,
  Radio,
  Route as RouteIcon,
  Search,
  Settings,
  Siren,
  Sun,
  Moon,
  Waypoints,
  X,
} from 'lucide-react';
import {
  navigation,
  navGroups,
  isNavActive,
  type NavIcon,
  type NavItem,
} from './config/navigation';
import { useSettingsStore } from './stores/settings';
import { useRegistryStore } from './stores/registry';
import { CommandPalette } from './components/CommandPalette';
import styles from './Shell.module.css';

const icons: Record<
  NavIcon,
  ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>
> = {
  LayoutDashboard,
  FolderKanban,
  Siren,
  ChartNoAxesColumn,
  Waypoints,
  Boxes,
  FlaskConical,
  PackageSearch,
  Radio,
  Layers,
  Route: RouteIcon,
  GitBranch,
  Activity,
  BookOpen,
  Settings,
};

function SidebarNav({ onNavigate, collapsed }: { onNavigate?: () => void; collapsed: boolean }) {
  return (
    <nav className={styles.nav} aria-label="Primary">
      {navGroups.map((group) => (
        <div key={group} className={styles.navGroup}>
          {!collapsed ? <p className={styles.navGroupLabel}>{group}</p> : null}
          <ul className={styles.navList}>
            {navigation
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = icons[item.icon];
                return (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      end={item.path === '/'}
                      onClick={onNavigate}
                      title={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        [styles.navLink, isActive ? styles['navLink-active'] : '']
                          .filter(Boolean)
                          .join(' ')
                      }
                    >
                      <Icon size={16} aria-hidden="true" />
                      {!collapsed ? <span className={styles.navLabel}>{item.label}</span> : null}
                    </NavLink>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function findCurrentNav(pathname: string): NavItem | undefined {
  return navigation.find((item) => isNavActive(item, pathname));
}

export function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = useSettingsStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useSettingsStore((state) => state.toggleSidebar);
  const theme = useSettingsStore((state) => state.theme);
  const resolvedTheme = useSettingsStore((state) => state.resolvedTheme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const remotes = useRegistryStore((state) => state.remotes);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Bind the global shortcut during the commit phase (before first paint) rather than in a
  // passive effect. A passive `useEffect` runs after paint, which leaves a window where the
  // shell is on screen but Ctrl/Cmd+K is not yet bound — enough for an early keypress (a user's,
  // or an automated test's) to be dropped. `useLayoutEffect` attaches the listener
  // synchronously with the shell's DOM, so the shortcut is live the instant it is visible.
  // Binding a single listener is cheap and does not meaningfully delay paint.
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // The mobile drawer closes itself from its own navigation callbacks, so no effect is
  // needed on location change.

  const current = useMemo(() => findCurrentNav(location.pathname), [location.pathname]);
  const enabled = remotes.filter((remote) => remote.enabled).length;

  return (
    <div
      className={[styles.app, collapsed ? styles['app-collapsed'] : ''].filter(Boolean).join(' ')}
    >
      <a className="mm-skip-link" href="#main-content">
        Skip to main content
      </a>

      <aside className={styles.sidebar} aria-label="Sidebar">
        <div className={styles.brandRow}>
          {/* When expanded the visible wordmark is the accessible name (satisfies
              label-in-name); when collapsed only the aria-hidden mark shows, so an
              explicit label supplies the name. */}
          <Link
            to="/"
            className={styles.brand}
            aria-label={collapsed ? 'ModuleMesh home' : undefined}
          >
            <span className={styles.brandMark} aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {!collapsed ? (
              <span className={styles.brandText}>
                <span className={styles.brandName}>ModuleMesh</span>
                <span className={styles.brandVersion}>control plane</span>
              </span>
            ) : null}
          </Link>
        </div>

        <SidebarNav collapsed={collapsed} />

        <div className={styles.sidebarFooter}>
          {!collapsed ? (
            <div className={styles.fleetSummary} aria-label="Registry summary">
              <span className={styles.fleetDot} aria-hidden="true" />
              <span>
                {enabled} of {remotes.length} remotes enabled
              </span>
            </div>
          ) : null}
          <button
            type="button"
            className={styles.collapseButton}
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight size={16} aria-hidden="true" />
            ) : (
              <ChevronLeft size={16} aria-hidden="true" />
            )}
            {!collapsed ? <span>Collapse</span> : null}
          </button>
        </div>
      </aside>

      {mobileNavOpen ? (
        <div
          className={styles.mobileDrawer}
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
        >
          <div className={styles.mobileDrawerHead}>
            <span className={styles.brandName}>ModuleMesh</span>
            <button
              type="button"
              className={styles.iconOnly}
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <SidebarNav collapsed={false} onNavigate={() => setMobileNavOpen(false)} />
        </div>
      ) : null}
      {mobileNavOpen ? (
        <div
          className={styles.mobileBackdrop}
          onClick={() => setMobileNavOpen(false)}
          role="presentation"
        />
      ) : null}

      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.mobileMenu}
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} aria-hidden="true" />
            </button>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link to="/" className={styles.crumbRoot}>
                ModuleMesh
              </Link>
              <span className={styles.crumbSep} aria-hidden="true">
                /
              </span>
              <span className={styles.crumbCurrent} aria-current="page">
                {current?.label ?? 'Not found'}
              </span>
            </nav>
          </div>

          <div className={styles.topbarRight}>
            <button
              type="button"
              className={styles.searchTrigger}
              onClick={() => setPaletteOpen(true)}
            >
              <Search size={14} aria-hidden="true" />
              <span className={styles.searchTriggerText}>Search pages, apps, actions…</span>
              <span className={styles.searchTriggerKey}>
                <Command size={11} aria-hidden="true" />K
              </span>
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Theme: ${theme}`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <main id="main-content" className={styles.main} tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      {/* Mounted only while open so each opening starts with fresh query and selection. */}
      {paletteOpen ? <CommandPalette open onClose={() => setPaletteOpen(false)} /> : null}
      {/* Small route announcer for assistive tech; the 404 page handles unknown paths. */}
      <RouteTitle pathname={location.pathname} onUnknown={() => navigate('', { replace: false })} />
    </div>
  );
}

/** Updates document.title from the active nav item. */
function RouteTitle({ pathname }: { pathname: string; onUnknown?: () => void }) {
  useEffect(() => {
    const item = findCurrentNav(pathname);
    document.title = item ? `${item.label} — ModuleMesh` : 'Not found — ModuleMesh';
  }, [pathname]);
  return null;
}
