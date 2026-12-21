# Organizador de Arquivos — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App de desktop Windows em que a pessoa escolhe uma pasta, vê a prévia, organiza os arquivos em subpastas por tipo e pode desfazer — com animações fluidas.

**Architecture:** Toda a lógica de arquivos vive no processo principal do Electron, em módulos puros e testáveis (`classify`, `scan`, `plan`, `execute`, `undo`, `journal`). O preload expõe uma API mínima e tipada via `contextBridge`. O renderer (React + Motion) é só interface: uma máquina de estados de telas, com a camada de animação por cima.

**Tech Stack:** Electron 45, electron-vite 6 (template `react-ts`), React 19, Motion 15 (`motion/react`), Vitest 5, electron-builder 26 (NSIS).

**Spec:** `docs/superpowers/specs/2026-12-20-organizador-arquivos-design.md`

## Global Constraints

- Nunca apagar arquivo do usuário; nunca sobrescrever (`fs.rename` só depois de checar que o destino não existe; conflito vira `nome (2).ext`, `nome (3).ext`…).
- Só o primeiro nível da pasta escolhida; subpastas existentes nunca são movidas.
- Categorias e nomes de pasta exatos: `Imagens`, `Documentos`, `Planilhas`, `Apresentações`, `Vídeos`, `Áudios`, `Compactados`, `Instaladores`, `Código`, `Outros`.
- Diário de desfazer em `app.getPath('userData')`, nunca na pasta do usuário. Só a última organização é desfazível.
- Toda comparação de nome de arquivo é **sem diferenciar maiúsculas** (Windows).
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` no renderer.
- Interface em português; linguagem para leigos, sem termos técnicos.
- Respeitar `prefers-reduced-motion` (Motion: `<MotionConfig reducedMotion="user">`).
- Mensagens de commit sem linha `Co-Authored-By` nem qualquer atribuição ao Claude.
- Plataforma: Windows. Instalador NSIS sem assinatura.

## Review Focus

1. **Arquivo com o mesmo nome de uma pasta de categoria** (ex.: um arquivo sem extensão chamado `Imagens`): a pasta de categoria passa a ser `Imagens (2)`; nada é sobrescrito. → teste na Task 4.
2. **Nomes que diferem só por maiúsculas** (`Foto.JPG` e `foto.jpg` indo para `Imagens`): o segundo vira `foto (2).jpg`, não colide no Windows. → teste na Task 4.
3. **Pasta mudou entre a prévia e o organizar** (arquivo apagado, ou novo arquivo surgiu no destino): o arquivo sumido é pulado como `nao-encontrado`; destino ocupado na hora recebe o próximo sufixo livre. → testes na Task 5.
4. **Pasta grande (5.000 arquivos)**: varredura + plano em menos de 2 s; a animação anima no máximo 60 arquivos e agrega o resto no contador. → teste na Task 4 e na Task 9.
5. **Nomes com acentos, espaços e emoji** (`relatório final 😀.pdf`): classificados e movidos sem perder o nome. → teste na Task 5.

---

## Estrutura de arquivos

```
src/main/index.ts                 janela, ciclo de vida
src/main/ipc.ts                   registra handlers IPC (fina; chama core/)
src/main/core/types.ts            tipos compartilhados (também importados pelo preload/renderer)
src/main/core/classify.ts         extensão → categoria
src/main/core/scan.ts             lê a pasta, filtra ignorados, valida pasta proibida
src/main/core/hidden.ts           nomes ocultos/sistema via PowerShell (injetável)
src/main/core/plan.ts             varredura → plano de movimentos (sem tocar em disco)
src/main/core/journal.ts          ler/gravar diário (escrita atômica)
src/main/core/execute.ts          aplica o plano, grava diário, emite progresso
src/main/core/undo.ts             desfazer + recuperação de interrupção
src/preload/index.ts              contextBridge: window.organizador
src/renderer/src/state.ts         redutor da máquina de telas (puro)
src/renderer/src/App.tsx          orquestra telas
src/renderer/src/screens/*.tsx    Inicio, Previa, Organizando, Concluido, Recuperacao, Erro
src/renderer/src/motion/*.ts(x)   variantes, amostragem, componentes animados
tests/core/*.test.ts              testes Vitest do núcleo (pastas temporárias reais)
tests/renderer/*.test.ts          testes do redutor e da amostragem
```

## Tipos compartilhados (`src/main/core/types.ts`)

```ts
export type Categoria = 'Imagens' | 'Documentos' | 'Planilhas' | 'Apresentações' | 'Vídeos'
  | 'Áudios' | 'Compactados' | 'Instaladores' | 'Código' | 'Outros'

export interface Movimento { nome: string; nomeFinal: string; categoria: Categoria; de: string; para: string }
export interface GrupoPrevia { categoria: Categoria; nomePasta: string; arquivos: string[] }
export interface Plano { pasta: string; movimentos: Movimento[]; grupos: GrupoPrevia[]; pastasACriar: string[] }

export type MotivoPulo = 'em-uso' | 'sem-permissao' | 'nao-encontrado' | 'destino-ocupado' | 'erro'
export interface ItemPulado { nome: string; motivo: MotivoPulo }
export interface Relatorio { movidos: number; pulados: ItemPulado[] }
export interface Progresso { feitos: number; total: number; nome: string; categoria: Categoria }

export type EstadoDiario = 'em-andamento' | 'concluido' | 'desfeito'
export interface ItemDiario { de: string; para: string; estado: 'pendente' | 'movido' | 'pulado' }
export interface Diario { id: string; pasta: string; criadoEm: string; estado: EstadoDiario; pastasCriadas: string[]; itens: ItemDiario[] }

export type ErroPasta = 'pasta-proibida' | 'pasta-inexistente' | 'sem-permissao'
```

---

### Task 1: Esqueleto do projeto e testes rodando

**Files:**
- Create: projeto via `npm create @quick-start/electron@latest . -- --template react-ts` (aceitar os padrões; se recusar pasta não vazia, criar em pasta temporária e mover para cá preservando `docs/` e `.git/`)
- Create: `vitest.config.ts`, `tests/smoke.test.ts`, `.gitignore` (node_modules, out, dist)
- Modify: `package.json` (scripts `test: vitest run`), `src/main/index.ts` (`sandbox: true`, `contextIsolation: true`)

**Interfaces:**
- Produces: `npm run dev`, `npm test`, `npm run build`.

- [ ] **Step 1:** Gerar o template e `npm install`; `npm i motion` e `npm i -D vitest`. Manter as versões que o template fixa para Electron/React/TypeScript.
- [ ] **Step 2:** `vitest.config.ts` com `environment: 'node'` e `include: ['tests/**/*.test.ts']`. Teste `smoke`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 3:** Run `npm test` → Expected: 1 passed. Run `npm run build` → Expected: sem erros, gera `out/`.
- [ ] **Step 4:** Run `npm run dev` → Expected: janela abre com a página do template. Fechar.
- [ ] **Step 5:** Commit `chore: esqueleto electron-vite react-ts com vitest`.

### Task 2: Classificar por extensão

**Files:**
- Create: `src/main/core/types.ts` (conteúdo acima), `src/main/core/classify.ts`
- Test: `tests/core/classify.test.ts`

**Interfaces:**
- Produces: `classificar(nomeArquivo: string): Categoria`, `CATEGORIAS: readonly Categoria[]` (na ordem da lista em Global Constraints).

Mapa (minúsculas, sem ponto):
- Imagens: jpg jpeg png gif bmp webp svg ico tif tiff heic heif raw psd
- Documentos: pdf doc docx odt rtf txt md epub
- Planilhas: xls xlsx xlsm ods csv
- Apresentações: ppt pptx odp key
- Vídeos: mp4 mkv avi mov wmv webm flv m4v 3gp
- Áudios: mp3 wav flac aac ogg m4a wma opus
- Compactados: zip rar 7z tar gz bz2 xz iso
- Instaladores: exe msi msix appx apk
- Código: js ts jsx tsx py java c cpp cs go rs php rb html css json xml yml yaml sql sh bat ps1
- Outros: todo o resto, incluindo sem extensão e `.lnk`

- [ ] **Step 1: Testes que falham**

```ts
test.each([
  ['foto.JPG', 'Imagens'], ['contrato.pdf', 'Documentos'], ['notas.XLSX', 'Planilhas'],
  ['aula.mp4', 'Vídeos'], ['setup.exe', 'Instaladores'], ['backup.tar.gz', 'Compactados'],
  ['Makefile', 'Outros'], ['atalho.lnk', 'Outros'], ['arquivo.xyz', 'Outros'],
  ['relatório final 😀.pdf', 'Documentos'], ['.gitignore', 'Outros'],
])('%s → %s', (nome, cat) => expect(classificar(nome)).toBe(cat))
```

- [ ] **Step 2:** Run `npx vitest run tests/core/classify.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `classificar` com `path.extname` + `Map<string, Categoria>`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: classificar arquivos por extensão`.

### Task 3: Varredura da pasta

**Files:**
- Create: `src/main/core/hidden.ts`, `src/main/core/scan.ts`
- Test: `tests/core/scan.test.ts`

**Interfaces:**
- Produces:
  - `lerNomesOcultos(pasta: string): Promise<Set<string>>` — uma chamada `powershell.exe -NoProfile -NonInteractive -Command` com `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ChildItem -LiteralPath '<pasta>' -Force -File | Where-Object { $_.Attributes -band ([IO.FileAttributes]::Hidden -bor [IO.FileAttributes]::System) } | ForEach-Object Name` (aspas simples na pasta escapadas como `''`). Nomes em minúsculas. Em qualquer falha, retorna `Set` vazio.
  - `type LerOcultos = (pasta: string) => Promise<Set<string>>`
  - `validarPasta(pasta: string): Promise<ErroPasta | null>`
  - `varrer(pasta: string, lerOcultos?: LerOcultos): Promise<string[]>` — nomes de arquivos (não pastas) do primeiro nível, já filtrados.

Regras de filtro: ignora se está no conjunto de ocultos; se o nome (minúsculo) é `desktop.ini` ou `thumbs.db`; se começa com `.`; se a extensão é `.crdownload`, `.part`, `.tmp`, `.partial`, `.download`.
Pastas proibidas: raiz de disco (`path.parse(p).root === path.resolve(p)`), e `%SystemRoot%`, `%ProgramFiles%`, `%ProgramFiles(x86)%`, `%ProgramData%` e qualquer coisa dentro delas (comparação sem maiúsculas).

- [ ] **Step 1: Testes que falham** (pasta temporária via `fs.mkdtemp(os.tmpdir())`, apagada em `afterEach`)
  - `varrer` devolve `['a.jpg','b.pdf']` com a pasta contendo `a.jpg`, `b.pdf`, subpasta `sub/`, `desktop.ini`, `.oculto`, `filme.mp4.crdownload`.
  - `varrer` com `lerOcultos` falso retornando `new Set(['b.pdf'])` → `['a.jpg']`.
  - `lerOcultos` que rejeita → `varrer` ainda funciona com a lista por nome.
  - `validarPasta('C:\\')` → `'pasta-proibida'`; `validarPasta(process.env.SystemRoot + '\\System32')` → `'pasta-proibida'`; pasta inexistente → `'pasta-inexistente'`; pasta temporária → `null`.
  - (só Windows, `test.runIf(process.platform==='win32')`) arquivo marcado com `attrib +h` é detectado por `lerNomesOcultos`.
- [ ] **Step 2:** Run `npx vitest run tests/core/scan.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `hidden.ts` (`execFile`, timeout 5 s) e `scan.ts` (`fs.readdir` com `withFileTypes`).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: varredura da pasta com filtros e pastas proibidas`.

### Task 4: Plano de organização

**Files:**
- Create: `src/main/core/plan.ts`
- Test: `tests/core/plan.test.ts`

**Interfaces:**
- Consumes: `classificar`, `CATEGORIAS`, `varrer`.
- Produces:
  - `proximoNomeLivre(nome: string, ocupados: Set<string>): string` — `ocupados` em minúsculas; devolve `nome` ou `base (n).ext` com o menor `n ≥ 2` livre. Para `a.tar.gz` usa a última extensão: `a.tar (2).gz`.
  - `montarPlano(pasta: string, arquivos: string[]): Promise<Plano>` — lê o disco só para saber o que existe; não altera nada.

Regras:
- Pasta de categoria já existe como **pasta** → reutiliza (não entra em `pastasACriar`); para conflitos, considera ocupados os nomes que já estão dentro dela.
- Nome de categoria ocupado por um **arquivo** → a pasta vira `Categoria (2)` (via `proximoNomeLivre`) e entra em `pastasACriar`.
- Dois arquivos da mesma categoria com nomes iguais sem maiúsculas → o segundo recebe sufixo.
- `grupos` só com categorias que têm arquivos, na ordem de `CATEGORIAS`.

- [ ] **Step 1: Testes que falham**
  - `proximoNomeLivre('foto.jpg', new Set(['foto.jpg','foto (2).jpg']))` → `'foto (3).jpg'`; sem extensão `'Imagens'` com `{'imagens'}` → `'Imagens (2)'`.
  - Pasta com `a.jpg`, `b.pdf` → 2 movimentos; `para` = `<pasta>\Imagens\a.jpg`; `pastasACriar` = `[Imagens, Documentos]` (caminhos completos).
  - Pasta já tem `Imagens\a.jpg`; organizar outro `a.jpg` → `nomeFinal` `'a (2).jpg'`; `pastasACriar` não contém `Imagens`.
  - **Review Focus 1:** arquivo sem extensão chamado `Imagens` + `x.png` → `x.png` vai para `Imagens (2)\x.png`; o arquivo `Imagens` vai para `Outros\Imagens`.
  - **Review Focus 2:** `Foto.JPG` e `foto.jpg` → nomes finais `Foto.JPG` e `foto (2).jpg`.
  - **Review Focus 4:** 5.000 arquivos vazios de extensões variadas → `varrer` + `montarPlano` em < 2000 ms.
- [ ] **Step 2:** Run `npx vitest run tests/core/plan.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: plano de organização com resolução de conflitos`.

### Task 5: Diário e execução

**Files:**
- Create: `src/main/core/journal.ts`, `src/main/core/execute.ts`
- Test: `tests/core/execute.test.ts`

**Interfaces:**
- Consumes: `Plano`, `proximoNomeLivre`.
- Produces:
  - `criarDiarioStore(dir: string): { ler(): Promise<Diario | null>; gravar(d: Diario): Promise<void> }` — arquivo `ultimo-diario.json`; gravação atômica (escreve `.tmp` e `rename` por cima).
  - `executar(plano: Plano, store: DiarioStore, onProgresso?: (p: Progresso) => void, fsOps?: Partial<FsOps>): Promise<Relatorio>`
  - `interface FsOps { rename(a: string, b: string): Promise<void>; mkdir(p: string): Promise<void>; exists(p: string): Promise<boolean> }` — injetável para simular falhas nos testes.

Algoritmo de `executar` (ordem importa — é o que garante "nenhum arquivo sem rastro"):
1. Grava diário `estado: 'em-andamento'`, todos os itens `pendente`, `pastasCriadas: []`.
2. Para cada pasta de `pastasACriar`: `mkdir`, acrescenta em `pastasCriadas`, grava diário.
3. Para cada movimento: se `de` não existe → `pulado/nao-encontrado`. Se `para` existe agora → recalcula com `proximoNomeLivre` lendo a pasta destino e atualiza `para` no diário **antes** de mover. `rename`; marca `movido` e grava diário. Erros: `EBUSY` → `em-uso`; `EPERM`/`EACCES` → `sem-permissao`; outros → `erro`. Chama `onProgresso`.
4. Grava `estado: 'concluido'`.

- [ ] **Step 1: Testes que falham**
  - Executa plano de 3 arquivos → arquivos nos destinos, `Relatorio { movidos: 3, pulados: [] }`, diário `concluido` com 3 itens `movido`.
  - `onProgresso` chamado 3 vezes com `feitos` 1, 2, 3 e `total` 3.
  - `fsOps.rename` lançando `{ code: 'EBUSY' }` para `b.pdf` → `pulados: [{ nome: 'b.pdf', motivo: 'em-uso' }]`, `b.pdf` continua na origem.
  - **Review Focus 3:** apagar `a.jpg` depois de montar o plano → `nao-encontrado`; criar `Imagens\c.png` depois do plano (com `c.png` planejado para lá) → move para `c (2).png`, nada sobrescrito.
  - **Interrupção:** `fsOps.mkdir` funciona, mas `fsOps.exists` lança `new Error('queda')` na checagem do 2º movimento (simula o app morrendo fora do `try` do rename) → `executar` rejeita; o diário lido do disco tem `estado: 'em-andamento'`, 1 item `movido` e o resto `pendente`.
  - **Review Focus 5:** `relatório final 😀.pdf` termina em `Documentos\relatório final 😀.pdf`.
  - Nenhum teste termina com arquivo a menos: soma de arquivos na árvore antes = depois.
- [ ] **Step 2:** Run `npx vitest run tests/core/execute.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: execução com diário e relatório de pulados`.

### Task 6: Desfazer e recuperação de interrupção

**Files:**
- Create: `src/main/core/undo.ts`
- Test: `tests/core/undo.test.ts`

**Interfaces:**
- Consumes: `DiarioStore`, `FsOps`, `Relatorio`.
- Produces:
  - `desfazer(store: DiarioStore, onProgresso?: (p: Progresso) => void, fsOps?: Partial<FsOps>): Promise<Relatorio>` — reverte os itens `movido` em ordem inversa; ao fim, remove (`rmdir`, nunca recursivo) as `pastasCriadas` que ficaram vazias; grava `estado: 'desfeito'`.
  - `verificarInterrupcao(store: DiarioStore): Promise<Diario | null>` — devolve o diário se `estado === 'em-andamento'`.
  - `manterAssim(store: DiarioStore): Promise<void>` — marca `concluido` (fica desfazível normalmente).

Regras: item cujo `para` não existe → `nao-encontrado`; `de` já ocupado → `destino-ocupado` (nunca sobrescreve). Sem diário ou diário `desfeito` → rejeita com `Error('nada-para-desfazer')`.

- [ ] **Step 1: Testes que falham**
  - Executa e desfaz → árvore idêntica à original (mesmos nomes e conteúdos), pastas criadas removidas.
  - Pasta `Imagens` que já existia antes da organização continua existindo após desfazer.
  - Depois de organizar, a pessoa cria `Imagens\novo.png` → desfazer devolve os outros e **mantém** `Imagens` (não vazia).
  - Depois de organizar, cria-se um novo `a.jpg` na raiz → desfazer pula `a.jpg` como `destino-ocupado`; os dois arquivos existem.
  - Diário `em-andamento` (gerado pelo teste de interrupção da Task 5) → `verificarInterrupcao` devolve-o; `desfazer` devolve só os itens `movido`; `manterAssim` → estado `concluido`.
  - Desfazer duas vezes → segunda rejeita com `nada-para-desfazer`.
- [ ] **Step 2:** Run `npx vitest run tests/core/undo.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: desfazer e recuperação de organização interrompida`.

### Task 7: Ponte IPC e preload

**Files:**
- Create: `src/main/ipc.ts`
- Modify: `src/main/index.ts` (chama `registrarIpc(janela)`), `src/preload/index.ts`, `src/preload/index.d.ts`
- Test: `tests/core/ipc.test.ts`

**Interfaces:**
- Consumes: todos os módulos de `core/`.
- Produces — `window.organizador` (tipado em `index.d.ts`):

```ts
interface OrganizadorApi {
  escolherPasta(): Promise<string | null>                       // dialog.showOpenDialog, properties: ['openDirectory']
  caminhoDoArquivoArrastado(f: File): string                     // webUtils.getPathForFile
  previsualizar(pasta: string): Promise<{ ok: true; plano: Plano } | { ok: false; erro: ErroPasta }>
  organizar(): Promise<Relatorio>                                // executa o último plano previsualizado
  desfazer(): Promise<Relatorio>
  temDesfazer(): Promise<boolean>
  verificarInterrupcao(): Promise<{ pasta: string; movidos: number } | null>
  manterAssim(): Promise<void>
  aoProgredir(cb: (p: Progresso) => void): () => void            // retorna função para remover o listener
}
```

`organizar` usa o plano guardado no principal pelo último `previsualizar` (o renderer não reenvia o plano — o principal não confia em caminhos vindos do renderer). Lógica dos handlers em funções exportadas `criarHandlers(deps)` testáveis sem Electron; `registrarIpc` só liga `ipcMain.handle` a elas.

- [ ] **Step 1: Testes que falham** (sobre `criarHandlers` com pasta temporária e store em pasta temporária)
  - `previsualizar` + `organizar` move os arquivos; `organizar` sem `previsualizar` antes rejeita.
  - `previsualizar('C:\\')` → `{ ok: false, erro: 'pasta-proibida' }`.
  - `temDesfazer` falso no início, verdadeiro após organizar, falso após desfazer.
- [ ] **Step 2:** Run `npx vitest run tests/core/ipc.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `ipc.ts` e o preload.
- [ ] **Step 4:** Run → PASS; `npm run build` sem erros de tipo.
- [ ] **Step 5:** Commit `feat: ponte IPC tipada entre interface e núcleo`.

### Task 8: Telas e fluxo (sem animação)

**Files:**
- Create: `src/renderer/src/state.ts`, `src/renderer/src/screens/{Inicio,Previa,Organizando,Concluido,Recuperacao,Erro}.tsx`
- Modify: `src/renderer/src/App.tsx` (remove o conteúdo do template)
- Test: `tests/renderer/state.test.ts`

**Interfaces:**
- Consumes: `window.organizador`.
- Produces:

```ts
type Tela =
  | { tipo: 'inicio' }
  | { tipo: 'carregando'; pasta: string }
  | { tipo: 'previa'; plano: Plano }
  | { tipo: 'vazia'; pasta: string }                     // nada para organizar
  | { tipo: 'organizando'; plano: Plano; progresso: Progresso | null }
  | { tipo: 'concluido'; relatorio: Relatorio; plano: Plano }
  | { tipo: 'desfazendo'; progresso: Progresso | null }
  | { tipo: 'desfeito'; relatorio: Relatorio }
  | { tipo: 'recuperacao'; pasta: string; movidos: number }
  | { tipo: 'erro'; erro: ErroPasta }
type Acao = { tipo: 'escolheu'; pasta: string } | { tipo: 'previaPronta'; plano: Plano } | { tipo: 'previaErro'; erro: ErroPasta }
  | { tipo: 'confirmou' } | { tipo: 'progresso'; p: Progresso } | { tipo: 'terminou'; relatorio: Relatorio }
  | { tipo: 'desfazer' } | { tipo: 'desfez'; relatorio: Relatorio } | { tipo: 'interrompida'; pasta: string; movidos: number }
  | { tipo: 'voltarInicio' }
export function reduzir(t: Tela, a: Acao): Tela
```

Textos fixos (exatos):
- Início: "Qual pasta você quer organizar?" / botão "Escolher pasta" / "ou arraste uma pasta para cá".
- Prévia: botões "Organizar" e "Cancelar".
- Vazia: "Esta pasta já está organizada. Nada para mover."
- Concluído: "Pronto! {n} arquivos organizados." / botão "Desfazer".
- Recuperação: "A última organização foi interrompida. {n} arquivos já tinham sido movidos." / botões "Desfazer o que foi feito" e "Manter assim".
- Pasta proibida: "Essa pasta é do sistema e não pode ser organizada. Escolha outra, como Downloads ou Documentos."
- Motivos dos pulados: em-uso "Estava aberto em outro programa"; sem-permissao "O Windows não deixou mexer"; nao-encontrado "Não estava mais lá"; destino-ocupado "Já havia outro arquivo com esse nome no lugar"; erro "Algo deu errado com este arquivo".

- [ ] **Step 1: Testes do redutor que falham** — `previaPronta` com plano sem movimentos → `vazia`; `confirmou` só vale em `previa`; `progresso` atualiza `organizando`; `terminou` → `concluido`; `desfazer` só vale em `concluido`; ação inválida para a tela atual devolve a mesma tela.
- [ ] **Step 2:** Run `npx vitest run tests/renderer/state.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `reduzir`, as telas (sem animação ainda) e `App.tsx` com `useReducer`; no mount chama `verificarInterrupcao`; arrastar pasta usa `caminhoDoArquivoArrastado`.
- [ ] **Step 4:** Run → PASS. `npm run dev` e percorrer manualmente: escolher pasta temporária com arquivos de teste → prévia → organizar → desfazer; `C:\` → mensagem de pasta proibida.
- [ ] **Step 5:** Commit `feat: telas e fluxo completo da interface`.

### Task 9: Camada de motion

**Files:**
- Create: `src/renderer/src/motion/amostra.ts`, `src/renderer/src/motion/variantes.ts`, `src/renderer/src/motion/ArquivoVoando.tsx`
- Modify: telas da Task 8, `App.tsx` (envolver em `<MotionConfig reducedMotion="user">` e `<AnimatePresence mode="wait">` por tela)
- Test: `tests/renderer/amostra.test.ts`

**Interfaces:**
- Consumes: `Tela`, `Progresso`.
- Produces: `deveAnimar(indice: number, total: number, limite = 60): boolean` — verdadeiro para todos se `total ≤ limite`; senão, para índices distribuídos uniformemente (exatamente `limite` verdadeiros).

Coreografia (import de `motion/react`; molas `type: 'spring'`, sem curvas lineares):
- Início → Prévia: a área de soltar e o primeiro cartão compartilham `layoutId="palco"` (a área se transforma na prévia).
- Prévia: cartões entram em cascata (`staggerChildren` ~0,06 s); contador de cada cartão sobe animado (`animate()` de número de 0 até n).
- Organizando: para cada `Progresso` em que `deveAnimar` é verdadeiro, um `ArquivoVoando` (ícone + nome) sai do centro e voa até o cartão da `categoria` (posição via `getBoundingClientRect` do cartão), some ao chegar; o cartão faz um pulso de escala (1 → 1,06 → 1). Barra e contador total sempre atualizados.
- Concluído: check desenhado com `pathLength` 0 → 1 com mola; resumo entra em seguida; botão Desfazer com destaque.
- Desfazendo: arquivos saem dos cartões e voltam ao centro (inverso).
- Lista de pulados entra com fade suave e sem cores de alerta fortes.
- Animar só `transform` e `opacity`.

- [ ] **Step 1: Testes que falham** — `deveAnimar` com total 10 → todos verdadeiros; total 5000 → exatamente 60 verdadeiros e o índice 0 verdadeiro.
- [ ] **Step 2:** Run `npx vitest run tests/renderer/amostra.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `amostra.ts`, depois a coreografia acima.
- [ ] **Step 4:** Run → PASS. `npm run dev`: percorrer o fluxo com 30 e com 5.000 arquivos (gerar com script em pasta temporária); no DevTools > Performance, organizar 5.000 sem quedas visíveis. Ativar "Efeitos de animação: desligado" no Windows e confirmar que viram fades.
- [ ] **Step 5:** Commit `feat: animações da jornada completa`.

### Task 10: Instalador e distribuição

**Files:**
- Modify: `electron-builder.yml` (do template): `appId: com.organizador.arquivos`, `productName: Organizador de Arquivos`, alvo `nsis` com `oneClick: false`, `allowToChangeInstallationDirectory: true`; ícone em `build/icon.ico`
- Create: `README.md`

**Interfaces:**
- Produces: `npm run build:win` → instalador em `dist/`.

README (português, para leigos): o que o app faz; botão/link para baixar no GitHub Releases; seção "O Windows mostrou um aviso azul?" com o texto: "Isso aparece porque o app ainda não tem assinatura digital paga. Clique em **Mais informações** e depois em **Executar assim mesmo**." com espaço para duas capturas de tela (`docs/img/smartscreen-1.png`, `smartscreen-2.png`); seção para desenvolvedores (`npm install`, `npm run dev`, `npm test`, arquitetura em 5 linhas).

- [ ] **Step 1:** Configurar `electron-builder.yml` e o ícone.
- [ ] **Step 2:** Run `npm test` → todos passam. Run `npm run build:win` → Expected: `dist/*-setup.exe` gerado.
- [ ] **Step 3:** Instalar o `.exe` gerado, abrir pelo menu Iniciar, organizar e desfazer uma pasta de teste; desinstalar.
- [ ] **Step 4:** Escrever `README.md`.
- [ ] **Step 5:** Commit `chore: instalador Windows e README`. (Publicar no GitHub Releases fica com o usuário — não fazer push.)
