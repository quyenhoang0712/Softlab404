/// <reference types="vite/client" />

declare module 'virtual:deployment-log' {
  const entries: import('./config/releases').DeploymentRelease[]
  export default entries
}
