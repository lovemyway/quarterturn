import { createStore, useStore } from 'zustand'

export type Scenario = 'recall' | 'read' | 'finish'

interface Ui {
  /** The cube's connection sheet */
  sheet: boolean
  /** Sets chosen for the algorithm drills; empty means "what I have started" */
  pool: string[]
}

export const ui = createStore<Ui>(() => ({ sheet: false, pool: [] }))
export const useUi = <T,>(select: (s: Ui) => T): T => useStore(ui, select)
