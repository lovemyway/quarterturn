import { createStore, useStore } from 'zustand'

export type Scenario = 'recall' | 'read' | 'finish'

interface Ui {
  /** The cube's connection sheet */
  sheet: boolean
  /** Sets chosen for the algorithm drills; empty means "what I have started" */
  pool: string[]
  /** The cube on screen stands for one in your hands that is not connected: read from photos, and every turn is made twice */
  own: boolean
}

export const ui = createStore<Ui>(() => ({ sheet: false, pool: [], own: false }))
export const useUi = <T,>(select: (s: Ui) => T): T => useStore(ui, select)
