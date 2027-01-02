import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './ui';
import styles from './RemoteBoundary.module.css';

interface Props {
  remoteId: string;
  children: ReactNode;
  onReset?: () => void;
}

interface State {
  error: Error | null;
}

/**
 * Catches React rendering errors thrown by a remote module so a broken remote shows a
 * recovery panel inside its own outlet instead of unmounting the host shell.
 *
 * Import/network failures are handled by the federation manager and rendered as
 * load-failure states; this boundary covers the remaining case: a module that loads
 * successfully and then throws while rendering.
 */
export class RemoteBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept as a console error so the failure is visible in browser diagnostics; the
    // host's diagnostics page reads registry + runtime state rather than console logs.
    console.error(
      `[ModuleMesh] Remote "${this.props.remoteId}" threw while rendering`,
      error,
      info,
    );
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className={styles.panel} role="alert">
        <div className={styles.icon} aria-hidden="true">
          <AlertTriangle size={20} />
        </div>
        <div className={styles.content}>
          <h2 className={styles.title}>This application crashed while rendering</h2>
          <p className={styles.description}>
            The <strong>{this.props.remoteId}</strong> remote loaded, but its component threw an
            error. The rest of ModuleMesh is still running.
          </p>
          <pre className={styles.message}>{error.message}</pre>
          <div className={styles.actions}>
            <Button variant="primary" onClick={this.handleRetry}>
              Reload application
            </Button>
            {this.props.onReset ? (
              <Button onClick={this.props.onReset}>Reset remote state</Button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }
}
