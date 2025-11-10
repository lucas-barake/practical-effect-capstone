import { PgMigrator } from "@effect/sql-pg";
import { fileURLToPath } from "bun";
import { Effect } from "effect";
import path from "node:path";
import { PgLive } from "./pg-live.ts";
import {
  NodeContext,
  NodeRuntime,
} from "@effect/platform-node";

const program = Effect.gen(function* () {
  const currentDir = fileURLToPath(
    new URL(".", import.meta.url),
  );

  const migrations = yield* PgMigrator.run({
    loader: PgMigrator.fromFileSystem(
      path.join(currentDir, "migrations"),
    ),
    schemaDirectory: path.join(currentDir, "migrations"),
  });

  if (migrations.length > 0) {
    yield* Effect.logInfo(
      `${migrations.length} migrations applied`,
    );
    for (const [id, name] of migrations) {
      yield* Effect.logInfo(
        `${id.toString().padStart(4, "0")}_${name}`,
      );
    }
  } else {
    yield* Effect.logInfo("No migrations applied");
  }
}).pipe(
  Effect.provide([PgLive, NodeContext.layer]),
  Effect.orDie,
);

NodeRuntime.runMain(program);
