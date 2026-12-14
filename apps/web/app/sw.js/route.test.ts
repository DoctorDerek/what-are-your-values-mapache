import { describe, expect, it, vi } from "vitest"
import { dynamic, GET, revalidate } from "./route"

const { createSerwistRouteSpy, generatedServiceWorkerGetSpy } = vi.hoisted(
  () => {
    const generatedServiceWorkerGetSpy = vi.fn(
      async (
        _request: Request,
        _context: { params: Promise<{ path: string }> },
      ) => "generated worker",
    )

    return {
      generatedServiceWorkerGetSpy,
      createSerwistRouteSpy: vi.fn(
        (_options: {
          esbuildOptions: { define: { INSTALLED_MANIFESTS: string } }
        }) => ({
          GET: generatedServiceWorkerGetSpy,
        }),
      ),
    }
  },
)

vi.mock("@serwist/turbopack", () => ({
  createSerwistRoute: createSerwistRouteSpy,
}))

describe("service-worker route", () => {
  it("generates each shipped locale’s revisioned application shell during static export", () => {
    expect(createSerwistRouteSpy).toHaveBeenCalledExactlyOnceWith({
      globIgnores: [
        "**/node_modules/**/*",
        "public/generated/character-art/**/*",
      ],
      manifestTransforms: [expect.any(Function)],
      additionalPrecacheEntries: [
        {
          url: "/",
          revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "development",
        },
        {
          url: "/que-valoras-en-la-vida",
          revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "development",
        },
      ],
      swSrc: "app/sw.ts",
      useNativeEsbuild: true,
      esbuildOptions: {
        sourcemap: false,
        define: { INSTALLED_MANIFESTS: expect.any(String) },
      },
    })
    const [options] = createSerwistRouteSpy.mock.calls[0]!
    expect(
      JSON.parse(options.esbuildOptions.define.INSTALLED_MANIFESTS),
    ).toMatchObject({
      "/manifest.webmanifest": { start_url: "/" },
      "/manifests/es-MX": { start_url: "/que-valoras-en-la-vida" },
    })
    expect(dynamic).toBe("force-static")
    expect(revalidate).toBe(false)
  })

  it("delegates the root worker request with its deterministic file name", async () => {
    const request = new Request("https://whatareyourvaluesmapache.com/sw.js")

    await expect(GET(request)).resolves.toBe("generated worker")
    expect(generatedServiceWorkerGetSpy).toHaveBeenCalledOnce()
    const [delegatedRequest, delegatedContext] =
      generatedServiceWorkerGetSpy.mock.calls[0]

    expect(delegatedRequest).toBe(request)
    await expect(delegatedContext.params).resolves.toEqual({ path: "sw.js" })
  })
})
