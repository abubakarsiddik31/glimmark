import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  /** What to show instead of the children, and how to try again. */
  fallback(error: Error, retry: () => void): ReactNode;
  children: ReactNode;
  /** Called once per failure, for logging. */
  onError?(error: Error, info: ErrorInfo): void;
}

interface State {
  error?: Error;
}

/** Keeps one broken screen from taking the whole app down with it. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = {};

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  private retry = () => this.setState({ error: undefined });

  override render() {
    return this.state.error
      ? this.props.fallback(this.state.error, this.retry)
      : this.props.children;
  }
}
