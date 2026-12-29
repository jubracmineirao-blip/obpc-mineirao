import { Component, type ReactNode } from 'react'
import { Feedback } from './ui'

export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error: Error) { console.error('Falha ao renderizar a página', error) }

  render() {
    return this.state.failed ? <Feedback error>
      Não foi possível abrir esta página. <button className="text-button" onClick={() => this.setState({ failed:false })}>Tentar novamente</button>
    </Feedback> : this.props.children
  }
}
