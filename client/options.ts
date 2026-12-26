import { Component, type ReactNode } from 'react'
const disabled = new URLSearchParams(location.search).get('disable')?.split(',') ?? []
export const enabled = (feature: string) => !disabled.includes('all') && !disabled.includes(feature)
export class Optional extends Component<{ children: ReactNode; label: string }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.label + ' unavailable.' : this.props.children
  }
}
