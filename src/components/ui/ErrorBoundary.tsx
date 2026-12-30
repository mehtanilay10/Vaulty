"use client";

import { AlertTriangle } from "lucide-react";
import { Component, ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { K, useTranslationSafe } from "@/i18n";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

function DefaultErrorFallback({ error, onReset }: { error: Error | null; onReset: () => void }) {
  const { t } = useTranslationSafe();
  return (
    <div className="flex flex-col items-center justify-center text-center p-8 space-y-4">
      <AlertTriangle className="w-10 h-10 text-warning" />
      <div>
        <h2 className="text-lg font-semibold text-text-primary mb-1">
          {t(K.common.somethingWrong)}
        </h2>
        <p className="text-sm text-text-secondary max-w-md">
          {error?.message || t(K.common.unexpectedError)}
        </p>
      </div>
      <Button onClick={onReset} variant="secondary">
        {t(K.common.tryAgain)}
      </Button>
    </div>
  );
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: { componentStack: string }) {
    console.error("ErrorBoundary caught:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return <DefaultErrorFallback error={this.state.error} onReset={this.handleReset} />;
    }

    return this.props.children;
  }
}
