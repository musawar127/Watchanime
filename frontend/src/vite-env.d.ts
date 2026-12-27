/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional: absolute API base for cross-origin setups. Leave unset for the same-origin /api proxy. */
  readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
