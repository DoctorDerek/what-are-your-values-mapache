type DecodeControl = {
  hold: boolean
  pending: number
  failed: number
  fail: string
  release: () => void
}
declare global {
  interface Window {
    characterDecode: DecodeControl
  }
}

export function installCharacterDecodeControl() {
  const original = HTMLImageElement.prototype.decode
  const deferred = new Set<() => void>()
  const control: DecodeControl = {
    hold: false,
    pending: 0,
    failed: 0,
    fail: "",
    release() {
      control.hold = false
      for (const finish of deferred) finish()
      deferred.clear()
    },
  }
  window.characterDecode = control
  HTMLImageElement.prototype.decode = async function () {
    const path = this.dataset.clip
    if (path && control.fail && path.includes(control.fail)) {
      control.failed++
      throw new DOMException("Test image decoding failure", "EncodingError")
    }
    if (path && control.hold && this.closest("div[hidden]")) {
      control.pending++
      await new Promise<void>((resolve) => deferred.add(resolve))
    }
    await original.call(this)
  }
}
