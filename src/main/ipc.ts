import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import { promises as fs } from 'node:fs'
import { criarDiarioStore } from './core/journal'
import { criarHandlers } from './handlers'

export async function registrarIpc(janela: BrowserWindow): Promise<void> {
  const dir = app.getPath('userData')
  await fs.mkdir(dir, { recursive: true })

  const h = criarHandlers({
    store: criarDiarioStore(dir),
    onProgresso: (p) => {
      if (!janela.isDestroyed()) janela.webContents.send('progresso', p)
    }
  })

  ipcMain.handle('escolher-pasta', async () => {
    const r = await dialog.showOpenDialog(janela, { properties: ['openDirectory'] })
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
  })
  ipcMain.handle('previsualizar', (_e, pasta: unknown) =>
    typeof pasta === 'string' ? h.previsualizar(pasta) : { ok: false, erro: 'pasta-inexistente' }
  )
  ipcMain.handle('organizar', () => h.organizar())
  ipcMain.handle('desfazer', () => h.desfazer())
  ipcMain.handle('tem-desfazer', () => h.temDesfazer())
  ipcMain.handle('verificar-interrupcao', () => h.verificarInterrupcao())
  ipcMain.handle('manter-assim', () => h.manterAssim())
}
