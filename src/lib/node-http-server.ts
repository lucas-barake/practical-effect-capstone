import { Effect, Layer, Runtime, Scope } from "effect";
import * as HttpServerRequest from "./http-server-request.ts";
import * as HttpServerResponse from "./http-server-response.ts";
import {
  createServer,
  Server,
  ServerResponse,
  type IncomingMessage,
} from "node:http";
import { HttpServer } from "./http-server.ts";
import type { HttpApp } from "./http-app.ts";
import * as HttpClient from "./http-client.ts";

const readRequestText = (source: IncomingMessage) =>
  Effect.async<string>((resume) => {
    let buffer = "";

    const onData = (chunk: Buffer | string) => {
      buffer +=
        typeof chunk === "string"
          ? chunk
          : chunk.toString();
    };

    const onEnd = () => {
      resume(Effect.succeed(buffer));
    };

    const onError = (error: unknown) => {
      resume(Effect.die(error));
    };

    const onClose = () => {
      resume(Effect.dieMessage("Request closed"));
    };

    const detach = () => {
      source.off("data", onData);
      source.off("end", onEnd);
      source.off("error", onError);
      source.off("close", onClose);
    };

    source.on("data", onData);
    source.on("end", onEnd);
    source.on("error", onError);
    source.on("close", onClose);

    return Effect.sync(detach);
  });

class NodeServerRequest
  implements HttpServerRequest.HttpServerRequest.Type
{
  readonly source: IncomingMessage;
  private textEffect: Effect.Effect<string> | null = null;

  constructor(source: IncomingMessage) {
    this.source = source;
  }

  get method(): string {
    return this.source.method ?? "GET";
  }

  get url(): string {
    return this.source.url ?? "/";
  }

  get headers(): Record<string, string> {
    const normalized: Record<string, string> = {};
    for (const [key, value] of Object.entries(
      this.source.headers,
    )) {
      if (Array.isArray(value)) {
        normalized[key.toLowerCase()] = value.join(", ");
      } else if (value !== undefined) {
        normalized[key.toLowerCase()] = value;
      }
    }
    return normalized;
  }

  get text(): Effect.Effect<string> {
    if (this.textEffect !== null) return this.textEffect;
    this.textEffect = Effect.runSync(
      Effect.cached(readRequestText(this.source)),
    );
    return this.textEffect;
  }

  get json(): Effect.Effect<unknown> {
    return this.text.pipe(
      Effect.map((text) => JSON.parse(text)),
    );
  }
}

// ===================
// Internal Helpers
// ===================

const closeServer = (server: Server) =>
  Effect.async<void>((resume) => {
    if (!server.listening) {
      resume(Effect.void);
      return;
    }
    server.close((error) => {
      if (error) {
        resume(Effect.die(error));
      } else {
        resume(Effect.void);
      }
    });
  });

const listen = (
  server: Server,
  options: {
    readonly hostname: string;
    readonly port: number;
  },
) =>
  Effect.async<HttpServer.Address>((resume) => {
    server.listen(options.port, options.hostname, () => {
      const addressInfo = server.address();
      if (
        typeof addressInfo === "string" ||
        addressInfo === null
      ) {
        resume(
          Effect.succeed({
            hostname: options.hostname,
            port: options.port,
          }),
        );
      } else {
        const hostname =
          addressInfo.family === "IPv6" &&
          addressInfo.address === "::"
            ? options.hostname
            : addressInfo.address;
        resume(
          Effect.succeed({
            hostname,
            port: addressInfo.port,
          }),
        );
      }
    });
  });

const writeResponse = (
  nodeResponse: ServerResponse,
  response: HttpServerResponse.HttpServerResponse,
) =>
  Effect.sync(() => {
    if (response.headers) {
      Object.entries(response.headers).forEach(
        ([key, value]) => {
          if (value !== undefined) {
            nodeResponse.setHeader(key, value);
          }
        },
      );
    }
    nodeResponse.statusCode = response.status;
    nodeResponse.end(response.body);
  });

const makeHandler = (httpApp: HttpApp) =>
  Effect.gen(function* () {
    const runtime = yield* Effect.runtime<Scope.Scope>();
    const runCallback = Runtime.runCallback(runtime);
    return function handler(
      nodeRequest: IncomingMessage,
      nodeResponse: ServerResponse,
    ) {
      const request = new NodeServerRequest(nodeRequest);

      const handler = httpApp.pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          request,
        ),
        Effect.flatMap((response) =>
          writeResponse(nodeResponse, response),
        ),
        Effect.catchAllCause(() =>
          Effect.sync(() => {
            nodeResponse.statusCode = 500;
            nodeResponse.end("Internal Server Error");
          }),
        ),
      );

      const cancel = runCallback(handler);

      nodeResponse.on("close", () => {
        // interrupt the handler if the client disconnects mid-flight
        if (!nodeResponse.writableEnded) {
          cancel();
        }
      });
    };
  });

const make = (options: {
  readonly hostname: string;
  readonly port: number;
}) =>
  Effect.gen(function* () {
    const server = yield* Effect.acquireRelease(
      Effect.sync(() => createServer()),
      (resource) => closeServer(resource),
    );

    return HttpServer.of({
      address: yield* listen(server, options),
      serve: (httpApp) =>
        Effect.gen(function* () {
          const handler = yield* makeHandler(httpApp);
          yield* Effect.addFinalizer(() =>
            Effect.sync(() =>
              server.off("request", handler),
            ),
          );
          // swaps to the latest handler for future requests; in-flight requests will stay with the listener that was active at the time of the serve call
          server.removeAllListeners("request");
          server.on("request", handler);
        }),
    });
  });

// ===================
// Public Layers
// ===================

export const layer = (options: {
  readonly hostname: string;
  readonly port: number;
}) => Layer.scoped(HttpServer, make(options));

export const layerTest = HttpClient.layer.pipe(
  Layer.provideMerge(
    layer({
      hostname: "127.0.0.1",
      port: 0,
    }),
  ),
);
