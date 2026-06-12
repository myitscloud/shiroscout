import React, { type ComponentType, type ErrorInfo } from "react";
import { ErrorBoundary } from "./ErrorBoundary";

export function withErrorBoundary<P extends object>(
  Component: ComponentType<P>,
  options?: {
    fallback?: React.ReactNode;
    onError?: (error: Error, errorInfo: ErrorInfo) => void;
  },
): ComponentType<P> {
  const displayName = Component.displayName || Component.name || "Component";

  const WrappedComponent = (props: P): React.ReactElement => (
    <ErrorBoundary fallback={options?.fallback} onError={options?.onError}>
      <Component {...props} />
    </ErrorBoundary>
  );

  WrappedComponent.displayName = `withErrorBoundary(${displayName})`;
  return WrappedComponent;
}

export default withErrorBoundary;
