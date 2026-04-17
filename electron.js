const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs/promises')

const dataDir = path.join(__dirname, 'data')
const dataFilePath = path.join(dataDir, 'shared-data.json')

const defaultData = {
  entries: [],
  settings: {
    hourlyRate: 1000,
    fridayBonus: 25000
  }
}

async function ensureDataFile() {
  await fs.mkdir(dataDir, { recursive: true })

  try {
    await fs.access(dataFilePath)
  } catch {
    await fs.writeFile(dataFilePath, JSON.stringify(defaultData, null, 2), 'utf8')
  }
}

ipcMain.handle('data:load', async () => {
  await ensureDataFile()
  const raw = await fs.readFile(dataFilePath, 'utf8')
  return JSON.parse(raw)
})

ipcMain.handle('data:save', async (_event, payload) => {
  await ensureDataFile()
  await fs.writeFile(dataFilePath, JSON.stringify(payload, null, 2), 'utf8')
  return { ok: true, path: dataFilePath }
})

ipcMain.handle('data:path', async () => {
  await ensureDataFile()
  return dataFilePath
})

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'assets/icon.png'),
    title: 'Fichero - App de Fichaje',
    backgroundColor: '#9B5DE5'
  })

  // En desarrollo, carga desde el servidor de Vite
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    // En producción, carga desde el build
    win.loadFile(path.join(__dirname, 'dist/index.html'))
  }
}

app.whenReady().then(async () => {
  await ensureDataFile()
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})
