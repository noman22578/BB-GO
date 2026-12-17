import React from "react";

export default class ErrorBoundary extends React.Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Application rendering failed", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error" role="alert">
          <h1>অ্যাপটি লোড করা যায়নি</h1>
          <p>আবার চেষ্টা করুন। সমস্যা থাকলে পৃষ্ঠাটি রিফ্রেশ করুন।</p>
          <button type="button" onClick={() => window.location.reload()}>
            রিফ্রেশ
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}
