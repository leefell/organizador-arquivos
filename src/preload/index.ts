import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Progresso } from '../main/core/types'
import type { OrganizadorApi } from './index.d'

const api: OrganizadorApi = {
  escolherPasta: () => ipcRenderer.invoke('escolher-pasta'),
  caminhoDoArquivoArrastado: (f) => webUtils.getPathForFile(f),
  previsualizar: (pasta) => ipcRenderer.invoke('previsualizar', pasta),
  organizar: () => ipcRenderer.invoke('organizar'),
  desfazer: () => ipcRenderer.invoke('desfazer'),
  temDesfazer: () => ipcRenderer.invoke('tem-desfazer'),
  ultimaOrganizacao: () => ipcRenderer.invoke('ultima-organizacao'),
  verificarInterrupcao: () => ipcRenderer.invoke('verificar-interrupcao'),
  manterAssim: () => ipcRenderer.invoke('manter-assim'),
  aoProgredir: (cb) => {
    const ouvinte = (_e: unknown, p: Progresso): void => cb(p)
    ipcRenderer.on('progresso', ouvinte)
    return () => {
      ipcRenderer.removeListener('progresso', ouvinte)
    }
  }
}

contextBridge.exposeInMainWorld('organizador', api)
