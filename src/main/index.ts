import { app, dialog, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { registrarIpc } from './ipc'

let janelaPrincipal: BrowserWindow | null = null

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  janelaPrincipal = mainWindow
  mainWindow.on('closed', () => {
    janelaPrincipal = null
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // O programa não abre links nem sai da própria tela: algo solto fora da área de soltar
  // (uma página, um arquivo) nunca troca o conteúdo da janela.
  const urlDev = is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined
  const mesmaOrigem = (url: string): boolean => {
    try {
      return !!urlDev && new URL(url).origin === new URL(urlDev).origin
    } catch {
      return false
    }
  }
  mainWindow.webContents.on('will-navigate', (e) => {
    if (!mesmaOrigem(e.url)) e.preventDefault()
  })
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!janelaPrincipal) return
    if (janelaPrincipal.isMinimized()) janelaPrincipal.restore()
    janelaPrincipal.focus()
  })

  app.whenReady().then(async () => {
    electronApp.setAppUserModelId('com.organizador.arquivos')
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })
    try {
      await registrarIpc(() => janelaPrincipal)
    } catch {
      dialog.showErrorBox(
        'Organizador de Arquivos',
        'Não foi possível preparar o programa para uso. Feche e abra novamente.'
      )
      app.quit()
      return
    }
    createWindow()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })
}
