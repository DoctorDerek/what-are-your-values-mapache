import { devices } from "@playwright/test"

export const iPhoneSE = devices["iPhone SE"].viewport
export const iPhone13 = devices["iPhone 13"].viewport
export const iPadMini = devices["iPad Mini"].viewport
export const iPadPro11Landscape = devices["iPad Pro 11 landscape"].viewport
export const nexus10Landscape = devices["Nexus 10 landscape"].viewport

// ONE-TIME EXCEPTION: Playwright has no MacBook Air 13 (2017) profile. Keep its full screen pair from https://support.apple.com/en-ae/111924
export const macBookAir13 = { width: 1440, height: 900 }
