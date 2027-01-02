import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search, CornerDownLeft, SunMoon, PanelLeftClose, RotateCcw } from 'lucide-react';
import { navigation } from '../config/navigation';
import { useRegistryStore } from '../stores/registry';
import { useSettingsStore } from '../stores/settings';
import styles from './CommandPalette.module.css';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  run: () => void;
}

/**
 * Command palette (Ctrl/Cmd+K). Lists pages, registered remotes and a few global actions.
 * Filtering is a simple case-insensitive substring match over label + group + hint.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const remotes = useRegistryStore((state) => state.remotes);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const theme = useSettingsStore((state) => state.theme);
  const toggleSidebar = useSettingsStore((state) => state.toggleSidebar);

  const actions = useMemo<PaletteAction[]>(() => {
    const pageActions: PaletteAction[] = navigation.map((item) => ({
      id: `page:${item.path}`,
      group: 'Pages',
      label: item.label,
      hint: item.description,
      run: () => navigate(item.path),
    }));
    const remoteActions: PaletteAction[] = remotes.flatMap((remote) =>
      remote.enabled
        ? [
            {
              id: `remote:${remote.id}`,
              group: 'Applications',
              label: `Open ${remote.displayName}`,
              hint: remote.description,
              run: () =>
                navigate(
                  remote.id === 'workspace'
                    ? '/workspace'
                    : remote.id === 'incidents'
                      ? '/incidents'
                      : remote.id === 'insights'
                        ? '/insights'
                        : '/playground',
                ),
            },
          ]
        : [],
    );
    const globalActions: PaletteAction[] = [
      {
        id: 'action:theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        hint: 'Appearance',
        run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'action:sidebar',
        group: 'Actions',
        label: 'Toggle sidebar',
        hint: 'Collapse or expand navigation',
        run: toggleSidebar,
      },
      {
        id: 'action:playground',
        group: 'Actions',
        label: 'Open Runtime Playground',
        hint: 'Load a remote and try failure scenarios',
        run: () => navigate('/playground'),
      },
    ];
    return [...pageActions, ...remoteActions, ...globalActions];
  }, [navigate, remotes, setTheme, theme, toggleSidebar]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return actions;
    return actions.filter((action) =>
      `${action.label} ${action.group} ${action.hint ?? ''}`.toLowerCase().includes(needle),
    );
  }, [actions, query]);

  // The palette is mounted only while open (see Shell), so the query starts empty and
  // the input simply receives focus once after its first paint.
  useEffect(() => {
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, []);

  // Escape closes the palette wherever focus is. It is bound on the window during the
  // commit phase (before first paint), so it is live the moment the dialog exists.
  // Handling Escape only on the search input — whose focus is deferred by a timer —
  // dropped the keypress whenever focus had not landed yet, which is a real race for
  // fast users and for automated tests alike. The window listener also catches events
  // bubbling up from the input, so the input no longer handles Escape itself.
  useLayoutEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const grouped = useMemo(() => {
    const map = new Map<string, PaletteAction[]>();
    for (const action of results) {
      const list = map.get(action.group) ?? [];
      list.push(action);
      map.set(action.group, list);
    }
    return [...map.entries()];
  }, [results]);

  const run = (action: PaletteAction): void => {
    action.run();
    onClose();
  };

  if (!open) return null;

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Command palette">
        <div className={styles.searchRow}>
          <Search size={16} className={styles.searchIcon} aria-hidden="true" />
          <input
            ref={inputRef}
            className={styles.input}
            placeholder="Search pages, applications and actions…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setActiveIndex((index) => Math.min(index + 1, results.length - 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              } else if (event.key === 'Enter') {
                event.preventDefault();
                const action = results[activeIndex];
                if (action) run(action);
              }
            }}
            aria-label="Command palette search"
            aria-controls="command-palette-results"
            aria-activedescendant={
              results[activeIndex] ? `palette-${results[activeIndex].id}` : undefined
            }
          />
          <kbd className={styles.kbd}>Esc</kbd>
        </div>

        <div
          className={styles.results}
          id="command-palette-results"
          role="listbox"
          aria-label="Results"
        >
          {grouped.length === 0 ? (
            <p className={styles.noResults}>No pages, applications or actions match “{query}”.</p>
          ) : (
            grouped.map(([group, groupActions]) => (
              <div key={group} className={styles.group}>
                <p className={styles.groupLabel}>{group}</p>
                {groupActions.map((action) => {
                  const index = results.indexOf(action);
                  return (
                    <button
                      key={action.id}
                      id={`palette-${action.id}`}
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      className={[styles.item, index === activeIndex ? styles['item-active'] : '']
                        .filter(Boolean)
                        .join(' ')}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => run(action)}
                    >
                      <span className={styles.itemLabel}>{action.label}</span>
                      {action.hint ? <span className={styles.itemHint}>{action.hint}</span> : null}
                      {index === activeIndex ? (
                        <CornerDownLeft size={13} className={styles.enter} aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <footer className={styles.footer}>
          <span>
            <kbd className={styles.kbd}>↑</kbd> <kbd className={styles.kbd}>↓</kbd> move
          </span>
          <span>
            <kbd className={styles.kbd}>Enter</kbd> open
          </span>
          <span>
            <SunMoon size={12} aria-hidden="true" /> theme
          </span>
          <span>
            <PanelLeftClose size={12} aria-hidden="true" /> sidebar
          </span>
          <span>
            <RotateCcw size={12} aria-hidden="true" /> reset in Settings
          </span>
        </footer>
      </div>
    </div>
  );
}
