# Pesquisa: notificações melhores

## 1. Clique no aviso (FR-006)
`tauri-plugin-notification` 2.8.1 já relata o clique no desktop: com um ouvinte `onAction` registrado, o aviso no Linux oferece a ação `default` (spec do freedesktop) e o clique chega como `actionPerformed` com `actionId: "tap"` e os dados do aviso (`extra`). No Windows e no macOS o `notify-rust` espera a resposta numa thread e relata o mesmo `tap`. **Decisão**: `onAction` no App; o `extra.localId` diz a sessão; um comando Rust `focus_main` tira do minimizado, mostra e foca. No Wayland o KDE pode recusar o foco (prevenção de roubo de foco); nesse caso a janela pisca na barra de tarefas.

## 2. Número no ícone (FR-011)
`Window::set_badge_count` do Tauri no Linux usa a libunity carregada em tempo de execução (não instalada no Arch/KDE) e o nome `Koda.desktop` (productName), enquanto o atalho é `koda.desktop`. **Decisão**: comando `set_badge(count)`:
- Linux: sinal D-Bus `com.canonical.Unity.LauncherEntry.Update` (`application://koda.desktop`, `count`, `count-visible`), que o gerenciador de tarefas do Plasma lê; `zbus` 5 já está na árvore.
- macOS: `set_badge_count`.
- Windows: `set_overlay_icon` com um ponto desenhado na hora (o Windows não tem número).
- Título da janela "(N) Koda" em todos.

## 3. Som (FR-007)
Web Audio no front: dois toques curtos sintetizados (sem arquivo): "esperando você" (dois tons subindo) e "terminou" (um tom). O aviso do sistema vai sem som próprio para não tocar dois.

## 4. Texto do aviso (FR-001..004)
- Claude `can_use_tool`: `Bash` → comando; `Edit/Write/MultiEdit/NotebookEdit/Read` → arquivo; `WebFetch` → endereço; `WebSearch` → busca; `AskUserQuestion` → pergunta (aviso "tem uma pergunta"); `ExitPlanMode` → "quer aprovar o plano"; `mcp__srv__tool` → "usar tool (srv)".
- ACP (`session/request_permission`): `toolCall.title` (já em linguagem do agente) e `kind`.
- agy: não pede permissão no modo usado (stream-json).
- "Terminou": última resposta de texto, sem markdown/código, 140 caracteres.

## 5. Rajadas (FR-009)
Fila com janela de 1,5 s: até 2 eventos viram avisos separados; 3 ou mais viram um ("3 sessões terminaram" / "2 sessões esperando você · 1 terminou"); o clique abre a primeira que espera decisão, senão a primeira.

## 6. Preferências (FR-013)
`notifications: boolean` continua como chave geral; novo `notify: { done, permission, question, error, connection, sound, minSeconds }`. Quem tinha `notifications: false` segue sem avisos.
