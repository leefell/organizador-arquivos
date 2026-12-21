# Organizador de Arquivos

Sabe aquela pasta de Downloads cheia de arquivos misturados? O **Organizador de Arquivos** arruma tudo para você: você escolhe uma pasta e ele separa cada arquivo numa subpasta pelo tipo — fotos, documentos, planilhas, vídeos, músicas e assim por diante.

- Você vê uma **prévia** do que vai acontecer antes de mexer em qualquer coisa.
- Nenhum arquivo é apagado nem sobrescrito.
- Mudou de ideia? O botão **Desfazer** devolve tudo para onde estava.

![Tela inicial do Organizador de Arquivos](docs/img/inicio.png)

![Tela de organização concluída](docs/img/concluido.png)

## Como baixar

1. Acesse a página de [**Releases** do projeto no GitHub](../../releases/latest).
2. Baixe o arquivo que termina em **-setup.exe**.
3. Abra o arquivo baixado e siga as telas da instalação.

Funciona no Windows.

## O Windows mostrou um aviso azul?

Isso aparece porque o app ainda não tem assinatura digital paga. Clique em **Mais informações** e depois em **Executar assim mesmo**.

*(imagens a adicionar: `docs/img/smartscreen-1.png` e `docs/img/smartscreen-2.png`)*

## Para desenvolvedores

```bash
npm install      # instala as dependências
npm run dev      # abre o app em modo de desenvolvimento
npm test         # roda os testes
npm run build:win  # gera o instalador em dist/
```

Arquitetura em poucas linhas:

- Electron + React + TypeScript, montado com electron-vite; animações com Motion.
- `src/main/core/` — regras puras: classificar por tipo, montar o plano, mover sem sobrescrever e desfazer.
- `src/main/` — processo principal: janela, diálogo de pasta e comunicação (IPC).
- `src/preload/` — ponte segura e mínima entre o app e a interface.
- `src/renderer/` — interface em React (telas, animações e textos em português).
- O diário de desfazer fica na pasta de dados do app, nunca na pasta do usuário.
