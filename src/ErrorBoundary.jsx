import React from "react";
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  componentDidCatch(error) { this.setState({ error }); }
  render() {
    if (this.state.error) return <pre style={{padding:20,color:"#ff6b6b",background:"#111",whiteSpace:"pre-wrap"}}>{String(this.state.error?.stack || this.state.error)}</pre>;
    return this.props.children;
  }
}
