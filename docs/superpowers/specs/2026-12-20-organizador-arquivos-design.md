# Organizador de Arquivos — Design

Data: 2026-12-20

## Intenção e porquê

Um app de desktop em que a pessoa escolhe uma pasta (ex.: Downloads) e o programa
organiza os arquivos dela em subpastas por tipo. Atende três públicos ao mesmo tempo:

- **O próprio autor**, para limpar o PC.
- **Pessoas leigas**, que baixam e usam sem saber programar — precisa ser óbvio e seguro.
- **Portfólio**, para mostrar em entrevista — as decisões técnicas e os testes importam
  tanto quanto funcionar.

O diferencial pedido: **muito motion, fluido, que dê prazer de usar**. A organização em si
é simples; a experiência é o produto.

## Objetivos

- Escolher uma pasta, ver uma prévia do que vai acontecer, organizar com um clique.
- Desfazer a última organização com um clique.
- Nunca perder, apagar ou sobrescrever um arquivo.
- Animações fluidas em toda a jornada (ver "Motion").
- Código testado na parte crítica (planejar, mover, desfazer).

## Não-objetivos (por enquanto)

- Organizar por data, achar duplicados.
- Organização automática em segundo plano / monitorar pasta.
- Mac e Linux (o Electron permite depois; o foco agora é Windows).
- Entrar em subpastas (recursão).

## Anti-objetivos (fracasso mesmo que "funcione")

- Qualquer arquivo perdido, apagado ou sobrescrito.
- Mexer em algo sem a pessoa ter visto a prévia e confirmado.
- Animação que trava, engasga ou atrasa a pessoa (motion que atrapalha é pior que nenhum).
- Interface que exige conhecimento técnico para entender.

## Abordagens consideradas

1. **Electron + React + TypeScript + Motion** — escolhida. Tudo em TypeScript (inclusive a
   lógica de arquivos no processo principal, com Node `fs`), o autor já domina a linguagem
   e consegue explicar cada parte em entrevista; ecossistema de animação maduro.
   Custo: instalador grande (~100 MB) e mais memória.
2. **Tauri + React + TS + Motion** — app leve (~10 MB), mas a lógica crítica de arquivos
   ficaria em Rust, linguagem nova para o autor e difícil de defender em entrevista.
3. **Python + Qt (PySide6)** — nativo e leve, mas motion fluido e rico é bem mais
   trabalhoso; vai contra o porquê. Descartada.

## Comportamento (decidido com o usuário)

1. **Escolher pasta** — diálogo nativo de seleção de pasta.
2. **Prévia** — o app lê só o primeiro nível da pasta e mostra, por categoria, quantos
   arquivos e quais. Nada é tocado nesta etapa. A prévia é **só para confirmar**: a pessoa
   escolhe Organizar ou Cancelar, sem desmarcar nem trocar arquivos de categoria
   (edição fica para uma versão futura).
3. **Organizar** — cria subpastas dentro da própria pasta escolhida e **move** os arquivos.
4. **Desfazer** — devolve cada arquivo ao lugar original.

Regras de segurança:

- Nunca apagar nada.
- Nunca sobrescrever: conflito de nome vira `foto (2).jpg`, `foto (3).jpg`…
- Subpastas já existentes não são tocadas nem movidas.
- Arquivo em uso, sem permissão ou com erro é pulado e aparece no relatório final.

## Distribuição (decidido com o usuário)

- Instalador Windows **sem assinatura digital**, publicado de graça no **GitHub Releases**.
- O Windows vai mostrar o aviso do SmartScreen ("O Windows protegeu o computador").
  A página de download / README explica, com imagens, como seguir: "Mais informações"
  → "Executar assim mesmo".
- Sem atualização automática nesta versão. Assinatura e auto-update ficam para quando
  o app tiver usuários.

## Decisões do construtor (propostas minhas, podem ser corrigidas)

- **Categorias** (nomes de pasta em português), por extensão, sem diferenciar maiúsculas:
  Imagens, Documentos, Planilhas, Apresentações, Vídeos, Áudios, Compactados,
  Instaladores, Código, Outros. Arquivos sem extensão ou desconhecidos → Outros.
  O mapa de extensões vive num único módulo testável.
- **Se a subpasta de categoria já existir** (ex.: já há `Imagens/`), os arquivos são
  movidos para dentro dela (respeitando a regra de não sobrescrever). Ela não é tratada
  como "arquivo a mover".
- **Ignorados**: arquivos ocultos ou de sistema (`desktop.ini`, `Thumbs.db`, nomes
  iniciados por `.`), atalhos continuam sendo arquivos (`.lnk` → Outros) — ignorar apenas
  ocultos/sistema.
- **Arquivos parcialmente baixados** (`.crdownload`, `.part`, `.tmp`) são ignorados, para
  não quebrar downloads em andamento.
- **Registro de desfazer**: cada organização grava um diário (JSON) na pasta de dados do
  app (`app.getPath('userData')`), não na pasta do usuário. Só a **última** organização é
  desfazível, inclusive depois de fechar e reabrir o app. O diário é gravado **antes** de
  cada movimento e atualizado após, para que uma queda no meio não deixe arquivos sem
  rastro.
- **Desfazer com mudanças posteriores**: se um arquivo movido não está mais onde o app o
  deixou, ou se o lugar original já está ocupado, ele é pulado (nunca sobrescreve) e
  entra no relatório. Subpastas de categoria criadas pelo app e que ficarem vazias são
  removidas no desfazer; as que já existiam antes, nunca.
- **Mesmo disco**: mover usa `rename` (instantâneo). Como as subpastas estão dentro da
  própria pasta, não há cópia entre discos.
- **Interrupção no meio** (app fechou ou travou): ao reabrir, o app avisa com calma que a
  última organização ficou pela metade e oferece "Desfazer o que foi feito" ou
  "Manter assim". Sem retomar automaticamente. O diário tem os estados pendente,
  em andamento e concluído.
- **Ocultos e de sistema**: detectados pelos atributos reais do Windows, com **uma**
  chamada por varredura (ex.: `attrib` na pasta inteira, ou PowerShell), sem módulo
  nativo. Se essa chamada falhar, o app volta a usar a lista por nome.
- **Pastas do OneDrive**: suportadas normalmente. Mover dentro da mesma pasta é só
  renomear, e o OneDrive sincroniza isso. Arquivos que o OneDrive estiver usando no
  momento são pulados e entram no relatório. Há teste manual numa pasta sincronizada.
- **Pasta proibida**: recusar organizar raiz de disco (`C:\`) e pastas do sistema
  (`C:\Windows`, `Program Files`), com mensagem amigável.
- **Arquitetura**:
  - Processo principal (Node): módulos puros `classify` (extensão → categoria),
    `plan` (pasta → lista de movimentos, sem tocar em disco), `execute` (aplica o plano e
    grava o diário), `undo` (lê o diário e reverte). Toda a lógica de arquivos fica aqui.
  - Preload com `contextBridge` expondo uma API mínima e tipada; `contextIsolation` ligado,
    `nodeIntegration` desligado.
  - Renderer (React + Motion): só interface, conversa com o principal via IPC.
  - Progresso do `execute` enviado ao renderer em eventos, para animar arquivo a arquivo.
- **Testes**: Vitest nos módulos puros e em `execute`/`undo` contra pastas temporárias
  reais (conflitos, arquivos travados, queda no meio, desfazer após mudanças).
- **Ferramentas**: electron-vite para dev/build, electron-builder para o instalador
  Windows (NSIS). Versões exatas verificadas na documentação atual ao planejar.

## Motion

Princípios: física de mola (não curvas lineares), transições que explicam o que
aconteceu (o arquivo *vai* para a pasta), nunca bloquear a interação, 60 fps.

- **Escolher pasta**: tela inicial com uma área grande convidativa (aceita também arrastar
  a pasta para a janela); ao escolher, a área se transforma na prévia (layout animation).
- **Prévia**: cartões de categoria entram em cascata; contadores sobem animados; ícones
  dos arquivos aparecem dentro de cada cartão.
- **Organizar**: os arquivos "voam" para o cartão da sua categoria conforme o progresso
  real chega; o cartão pulsa ao receber; barra/contador de progresso fluido.
  Com milhares de arquivos, anima uma amostra e agrega o resto no contador, para não
  engasgar.
- **Concluído**: momento de celebração sutil (ex.: check com mola, resumo do que foi
  feito), botão Desfazer em destaque.
- **Desfazer**: animação inversa — arquivos saem dos cartões e voltam.
- **Relatório de pulados**: aparece de forma calma, sem alarmar, explicando cada caso
  em linguagem simples.
- **Acessibilidade**: respeitar `prefers-reduced-motion` (troca movimentos por fades
  curtos).

## Deixado para o construtor

- Identidade visual (cores, tipografia, ícones) — com a regra de ser caloroso e claro
  para leigos.
- Estrutura exata de componentes React e estado.
- Texto final da interface (em português).
