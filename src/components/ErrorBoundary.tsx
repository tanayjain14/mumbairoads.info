"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  fallback: (retry: () => void) => ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/** Contains a failing subtree (e.g. the map) so the rest of the page keeps working. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Contained render failure", error, info.componentStack);
  }

  private readonly retry = () => {
    this.setState({ error: null });
  };

  render() {
    return this.state.error ? this.props.fallback(this.retry) : this.props.children;
  }
}
