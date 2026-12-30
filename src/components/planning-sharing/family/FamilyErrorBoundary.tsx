"use client";

import { RefreshCw } from "lucide-react";
import { Component, ReactNode } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { K, useTranslationSafe } from "@/i18n";

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

function ErrorFallback({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  const { t } = useTranslationSafe();
  return (
    <div className="space-y-4">
      <Alert variant="danger">
        <div className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          <strong>{t(K.family.errorTitle)}</strong>
        </div>
        <p className="mt-2 text-[13px] text-text-secondary">{t(K.family.errorDesc)}</p>
        {error && (
          <details className="mt-2">
            <summary className="text-[11px] text-text-muted cursor-pointer">
              {t(K.family.errorDetails)}
            </summary>
            <pre className="mt-2 p-2 rounded bg-surface text-[11px] overflow-auto text-text-secondary">
              {error.message}
            </pre>
          </details>
        )}
      </Alert>
      <Button variant="primary" onClick={onRetry} className="w-full sm:w-auto">
        <RefreshCw className="h-4 w-4 mr-2" />
        {t(K.family.tryAgain)}
      </Button>
    </div>
  );
}

export class FamilyErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("FamilyClient error:", error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <ErrorFallback error={this.state.error} onRetry={this.handleRetry} />;
    }

    return this.props.children;
  }
}
