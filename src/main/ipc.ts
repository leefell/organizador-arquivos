import { app, dialog, ipcMain, type BrowserWindow } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { criarDiarioStore } from './core/journal'
import { criarHandlers } from './handlers'

/** Prepara a pasta do diário e liga os canais; deve rodar antes de a janela carregar. */
export async function registrarIpc(janela: () => BrowserWindow | null): Promise<void> {
  const dir = app.getPath('userData')
  await fs.mkdir(dir, { recursive: true })

  const h = criarHandlers({
    store: criarDiarioStore(dir),
    pastasProibidas: [path.dirname(app.getPath('exe')), dir],
    onProgresso: (p) => {
      const j = janela()
      if (j && !j.isDestroyed()) j.webContents.send('progresso', p)
    }
  })

  ipcMain.handle('escolher-pasta', async () => {
    const r = await (() => {
      const j = janela()
      const opcoes = { properties: ['openDirectory' as const] }
      return j ? dialog.showOpenDialog(j, opcoes) : dialog.showOpenDialog(opcoes)
    })()
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]
  })
  ipcMain.handle('previsualizar', (_e, pasta: unknown) =>
    typeof pasta === 'string' ? h.previsualizar(pasta) : { ok: false, erro: 'pasta-inexistente' }
  )
  ipcMain.handle('organizar', () => h.organizar())
  ipcMain.handle('desfazer', () => h.desfazer())
  ipcMain.handle('tem-desfazer', () => h.temDesfazer())
  ipcMain.handle('ultima-organizacao', () => h.ultimaOrganizacao())
  ipcMain.handle('verificar-interrupcao', () => h.verificarInterrupcao())
  ipcMain.handle('manter-assim', () => h.manterAssim())
}
