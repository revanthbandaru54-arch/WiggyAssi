import os from 'os'
import { TelemetrySnapshot } from '@shared/types'
import { ConfigStore, getEffectiveModel } from './configStore'
import { ProviderManager } from './providers/providerManager'
import { RateLimitTracker } from './rateLimitTracker'
import { SessionStore } from './sessionStore'
import { VoiceService } from './voiceService'

interface CpuTimes {
  idle: number
  total: number
}

function sampleCpuTimes(): CpuTimes {
  const cpus = os.cpus()
  let idle = 0
  let total = 0
  for (const cpu of cpus) {
    idle += cpu.times.idle
    total +=
      cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.idle + cpu.times.irq
  }
  return { idle, total }
}

export class TelemetryService {
  private prevCpu: CpuTimes = sampleCpuTimes()
  private lastCpuPercent = 0

  constructor(
    private readonly configStore: ConfigStore,
    private readonly providerManager: ProviderManager,
    private readonly sessionStore: SessionStore,
    private readonly rateLimitTracker?: RateLimitTracker,
    private readonly voiceService?: VoiceService
  ) {}

  public getSnapshot(): TelemetrySnapshot {
    const current = sampleCpuTimes()
    const totalDiff = current.total - this.prevCpu.total
    const idleDiff = current.idle - this.prevCpu.idle
    if (totalDiff > 0) {
      this.lastCpuPercent = Math.max(
        0,
        Math.min(100, Math.round(((totalDiff - idleDiff) / totalDiff) * 100))
      )
      this.prevCpu = current
    }

    const totalBytes = os.totalmem()
    const freeBytes = os.freemem()
    const usedBytes = totalBytes - freeBytes
    const toGb = (bytes: number): number => Math.round((bytes / 1024 ** 3) * 10) / 10

    const cfg = this.configStore.getConfig()
    const activeModel = getEffectiveModel(cfg)
    const ws = this.voiceService?.getWhisperStatus()
    const localWhisperReady = Boolean(ws?.binaryReady && ws?.modelReady)

    return {
      activeProvider: cfg.activeProvider,
      activeModel,
      status: this.providerManager.getStatus(),
      lastLatencyMs: this.providerManager.getLastLatencyMs(),
      avgLatencyMs: this.providerManager.getAverageLatencyMs(),
      totalMessages: this.sessionStore.getTotalMessageCount(),
      cpuPercent: this.lastCpuPercent,
      memUsedGb: toGb(usedBytes),
      memTotalGb: toGb(totalBytes),
      memPercent: Math.round((usedBytes / totalBytes) * 100),
      encryptionAvailable: this.configStore.isEncryptionAvailable(),
      rateLimits: this.rateLimitTracker?.getSnapshot(cfg, activeModel, localWhisperReady)
    }
  }
}
