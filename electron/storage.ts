import { app } from 'electron'
import path from 'path'
import os from 'os'
import fs from 'fs'

export interface AppSettings {
  defaultModel: 'htdemucs_ft' | 'htdemucs_6s' | 'htdemucs'
  preferGpu: boolean
  audioFormat: 'wav' | 'mp3'
  wavDepth: 16 | 24 | 32
  mp3Bitrate: 192 | 256 | 320
  theme: 'dark'
  sidebarWidth: number
}

const DEFAULT_SETTINGS: AppSettings = {
  defaultModel: 'htdemucs_ft',
  preferGpu: true,
  audioFormat: 'wav',
  wavDepth: 24,
  mp3Bitrate: 320,
  theme: 'dark',
  sidebarWidth: 230,
}

export function documents(): string {
  if (app.isPackaged) {
    // Store all projects, database, and settings in a "data" folder next to OSS.exe
    return path.join(path.dirname(app.getPath('exe')), 'data')
  }
  return path.join(os.homedir(), 'Documents', 'OSS')
}

export function projectsRoot(): string {
  return path.join(documents(), 'projects')
}

export function settingsPath(): string {
  return path.join(documents(), 'settings.json')
}

export function initOssFolder() {
  const root = documents()
  const dirs = [root, projectsRoot()]

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
      console.log(`[OSS] Created folder: ${dir}`)
    }
  }

  const sPath = settingsPath()
  if (!fs.existsSync(sPath)) {
    fs.writeFileSync(sPath, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf-8')
    console.log('[OSS] Created default settings.json')
  }
}

export function readSettings(): AppSettings {
  try {
    const raw = fs.readFileSync(settingsPath(), 'utf-8')
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function writeSettings(settings: AppSettings): void {
  fs.writeFileSync(settingsPath(), JSON.stringify(settings, null, 2), 'utf-8')
}

function sanitizeFolderName(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || 'Untitled'
}

export function createProjectFiles(
  title: string,
  artist: string,
  sourcePath: string,
  model: string
): { folderPath: string; copiedSourcePath: string } {
  const baseName = sanitizeFolderName(artist ? `${artist} - ${title}` : title)
  let folderPath = path.join(projectsRoot(), baseName)
  let counter = 2
  while (fs.existsSync(folderPath)) {
    folderPath = path.join(projectsRoot(), `${baseName} (${counter})`)
    counter++
  }

  fs.mkdirSync(folderPath, { recursive: true })
  fs.mkdirSync(path.join(folderPath, 'stems'), { recursive: true })

  const ext = path.extname(sourcePath).toLowerCase() || '.mp3'
  const copiedSourcePath = path.join(folderPath, `original${ext}`)
  fs.copyFileSync(sourcePath, copiedSourcePath)

  writeProjectJson(folderPath, {
    title,
    artist,
    model,
    bpm: null,
    key: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })

  return { folderPath, copiedSourcePath }
}

export function writeProjectJson(folderPath: string, data: Record<string, unknown>): void {
  if (!folderPath || !fs.existsSync(folderPath)) return
  const jsonPath = path.join(folderPath, 'project.json')
  let existing: Record<string, unknown> = {}
  if (fs.existsSync(jsonPath)) {
    try {
      existing = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'))
    } catch {
      existing = {}
    }
  }
  const merged = { ...existing, ...data, updatedAt: new Date().toISOString() }
  fs.writeFileSync(jsonPath, JSON.stringify(merged, null, 2), 'utf-8')
}

export function deleteProjectFiles(folderPath: string): void {
  if (!folderPath) return
  const resolved = path.resolve(folderPath)
  const root = path.resolve(projectsRoot())
  // Safety guard: only delete folders inside ~/Documents/OSS/projects
  if (resolved.startsWith(root + path.sep) && fs.existsSync(resolved)) {
    fs.rmSync(resolved, { recursive: true, force: true })
  }
}

export interface ExportStemInput {
  name: string
  filePath: string
}

export function buildExportFilename(
  title: string,
  artist: string,
  stemName: string,
  bpm: number | null,
  key: string | null,
  ext = '.wav'
): string {
  const songLabel = artist.trim() ? `${artist.trim()} - ${title.trim()}` : title.trim() || 'Untitled'
  const bpmPart = bpm ? `${Math.round(bpm)}bpm` : null
  const keyPart = key?.trim() ? key.trim().replace(/\s+/g, '') : null
  const raw = [songLabel, stemName, bpmPart, keyPart].filter(Boolean).join(' - ')
  const safe = raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()
  const cleanExt = ext.startsWith('.') ? ext : `.${ext}`
  return `${safe}${cleanExt}`
}

export function exportStemsToFolder(params: {
  destDir: string
  title: string
  artist: string
  bpm: number | null
  key: string | null
  stems: ExportStemInput[]
}): string[] {
  if (!fs.existsSync(params.destDir)) {
    fs.mkdirSync(params.destDir, { recursive: true })
  }

  const exportedPaths: string[] = []
  for (const stem of params.stems) {
    if (!fs.existsSync(stem.filePath)) continue
    const ext = path.extname(stem.filePath).toLowerCase() || '.wav'
    const filename = buildExportFilename(
      params.title,
      params.artist,
      stem.name,
      params.bpm,
      params.key,
      ext
    )
    const destPath = path.join(params.destDir, filename)
    fs.copyFileSync(stem.filePath, destPath)
    exportedPaths.push(destPath)
  }
  return exportedPaths
}
