import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } from 'electron'
import path from 'path'
import crypto from 'crypto'
import { pathToFileURL } from 'url'
import { spawnPythonSidecar, killPythonSidecar } from './python'
import {
  initDatabase,
  listProjects,
  insertProject,
  updateProject,
  replaceStems,
  deleteProjectById,
  DbProject,
  DbStem,
} from './database'
import {
  initOssFolder,
  documents,
  createProjectFiles,
  deleteProjectFiles,
  exportStemsToFolder,
  ExportStemInput,
  readSettings,
  writeSettings,
  AppSettings,
} from './storage'

const isDev = process.env.NODE_ENV === 'development'

let mainWindow: BrowserWindow | null = null

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'oss-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
])

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f0f0f',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f0f0f',
      symbolColor: '#f0f0f0',
      height: 36,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }
}

app.whenReady().then(async () => {
  initOssFolder()
  await initDatabase()

  protocol.handle('oss-media', (request) => {
    const reqUrl = new URL(request.url)
    const filePath = reqUrl.searchParams.get('path')
    if (!filePath) {
      return new Response('Missing path', { status: 400 })
    }
    const resolved = path.resolve(filePath)
    const allowedRoot = path.resolve(documents())
    if (!resolved.startsWith(allowedRoot + path.sep)) {
      return new Response('Forbidden', { status: 403 })
    }
    return net.fetch(pathToFileURL(resolved).toString())
  })

  spawnPythonSidecar()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  killPythonSidecar()
  if (process.platform !== 'darwin') app.quit()
})

// Dialogs
ipcMain.handle('dialog:openFile', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio', extensions: ['mp3', 'wav', 'flac', 'aac', 'm4a'] }],
  })
  return result.filePaths
})

ipcMain.handle('dialog:openFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory'],
  })
  return result.filePaths[0] ?? null
})

ipcMain.handle('app:getPaths', () => ({ ossRoot: documents() }))

// Projects CRUD
ipcMain.handle('projects:list', () => listProjects())

ipcMain.handle(
  'projects:create',
  (
    _event,
    input: { sourcePath: string; title?: string; artist?: string; model?: DbProject['model'] }
  ) => {
    const filename = path.basename(input.sourcePath, path.extname(input.sourcePath))
    let title = input.title?.trim() || filename
    let artist = input.artist?.trim() || ''

    // Parse "Artist - Title" automatically if artist wasn't explicitly supplied
    if (!artist && title.includes(' - ')) {
      const idx = title.indexOf(' - ')
      artist = title.slice(0, idx).trim()
      title = title.slice(idx + 3).trim()
    }

    const settings = readSettings()
    const model = input.model ?? settings.defaultModel
    const { folderPath, copiedSourcePath } = createProjectFiles(
      title,
      artist,
      input.sourcePath,
      model
    )

    return insertProject({
      id: crypto.randomUUID(),
      title,
      artist,
      status: 'pending',
      model,
      bpm: null,
      key: null,
      sourcePath: copiedSourcePath,
      folderPath,
      progress: 0,
      errorMsg: null,
    })
  }
)

ipcMain.handle(
  'projects:update',
  (
    _event,
    id: string,
    patch: Partial<
      Pick<DbProject, 'title' | 'artist' | 'status' | 'model' | 'bpm' | 'key' | 'progress' | 'errorMsg'>
    >
  ) => {
    updateProject(id, patch)
  }
)

ipcMain.handle(
  'projects:setStems',
  (_event, projectId: string, stems: Omit<DbStem, 'projectId'>[]) => {
    replaceStems(projectId, stems)
  }
)

ipcMain.handle('projects:delete', (_event, id: string, deleteFiles: boolean) => {
  const folderPath = deleteProjectById(id)
  if (deleteFiles && folderPath) {
    deleteProjectFiles(folderPath)
  }
})

// Settings
ipcMain.handle('settings:get', () => readSettings())
ipcMain.handle('settings:save', (_event, settings: AppSettings) => {
  writeSettings(settings)
})

// Export stems
ipcMain.handle(
  'stems:export',
  (
    _event,
    params: {
      destDir: string
      title: string
      artist: string
      bpm: number | null
      key: string | null
      stems: ExportStemInput[]
    }
  ) => exportStemsToFolder(params)
)
