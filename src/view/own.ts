import { useLink } from '../bluetooth/link'
import { useUi } from '../store/ui'

/** A real cube is in the hands that is not connected, but known from its photos */
export function useOwn(): boolean {
  const own = useUi((s) => s.own)
  const linked = useLink((s) => s.status === 'on')
  return own && !linked
}
