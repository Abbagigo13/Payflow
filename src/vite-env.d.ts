/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BNB_TESTNET_RPC_URL?: string
  readonly VITE_BNB_TESTNET_RPC_URL_2?: string
  readonly VITE_BNB_TESTNET_RPC_URL_3?: string
  readonly VITE_API_URL?: string
  readonly VITE_PAYFLOW_DEPLOY_BLOCK?: string
  readonly VITE_PAYFLOW_PAYROLL_ADDRESS?: string
  readonly VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS?: string
  readonly VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
