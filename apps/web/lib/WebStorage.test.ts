import { afterEach, describe, expect, it, vi } from "vitest"
import {
  rememberIntroductionLocale,
  resolveWebLocale,
  webStorage,
} from "@/lib/WebStorage"

describe("web storage adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it("persists and reads a browser storage value", () => {
    webStorage.setItem("wayvm-test-key", "wayvm-test-value")

    expect(webStorage.getItem("wayvm-test-key")).toBe("wayvm-test-value")
  })

  it("uses only an explicit supported preference until a profile takes over", () => {
    expect(resolveWebLocale("en")).toBe("en")
    expect(localStorage.length).toBe(0)
    rememberIntroductionLocale("es-MX")
    expect(resolveWebLocale("en")).toBe("es-MX")
    expect(localStorage.length).toBe(1)
    const key = localStorage.key(0)
    if (!key) throw new Error("Missing introduction preference")
    expect(localStorage.getItem(key)).toBe("es-MX")
    localStorage.setItem(key, "not-a-shipped-language")
    expect(resolveWebLocale("en")).toBe("en")
    rememberIntroductionLocale(null)
    expect(localStorage.length).toBe(0)
  })

  it("keeps route and device selection available when browser hints are denied", () => {
    vi.stubGlobal("localStorage", undefined)
    vi.stubGlobal("navigator", { languages: ["es-MX"] })
    rememberIntroductionLocale("en")
    expect(resolveWebLocale()).toBe("es-MX")
    expect(resolveWebLocale("en")).toBe("en")
    rememberIntroductionLocale(null)
  })
})
