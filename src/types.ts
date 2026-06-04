export type Bindings = {
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_API_TOKEN?: string
  MODELS_KV?: KVNamespace
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatRequestBody {
  model: string
  messages: ChatMessage[]
  temperature?: number
  max_tokens?: number
  stream?: boolean
}

export interface NormalizedModel {
  id: string
  name: string
  provider: string
  description?: string
  contextWindow?: number
  pricing?: {
    input?: number
    output?: number
    unit?: string
  }
  beta?: boolean
  capabilities?: string[]
}

export interface CloudflareModel {
  id: string
  name: string
  description?: string
  task?: { id?: string; name?: string }
  properties?: Array<{ property_id: string; value: any }>
  created_at?: string
}
