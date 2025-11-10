import {
  Context,
  Effect,
  identity,
  Layer,
  pipe,
  Schema,
  SchemaAST,
  Scope,
} from "effect";
import * as HttpServerResponse from "./http-server-response.ts";
import { HttpServerRequest } from "./http-server-request.ts";
import { Router } from "./router.ts";
import type { AnySchema, Method } from "./types.ts";
import * as HttpApiSchema from "./http-api-schema.ts";
import { constFalse } from "effect/Function";

const supportedMethods: ReadonlyArray<Method> = [
  "GET",
  "POST",
  "PUT",
  "DELETE",
  "PATCH",
];
const isSupportedMethod = (
  method: string,
): method is Method =>
  supportedMethods.includes(method as Method);

const toPathname = (url: string) =>
  url.split("?")[0] ?? "/";

class InvalidIncomingPayload extends Schema.TaggedError<InvalidIncomingPayload>(
  "InvalidIncomingPayload",
)("InvalidIncomingPayload", {
  message: Schema.String,
}) {
  static readonly is = Schema.is(this);
}
const decodePayload = <S extends AnySchema>(schema: S) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    if (SchemaAST.isNeverKeyword(schema.ast))
      return undefined as Schema.Schema.Type<S>;
    return yield* request.json.pipe(
      Effect.flatMap(
        Schema.decodeUnknown(
          schema as Schema.Schema.AnyNoContext,
        ),
      ),
      Effect.mapError(
        (error) =>
          new InvalidIncomingPayload({
            message: error.message,
          }),
      ),
    );
  });

class LoggerDisabled extends Context.Reference<LoggerDisabled>()(
  "@capstone/LoggerDisabled",
  {
    defaultValue: constFalse,
  },
) {}
export const withLoggerDisabled = Layer.provide(
  Layer.succeed(LoggerDisabled, true),
);

export const makeHttpApp = Effect.gen(function* () {
  const router = yield* Router;
  const loggerDisabled = yield* LoggerDisabled;

  const logInfo = (...message: ReadonlyArray<any>) =>
    Effect.logInfo(...message).pipe(
      Effect.unless(() => loggerDisabled),
    );

  const logError = (...message: ReadonlyArray<any>) =>
    Effect.logError(...message).pipe(
      Effect.unless(() => loggerDisabled),
    );

  return Effect.gen(function* () {
    const request = yield* HttpServerRequest;
    const method = request.method.toUpperCase();
    if (!isSupportedMethod(method))
      return HttpServerResponse.notImplemented();

    const path = request.url;
    const pathname = toPathname(path);
    const endpoint = yield* router.find(method, pathname);
    if (!endpoint)
      return HttpServerResponse.notImplemented();

    const handler = Effect.gen(function* () {
      const result = yield* endpoint.handler({
        payload: yield* decodePayload(endpoint.payload),
      });

      if (SchemaAST.isVoidKeyword(endpoint.success.ast))
        return HttpServerResponse.empty();

      const encode = Schema.encode(
        Schema.parseJson(endpoint.success),
      );
      return HttpServerResponse.json(
        200,
        yield* Effect.orDie(encode(result)),
      );
    }).pipe(
      Effect.tap(() => logInfo("Sent HTTP response")),
      Effect.tapErrorCause((cause) => logError(cause)),
      Effect.catchAll((failure) => {
        if (InvalidIncomingPayload.is(failure)) {
          return Effect.succeed(
            HttpServerResponse.json(400, failure.message),
          );
        }

        if (
          !SchemaAST.isNeverKeyword(endpoint.failure.ast)
        ) {
          const status = HttpApiSchema.getStatus(
            endpoint.failure.ast,
            500,
          );
          return pipe(
            failure,
            Schema.encode(
              Schema.parseJson(
                endpoint.failure as Schema.Schema.AnyNoContext,
              ),
            ),
            Effect.map((serializedError) =>
              HttpServerResponse.json(
                status,
                serializedError,
              ),
            ),
          );
        }

        return Effect.fail(failure);
      }),
      Effect.catchAllCause(() =>
        Effect.succeed(HttpServerResponse.internalError()),
      ),
      Effect.annotateLogs({
        method,
        path,
      }),
      Effect.ensureSuccessType<HttpServerResponse.HttpServerResponse>(),
      Effect.ensureRequirementsType<
        HttpServerRequest | Scope.Scope
      >(),
    );

    return yield* handler;
  });
});

export type HttpApp = Effect.Effect.Success<
  typeof makeHttpApp
>;
