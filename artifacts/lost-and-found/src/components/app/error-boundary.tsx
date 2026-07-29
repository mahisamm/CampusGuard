import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorPanel } from "@/components/clay/feedback";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last line of defence.
 *
 * Without this, one thrown render error blanks the entire page to white — no
 * message, no way back. React has no hook equivalent, so this stays a class.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Kept as console output deliberately: this is the only signal a developer
    // gets for a crash that happened on a user's machine.
    console.error("Unhandled render error", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-dvh place-items-center p-6">
          <ErrorPanel
            title="This page stopped working"
            message="Something unexpected happened while rendering. Reloading usually clears it."
            onRetry={() => window.location.reload()}
          />
        </div>
      );
    }
    return this.props.children;
  }
}
