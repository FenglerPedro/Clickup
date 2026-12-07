import { createContext, useContext } from 'react'
export interface NewTaskOpts { listId?: string; statusId?: string; due?: string; parent?: string; title?: string }
export interface UiApi {
  openTask: (id: string | null) => void
  newTask: (o?: NewTaskOpts) => void
  palette: () => void
  toggleTheme: () => void
}
export const UiCtx = createContext<UiApi>(null as any)
export const useUi = () => useContext(UiCtx)
