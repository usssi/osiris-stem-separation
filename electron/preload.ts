import { contextBridge, ipcRenderer, webUtils } from 'electron'

export type OssApi = typeof ossApi

const ossApi = {
  // Dialogs
  openFiles: (): Promise<string[]> => ipcRenderer.invoke('dialog:openFile'),
  openFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:openFolder'),
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),

  // App paths
  getPaths: (): Promise<{ ossRoot: string }> => ipcRenderer.invoke('app:getPaths'),

  // Projects CRUD
  listProjects: () => ipcRenderer.invoke('projects:list'),
  createProject: (input: { sourcePath: string; title?: string; artist?: string; model?: string }) =>
    ipcRenderer.invoke('projects:create', input),
  updateProject: (id: string, patch: Record<string, unknown>) =>
    ipcRenderer.invoke('projects:update', id, patch),
  setProjectStems: (projectId: string, stems: { id: string; name: string; filePath: string }[]) =>
    ipcRenderer.invoke('projects:setStems', projectId, stems),
  deleteProject: (id: string, deleteFiles: boolean) =>
    ipcRenderer.invoke('projects:delete', id, deleteFiles),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: Record<string, unknown>) =>
    ipcRenderer.invoke('settings:save', settings),

  // Native drag-and-drop out (Desktop / Explorer / DAW)
  startStemDrag: (filePath: string, colorHex?: string): void => {
    ipcRenderer.sendSync('stem:startDrag', filePath, colorHex)
  },

  // Export
  exportStems: (params: {
    destDir: string
    title: string
    artist: string
    bpm: number | null
    key: string | null
    stems: { name: string; filePath: string }[]
  }): Promise<string[]> => ipcRenderer.invoke('stems:export', params),
}

contextBridge.exposeInMainWorld('ossApi', ossApi)
