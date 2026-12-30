/** Public facts about this deployment. Single source for links and contact details shown in the UI. */
export const GITHUB_URL = 'https://github.com/Abbagigo13/Payflow'
export const CONTACT_EMAIL = 'idrisu166@gmail.com'
export const BSCSCAN_BASE = 'https://testnet.bscscan.com'
export const ADMIN_ADDRESS = '0x2a9dda16f68c4e67a4a889b662be682c2e784454'

/**
 * The optional Workspace module needs the backend API. In production it is only linked when VITE_API_URL is set,
 * so visitors never land on a page that cannot load. Local development always shows it.
 */
export const WORKSPACE_ENABLED = Boolean(import.meta.env?.DEV) || Boolean(import.meta.env?.VITE_API_URL)
