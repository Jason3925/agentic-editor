/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 可选。完整试玩 origin，如 https://play.example.com；未设则按当前主机名+端口映射。 */
  readonly VITE_PLAY_ORIGIN?: string;
  /** 可选。仅改试玩端口，主机名仍用当前页（默认 5173→5174、8081→8082）。 */
  readonly VITE_PLAY_PORT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
