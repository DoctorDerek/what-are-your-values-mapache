export type CancellationSignal = Readonly<{
  aborted: boolean
  reason?: unknown
}>

export function throwIfAborted(signal: CancellationSignal) {
  if (!signal.aborted) return
  const { reason } = signal
  throw reason === undefined
    ? new DOMException("The operation was aborted", "AbortError")
    : reason
}
