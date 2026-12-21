# Como o Organizador de Arquivos funciona

Este documento segue o caminho de um clique: do botão "Escolher pasta" até os arquivos
estarem organizados e, depois, desfeitos. Em cada etapa ele mostra que arquivo do código
faz o trabalho e por que foi feito assim. As seções "Por que assim?" são as respostas
para quando perguntarem numa entrevista.

---

## 1. A visão de cima: três camadas

Um app Electron roda em dois processos separados. Este projeto usa essa separação como
fronteira de segurança.

```
┌───────────────────────────────┐      ┌──────────────┐      ┌────────────────────────────────┐
│  RENDERER (a janela)          │      │   PRELOAD    │      │  PROCESSO PRINCIPAL (Node)     │
│  React + Motion               │ ───► │  a "ponte"   │ ───► │  handlers.ts → core/*.ts       │
│  telas, animação, estado      │ ◄─── │  10 funções  │ ◄─── │  lê a pasta, move, desfaz      │
│  NÃO toca no disco            │      │              │      │  ÚNICO que toca no disco       │
└───────────────────────────────┘      └──────────────┘      └────────────────────────────────┘
  src/renderer/src/                     src/preload/           src/main/
```

| Camada | Pasta | Responsabilidade |
|---|---|---|
| Interface | `src/renderer/src/` | Telas, animações e a máquina de estados das telas |
| Ponte | `src/preload/index.ts` | Expõe `window.organizador`, com 10 funções e nada mais |
| Casca do Electron | `src/main/index.ts`, `src/main/ipc.ts` | Janela, diálogos, canais IPC |
| Lógica sem Electron | `src/main/handlers.ts` | Junta o núcleo em operações (prévia, organizar…) |
| Núcleo | `src/main/core/` | Funções puras e testáveis que fazem o trabalho de verdade |

**Por que assim?**
- **Segurança.** A janela roda com `sandbox: true`, `contextIsolation: true` e
  `nodeIntegration: false`. Mesmo que algo estranho fosse carregado na janela, ela não
  teria acesso ao disco. Só alcança as 10 funções que a ponte expõe.
- **Testabilidade.** O núcleo não importa nada do Electron. Por isso dá para testar tudo
  com Vitest em pastas temporárias reais, sem abrir o app. São 130 testes.
- **`handlers.ts` separado do `ipc.ts`.** A lógica que decide o que fazer fica sem
  Electron e é testada. O `ipc.ts` só liga os fios.

---

## 2. Abrindo o app

**Arquivos:** `src/main/index.ts`, `src/main/ipc.ts`, `src/renderer/src/App.tsx`

1. O Electron pede a **trava de instância única** (`requestSingleInstanceLock`). Se o app
   já estiver aberto, a segunda cópia fecha e a janela existente vem para a frente.
2. `registrarIpc()` cria a pasta de dados do app (`app.getPath('userData')`) e registra os
   canais IPC. Isso acontece **antes** de a janela existir.
3. A janela abre com navegação bloqueada (`will-navigate` cancelado) e sem abrir links
   (`setWindowOpenHandler` → `deny`).
4. Quando o React monta, o `App.tsx` faz duas perguntas ao processo principal:
   - `verificarInterrupcao()`: a última organização foi cortada no meio? Se sim, vai
     direto para a tela de **Recuperação** (seção 8).
   - `ultimaOrganizacao()`: existe algo que ainda pode ser desfeito? Se sim, o Início
     mostra o botão **"Desfazer a última organização"**.

**Por que assim?**
- **Instância única:** duas cópias do app poderiam mexer na mesma pasta ao mesmo tempo.
  A trava interna (seção 6) só vale dentro de um processo, então o Windows precisa
  garantir que só exista um.
- **IPC antes da janela:** se a janela carregasse primeiro, um clique muito rápido
  chamaria um canal que ainda não existe.
- **Navegação bloqueada:** sem isso, arrastar um arquivo para fora da área certa fazia a
  janela "abrir" o arquivo e o app sumia. Se fosse uma página HTML, ela ganharia acesso
  à ponte.

---

## 3. Escolher a pasta

**Arquivos:** `screens/Inicio.tsx`, `App.tsx`, `preload/index.ts`, `main/ipc.ts`

Existem dois caminhos:

- **Botão "Escolher pasta"** → `window.organizador.escolherPasta()` → o processo principal
  abre o diálogo nativo do Windows (`dialog.showOpenDialog`, modo pasta) e devolve o
  caminho.
- **Arrastar uma pasta** → o `Inicio.tsx` recebe o arquivo solto e pede o caminho real com
  `caminhoDoArquivoArrastado(file)`, que usa `webUtils.getPathForFile` na ponte. Se o
  caminho vier vazio (algo arrastado do navegador, que não existe no disco), o app
  ignora.

Com o caminho em mãos, o `App.tsx` chama `previsualizar(pasta)`.

---

## 4. A prévia: ler a pasta sem tocar em nada

**Arquivos:** `main/handlers.ts` → `core/scan.ts` → `core/hidden.ts` → `core/classify.ts`
→ `core/plan.ts`

```
previsualizar(pasta)
   │
   ├─ validarPasta()     ← é uma pasta permitida?
   ├─ varrer()           ← quais arquivos do 1º nível entram?
   │     └─ lerNomesOcultos()   (1 chamada ao PowerShell)
   ├─ montarPlano()      ← para onde vai cada um, com qual nome?
   │     └─ classificar()       (extensão → categoria)
   └─ guarda o plano NO PROCESSO PRINCIPAL e devolve uma cópia para a tela
```

### 4.1 `validarPasta` (`core/scan.ts`)
A validação recusa, na ordem:
- caminho vazio ou relativo;
- raiz de disco (`C:\`, inclusive escrito como `C:/`);
- pastas do Windows (`%SystemRoot%`, `Program Files`, `ProgramData`) e tudo dentro delas;
- a pasta onde o app está instalado e a pasta de dados do app;
- algo que é um arquivo em vez de pasta (`nao-e-pasta`);
- pasta sem permissão de leitura.

> **Detalhe que caiu na revisão:** a primeira versão comparava `path.parse(pasta).root`
> com o caminho já resolvido, e com isso `C:/` (barra normal) escapava da proteção da
> raiz. Outro detalhe: um caminho vazio, resolvido, vira a pasta atual do processo, que
> no app instalado é **a pasta do próprio programa**. Organizar essa pasta quebraria o
> app.

### 4.2 `varrer` (`core/scan.ts` + `core/hidden.ts`)
Lê **só o primeiro nível** e pega apenas arquivos. Subpastas nunca entram. Depois filtra:
- **ocultos e de sistema pelos atributos reais do Windows.** O Node não lê esses
  atributos, então o app faz **uma** chamada ao PowerShell para a pasta inteira. Se essa
  chamada falhar, cai para a lista por nome (`desktop.ini`, `Thumbs.db`, nomes que
  começam com `.`);
- **downloads em andamento** (`.crdownload`, `.part`, `.tmp`…), para não quebrar um
  download que ainda está rodando.

**Por que assim?**
- **Uma chamada só ao PowerShell.** Uma por arquivo seria lentíssima com 5.000 arquivos.
  Um módulo nativo exigiria compilação no empacotamento.
- **Aspas no PowerShell.** O caminho entra entre aspas simples. O PowerShell também trata
  as aspas tipográficas (`’ ‘`) como aspas, então uma pasta chamada `João’s files`
  quebrava o comando. O código duplica todas elas.

### 4.3 `classificar` (`core/classify.ts`)
É um `Map` de extensão (em minúsculas) para categoria. São 10 categorias com nomes em
português. O que não tem extensão conhecida vai para `Outros`. É uma função pura, com
uma linha de teste por caso.

### 4.4 `montarPlano` (`core/plan.ts`)
Decide, **sem mover nada**, o destino exato de cada arquivo:
- se já existe a pasta `Imagens`, reaproveita (comparando sem maiúsculas);
- se existe um **arquivo** chamado `Imagens`, a pasta vira `Imagens (2)`;
- se dois arquivos vão ter o mesmo nome no destino (`Foto.JPG` e `foto.jpg`), o segundo
  vira `foto (2).jpg`.

A função central é `proximoNomeLivre(nome, ocupados)`, que acha o menor `(n)` livre.

**Por que assim?**
- **Sem diferenciar maiúsculas:** no Windows, `Foto.JPG` e `foto.jpg` são o mesmo arquivo.
  Um app que compara diferenciando sobrescreveria arquivos.
- **Planejar antes de agir:** a prévia mostra exatamente o que vai acontecer, porque é o
  mesmo plano que será executado.

### 4.5 O plano fica no processo principal
O `handlers.ts` guarda o plano numa variável (`planoAtual`). A tela recebe só uma cópia
para mostrar. Quando a pessoa clica em Organizar, **a tela não envia nada de volta**: o
processo principal executa o plano que ele mesmo guardou.

**Por que assim?** O processo principal nunca confia em caminhos vindos da janela. A única
entrada da janela é "esta pasta", e ela passa pela validação.

---

## 5. A tela de prévia

**Arquivos:** `screens/Previa.tsx`, `state.ts`

A tela mostra um cartão por categoria, com a quantidade de arquivos e os nomes (até 5,
depois "+ N outros"). Os botões são **Organizar** e **Cancelar**. Nada foi tocado no disco
até aqui.

### A máquina de estados (`state.ts`)
A interface inteira é um `useReducer` com uma função pura, `reduzir(tela, acao)`.

```
inicio ──escolheu──► carregando ──previaPronta──► previa ──confirmou──► organizando
   ▲                     │                          │                       │
   │                 previaErro                  (cancelar)             terminou
   │                     ▼                          │                       ▼
   └──────────────── erro / vazia ◄─────────────────┘                   concluido
                                                                           │ desfazer
                     recuperacao ──desfazer──► desfazendo ◄────────────────┘
                                                   │ desfez
                                                   ▼
                                               desfeito
```

Cada ação só vale na tela certa. Uma ação fora de hora devolve a mesma tela. Isso está
testado.

**Por que assim?** Com uma função pura, cada transição pode ser testada sem React. Isso
também protege contra cliques repetidos: um segundo "confirmou" não faz nada, porque a
tela já não é mais `previa`.

---

## 6. Organizar: mover com segurança

**Arquivos:** `handlers.ts` → `core/execute.ts` + `core/journal.ts` + `core/trava.ts`

### 6.1 Antes de mover qualquer coisa
1. `organizar()` **pega o plano e zera `planoAtual` antes do primeiro `await`**. Assim, dois
   cliques seguidos nunca executam o mesmo plano duas vezes.
2. `comTrava()` garante que só uma operação no disco rode por vez. Uma segunda é recusada
   com `organizacao-em-andamento`.
3. Se o diário anterior estiver `em-andamento` (uma organização cortada no meio), recusa
   com `recuperacao-pendente`. Primeiro é preciso resolver aquela.

### 6.2 O diário (registro de passos), o coração da segurança
Antes de mover o primeiro arquivo, o app grava **o que vai fazer**:

```
userData/
  ultimo-diario.json   ← base: lista de itens {de, para, estado:'pendente'}  (gravada de forma atômica)
  ultimo-diario.log    ← 1ª linha: {"id": ...}; depois uma linha por evento
```

Para cada arquivo, a ordem é sempre esta:

```
1. checa: a origem ainda existe?            → se não: pulado ("nao-encontrado")
2. checa: o destino está livre AGORA?       → se não: escolhe "foto (2).jpg"
                                               e ANOTA o novo destino no log ANTES de mover
3. checa: a origem ainda é um arquivo comum? → se virou pasta: pulado
4. rename(de, para)                         → erro EBUSY: "em-uso"; EPERM: "sem-permissao"
5. anota no log: {estado: 'movido'}
6. avisa a tela do progresso
```

No fim, a base é regravada como `concluido`.

**Por que assim?** Estas são as perguntas mais prováveis numa entrevista:

- **"E se o app cair no meio?"** O destino de cada arquivo está anotado **antes** de ele
  ser movido. Em qualquer ponto em que o app morra, todo arquivo está ou na origem ou num
  destino anotado. Nenhum fica sem rastro.
- **"Por que checar o destino logo antes de mover, se o plano já checou?"** No Windows,
  `fs.rename` **substitui um arquivo existente sem avisar**. Entre a prévia e o clique,
  alguém pode ter criado um arquivo com aquele nome. Sem essa checagem, ele seria
  apagado.
- **"Por que base + log em vez de regravar o JSON a cada arquivo?"** Regravar o JSON
  inteiro a cada movimento custa O(n²): com 5.000 arquivos, seriam gigabytes escritos.
  O log só acrescenta uma linha pequena por evento, e na leitura a base é refeita
  aplicando o log por cima.
- **"Por que o log tem um id na primeira linha?"** Se o app cair entre gravar uma base nova
  e zerar o log, o log antigo poderia ser aplicado sobre a base nova. O id garante que o
  log só vale para a base certa. Se a última linha ficar cortada por uma queda, ela é
  ignorada.
- **"Por que gravação atômica?"** A base é escrita num `.tmp` e depois renomeada por cima.
  Uma queda no meio da escrita nunca deixa um JSON pela metade.
- **"Um arquivo travado derruba tudo?"** Não. Erros com código do sistema (`EBUSY`,
  `EPERM`…) viram "pulado" com um motivo e aparecem no relatório. Só um erro
  inesperado, sem código, interrompe a organização, e aí o diário fica `em-andamento`
  para a recuperação.

### 6.3 A ponte do progresso
A cada arquivo, `onProgresso` → `webContents.send('progresso', …)` → `aoProgredir` na
ponte → `App.tsx` guarda o evento numa **fita** (`useRef`) e atualiza o estado.

---

## 7. A animação

**Arquivos:** `screens/Organizando.tsx`, `motion/amostra.ts`, `motion/exibicao.ts`,
`motion/ArquivoVoando.tsx`, `motion/variantes.ts`, `components/Selo.tsx`

```
Início ──(layoutId "palco")──► Prévia     a área de soltar se TRANSFORMA nos cartões
Prévia: cartões entram em cascata, contadores sobem
Organizando: cada arquivo "voa" do centro até o cartão da sua categoria; o cartão pulsa
Concluído: check verde desenhado (pathLength), resumo por categoria, Desfazer em destaque
Desfazendo: o voo ao contrário, dos cartões de volta ao centro
```

Algumas decisões que valem explicar:

- **A animação toca a fita no próprio ritmo.** O disco pode terminar 5.000 arquivos antes
  da animação. A tela toca a fita guardada em `useRef` usando `requestAnimationFrame`,
  nunca à frente do progresso real e sem perder eventos quando o React agrupa
  atualizações.
- **Amostragem (`deveAnimar`).** Com milhares de arquivos, só 60 voam, espalhados por
  igual. O resto entra só no contador. Animar 5.000 elementos travaria a tela.
- **Só `transform` e `opacity`.** São as propriedades que a GPU anima sem recalcular o
  layout. A posição dos cartões é medida uma vez (`getBoundingClientRect`) e só é medida
  de novo quando a janela muda de tamanho (`ResizeObserver`).
- **A tela de "Pronto!" espera a animação, mas nunca prende a pessoa.** O
  `proximaExibida()` (função pura, testada) segura a tela de organizando até a animação
  alcançar o trabalho real. Só que:
  - qualquer clique ou tecla pula direto para o resultado;
  - um **vigia** de 3 segundos mostra o resultado de qualquer jeito, mesmo se a animação
    travar;
  - uma falha passa na hora, sem esperar a animação.
- **Movimento reduzido.** Com "Efeitos de animação" desligado no Windows,
  `<MotionConfig reducedMotion="user">` mais `useReducedMotion()` trocam todo movimento
  por fades curtos.
- **Clique duplo.** A cena que está saindo continua visível por 180 ms. Nesse tempo ela
  recebe `pointer-events: none`, e um guarda (`umaPorVez`) no `App.tsx` ignora uma
  segunda ação enquanto a primeira não termina.

Os números medidos foram estes: 17 arquivos chegam ao "Pronto!" em cerca de 2 s; 5.000
arquivos levam 9,9 s para organizar e 7,2 s para desfazer, e nenhum quadro passou de
34 ms.

---

## 8. Desfazer e recuperar

**Arquivos:** `core/undo.ts`, `screens/Concluido.tsx`, `screens/Desfeito.tsx`,
`screens/Recuperacao.tsx`

### 8.1 Desfazer (`desfazer`)
O desfazer lê o diário e percorre os itens **de trás para frente**. Para cada um:

| Situação no disco | O que faz |
|---|---|
| Arquivo no destino e origem livre | Move de volta |
| Arquivo no destino e **origem ocupada** | Não move (nunca sobrescreve). Relata `destino-ocupado` e diz **onde o arquivo continua** (`Imagens\foto (2).jpg`) |
| Nem no destino nem na origem | Relata `nao-encontrado` |
| Já está na origem | Um desfazer anterior já o devolveu: segue em silêncio |

No fim, remove as pastas que **o app criou** e que ficaram vazias, com `rmdir` **nunca
recursivo**. Uma pasta com qualquer coisa dentro fica onde está.

**Por que assim?**
- **De trás para frente:** desfaz na ordem inversa em que fez.
- **Desfazer que dá para repetir:** se algum arquivo não voltou porque estava aberto em
  outro programa, o diário continua desfazível e o botão Desfazer continua lá. Os que
  já voltaram são ignorados na segunda tentativa.
- **Desfazer depois de reabrir o app:** o diário fica no disco, então o Início oferece
  "Desfazer a última organização" mesmo depois de fechar e abrir o app.

### 8.2 Recuperação de uma organização interrompida
Se o app abrir com o diário `em-andamento`, a tela de Recuperação oferece duas saídas:
- **"Desfazer o que foi feito"** → o mesmo `desfazer`, que também trata itens `pendente`
  cujo arquivo já saiu da origem (o app caiu entre mover e anotar);
- **"Manter assim"** → `manterAssim` acerta esses itens para `movido` e fecha o diário como
  `concluido`, que continua desfazível.

---

## 9. Os erros, de ponta a ponta

```
núcleo:  throw new Error('recuperacao-pendente')
   ▼
Electron embrulha: "Error invoking remote method 'organizar': Error: recuperacao-pendente"
   ▼
state.ts: motivoDaFalha(e) acha o motivo por trecho de texto  (função pura, testada)
   ▼
Erro.tsx: frase calma em português ("A última organização foi interrompida…")
```

Os motivos de arquivos pulados (`em-uso`, `sem-permissao`…) seguem o mesmo caminho até o
`Pulados.tsx`, que mostra frases para leigos ("Estava aberto em outro programa").

---

## 10. Testes e como provar que funciona

| O que | Onde | Como |
|---|---|---|
| Classificação, varredura, plano | `tests/core/classify`, `scan`, `plan` | Pastas temporárias reais |
| Mover, diário, queda no meio | `tests/core/execute.test.ts` | Falhas injetadas via `FsOps` |
| Desfazer e recuperação | `tests/core/undo.test.ts` | Simula queda entre mover e anotar |
| Ponte (handlers) | `tests/core/ipc.test.ts` | Sem Electron, graças ao `handlers.ts` |
| Máquina de estados, textos, animação | `tests/renderer/*` | Funções puras |

- **Injeção de falhas:** `execute` e `undo` recebem um `FsOps` opcional (`rename`, `mkdir`,
  `exists`, `ehArquivo`). Nos testes, ele simula "arquivo em uso", "sem permissão" ou
  "o app caiu aqui", sem precisar travar arquivos de verdade.
- **O invariante mais importante:** vários testes contam os arquivos antes e depois.
  Nenhum teste termina com um arquivo a menos.
- **Visual:** o app empacotado foi aberto por Playwright, com organizar, desfazer, clique
  duplo e desfazer depois de reabrir, e as capturas de tela foram conferidas.
