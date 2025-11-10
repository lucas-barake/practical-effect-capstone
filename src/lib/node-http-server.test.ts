import { Effect, Layer, Schema } from "effect";
import * as HttpEndpoint from "./http-endpoint.ts";
import { Router } from "./router.ts";
import * as HttpServer from "./http-server.ts";
import * as NodeHttpServer from "./node-http-server.ts";
import { expect, it } from "@effect/vitest";
import { HttpClient } from "./http-client.ts";

class User extends Schema.Class<User>("User")({
  id: Schema.Number,
  name: Schema.String,
}) {}

class SuccessPayload extends Schema.Class<SuccessPayload>(
  "SuccessPayload",
)({
  name: Schema.String,
}) {}

class SomeError extends Schema.TaggedError<SomeError>(
  "SomeError",
)("SomeError", {
  message: Schema.String,
}) {}

const SuccessEndpoint = HttpEndpoint.makeEndpoint({
  path: "/success",
  method: "POST",
  payload: SuccessPayload,
  success: User,
  failure: SomeError,
  build: Effect.fnUntraced(function* (of) {
    return of(({ payload }) =>
      Effect.succeed({ id: 1, name: payload.name }),
    );
  }),
}).pipe(Layer.provide(Router.Live));

const FailureEndpoint = HttpEndpoint.makeEndpoint({
  path: "/failure",
  method: "POST",
  payload: Schema.Never,
  success: Schema.Void,
  failure: SomeError,
  build: Effect.fnUntraced(function* (of) {
    return of(
      () => new SomeError({ message: "Some error" }),
    );
  }),
}).pipe(Layer.provide(Router.Live));

const VoidEndpoint = HttpEndpoint.makeEndpoint({
  path: "/void",
  method: "POST",
  payload: Schema.Never,
  success: Schema.Void,
  failure: Schema.Never,
  build: Effect.fnUntraced(function* (of) {
    return of(() => Effect.void);
  }),
}).pipe(Layer.provide(Router.Live));

const CrashEndpoint = HttpEndpoint.makeEndpoint({
  path: "/crash",
  method: "POST",
  payload: Schema.Never,
  success: Schema.Void,
  failure: Schema.Never,
  build: Effect.fnUntraced(function* (of) {
    return of(() => Effect.dieMessage("Unexpected error"));
  }),
}).pipe(Layer.provide(Router.Live));

const EndpointsLayer = Layer.mergeAll(
  SuccessEndpoint,
  FailureEndpoint,
  VoidEndpoint,
  CrashEndpoint,
);

const Live = HttpServer.serve.pipe(
  Layer.provideMerge(NodeHttpServer.layerTest),
  Layer.merge(EndpointsLayer),
);

it.layer(Live)("HttpServer", (it) => {
  it.scoped(
    "decodes payloads and returns encoded success",
    Effect.fnUntraced(function* () {
      const httpClient = yield* HttpClient;
      const response = yield* httpClient.post(
        "/success",
        new SuccessPayload({ name: "John Doe" }),
      );
      expect(response.status).toBe(200);
      yield* response.json.pipe(
        Effect.flatMap(Schema.decodeUnknown(User)),
      );
    }),
  );

  it.scoped(
    "returns 400 for invalid payload",
    Effect.fnUntraced(function* () {
      const httpClient = yield* HttpClient;
      const payload = {};
      const response = yield* httpClient.post(
        "/success",
        payload,
      );
      expect(response.status).toBe(400);
      const errorMessage = yield* Schema.decodeUnknown(
        SuccessPayload,
      )(payload).pipe(
        Effect.flip,
        Effect.map((error) => error.message),
      );
      expect(yield* response.text).toContain(errorMessage);
    }),
  );

  it.scoped(
    "returns 500 for unexpected error",
    Effect.fnUntraced(function* () {
      const httpClient = yield* HttpClient;
      const response = yield* httpClient.post("/crash", {});
      expect(response.status).toBe(500);
    }),
  );

  it.scoped(
    "returns 204 with no body for Schema.Void success",
    Effect.fnUntraced(function* () {
      const httpClient = yield* HttpClient;
      const response = yield* httpClient.post("/void", {});
      expect(response.status).toBe(204);
    }),
  );

  it.scoped(
    "encodes handler failures with failure schema",
    Effect.fnUntraced(function* () {
      const httpClient = yield* HttpClient;
      const response = yield* httpClient.post(
        "/failure",
        {},
      );
      expect(response.status).toBe(500);
      yield* response.json.pipe(
        Effect.flatMap(Schema.decodeUnknown(SomeError)),
      );
    }),
  );
});
