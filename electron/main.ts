import { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, nativeImage } from 'electron'
import path from 'path'
import fs from 'fs'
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

function createStemDragIcon(colorHex = '#3b82f6'): Electron.NativeImage {
  const size = 40
  const buf = Buffer.alloc(size * size * 4)

  const clean = colorHex.replace('#', '')
  const rAccent = parseInt(clean.slice(0, 2), 16) || 0x3b
  const gAccent = parseInt(clean.slice(2, 4), 16) || 0x82
  const bAccent = parseInt(clean.slice(4, 6), 16) || 0xf6

  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return
    const i = (y * size + x) * 4
    buf[i] = b
    buf[i + 1] = g
    buf[i + 2] = r
    buf[i + 3] = a
  }

  // Rounded dark card with subtle accent border + stem color dot + mini waveform bars
  const radius = 8
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(radius - x, 0, x - (size - 1 - radius))
      const dy = Math.max(radius - y, 0, y - (size - 1 - radius))
      const dist = Math.hypot(dx, dy)
      if (dist > radius) continue

      const isBorder = x <= 1 || x >= size - 2 || y <= 1 || y >= size - 2 || dist > radius - 1.5
      if (isBorder) {
        setPx(x, y, rAccent, gAccent, bAccent, 240)
      } else {
        setPx(x, y, 26, 26, 26, 235)
      }
    }
  }

  // Colored dot on the left
  for (let y = 14; y <= 26; y++) {
    for (let x = 8; x <= 16; x++) {
      if (Math.hypot(x - 12, y - 20) <= 3.5) {
        setPx(x, y, rAccent, gAccent, bAccent, 255)
      }
    }
  }

  // Mini waveform bars on the right
  const bars = [10, 18, 14, 22, 12]
  bars.forEach((h, idx) => {
    const bx = 20 + idx * 3
    const top = Math.floor((size - h) / 2)
    for (let y = top; y < top + h; y++) {
      setPx(bx, y, 240, 240, 240, 235)
      setPx(bx + 1, y, 240, 240, 240, 235)
    }
  })

  return nativeImage.createFromBitmap(buf, { width: size, height: size })
}

// Native stem drag-and-drop to desktop / explorer / DAW
// Synchronous IPC so Windows DoDragDrop starts while the mouse button is still held down
ipcMain.on('stem:startDrag', (event, filePath: string, colorHex?: string) => {
  try {
    const resolved = path.resolve(filePath)
    const allowedRoot = path.resolve(documents())
    if (!resolved.startsWith(allowedRoot + path.sep) || !fs.existsSync(resolved)) {
      event.returnValue = false
      return
    }

    event.sender.startDrag({
      file: resolved,
      icon: createStemDragIcon(colorHex),
    })
    event.returnValue = true
  } catch {
    event.returnValue = false
  }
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
