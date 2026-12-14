import { vi } from 'vitest'
import type {
  Capture,
  CaptureEvent,
  CaptureOptions,
  LiveMedia
} from '../../src/renderer/src/live/capture'
import type { InputDevice } from '../../src/renderer/src/live/devices'
import { AppError } from '../../src/shared/errors'
import { TRACKS, type Track } from '../../src/shared/settings'

export class FakeCapture implements Capture {
  stopped = false
  private readonly listeners = new Set<(event: CaptureEvent) => void>()

  constructor(
    readonly options: CaptureOptions,
    readonly tracks: Track[],
    readonly micLabel: string | null = null,
    readonly micGroupId: string | null = null
  ) {}

  onEvent(callback: (event: CaptureEvent) => void): () => void {
    this.listeners.add(callback)
    return () => this.listeners.delete(callback)
  }

  emit(event: CaptureEvent): void {
    for (const listener of this.listeners) listener(event)
  }

  /** Bloco de 100 ms com o nível dado. */
  block(track: Track, seq: number, rms: number): Int16Array {
    const pcm = new Int16Array(4800)
    this.emit({ type: 'block', track, seq, pcm, rms })
    return pcm
  }

  stop = vi.fn(() => {
    this.stopped = true
    return Promise.resolve()
  })
}

/** Captura em memória: guarda cada abertura para o teste inspecionar e emitir blocos. */
export class FakeLiveMedia implements LiveMedia {
  captures: FakeCapture[] = []
  inputs: InputDevice[] = [
    { id: 'mic1', label: 'Microfone USB', monitor: false },
    { id: 'mon', label: 'Monitor of Alto-falantes', monitor: true }
  ]
  failure: unknown = null
  /** false: o áudio do sistema foi pedido mas não veio (loopback recusado, sem monitor). */
  systemWorks = true
  /** false: nenhum microfone abre (o único foi desconectado). */
  micWorks = true
  /** Nome e aparelho do microfone que a próxima captura abre. */
  micLabel = 'Fone (WH-1000XM4)'
  micGroupId: string | null = 'g-fone'
  private readonly deviceListeners = new Set<() => void>()

  start = vi.fn((options: CaptureOptions): Promise<Capture> => {
    if (this.failure) return Promise.reject(this.failure)
    const mic = !options.withoutMic
    if (mic && !this.micWorks) {
      return Promise.reject(new DOMException('sem microfone', 'NotFoundError'))
    }
    const system = options.systemAudio && options.support !== 'unavailable' && this.systemWorks
    const tracks = TRACKS.filter((track) => (track === 'voce' ? mic : system))
    if (tracks.length === 0) return Promise.reject(new AppError('NO_AUDIO', 'sem áudio'))
    const capture = mic
      ? new FakeCapture(options, tracks, this.micLabel, this.micGroupId)
      : new FakeCapture(options, tracks)
    this.captures.push(capture)
    return Promise.resolve(capture)
  })

  devices = vi.fn(() => Promise.resolve(this.inputs))

  onDeviceChange = vi.fn((callback: () => void) => {
    this.deviceListeners.add(callback)
    return () => {
      this.deviceListeners.delete(callback)
    }
  })

  /** Aparelho conectou ou saiu: troca a lista e avisa como o navegador avisaria. */
  changeDevices(inputs: InputDevice[]): void {
    this.inputs = inputs
    for (const listener of this.deviceListeners) listener()
  }

  get last(): FakeCapture {
    const capture = this.captures.at(-1)
    if (!capture) throw new Error('nenhuma captura aberta')
    return capture
  }
}
