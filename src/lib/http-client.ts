import { Context, Effect, Layer } from "effect";
import { HttpServer } from "./http-server.ts";

type HttpResponse = {
  readonly status: number;
  readonly text: Effect.Effect<string>;
  readonly json: Effect.Effect<unknown>;
};

export declare namespace HttpClient {
  export type Type = {
    readonly get: (
      path: string,
    ) => Effect.Effect<HttpResponse>;
    readonly post: (
      path: string,
      body: unknown,
    ) => Effect.Effect<HttpResponse>;
    readonly put: (
      path: string,
      body: unknown,
    ) => Effect.Effect<HttpResponse>;
    readonly delete: (
      path: string,
      body: unknown,
    ) => Effect.Effect<HttpResponse>;
    readonly patch: (
      path: string,
      body: unknown,
    ) => Effect.Effect<HttpResponse>;
  };
}
export class HttpClient extends Context.Tag("HttpClient")<
  HttpClient,
  HttpClient.Type
>() {}

export const layer = Layer.effect(
  HttpClient,
  Effect.gen(function* () {
    const server = yield* HttpServer;
    const baseUrl = `http://${server.address.hostname}:${server.address.port}`;

    const toHttpResponse = (response: Response) => ({
      status: response.status,
      text: Effect.promise(() => response.text()),
      json: Effect.promise(() => response.json()),
    });

    return HttpClient.of({
      get: (path) =>
        Effect.promise(() =>
          fetch(`${baseUrl}${path}`),
        ).pipe(Effect.map(toHttpResponse)),

      post: (path, body) =>
        Effect.suspend(() => {
          const init: RequestInit = { method: "POST" };
          if (body !== null) {
            init.headers = {
              "Content-Type": "application/json",
            };
            init.body = JSON.stringify(body);
          }
          return Effect.promise(() =>
            fetch(`${baseUrl}${path}`, init),
          ).pipe(Effect.map(toHttpResponse));
        }),

      put: (path, body) =>
        Effect.suspend(() => {
          const init: RequestInit = { method: "PUT" };
          if (body !== null) {
            init.headers = {
              "Content-Type": "application/json",
            };
            init.body = JSON.stringify(body);
          }
          return Effect.promise(() =>
            fetch(`${baseUrl}${path}`, init),
          ).pipe(Effect.map(toHttpResponse));
        }),

      delete: (path, body) =>
        Effect.suspend(() => {
          const init: RequestInit = { method: "DELETE" };
          if (body !== null) {
            init.headers = {
              "Content-Type": "application/json",
            };
            init.body = JSON.stringify(body);
          }
          return Effect.promise(() =>
            fetch(`${baseUrl}${path}`, init),
          ).pipe(Effect.map(toHttpResponse));
        }),

      patch: (path, body) =>
        Effect.suspend(() => {
          const init: RequestInit = { method: "PATCH" };
          if (body !== null) {
            init.headers = {
              "Content-Type": "application/json",
            };
            init.body = JSON.stringify(body);
          }
          return Effect.promise(() =>
            fetch(`${baseUrl}${path}`, init),
          ).pipe(Effect.map(toHttpResponse));
        }),
    });
  }),
);
