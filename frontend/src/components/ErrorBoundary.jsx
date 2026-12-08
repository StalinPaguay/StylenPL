import { Component } from 'react'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error-screen">
          <div className="app-error-card" role="alert">
            <span className="app-error-brand">
              ✳ StylenPL
            </span>

            <span className="app-error-symbol" aria-hidden="true">
              !
            </span>

            <h1>Algo no salió como esperábamos</h1>

            <p>
              Ha ocurrido un error inesperado al mostrar
              la aplicación.
            </p>

            <p>
              Intenta recargar la página para continuar.
            </p>

            <button
              type="button"
              onClick={() => window.location.reload()}
            >
              Recargar aplicación
            </button>
          </div>
        </main>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
