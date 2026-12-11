import { Component, type ReactNode } from 'react';

/** Keeps one broken screen from taking down the whole app. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error(error);
  }
  render() {
    if (this.state.error) {
      return (
        <div role="alert" className="m-6 rounded-xl border border-[#fecaca] bg-[#fee2e2] p-5 text-sm text-[#dc2626]">
          <p className="font-bold">This screen hit an error.</p>
          <p className="mt-1">{this.state.error.message}</p>
          <button className="mt-3 underline cursor-pointer" onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}
