import type { Plugin } from 'vite'

export function hashModels(modelsDir?: string): Record<string, string>
export function hashHandVision(visionDir?: string): string
export function hashedStaticAssetsPlugin(modelHashes: Record<string, string>, visionHash: string): Plugin
