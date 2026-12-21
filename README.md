<div align="center">

<img src="build/icon.png" alt="" width="96" height="96">

# Organizador de Arquivos

**Sua pasta de Downloads arrumada em um clique, e desarrumada em outro se você mudar de ideia.**

<img src="docs/img/organizador.gif" alt="Arquivos misturados voam cada um para o cartão da sua categoria (Imagens, Documentos, Planilhas e Vídeos); depois o botão Desfazer devolve todos para onde estavam" width="840">

[**Baixar para Windows**](../../releases/latest) · [Como funciona](docs/como-funciona.md) · [Para desenvolvedores](#para-desenvolvedores)

</div>

---

Sabe aquela pasta cheia de arquivos misturados? Você escolhe a pasta e o **Organizador de Arquivos** separa cada arquivo numa subpasta pelo tipo: fotos, documentos, planilhas, vídeos, músicas e assim por diante.

| | |
|---|---|
| **Prévia antes de tudo** | Você vê exatamente para onde cada arquivo vai antes de qualquer coisa mudar. |
| **Nada se perde** | Nenhum arquivo é apagado nem sobrescrito. Nomes repetidos viram `foto (2).jpg`. |
| **Desfazer de verdade** | O botão **Desfazer** devolve tudo para onde estava, mesmo depois de fechar e abrir o app. |
| **Só mexe no que deve** | Subpastas, arquivos ocultos e downloads ainda em andamento ficam onde estão. |

<table>
  <tr>
    <td width="50%"><img src="docs/img/inicio.png" alt="Tela inicial: arraste uma pasta ou escolha uma"></td>
    <td width="50%"><img src="docs/img/concluido.png" alt="Tela de conclusão com a contagem por categoria e o botão Desfazer"></td>
  </tr>
  <tr>
    <td align="center">Arraste uma pasta ou escolha uma</td>
    <td align="center">Pronto, com o Desfazer à mão</td>
  </tr>
</table>

## Como baixar

1. Acesse a página de [**Releases** do projeto no GitHub](../../releases/latest).
2. Baixe o arquivo que termina em **-setup.exe**.
3. Abra o arquivo baixado e siga as telas da instalação.

Funciona no Windows.

### O Windows mostrou um aviso azul?

Isso aparece porque o app ainda não tem assinatura digital paga. Clique em **Mais informações** e depois em **Executar assim mesmo**.

## Para desenvolvedores

```bash
npm install        # instala as dependências
npm run dev        # abre o app em modo de desenvolvimento
npm test           # roda os testes
npm run build:win  # gera o instalador em dist/
```

Arquitetura em poucas linhas (a explicação completa, passo a passo, está em [docs/como-funciona.md](docs/como-funciona.md)):

- Electron + React + TypeScript, montado com electron-vite; animações com Motion.
- `src/main/core/`: regras puras para classificar por tipo, montar o plano, mover sem sobrescrever e desfazer.
- `src/main/`: processo principal, com a janela, o diálogo de pasta e a comunicação (IPC).
- `src/preload/`: ponte segura e mínima entre o app e a interface.
- `src/renderer/`: interface em React (telas, animações e textos em português).
- O diário de desfazer fica na pasta de dados do app, nunca na pasta do usuário.
