import { Context, Effect, Layer, Schema } from "effect";
import type {
  AnyRegisteredEndpoint,
  AnySchema,
  Method,
  RegisteredEndpoint,
} from "./types.ts";

const makeRouteKey = (method: Method, path: string) =>
  `${method.toLowerCase()}_${path}`;

export declare namespace Router {
  export type Type = {
    readonly register: <
      PayloadSchema extends AnySchema,
      SuccessSchema extends Schema.Schema.AnyNoContext,
      FailureSchema extends AnySchema,
    >(
      endpoint: RegisteredEndpoint<
        PayloadSchema,
        SuccessSchema,
        FailureSchema
      >,
    ) => Effect.Effect<void>;

    readonly find: (
      method: Method,
      path: string,
    ) => Effect.Effect<AnyRegisteredEndpoint | undefined>;

    readonly endpoints: Effect.Effect<
      ReadonlyArray<AnyRegisteredEndpoint>
    >;
  };
}
export class Router extends Context.Tag("@capstone/Router")<
  Router,
  Router.Type
>() {
  static readonly Live = Layer.sync(this, () => {
    const routes = new Map<string, AnyRegisteredEndpoint>();

    return this.of({
      register: (endpoint) =>
        Effect.suspend(() => {
          const routeKey = makeRouteKey(
            endpoint.method,
            endpoint.path,
          );
          if (routes.has(routeKey)) {
            return Effect.dieMessage(
              `Route collision detected for ${endpoint.method} ${endpoint.path}`,
            );
          }
          routes.set(routeKey, endpoint);
          return Effect.void;
        }),

      find: (method: Method, path: string) =>
        Effect.sync(() =>
          routes.get(makeRouteKey(method, path)),
        ),

      endpoints: Effect.sync(() =>
        Array.from(routes.values()),
      ),
    });
  });
}
