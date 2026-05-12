import { create } from 'zustand'

interface LayoutState {
  sidebarCollapsed: boolean
  filterCollapsed: boolean
  setSidebarCollapsed: (v: boolean) => void
  toggleSidebar: () => void
  setFilterCollapsed: (v: boolean) => void
  toggleFilter: () => void
}

export const useLayoutStore = create<LayoutState>((set) => ({
  sidebarCollapsed: false,
  filterCollapsed: false,
  setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),
  toggleSidebar: () =>
    set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setFilterCollapsed: (v) => set({ filterCollapsed: v }),
  toggleFilter: () =>
    set((s) => ({ filterCollapsed: !s.filterCollapsed })),
}))
