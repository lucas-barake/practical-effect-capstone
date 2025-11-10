import { Context, Effect, Layer, Scope } from "effect";
import { makeHttpApp, type HttpApp } from "./http-app.ts";
import { Router } from "./router.ts";

export declare namespace HttpServer {
  export type Address = {
    readonly hostname: string;
    readonly port: number;
  };
  export type Type = {
    readonly address: Address;
    readonly serve: (
      httpApp: HttpApp,
    ) => Effect.Effect<void, never, Scope.Scope>;
  };
}
export class HttpServer extends Context.Tag("HttpServer")<
  HttpServer,
  HttpServer.Type
>() {}

export const serve = makeHttpApp.pipe(
  Effect.flatMap((httpApp) =>
    Effect.flatMap(HttpServer, (server) =>
      server
        .serve(httpApp)
        .pipe(
          Effect.tap(() =>
            Effect.logInfo(
              `Server is running on ${server.address.hostname}:${server.address.port}`,
            ),
          ),
        ),
    ),
  ),
  Layer.scopedDiscard,
  Layer.provide(Router.Live),
);
