import initSqlJs, { Database as SqlJsDatabase, SqlValue } from 'sql.js'
import path from 'path'
import os from 'os'
import fs from 'fs'
import { writeProjectJson } from './storage'

let db: SqlJsDatabase | null = null
let dbFilePath = ''

export interface DbStem {
  id: string
  projectId: string
  name: string
  filePath: string
  createdAt?: string
}

export interface DbProject {
  id: string
  title: string
  artist: string
  status: 'pending' | 'processing' | 'ready' | 'error'
  model: 'htdemucs_ft' | 'htdemucs_6s' | 'htdemucs'
  bpm: number | null
  key: string | null
  sourcePath: string
  folderPath: string
  progress: number
  errorMsg: string | null
  createdAt: string
  updatedAt: string
  stems: DbStem[]
}

export function getDb(): SqlJsDatabase {
  if (!db) throw new Error('Database not initialized')
  return db
}

export function saveDatabase() {
  if (!db || !dbFilePath) return
  const data = db.export()
  fs.writeFileSync(dbFilePath, Buffer.from(data))
}

export async function initDatabase() {
  const dbDir = path.join(os.homedir(), 'Documents', 'OSS')
  dbFilePath = path.join(dbDir, 'oss.db')

  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true })

  const SQL = await initSqlJs({
    locateFile: (file: string) =>
      path.join(path.dirname(require.resolve('sql.js')), file),
  })

  if (fs.existsSync(dbFilePath)) {
    const buffer = fs.readFileSync(dbFilePath)
    db = new SQL.Database(buffer)
  } else {
    db = new SQL.Database()
  }

  db.run('PRAGMA foreign_keys = ON;')
  createSchema(db)
  // Reset any stale 'processing' projects from an abrupt previous exit
  db.run(`UPDATE projects SET status = 'pending', progress = 0 WHERE status = 'processing'`)
  saveDatabase()
  console.log(`[OSS] Database ready at ${dbFilePath}`)
}

function createSchema(database: SqlJsDatabase) {
  database.run(`
    CREATE TABLE IF NOT EXISTS projects (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL,
      artist      TEXT NOT NULL DEFAULT '',
      status      TEXT NOT NULL DEFAULT 'pending',
      model       TEXT NOT NULL DEFAULT 'htdemucs_ft',
      bpm         REAL,
      key         TEXT,
      source_path TEXT NOT NULL,
      folder_path TEXT NOT NULL,
      progress    INTEGER NOT NULL DEFAULT 0,
      error_msg   TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stems (
      id          TEXT PRIMARY KEY,
      project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      file_path   TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)
}

function queryAll(sql: string, params: SqlValue[] = []): Record<string, SqlValue>[] {
  const database = getDb()
  const stmt = database.prepare(sql)
  stmt.bind(params)
  const rows: Record<string, SqlValue>[] = []
  while (stmt.step()) {
    rows.push(stmt.getAsObject())
  }
  stmt.free()
  return rows
}

function mapRowToProject(row: Record<string, SqlValue>, stems: DbStem[]): DbProject {
  return {
    id: String(row.id),
    title: String(row.title),
    artist: String(row.artist ?? ''),
    status: String(row.status) as DbProject['status'],
    model: String(row.model) as DbProject['model'],
    bpm: row.bpm !== null && row.bpm !== undefined ? Number(row.bpm) : null,
    key: row.key !== null && row.key !== undefined ? String(row.key) : null,
    sourcePath: String(row.source_path),
    folderPath: String(row.folder_path),
    progress: Number(row.progress ?? 0),
    errorMsg: row.error_msg !== null && row.error_msg !== undefined ? String(row.error_msg) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    stems,
  }
}

export function listProjects(): DbProject[] {
  const projectRows = queryAll('SELECT * FROM projects ORDER BY created_at DESC')
  const stemRows = queryAll('SELECT * FROM stems ORDER BY name ASC')

  const stemsByProject = new Map<string, DbStem[]>()
  for (const s of stemRows) {
    const pid = String(s.project_id)
    const list = stemsByProject.get(pid) ?? []
    list.push({
      id: String(s.id),
      projectId: pid,
      name: String(s.name),
      filePath: String(s.file_path),
      createdAt: String(s.created_at),
    })
    stemsByProject.set(pid, list)
  }

  return projectRows.map((row) =>
    mapRowToProject(row, stemsByProject.get(String(row.id)) ?? [])
  )
}

export function insertProject(project: Omit<DbProject, 'stems' | 'createdAt' | 'updatedAt'>): DbProject {
  const now = new Date().toISOString()
  getDb().run(
    `INSERT INTO projects (id, title, artist, status, model, bpm, key, source_path, folder_path, progress, error_msg, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      project.id,
      project.title,
      project.artist,
      project.status,
      project.model,
      project.bpm,
      project.key,
      project.sourcePath,
      project.folderPath,
      project.progress,
      project.errorMsg,
      now,
      now,
    ]
  )
  saveDatabase()
  return { ...project, createdAt: now, updatedAt: now, stems: [] }
}

export function updateProject(
  id: string,
  patch: Partial<Pick<DbProject, 'title' | 'artist' | 'status' | 'model' | 'bpm' | 'key' | 'progress' | 'errorMsg'>>
): void {
  const fieldMap: Record<string, string> = {
    title: 'title',
    artist: 'artist',
    status: 'status',
    model: 'model',
    bpm: 'bpm',
    key: 'key',
    progress: 'progress',
    errorMsg: 'error_msg',
  }

  const sets: string[] = []
  const values: SqlValue[] = []

  for (const [key, col] of Object.entries(fieldMap)) {
    if (key in patch) {
      sets.push(`${col} = ?`)
      values.push((patch as Record<string, SqlValue>)[key] ?? null)
    }
  }

  if (sets.length === 0) return

  const now = new Date().toISOString()
  sets.push('updated_at = ?')
  values.push(now, id)

  getDb().run(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`, values)
  saveDatabase()

  // Sync metadata fields to project.json
  const rows = queryAll('SELECT folder_path, title, artist, model, bpm, key FROM projects WHERE id = ?', [id])
  if (rows[0]?.folder_path) {
    writeProjectJson(String(rows[0].folder_path), {
      title: rows[0].title,
      artist: rows[0].artist,
      model: rows[0].model,
      bpm: rows[0].bpm,
      key: rows[0].key,
    })
  }
}

export function replaceStems(projectId: string, stems: Omit<DbStem, 'projectId'>[]): void {
  const database = getDb()
  database.run('DELETE FROM stems WHERE project_id = ?', [projectId])
  for (const s of stems) {
    database.run(
      'INSERT INTO stems (id, project_id, name, file_path) VALUES (?, ?, ?, ?)',
      [s.id, projectId, s.name, s.filePath]
    )
  }
  saveDatabase()
}

export function deleteProjectById(id: string): string | null {
  const rows = queryAll('SELECT folder_path FROM projects WHERE id = ?', [id])
  const folderPath = rows[0]?.folder_path ? String(rows[0].folder_path) : null
  getDb().run('DELETE FROM projects WHERE id = ?', [id])
  saveDatabase()
  return folderPath
}
