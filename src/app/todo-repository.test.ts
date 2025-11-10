import { expect, it } from "@effect/vitest";
import { TodoRepository } from "./todo-repository.ts";
import { Effect, Layer } from "effect";
import {
  PgTest,
  withTestTransaction,
} from "./database/pg-live.ts";

const Live = TodoRepository.DefaultWithoutDependencies.pipe(
  Layer.provideMerge(PgTest),
);

it.layer(Live)("TodoRepository", (it) => {
  it.scoped(
    "insert",
    Effect.fn(function* () {
      const repository = yield* TodoRepository;
      const todo = yield* repository.insert({
        title: "Test Todo",
        completed: false,
      });
      expect(todo.title).toBe("Test Todo");
      expect(todo.completed).toBe(false);
    }, withTestTransaction),
  );

  it.scoped(
    "findAll",
    Effect.fn(function* () {
      const repository = yield* TodoRepository;
      const init = yield* repository.findAll();
      expect(init.length).toBe(0);

      yield* repository.insert({
        title: "Test Todo",
        completed: false,
      });

      const todos = yield* repository.findAll();
      expect(todos.length).toBe(1);
    }, withTestTransaction),
  );

  it.scoped(
    "delete",
    Effect.fn(function* () {
      const repository = yield* TodoRepository;
      const todo = yield* repository.insert({
        title: "Test Todo",
        completed: false,
      });

      yield* repository.del({ id: todo.id });

      const todos = yield* repository.findAll();
      expect(todos.length).toBe(0);
    }, withTestTransaction),
  );

  it.scoped(
    "update",
    Effect.fn(function* () {
      const repository = yield* TodoRepository;
      const todo = yield* repository.insert({
        title: "Test Todo",
        completed: false,
      });

      const updated = yield* repository.update({
        id: todo.id,
        title: "Updated Todo",
        completed: true,
      });
      expect(updated.title).toBe("Updated Todo");
      expect(updated.completed).toBe(true);
    }, withTestTransaction),
  );
});
