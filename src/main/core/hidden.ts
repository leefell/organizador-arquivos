import { execFile } from 'node:child_process'

export type LerOcultos = (pasta: string) => Promise<Set<string>>

export const lerNomesOcultos: LerOcultos = (pasta) =>
  new Promise((resolve) => {
    const alvo = pasta.replace(/'/g, "''")
    const comando =
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; ` +
      `Get-ChildItem -LiteralPath '${alvo}' -Force -File | ` +
      `Where-Object { $_.Attributes -band ([IO.FileAttributes]::Hidden -bor [IO.FileAttributes]::System) } | ` +
      `ForEach-Object Name`
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', comando],
      { timeout: 5000, encoding: 'utf8', windowsHide: true },
      (erro, saida) => {
        if (erro) return resolve(new Set())
        resolve(
          new Set(
            saida
              .split(/\r?\n/)
              .filter((l) => l.length > 0)
              .map((l) => l.toLowerCase())
          )
        )
      }
    )
  })
