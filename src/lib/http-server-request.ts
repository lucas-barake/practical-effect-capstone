import { Context, Effect } from "effect";

export declare namespace HttpServerRequest {
  export type Type = {
    readonly source: unknown;
    readonly url: string;
    readonly method: string;
    readonly headers: Record<string, string>;
    readonly text: Effect.Effect<string>;
    readonly json: Effect.Effect<unknown>;
  };
}

export class HttpServerRequest extends Context.Tag(
  "HttpServerRequest",
)<HttpServerRequest, HttpServerRequest.Type>() {}
