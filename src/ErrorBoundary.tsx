import { Component, type ReactNode } from "react";

/**
 * A render error in one card must not leave the whole app black. This shows what broke and offers a reload, so a
 * broken board stays readable instead of becoming an empty screen.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error?: Error }
> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="save-loading">
        <p>画面加载出错：{this.state.error.message || "未知错误"}</p>
        <button onClick={() => window.location.reload()}>重新加载</button>
      </main>
    );
  }
}
