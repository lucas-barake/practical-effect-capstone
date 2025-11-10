import { SqlClient } from "@effect/sql";
import { PgClient } from "@effect/sql-pg";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import {
  Config,
  Effect,
  identity,
  Layer,
  Redacted,
  Schema,
  String,
} from "effect";
import { FileSystem } from "@effect/platform";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeFileSystem } from "@effect/platform-node";

const config = {
  types: {
    // JSON
    114: {
      to: 25,
      from: [114],
      parse: identity,
      serialize: identity,
    },
    // DATE
    1082: {
      to: 25,
      from: [1082],
      parse: identity,
      serialize: identity,
    },
    // TIMESTAMP
    1114: {
      to: 25,
      from: [1114],
      parse: identity,
      serialize: identity,
    },
    // TIMESTAMP WITH TIME ZONE
    1184: {
      to: 25,
      from: [1184],
      parse: identity,
      serialize: identity,
    },
    // JSONB
    3802: {
      to: 25,
      from: [3802],
      parse: identity,
      serialize: identity,
    },
  },
  transformQueryNames: String.camelToSnake,
  transformResultNames: String.snakeToCamel,
};

export const PgLive = Layer.unwrapEffect(
  Effect.gen(function* () {
    return PgClient.layer({
      url: yield* Config.redacted("DATABASE_URL"),
      ...config,
    });
  }),
).pipe(
  Layer.tap(() =>
    Effect.logInfo("Database Connection Established"),
  ),
  Layer.orDie,
);

// ===============================
// Testcontainers
// ===============================

class PgContainer extends Effect.Service<PgContainer>()(
  "PgContainer",
  {
    scoped: Effect.acquireRelease(
      Effect.promise(() =>
        new PostgreSqlContainer("postgres:alpine").start(),
      ),
      (container) => Effect.promise(() => container.stop()),
    ),
  },
) {}

const ApplySchemaDump = Layer.effectDiscard(
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const fs = yield* FileSystem.FileSystem;
    const currentDir = path.dirname(
      fileURLToPath(import.meta.url),
    );
    const schemaPath = path.resolve(
      currentDir,
      "migrations/_schema.sql",
    );
    const schema = yield* fs.readFileString(schemaPath);
    yield* sql.unsafe(schema);
  }),
).pipe(Layer.provide(NodeFileSystem.layer), Layer.orDie);

const PgClientTest = Layer.unwrapEffect(
  Effect.gen(function* () {
    const container = yield* PgContainer;
    return PgClient.layer({
      url: Redacted.make(container.getConnectionUri()),
      ...config,
    });
  }),
).pipe(Layer.provide(PgContainer.Default), Layer.orDie);

export const PgTest = ApplySchemaDump.pipe(
  Layer.provideMerge(PgClientTest),
);

// ===============================
// Test Utils
// ===============================

class TestRollback extends Schema.TaggedError<TestRollback>(
  "TestRollback",
)("TestRollback", {
  value: Schema.Any,
}) {}

export const withTestTransaction = <A, E, R>(
  self: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    return yield* sql
      .withTransaction(
        Effect.gen(function* () {
          const value = yield* self;
          return yield* new TestRollback({ value });
        }),
      )
      .pipe(
        Effect.catchIf(Schema.is(TestRollback), (error) =>
          Effect.succeed(error.value as A),
        ),
      );
  });
