# Contrato: anúncio de versão

Escrito por `scripts/publicar.mjs`, lido pelo atualizador do app.

| Canal | Release dos arquivos | JSON |
|---|---|---|
| Estável | `v<versão>` (rascunho até o dono publicar) | `latest.json`, no mesmo release |
| Devel | `devel-v<versão>` (pré-lançamento) | `devel.json`, no release fixo `canal-devel` (pré-lançamento) |

```json
{
  "version": "0.2.1007",
  "pub_date": "2026-12-26T12:00:00Z",
  "notes": "## 0.2.1007\n- fix: …\n\n## 0.2.1006\n- feat: …",
  "platforms": {
    "linux-x86_64-appimage": { "url": "https://github.com/…", "signature": "…" },
    "windows-x86_64-nsis": { "url": "https://github.com/…", "signature": "…" }
  }
}
```

Chaves possíveis: `linux-x86_64-{appimage,deb,rpm}`, `windows-x86_64-{nsis,msi}` e
`darwin-{x86_64,aarch64}-app` (só Estável).

Regras:

- `url` aponta para o release daquela versão, nunca para `latest`.
- `signature` é o conteúdo do `.sig`, feito com `--app-version` igual a `version`.
- Plataforma cujo build falhou não entra. O app dela responde "sem atualização". Se nenhuma passou, não há
  anúncio.
- O JSON é o último arquivo enviado. Trocar `devel.json` pode deixá-lo fora do ar por instantes: o app trata
  como falha passageira.
- `notes` é conteúdo não confiável: o app mostra como markdown, sem HTML.
- A limpeza só apaga releases cuja tag começa com `devel-v`.
