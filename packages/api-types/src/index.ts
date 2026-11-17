/**
 * 由 openapi.yaml 生成的类型（工程契约 R2：接口契约单点定义）
 * 生成命令：pnpm codegen:api
 */
import type { components, paths } from './schema';

export type { components, paths };

export type Schemas = components['schemas'];
export type Schema<K extends keyof Schemas> = Schemas[K];

/** 统一响应包：{ code, message, data, requestId } */
export interface ApiEnvelope<T> {
  code: string;
  message: string;
  data: T;
  requestId: string;
}

export type Paths = paths;

/** 从 openapi 的 200/201 响应中取 JSON 报文 */
type JsonBody<T> = T extends { content: { 'application/json': infer C } } ? C : never;
type OkResponse<R> = R extends { 200: infer A } ? A : R extends { 201: infer B } ? B : never;

/**
 * 推导接口返回的 data 字段（已解包 { code, message, data }）。
 * 未在 openapi.yaml 声明响应体的接口会得到 never。
 */
export type ApiData<P extends keyof paths, M extends keyof paths[P]> = paths[P][M] extends {
  responses: infer R;
}
  ? JsonBody<OkResponse<R>> extends { data?: infer D }
    ? NonNullable<D>
    : JsonBody<OkResponse<R>>
  : never;

/**
 * 后端响应实际总会返回 schema 中声明的字段，前端消费时递归收紧可选标记。
 * 仅去掉 undefined，保留 nullable，避免掩盖真实的 null 分支。
 */
export type DeepRequired<T> = T extends (infer U)[]
  ? DeepRequired<U>[]
  : T extends object
    ? { [K in keyof T]-?: DeepRequired<T[K]> }
    : T;
