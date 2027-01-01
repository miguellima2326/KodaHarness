# Plano

- `separarPorLugar` em `src/sidebar-logic.ts` (pura, testada) divide o resultado de `organizar` por máquina. As
  regras de busca, período, fixados e escondidos não mudam.
- `Sidebar` desenha as seções. As recolhidas ficam em `localStorage`, chave `koda.lugares.fechados`.
- Terminal: `components/TerminalMaquina.tsx` usa o `TerminalPane` de hoje com a pasta `ssh://<id>/<home>`. O
  Rust já abre terminal por SSH (specs/002), então não muda. A lista de terminais abertos vive no `App`.

## Constituição

Sem dependência nova (I); não depende do agente (II); usa o ssh e as chaves da pessoa (III); só grafite e limão,
ícones monocromáticos (IV); nada se conecta sem clique (V); sem mudança por sistema (VI).
