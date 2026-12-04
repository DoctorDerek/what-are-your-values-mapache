# Protected Art Asset Operations

This directory is the tracked transport boundary for licensed SeethingSwarm and Heroes99 assets. The repository may contain their encrypted build archives, but it must never contain the raw source packs, decrypted vendor custody, purchase records, private download links, or the encryption key.

The canonical build-time secret is `GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE`. It is intentionally not prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` because it must never enter a browser or native application bundle.

## Preconditions

Before creating or deploying an archive:

1. Confirm that the operator owns or otherwise has authorization to use every included pack for the intended commercial build and deployment.
2. Confirm the license for the selected family and its repository notice in `LICENSE.txt`.
3. Keep receipts and purchase evidence in private records outside the repository.
4. Review the relative paths and expected file count in the selected custody tree against the licensed inventory and intended changes. SeethingSwarm includes its validated registry, staging receipt, generated static asset modules and staged PNGs. Heroes99 includes the licensed PNG layers in both `animated/` and `portrait/`. The writer archives every file under the selected root. Keep purchase records and source downloads elsewhere.
5. Retain the existing nonempty key exactly as configured in a password manager. There is no application-imposed minimum or maximum length, and whitespace is not trimmed. Never paste it into chat, a commit, an issue, a pull request, a command argument, or a log.

Heroes99 uses the same protected key and build entry point, with a separate `ghost_assets/heroes99-assets.zip` archive and ignored `vendor/heroes99` custody. Its inspected source inventory contains 761 animated and 1,146 portrait PNG layers. Runtime preparation validates the animated layer count, geometry and appearance references, then generates surface-scoped runtime bindings and appearance thumbnails; portraits remain reserved source custody. Raw sources, generated PNG files and private purchase records remain ignored. Both archives use the same authenticated extractor and exact-byte round-trip verification.

## Create an encrypted archive

Choose the family whose source changed. The original `pnpm animal-assets:create-encrypted-archive` command still selects SeethingSwarm.

| Bundle argument          | Source directory       | Verified destination                    |
| ------------------------ | ---------------------- | --------------------------------------- |
| `--bundle=seethingswarm` | `vendor/seethingswarm` | `ghost_assets/seethingswarm-assets.zip` |
| `--bundle=heroes99`      | `vendor/heroes99`      | `ghost_assets/heroes99-assets.zip`      |

Run the command from the repository root in an interactive PowerShell session. This example updates Heroes99. Substitute the animal bundle argument for an animal update. The prompt keeps the key out of shell history, and the cleanup removes it from the process environment.

```powershell
$protectedAssetKey = Read-Host "Protected asset key" -AsSecureString
$protectedAssetKeyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($protectedAssetKey)
try {
  $env:GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($protectedAssetKeyPointer)
  pnpm animal-assets:create-encrypted-archive --bundle=heroes99
  if ($LASTEXITCODE -ne 0) { throw "Archive creation failed." }
} finally {
  Remove-Item Env:GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($protectedAssetKeyPointer)
}
```

The command replaces the selected destination after it has completed all four checks.

- Validate entry names, required files, size limits and source links.
- Encrypt every file payload with AES-256 AE-2.
- Reopen the temporary archive through the production extractor.
- Compare every recovered path and file byte against the selected custody tree.

Check the reported ZIP filename and file count against the inventory you reviewed. An ordinary single-family change should show exactly that one ZIP in `git diff --name-only -- ghost_assets/`. Commit the verified encrypted archive. Both decrypted trees belong under ignored `vendor/`.

ZIP entry names remain visible in the archive directory even though their contents are encrypted. The archive therefore uses repository-relative, normalized asset names and contains no receipts, credentials, private download URLs, or absolute source paths.

## Vercel protected web builds

Add `GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE` as a project-level Sensitive environment variable for both Preview and Production. Use the Vercel dashboard’s interactive secret field or the interactive CLI prompts; do not pipe or echo the value through shell history.

```powershell
vercel env add GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE preview --sensitive
vercel env add GHOST_ASSET_KEY_WHAT_ARE_YOUR_VALUES_MAPACHE production --sensitive
```

Environment-variable changes affect only new deployments. Redeploy Preview and Production after adding or rotating the key. The existing web prebuild runs archive extraction before presentation preparation.

Vercel can keep `apps/web` as its Root Directory and `turbo run build` as its Build Command. `apps/web/turbo.json` extends the existing root build task and declares the private key in the web task’s `env`. Turbo’s strict environment filtering otherwise removes the key before the web prebuild, even when Vercel has it configured. Do not use loose environment mode, blanket pass-through, or a public-prefixed key to work around that boundary.

The key participates in the web build’s cache fingerprint, so unkeyed, keyed, and rotated-key builds have distinct cache identities. The encrypted archive and existing preparation scripts, runner, and runner configuration are explicit root-relative inputs; changing them invalidates the consuming web build. Ordinary web inputs and inherited build dependencies and outputs remain intact. This uses the existing Turbo cache and asset lifecycle, not another workflow.

For a fresh protected deployment, verify the safe extraction and preparation status lines, then open its exact deployment URL and start a battle. Both combatants must load licensed animal images, the selected animal must attack, the other must react, and the next pair must appear. A successful deployment or a test accepting placeholder mode does not prove that licensed assets shipped. Public-source CI intentionally retains the placeholder-compatible path.

Also verify the Hub hero and Dressing Room choices on the protected deployment. The web game acquires the combined Heroes99 and Battle Animals pack, then reads the selected layers locally. Expect zero character-art requests before first paint, one across the cold character journey and zero on a retained return. Saving an appearance must survive reload while Cancel leaves the stored appearance unchanged. The unkeyed source build retains an accessible hero-unavailable presentation without blocking the values game.

## EAS protected native builds

In the Expo project dashboard, create the same project-level variable with Secret visibility. Assign the same value to every EAS environment that will build licensed animals:

- Development for development-client builds;
- Preview for internal preview builds; and
- Production for staging or production store builds.

The current build profiles select those EAS environments according to Expo’s profile defaults. The existing EAS post-install hook extracts the archive before preparing native presentation assets. Do not use an `EXPO_PUBLIC_` variable, and do not place the key in `eas.json`.

## Verification modes

An unkeyed clean clone with no ignored licensed custody is the intentional public-source verification mode. It must finish successfully with typography-only animal presentation and must remove any stale prepared PNG output. On an authorized workstation that already contains verified `vendor/seethingswarm` custody, omitting the key skips archive extraction without deleting that local source, so presentation preparation may still use the licensed animals.

A keyed build is an authorized protected mode. It must fail if the archive is absent, malformed, ambiguously named, unsafe, corrupt, or encrypted with a different key. A successful keyed build extracts into ignored custody, verifies the presentation receipt, and prepares exactly the licensed animal strips selected by the registry.

Use the repository’s standard quality commands after changing the archive or custody tooling:

```powershell
pnpm format
pnpm lint
pnpm test:coverage
pnpm exec turbo run build --filter=@game/web
```

The build command above targets web only. Native exports, EAS builds, and physical-device checks remain separate approved roadmap work. Inspect build logs only for safe extraction and preparation status. The key and private filesystem paths must never appear.

## Rotation and incident response

Rotate both archives and their shared key together.

1. Keep the working archive pair and key available for rollback. Store the new key privately.
2. In an isolated authoring checkout, run the creator once with `--bundle=seethingswarm` and once with `--bundle=heroes99`, using the same new key. Confirm each reported filename and inventory count.
3. In a clean checkout with the candidate pair and no decrypted source trees, run `pnpm animal-assets:extract-and-prepare-presentation` with the new key. Verify both families recover and prepare. If either fails, keep the working pair and deployment settings in service.
4. Commit both verified encrypted candidates together. Coordinate activation of that revision with the matching Vercel and EAS environment values so each protected build uses a matching pair and key.
5. Verify protected and unkeyed modes for the approved release targets before retiring the old key from private records.

Key rotation does not erase older encrypted archives from Git history. If a key may have been exposed, treat every historical archive encrypted with that key as potentially decryptable, preserve incident evidence privately, and reassess distribution with the rights holder before continuing deployment.
