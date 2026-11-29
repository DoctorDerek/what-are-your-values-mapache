export const CHARACTER_ART_ROOT = "/generated/character-art/"
export const CHARACTER_ART_MEMBER_PREFIX = "character:"
export const CHARACTER_ART_DATABASE = "wayvm-character-art"
export const CHARACTER_ART_STORE = "releases"
export const CHARACTER_ART_HEADER_BYTES = Uint32Array.BYTES_PER_ELEMENT

export function characterArtMember(family: "animals" | "heroes", path: string) {
  return `${CHARACTER_ART_MEMBER_PREFIX}${family}/${path}`
}
