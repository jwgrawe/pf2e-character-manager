# Tauri 2 spike: reputation, security and toolchain proof

Date: 2026-12-17. Spike code: `/tmp/tauri_spike/spike-app` (sandbox, Ubuntu 24.04, 4 vCPU, 15 GB RAM).

## TL;DR

- **Verdict: Tauri 2 is a sound choice.** It is mature: 2.0 stable shipped on 2024-10-02, and the current release is **2.13.1 (2026-12-12)**, with about 60 stable 2.x releases in 26 months. It is widely used (about 114k GitHub stars), is governed by a non-profit (a Programme within The Commons Conservancy), and is MIT/Apache-2.0 licensed. It also has a published third-party security audit of 2.0 (Radically Open Security, 80 person-days, all findings fixed before the RC).
- **Toolchain proven end-to-end in this sandbox:**
  - scaffolded Tauri 2.13 + React 19 + TS + Vite 8;
  - added plugin-fs and plugin-dialog with a deny-by-default capability;
  - picked a folder through the **real GTK folder dialog** (driven with xdotool under Xvfb), wrote a character JSON, listed the folder and read the file back;
  - showed that reads and writes outside the picked folder, and fs commands the capability does not grant, are **denied**;
  - built Linux `.deb` and `.AppImage` packages;
  - **cross-compiled a Windows NSIS installer (1.65 MiB) from Linux** with cargo-xwin.
- **Recommended Windows path:**
  - Day to day: develop with `npm run tauri dev`, on the user's Windows PC or here.
  - Releases: a **GitHub Actions `windows-latest` job using `tauri-apps/tauri-action@v1`**, which builds both NSIS `.exe` and `.msi` natively. A sample is in the spike.
  - The cargo-xwin cross-build works and is a handy fallback or quick check, but it is officially "experimental", cannot produce MSI, and cannot sign with the default flow.
  - Signing is optional for personal use. Free signing later is possible via **SignPath Foundation** (OSS) or the **Microsoft Store (MSIX, free)**.

---

## Part 1 — Reputation & security

### Maturity and governance
| Item | Finding | Source |
|---|---|---|
| 2.0 stable | 2024-10-02 | https://v2.tauri.app/release/tauri/ |
| Latest | 2.13.1 on 2026-12-12; 2.13.0 on 2026-11-28; 2.12.x Sep–Nov 2026; 2.11.x Apr–Jul 2026; 2.10.x Feb–Mar 2026. Minor releases come about every 2–3 months, with frequent patches. | https://v2.tauri.app/release/tauri/ |
| Project history | Initial release June 2020; 1.0 in June 2022 | https://en.wikipedia.org/wiki/Tauri_(software_framework) |
| GitHub | tauri-apps/tauri: ~113.8k stars, ~4.3k forks, dual MIT / Apache-2.0 | https://github.com/tauri-apps/tauri |
| Governance | "A Programme within The Commons Conservancy" (Dutch non-profit). There is an elected Board of 3–7 directors on staggered 2-year terms, plus domains and teams. CrabNebula (a commercial partner) funds core contributors: over 2,870 hours in 2024. | https://v2.tauri.app/about/governance/ , https://v2.tauri.app/blog/tauri-board-elections-and-governance-updates/ , https://v2.tauri.app/blog/tauri-20/ |
| Production users | No official showcase was found in this research pass. The awesome-tauri list is the community index, and adoption claims in blog posts were not verifiable. Treat "notable production users" as **not independently confirmed** here; star count, release cadence and audit funding are the stronger signals. | https://v2.tauri.app/blog/tauri-20/ (refers to awesome-tauri) |

### Independent audit (confirmed from the PDF itself)
- The report is `audits/Radically_Open_Security-v2-report.pdf` in tauri-apps/tauri. It is titled "Penetration Test Report, Tauri 2.0", is V1.0 and Public, and is dated Amsterdam, **7 August 2024**.
  - Link: https://github.com/tauri-apps/tauri/tree/dev/audits
  - The PDF was downloaded and read in this spike.
- **Scope:** Tauri 2.0 core, plugins, mobile support, the new permission model, plus Muda, Wry and Tao. Testing was crystal-box (full source access) on Windows, Linux, macOS, Android and iOS.
- **Timeline and effort:** 2023-11-10 to 2024-08-03. That was 60 days of audit and pentest plus 20 days of retesting, **80 days in total**. Funded by NLnet / NGI.
- **Results:** 11 High, 2 Elevated, 3 Moderate, 5 Low and 2 Info findings. The report states: "**All findings in this report have been resolved in the release candidate of Tauri v2.**" The main themes were:
  - any frame being able to call IPC (TAU2-003);
  - isolation-pattern key leakage on Windows/Android (TAU2-040, -061, -062);
  - FS plugin scope weaknesses: predictable resource IDs, symlink following, scopes merged across windows (TAU2-044, -046, -049);
  - dev-server issues: unencrypted, unauthenticated, directory traversal (TAU2-068, -069, -070).
- Tauri 1.0 had a previous ROS audit in 2022. The project's stated policy is externally funded audits for each major release (https://v2.tauri.app/blog/tauri-20/).

### Security model (what we will rely on)
- **Trust boundary:** the Rust core and plugins have OS access. The frontend in the WebView reaches the system **only via IPC**. See https://v2.tauri.app/security/
- **Capabilities and permissions (ACL):**
  - Every plugin command is denied unless a capability file grants it to a specific window.
  - Scopes (such as allowed paths) narrow permissions further.
  - This was verified in the spike: `plugin:fs|remove` was rejected with *"not allowed by ACL"* because the capability did not grant it.
- **FS scope:**
  - Our capability has **no static path scope**.
  - When the user picks a folder via `plugin-dialog` `open({directory:true, recursive:true})`, the dialog plugin adds that folder to the fs scope at runtime.
  - Everything else is refused: `forbidden path: /etc/hostname` and `forbidden path: /tmp/.../outside-scope.json` were observed.
  - Scope is per-session by default. To remember the folder across restarts, use `tauri-plugin-persisted-scope` (https://v2.tauri.app/plugin/persisted-scope/, all desktop OSes; register after fs). Alternatively, store the root path in app config and call `app.fs_scope().allow_directory(root, true)` at startup, which is more explicit.
- **CSP:**
  - The scaffold ships with `csp: null`.
  - The spike sets a strict CSP (`default-src 'self'; script-src 'self'; ...`) and the production build ran fine with it.
  - Keep a strict CSP. We load no remote content, which is the single biggest mitigation.
- **Isolation pattern:** an optional sandboxed iframe that vets every IPC call. It is not needed for a local-only app with no third-party/remote content.

### Known advisories (GitHub Security Advisories for tauri-apps/tauri; 9 total)
Source: https://github.com/tauri-apps/tauri/security/advisories

| Date | ID | Severity | Summary | Fixed |
|---|---|---|---|---|
| 2026-09-26 | GHSA-w28w-mhc8-qvjv (no CVE) | High (7.6) | Internal channel "fetch" command bypassed the ACL; sequential IDs let one webview steal another webview's large channel responses | 2.11.6+ (2.0.0–2.11.5 affected). Relevant only to multi-webview apps that load untrusted content. |
| 2026-05-06 | GHSA-7gmj-67g7-phm9 / CVE-2026-42184 | Moderate | On Windows/Android, `is_local_url()` checked only the first subdomain label, so `http://app.evil.com` counted as "local" when a custom `app` protocol was registered | 2.11.1+ |
| 2024-05-23 | GHSA-57fm-592m-34r7 / CVE-2024-35222 | Moderate | Remote-origin iframes could reach IPC | 1.6.7 / 2.0.0-beta.19 |
| 2023 and earlier | 6 advisories against 1.x | Low–Moderate | FS scope glob/symlink/dotfile issues, open redirect exposing IPC, updater key leak via a Vite env-var guide | 1.x patches |

**Assessment:** the advisories have been handled transparently through coordinated disclosure, with patched versions and credited reporters. Disclosure goes to security@tauri.app or GitHub private reporting; there is no paid bounty.

None of the 2.x advisories affect a **single-window, local-only** app like ours in a meaningful way. Still, **pin to ≥ 2.13** and keep Cargo deps updated (Dependabot or Renovate plus `cargo audit` in CI).

Ignore dev.to "war story" posts claiming other Tauri 2 CVEs; they could not be corroborated.

### WebView2 on Windows
- Windows 11 ships WebView2. Windows 10 (April 2018 build or later) generally has it via Edge, and it is **evergreen**: it auto-updates, so security patches arrive without us shipping anything. See https://v2.tauri.app/reference/webview-versions/
- Installer options (`bundle.windows.webviewInstallMode`, https://v2.tauri.app/distribute/windows-installer/):

  | Mode | Size added | Notes |
  |---|---|---|
  | `downloadBootstrapper` | 0 MB | Default |
  | `embedBootstrapper` | ~1.8 MB | |
  | `offlineInstaller` | ~127 MB | No internet needed |
  | `fixedVersion` | ~180 MB | We would then own patching, so not recommended |
  | `skip` | 0 MB | |

  For us, keep the default.

### Installers, signing and updates
- **MSI** (WiX v3) can be built **only on Windows**. **NSIS** `-setup.exe` can be built on Windows, or cross-built (experimentally) from Linux/macOS. https://v2.tauri.app/distribute/windows-installer/
- **Code signing** is not required to run. Unsigned downloads show SmartScreen's "Windows protected your PC → More info → Run anyway". Note that **Windows 11 Smart App Control, if enabled, blocks unsigned apps with no override**. Sources: https://v2.tauri.app/distribute/sign/windows/ and Microsoft's comparison at https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options (updated 2026-11-10).

  | Option | Cost | Notes |
  |---|---|---|
  | Microsoft Store, MSIX | Free | Store re-signs; no SmartScreen warnings; free individual developer account |
  | Azure Artifact Signing (formerly Trusted Signing) | ~$9.99/mo | **Individuals: USA/Canada only**; organizations also EU/UK |
  | OV certificate | $150–300/yr | HSM/token required |
  | EV certificate | $400+/yr | **No longer gives instant SmartScreen trust (since 2024)** |
  | SignPath Foundation | Free | For OSS projects; binary must be built from the public repo in CI. https://signpath.org/ |

  - **For personal use:** building on your own PC avoids download-reputation warnings, because there is no Mark-of-the-Web. Unsigned GitHub-release downloads work after "Run anyway".
- **Auto-update:** `tauri-plugin-updater` (https://v2.tauri.app/plugin/updater/).
  - Updates are verified by a mandatory Tauri signature (a minisign-style keypair from `tauri signer generate`). This is separate from Authenticode and cannot be disabled.
  - It supports a static `latest.json` on GitHub Releases, which tauri-action generates (`uploadUpdaterJson`).
  - Windows install modes: passive (default), basicUi, quiet.

### Tauri vs Electron (brief)
| | Tauri 2 | Electron |
|---|---|---|
| Engine | OS WebView: WebView2/Chromium (Win), WKWebView/Safari (macOS), WebKitGTK (Linux) | Bundled Chromium + Node.js, identical on every OS |
| Backend | Rust (memory-safe); deny-by-default ACL and scopes | Node.js main process; secure defaults (contextIsolation, sandbox) but broad Node power if misconfigured |
| Engine patching | The OS patches the WebView (Win/macOS); Linux depends on the distro | The app must ship a new Electron to get Chromium fixes |
| Size (measured here) | NSIS installer **1.65 MiB**, exe 4.8 MB; Linux .deb 2.1 MiB | Hello-world installers are typically ~80+ MB and RAM use is higher (informal benchmarks: https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4) |
| Maturity | 2.x stable for 2 years; smaller ecosystem | Since 2013; huge ecosystem (VS Code, Slack, etc.) |
| Build | Rust compile: slow cold builds, big `target/` | Fast JS-only builds |

### Real drawbacks and risks
1. **Cross-engine differences.** Windows uses Chromium (WebView2), macOS uses Safari's WebKit (tied to the OS version) and Linux uses WebKitGTK (tied to the distro version).
   - CSS and JS features must be checked against Safari/WebKit if macOS or Linux matter.
   - The spike's WebKitGTK reported a Safari 605 UA (`Version/60.5`).
   - Mitigation: stick to widely supported features, and test on Windows primarily.
2. **Linux WebKitGTK quirks.**
   - NVIDIA plus the DMABUF renderer can give blank or white windows, flicker, or Wayland "Error 71".
   - Workarounds: `__NV_DISABLE_EXPLICIT_SYNC=1` or `WEBKIT_DISABLE_DMABUF_RENDERER=1` (https://v2.tauri.app/develop/debug/linux-graphics/, tauri#9394).
   - WebKitGTK is generally slower than Chromium for heavy DOM work.
   - The AppImage is large (77 MiB) because it bundles WebKitGTK.
3. **macOS.** Distributing without a $99/yr Apple Developer account means Gatekeeper override steps. WKWebView is older on old macOS.
4. **Rust in the stack.**
   - Cold builds are slow: 2m42s debug and 5m17s release on 4 cores. Incremental debug rebuilds take **5 s**.
   - Disk use is large (see below).
   - We need almost no custom Rust code, because the fs and dialog plugins cover file I/O, so the engine stays pure TS.
5. **Windows cross-compilation is "experimental"** (no MSI, no default signing). Use CI for real releases.
6. **The dev server had audit findings** (unauthenticated, traversal). These were fixed, but don't expose `tauri dev` on untrusted networks.

---

## Part 2 — Toolchain proof (this sandbox)

### What was built
- **Scaffold.** `npm create tauri-app@latest -- spike-app --template react-ts --manager npm --identifier dev.pf2e.spike --yes` took 1.4 s and gave:
  - tauri-cli 2.13.1, @tauri-apps/api 2.13.0, plugin-fs 2.8.0, plugin-dialog 2.9.0;
  - React 19, Vite 8, TypeScript 6;
  - Rust 1.97.0, edition 2024.
- **Plugins.** `npm run tauri add fs` and `npm run tauri add dialog` were used, then the default permissions were replaced with a minimal capability. `src-tauri/capabilities/default.json` now grants:
  - `core:default`
  - `dialog:allow-open`
  - `fs:allow-read-text-file`, `fs:allow-write-text-file`, `fs:allow-read-dir`, `fs:allow-exists`, `fs:allow-mkdir`
  - and **no static paths**.
- **`src/App.tsx`:**
  - "Choose data folder…" calls `open({directory:true, recursive:true})`.
  - "Save test character & list" creates `characters/`, writes `test-kobold.json`, `readDir`s the folder and reads the file back.
  - There is an automated self-test path for headless verification.
- **`src-tauri/src/lib.rs`:**
  - test-only hooks driven by `SPIKE_AUTOTEST_DIR`, which call `fs_scope().allow_directory(dir, true)`, the same call the dialog makes;
  - an `autotest_report` command.
- **`tauri.conf.json`:** strict CSP; bundle targets deb/appimage/nsis/msi.

### Results
- **Automated run** (release binary, Xvfb, WebKitGTK 2.52.6):
  ```
  AUTOTEST_REPORT {"inScope":{"ok":true,"files":["test-kobold.json"],"roundTrip":true},
   "outOfScopeWrite":"denied: forbidden path: /tmp/tauri_spike/outside-scope.json",
   "outOfScopeRead":"denied: forbidden path: /etc/hostname",
   "unGrantedCommand":"denied: Command plugin:fs|remove not allowed by ACL"}
  ```
- **Real dialog run** (`/tmp/tauri_spike/gui_test/run.sh`): xdotool clicks the button, the GTK folder chooser opens, the script types `/tmp/tauri_spike/userdata2/` and clicks Open, then clicks Save.
  - The file was written.
  - The UI shows "Wrote …/characters/test-kobold.json; folder contains: test-kobold.json; read back: Test Kobold (level 3)".
  - Screenshots: `/tmp/tauri_spike/gui_test/0*.png`.

### Timings (4 vCPU)
| Step | Time |
|---|---|
| apt deps (`libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev` + `nsis lld llvm clang`) | 25 s |
| npm install | 9.5 s |
| Vite production build | 0.2–1.9 s |
| Cold `cargo build` (debug) | 2 m 42 s |
| Incremental debug rebuild (touch lib.rs) | **5 s** |
| `tauri build --bundles deb,appimage` (release: LTO, codegen-units=1) | 6 m 41 s total, of which Rust compile was 5 m 17 s |
| `rustup target add x86_64-pc-windows-msvc` + `cargo install --locked cargo-xwin` (v0.25.0) | 3 m 19 s |
| Windows cross-build `tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis` | 5 m 20 s, including a first-time MSVC CRT/SDK download of 2 m 1 s |

### Sizes
| Artifact | Size |
|---|---|
| Linux release binary | 5.2 MB |
| `.deb` | 2.1 MiB |
| `.AppImage` | 77 MiB (bundles WebKitGTK) |
| Windows `spike-app.exe` (PE32+ GUI x86-64) | 4.8 MB |
| **NSIS installer `PF2e Spike_0.1.0_x64-setup.exe`** | **1.65 MiB** |
| Frontend JS bundle | 223 kB (70 kB gzip) |

### Disk usage
| Item | Size |
|---|---|
| `src-tauri/target` total | 5.7 GB (debug 3.4 GB, release 1.8 GB, windows-msvc 0.7 GB) |
| `~/.cache/cargo-xwin` (MSVC CRT + Windows SDK) | 1.2 GB |
| `~/.rustup` | 736 MB |
| `~/.cargo/registry` | 613 MB |
| node_modules | 150 MB |

Budget **about 8–10 GB** for a full dev setup.

### Windows cross-compile notes
- Prerequisites:
  - Ubuntu `nsis` 3.09, `lld`, `llvm` (for `llvm-rc`), `clang`;
  - a `clang-cl` symlink: `ln -s /usr/bin/clang-cl-18 /usr/local/bin/clang-cl`, because Ubuntu only ships `clang-cl-18`.
- Tauri downloaded `nsis_tauri_utils.zip` from GitHub (hash-validated).
- The linker warnings about missing MSVC PDBs (LNK4099) are harmless.
- Signing was skipped automatically ("only supported on Windows hosts unless `signCommand`").
- cargo-xwin downloads Microsoft's CRT and SDK, which are covered by Microsoft's license terms. That is fine for personal use, but it is another reason to prefer the Windows CI runner for releases.
- **Not done:** the cross-built installer was **not executed on Windows**. There is no Windows/Wine here, and WebView2 under Wine is unreliable. The first real run should happen on the user's PC or in CI.

### Recommended Windows build and distribution path
1. **Development:** Rust + Node on the user's Windows PC (`rustup`, MSVC Build Tools; WebView2 is already present). `npm run tauri dev` gives hot reload. Linux/macOS work the same way.
2. **CI and releases:**
   - `/tmp/tauri_spike/spike-app/.github/workflows/build-windows.yml` runs on `windows-latest` with `tauri-apps/tauri-action@v1`.
   - On every push/PR it builds NSIS + MSI and uploads them as workflow artifacts.
   - On a `v*` tag it creates a draft GitHub Release.
   - Linux/macOS matrix entries are included but commented out.
   - Updater-key env vars are stubbed for later.
3. **Fallback/quick check:** the cargo-xwin NSIS cross-build from Linux (proven here).
4. **Signing:** none at first (personal use). If the project is published as OSS, apply to SignPath Foundation (free), or ship an MSIX via the Microsoft Store (free).
5. **Updates:** add `tauri-plugin-updater` with GitHub Releases `latest.json` once there are other users.
