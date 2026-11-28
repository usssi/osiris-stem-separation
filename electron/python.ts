import { ChildProcess, spawn } from 'child_process'
import fs from 'fs'
import path from 'path'
import { app } from 'electron'

let pythonProcess: ChildProcess | null = null

export const PYTHON_PORT = 8765

export function spawnPythonSidecar() {
  const fromSource = !app.isPackaged
  const bundledPython = path.join(process.resourcesPath, 'backend', 'python.exe')
  const systemPython = process.platform === 'win32' ? 'py' : 'python3'

  const pythonExe = fromSource
    ? systemPython
    : fs.existsSync(bundledPython)
    ? bundledPython
    : systemPython

  const scriptPath = fromSource
    ? path.join(app.getAppPath(), 'backend', 'main.py')
    : path.join(process.resourcesPath, 'backend', 'main.py')

  console.log(`[OSS] Spawning Python sidecar: ${pythonExe} ${scriptPath}`)

  pythonProcess = spawn(pythonExe, [scriptPath, '--port', String(PYTHON_PORT)], {
    cwd: path.dirname(scriptPath),
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env },
  })

  pythonProcess.stdout?.on('data', (data) => {
    console.log(`[Python] ${data.toString().trim()}`)
  })

  pythonProcess.stderr?.on('data', (data) => {
    console.error(`[Python ERR] ${data.toString().trim()}`)
  })

  pythonProcess.on('exit', (code) => {
    console.log(`[OSS] Python sidecar exited with code ${code}`)
    pythonProcess = null
  })

  pythonProcess.on('error', (err) => {
    console.error(`[OSS] Failed to start Python sidecar:`, err)
  })
}

export function killPythonSidecar() {
  if (pythonProcess) {
    console.log('[OSS] Killing Python sidecar...')
    pythonProcess.kill()
    pythonProcess = null
  }
}

