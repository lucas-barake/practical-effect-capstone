# practical effect: course capstone

To install dependencies:

```bash
bun install
```

`bun install` also runs the `prepare` script, which patches the TypeScript 7 compiler in
`node_modules` with the Effect language service from `@effect/tsgo`. Type check with:

```bash
bunx tsc
```

In VS Code, install the TypeScript 7 extension. `.vscode/settings.json` points it at the patched
compiler.

To run:

```bash
bun run src/app/server.ts
```

This project was created using `bun init` in bun v1.2.17. [Bun](https://bun.sh) is a fast all-in-one JavaScript runtime.
