// SPDX-License-Identifier: MIT

import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app" data-season="winter" data-tone="dark" data-tod="night">
          <div className="shell">
            <div className="card load-error" role="alert">
              <h2>Something went wrong</h2>
              <p className="mut">{this.state.error?.message || 'An unexpected rendering error occurred.'}</p>
              <div className="acts">
                <button type="button" className="big" onClick={() => window.location.reload()}>
                  Reload app
                </button>
                <button type="button" className="ghost" onClick={() => this.setState({ error: null })}>
                  Try again
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
