import modelConfig from '../models.json'
import type { Bindings } from './types'

export interface ModelInfo {
  id: string
  name: string
  provider: string
  description?: string
  contextWindow?: number
  pricing?: { input?: number; output?: number; unit?: string }
  capabilities?: string[]
  enabled?: boolean
  _deprecated?: string
}

interface ModelsFile {
  models: ModelInfo[]
}

const config = modelConfig as unknown as ModelsFile

export async function getModels(_env: Bindings, _force = false) {
  const enabled = (config.models || []).filter((m) => m.enabled !== false)
  return {
    models: enabled,
    source: 'config-file' as const,
    cached: false
  }
}
