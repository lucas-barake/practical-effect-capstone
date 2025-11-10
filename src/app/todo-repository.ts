import { SqlClient, SqlSchema } from "@effect/sql";
import { Effect, flow, Schema } from "effect";
import { PgLive } from "./database/pg-live.ts";

export class Todo extends Schema.Class<Todo>("Todo")({
  id: Schema.String,
  title: Schema.String,
  completed: Schema.Boolean,
  createdAt: Schema.DateTimeUtc,
}) {}

export class TodoRepository extends Effect.Service<TodoRepository>()(
  "TodoRepository",
  {
    dependencies: [PgLive],
    effect: Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;

      return {
        insert: flow(
          SqlSchema.single({
            Request: Schema.Struct({
              title: Schema.String,
              completed: Schema.Boolean,
            }),
            Result: Todo,
            execute: (request) =>
              sql`INSERT INTO todos ${sql.insert(request).returning("*")}`,
          }),
          Effect.catchTags({
            NoSuchElementException: () =>
              Effect.dieMessage(
                "INSERT INTO todos did not return anything",
              ),
            ParseError: (parseError) =>
              Effect.die(parseError),
            SqlError: (sqlError) => Effect.die(sqlError),
          }),
        ),

        del: flow(
          SqlSchema.void({
            Request: Schema.Struct({
              id: Schema.String,
            }),
            execute: (request) =>
              sql`DELETE FROM todos WHERE id = ${request.id}`,
          }),
          Effect.catchTags({
            ParseError: (parseError) =>
              Effect.die(parseError),
            SqlError: (sqlError) => Effect.die(sqlError),
          }),
        ),

        update: flow(
          SqlSchema.single({
            Request: Schema.Struct({
              id: Schema.String,
              title: Schema.String,
              completed: Schema.Boolean,
            }),
            Result: Todo,
            execute: (request) =>
              sql`UPDATE todos SET ${sql.update({
                title: request.title,
                completed: request.completed,
              })} WHERE id = ${request.id} RETURNING *`,
          }),
          Effect.catchTags({
            ParseError: (parseError) =>
              Effect.die(parseError),
            SqlError: (sqlError) => Effect.die(sqlError),
          }),
        ),

        findAll: flow(
          SqlSchema.findAll({
            Request: Schema.Void,
            Result: Todo,
            execute: () => sql`SELECT * FROM todos`,
          }),
          Effect.catchTags({
            ParseError: (parseError) =>
              Effect.die(parseError),
            SqlError: (sqlError) => Effect.die(sqlError),
          }),
        ),
      };
    }),
  },
) {}
