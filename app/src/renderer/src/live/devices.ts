export interface InputDevice {
  id: string
  label: string
  /** Aparelho físico: a entrada "default" repete o do aparelho que é o padrão agora. */
  groupId?: string
  /** Monitor do PipeWire/PulseAudio: o áudio do sistema no Linux, não um microfone. */
  monitor: boolean
}

type Enumerate = Pick<MediaDevices, 'enumerateDevices'>

const MONITOR = /^monitor of /i

export async function listInputDevices(media: Enumerate): Promise<InputDevice[]> {
  const devices = await media.enumerateDevices()
  return devices
    .filter((d) => d.kind === 'audioinput')
    .map((d) => ({
      id: d.deviceId,
      label: d.label,
      groupId: d.groupId,
      monitor: MONITOR.test(d.label)
    }))
}

/**
 * O aparelho que deveria estar gravando: o escolhido, se conectado; senão o padrão do sistema.
 * Compara pelo groupId (o nome do padrão muda com o idioma e a plataforma). null: não dá para
 * saber (sem "default" na lista ou sem groupId) — aí nada troca sozinho.
 */
export function preferredMicGroup(
  devices: InputDevice[],
  micDeviceId: string | null
): string | null {
  const mics = devices.filter((d) => !d.monitor)
  const target = mics.find((d) => d.id === micDeviceId) ?? mics.find((d) => d.id === 'default')
  return groupOrNull(target?.groupId)
}

/** O navegador manda '' quando não informa o aparelho. */
export function groupOrNull(groupId: string | undefined): string | null {
  return groupId === undefined || groupId === '' ? null : groupId
}

export function findMonitor(devices: InputDevice[]): string | null {
  return devices.find((d) => d.monitor)?.id ?? null
}
