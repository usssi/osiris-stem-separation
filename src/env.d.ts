import { AppSettings, Project, Stem, StemModel } from './types'

export {}

declare global {
  interface Window {
    ossApi: {
      openFiles: () => Promise<string[]>
      openFolder: () => Promise<string | null>
      getPathForFile: (file: File) => string
      getPaths: () => Promise<{ ossRoot: string }>
      listProjects: () => Promise<Project[]>
      createProject: (input: {
        sourcePath: string
        title?: string
        artist?: string
        model?: StemModel
      }) => Promise<Project>
      updateProject: (
        id: string,
        patch: Partial<
          Pick<Project, 'title' | 'artist' | 'status' | 'model' | 'bpm' | 'key' | 'progress' | 'errorMsg'>
        >
      ) => Promise<void>
      setProjectStems: (
        projectId: string,
        stems: Pick<Stem, 'id' | 'name' | 'filePath'>[]
      ) => Promise<void>
      deleteProject: (id: string, deleteFiles: boolean) => Promise<void>
      getSettings: () => Promise<AppSettings>
      saveSettings: (settings: AppSettings) => Promise<void>
      exportStems: (params: {
        destDir: string
        title: string
        artist: string
        bpm: number | null
        key: string | null
        stems: { name: string; filePath: string }[]
      }) => Promise<string[]>
      startStemDrag: (filePath: string, colorHex?: string) => void
    }
  }
}
