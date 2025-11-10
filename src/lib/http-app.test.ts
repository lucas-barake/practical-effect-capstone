import { Effect, Layer, Schema } from "effect";
import type { Method } from "./types.ts";
import { HttpServerRequest } from "./http-server-request.ts";
import { makeEndpoint } from "./http-endpoint.ts";
import { Router } from "./router.ts";
import { AnnotationStatus } from "./http-api-schema.ts";
import {
  makeHttpApp,
  withLoggerDisabled,
} from "./http-app.ts";
import { expect, it } from "@effect/vitest";

const provideHttpServerRequest = (opts: {
  method: Method;
  url: string;
  body?: unknown;
}) =>
  Effect.provideService(
    HttpServerRequest,
    HttpServerRequest.of({
      source: null,
      method: opts.method,
      url: opts.url,
      headers: {},
      text: Effect.succeed(
        typeof opts.body === "string"
          ? opts.body
          : JSON.stringify(opts.body),
      ),
      json: Effect.succeed(opts.body),
    }),
  );

const UserSuccessSchema = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
});

const SuccessEndpoint = makeEndpoint({
  path: "/users",
  method: "POST",
  payload: Schema.Struct({ name: Schema.String }),
  success: UserSuccessSchema,
  failure: Schema.Never,
  build: (of) =>
    Effect.succeed(
      of(({ payload }) =>
        Effect.succeed({ id: 1, name: payload.name }),
      ),
    ),
}).pipe(Layer.provide(Router.Live));

class SomeError extends Schema.TaggedError<SomeError>(
  "SomeError",
)(
  "SomeError",
  {},
  {
    [AnnotationStatus]: 409,
  },
) {}
const FailureEndpoint = makeEndpoint({
  path: "/conflict",
  method: "POST",
  payload: Schema.Never,
  success: Schema.Void,
  failure: SomeError,
  build: (of) => Effect.succeed(() => new SomeError()),
}).pipe(Layer.provide(Router.Live));

const UnexpectedErrorEndpoint = makeEndpoint({
  path: "/crash",
  method: "POST",
  payload: Schema.Never,
  success: Schema.Void,
  failure: Schema.Never,
  build: (of) =>
    Effect.succeed(() =>
      Effect.dieMessage("Unexpected error"),
    ),
}).pipe(Layer.provide(Router.Live));

const QueryStringEndpoint = makeEndpoint({
  path: "/query",
  method: "GET",
  payload: Schema.Never,
  success: Schema.Void,
  failure: Schema.Never,
  build: (of) => Effect.succeed(of(() => Effect.void)),
}).pipe(Layer.provide(Router.Live));

const TestLayer = Layer.mergeAll(
  SuccessEndpoint,
  FailureEndpoint,
  UnexpectedErrorEndpoint,
  QueryStringEndpoint,
  Router.Live,
).pipe(withLoggerDisabled);

it.layer(TestLayer)("HttpApp", (it) => {
  it.scoped(
    "returns 200 with JSON for successful POST request",
    () =>
      Effect.gen(function* () {
        const httpApp = yield* makeHttpApp;
        const response = yield* httpApp.pipe(
          provideHttpServerRequest({
            method: "POST",
            url: "/users",
            body: { name: "John Doe" },
          }),
        );

        expect(response.status).toBe(200);
        expect(response.headers?.["Content-Type"]).toBe(
          "application/json",
        );
        yield* Schema.decodeUnknown(
          Schema.parseJson(UserSuccessSchema),
        )(response.body);
      }),
  );

  it.scoped("returns 400 for invalid payload", () =>
    Effect.gen(function* () {
      const httpApp = yield* makeHttpApp;
      const response = yield* httpApp.pipe(
        provideHttpServerRequest({
          method: "POST",
          url: "/users",
          body: {}, // Missing required 'name' field
        }),
      );

      expect(response.status).toBe(400);
      expect(response.headers?.["Content-Type"]).toBe(
        "application/json",
      );
      const errorMessage = response.body as string;
      expect(errorMessage).toContain("name");
      expect(errorMessage).toContain("is missing");
    }),
  );

  it.scoped(
    "returns custom status (409) for handler failure",
    () =>
      Effect.gen(function* () {
        const httpApp = yield* makeHttpApp;
        const response = yield* httpApp.pipe(
          provideHttpServerRequest({
            method: "POST",
            url: "/conflict",
          }),
        );

        expect(response.status).toBe(409);
        expect(response.headers?.["Content-Type"]).toBe(
          "application/json",
        );
        yield* Schema.decodeUnknown(
          Schema.parseJson(SomeError),
        )(response.body);
      }),
  );

  it.scoped(
    "returns 500 for unexpected errors (Effect.die)",
    () =>
      Effect.gen(function* () {
        const httpApp = yield* makeHttpApp;
        const response = yield* httpApp.pipe(
          provideHttpServerRequest({
            method: "POST",
            url: "/crash",
          }),
        );

        expect(response.status).toBe(500);
        expect(response.body).toBe("Internal Server Error");
      }),
  );

  it.scoped("returns 501 for unsupported HTTP method", () =>
    Effect.gen(function* () {
      const httpApp = yield* makeHttpApp;
      const response = yield* httpApp.pipe(
        provideHttpServerRequest({
          method: "OPTIONS" as Method,
          url: "/users",
        }),
      );

      expect(response.status).toBe(501);
      expect(response.body).toBe("Not Implemented");
    }),
  );

  it.scoped("returns 501 for endpoint not found", () =>
    Effect.gen(function* () {
      const httpApp = yield* makeHttpApp;
      const response = yield* httpApp.pipe(
        provideHttpServerRequest({
          method: "GET",
          url: "/nonexistent",
        }),
      );

      expect(response.status).toBe(501);
      expect(response.body).toBe("Not Implemented");
    }),
  );

  it.scoped("handles URL with query string correctly", () =>
    Effect.gen(function* () {
      const httpApp = yield* makeHttpApp;
      const response = yield* httpApp.pipe(
        provideHttpServerRequest({
          method: "GET",
          url: "/query?foo=bar&baz=qux",
        }),
      );

      expect(response.status).toBe(204);
    }),
  );
});
