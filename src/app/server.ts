import { Effect, Layer, Schema } from "effect";
import * as HttpApiEndpoint from "../lib/http-endpoint.ts";
import * as HttpApiSchema from "../lib/http-api-schema.ts";
import { Todo, TodoRepository } from "./todo-repository.ts";
import * as HttpServer from "../lib/http-server.ts";
import { NodeRuntime } from "@effect/platform-node";
import * as NodeHttpServer from "../lib/node-http-server.ts";
import { Router } from "../lib/router.ts";

const FindAllEndpoint = HttpApiEndpoint.makeEndpoint({
  method: "GET",
  path: "/",
  failure: Schema.Never,
  payload: Schema.Never,
  success: Schema.Array(Todo),
  build: (of) =>
    Effect.gen(function* () {
      const repo = yield* TodoRepository;
      return of(() => repo.findAll());
    }),
}).pipe(Layer.provide(TodoRepository.Default));

const InsertEndpoint = HttpApiEndpoint.makeEndpoint({
  method: "POST",
  path: "/",
  failure: Schema.Never,
  payload: Schema.Struct({
    title: Schema.String,
    completed: Schema.Boolean,
  }),
  success: Todo,
  build: (of) =>
    Effect.gen(function* () {
      const repo = yield* TodoRepository;
      return of(({ payload }) => repo.insert(payload));
    }),
}).pipe(Layer.provide(TodoRepository.Default));

const UpdateEndpoint = (() => {
  class TodoNotFoundError extends Schema.TaggedError<TodoNotFoundError>(
    "TodoNotFoundError",
  )(
    "TodoNotFoundError",
    {},
    {
      [HttpApiSchema.AnnotationStatus]: 404,
    },
  ) {}

  return HttpApiEndpoint.makeEndpoint({
    method: "PUT",
    path: "/",
    failure: TodoNotFoundError,
    payload: Schema.Struct({
      id: Schema.UUID,
      title: Schema.String,
      completed: Schema.Boolean,
    }),
    success: Todo,
    build: (of) =>
      Effect.gen(function* () {
        const repo = yield* TodoRepository;
        return of(({ payload }) =>
          repo
            .update(payload)
            .pipe(
              Effect.catchTag(
                "NoSuchElementException",
                () => new TodoNotFoundError(),
              ),
            ),
        );
      }),
  }).pipe(Layer.provide(TodoRepository.Default));
})();

const DeleteEndpoint = HttpApiEndpoint.makeEndpoint({
  method: "DELETE",
  path: "/",
  failure: Schema.Never,
  payload: Schema.Struct({
    id: Schema.UUID,
  }),
  success: Schema.Void,
  build: (of) =>
    Effect.gen(function* () {
      const repo = yield* TodoRepository;
      return of(({ payload }) => repo.del(payload));
    }),
}).pipe(Layer.provide(TodoRepository.Default));

const Endpoints = Layer.mergeAll(
  FindAllEndpoint,
  InsertEndpoint,
  UpdateEndpoint,
  DeleteEndpoint,
);

HttpServer.serve.pipe(
  Layer.provide(Endpoints),
  Layer.provide(
    NodeHttpServer.layer({
      port: 3000,
      hostname: "localhost",
    }),
  ),
  Layer.provide(Router.Live),
  Layer.launch,
  NodeRuntime.runMain,
);
