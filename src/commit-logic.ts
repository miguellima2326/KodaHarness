// Commit só dos arquivos escolhidos. Puro e testado.
type Arquivo = { path: string; status: string; from?: string };

/** Comandos do git, em ordem. Só os novos precisam de `add`; o `commit -- caminhos` pega o resto. */
export function comandosDoCommit(arquivos: Arquivo[], mensagem: string): string[][] {
  const novos = arquivos.filter((f) => f.status === "?").map((f) => f.path);
  const todos = arquivos.flatMap((f) => (f.from ? [f.from, f.path] : [f.path]));
  return [
    ...(novos.length ? [["--literal-pathspecs", "add", "--", ...novos]] : []),
    ["--literal-pathspecs", "commit", "-m", mensagem, "--", ...todos],
  ];
}
