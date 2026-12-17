import { ProviderTestResult, ProviderType } from '@shared/types'

export interface ProviderMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AssistantProvider {
  readonly id: ProviderType
  sendMessage(
    messages: ProviderMessage[],
    onChunk: (delta: string) => void,
    signal: AbortSignal
  ): Promise<{ fullText: string; latencyMs: number }>
  testConnection(): Promise<ProviderTestResult>
  listModels?(): Promise<string[]>
}
