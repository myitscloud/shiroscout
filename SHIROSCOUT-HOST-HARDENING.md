# ShiroScout Host-Level Hardening & Software Attestation
> **Document:** Complementary to `SHIROSCOUT-SECURITY-MEASURES.md`  
> **Version:** 1.0.0  
> **Last updated:** 2026-05-29  
> **Purpose:** Ensure the ShiroScout binary can only run on authorized IT technician workstations, even if an attacker copies the executable to another machine.

---

## Table of Contents
1. [Deployment Context](#deployment-context)
2. [Environment Attestation (Am I where I belong?)](#environment-attestation-am-i-where-i-belong)
3. [Windows DPAPI — Encrypted Secret Storage](#windows-dpapi--encrypted-secret-storage)
4. [TPM-Backed Security](#tpm-backed-security)
5. [Code Signing & Application Whitelisting (WDAC)](#code-signing--application-whitelisting-wdac)
6. [Software License Keys & Activation Tokens](#software-license-keys--activation-tokens)
7. [Implementation Roadmap](#implementation-roadmap)
8. [Roundtable Q&A Extension](#roundtable-qa-extension)

---

## Deployment Context

Per the project lead (Roundtable Q1), ShiroScout is deployed to:
- **Individual IT technician workstations** — not a single server
- **Domain-joined machines** managed via AD/Group Policy
- **Technicians may also use it on remote machines** via RDP and PS Remoting

This means host-level hardening must work **per-machine** — each technician workstation independently verifies it is authorized to run ShiroScout. There is no central "app server" to protect; every endpoint is a potential target if the binary is copied or the webview is compromised.

---

## Environment Attestation (Am I where I belong?)

Instead of relying on a standard serial number that can be copied and pasted, the Rust backend performs an **environment fingerprint check** on startup. If the fingerprint doesn't match the expected value, the app refuses to execute any PowerShell commands.

### How It Works

| Step | Description |
|------|-------------|
| 1. **Hardware Binding** | Read the host machine's unique identifiers: Motherboard UUID (`Win32_ComputerSystemProduct.UUID`), CPU Serial, or primary NIC MAC address |
| 2. **Domain Binding** | Include the AD domain SID (`Win32_ComputerSystem.Domain`) so a workstation in a different domain or workgroup is rejected |
| 3. **Cryptographic Hash** | Combine the identifiers, SHA-256 hash them, compare against the expected value stored via DPAPI (see Section 2) |
| 4. **Fail-Closed** | If the hash doesn't match → app locks down immediately, displays "Unauthorized machine" and refuses all PS execution |

### Implementation (Rust reference)

```rust
use std::process::Command;

fn get_machine_uuid() -> Option<String> {
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command",
            "(Get-CimInstance Win32_ComputerSystemProduct).UUID"])
        .output().ok()?;
    Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn get_domain_sid() -> Option<String> {
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command",
            "(Get-ADDomain).DomainSID"])
        .output().ok()?;
    Some(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn attest_environment() -> Result<(), &'static str> {
    let uuid = get_machine_uuid().ok_or("Could not read machine UUID")?;
    let domain = get_domain_sid().ok_or("Could not determine domain SID")?;
    let fingerprint = format!("{}:{}", uuid, domain);
    let hash = sha256::digest(fingerprint.as_bytes());
    // Compare against DPAPI-stored expected hash...
    // If mismatch → abort with "Unauthorized machine"
    Ok(())
}
```

**Key benefit:** If someone copies the ShiroScout binary to a personal laptop or unauthorized server, the hardware UUID is different, the domain SID doesn't match, the hash fails, and the app won't run.

---

## Windows DPAPI — Encrypted Secret Storage

Windows DPAPI (Data Protection API) encrypts data using keys tied to the **specific machine** and the **specific user account** running the process. No plaintext key exists in source code or config files.

### How It Works

| Step | Description |
|------|-------------|
| 1. **Encrypt at install** | During deployment (via SCCM/Intune/MSI installer), generate a "secret key" or store the environment fingerprint. Encrypt it with DPAPI and save as a binary blob. |
| 2. **Decrypt at runtime** | On app startup, ask Windows DPAPI to decrypt the blob. No key management needed — Windows handles it. |
| 3. **Cross-machine failure** | If the encrypted blob is copied to another machine, DPAPI **cannot decrypt it** because the underlying machine key is different. |
| 4. **Cross-user failure** | Even on the same machine, a different Windows user account (or SYSTEM) cannot decrypt a blob encrypted for the technician's user account unless `CRYPTPROTECT_LOCAL_MACHINE` flag is used. |

### Why This Matters for ShiroScout

Currently, SMTP passwords and AI API keys are stored via:
- **API key:** ✅ OS keyring (`keyring` crate) — good
- **SMTP password:** ⚠️ Plaintext in `config.json` — needs migration (issue #99)
- **Environment validation secret:** ❌ Does not exist yet

DPAPI gives us a **zero-infrastructure** way to store the attestation secret without adding a new dependency.

---

## TPM-Backed Security

Modern enterprise workstations (2018+) include a TPM 2.0 chip. The TPM can be used as a **hardware root of trust** — cryptographic keys physically sealed inside the chip that cannot be extracted.

### How It Works

| Step | Description |
|------|-------------|
| 1. **Key generation** | Generate an RSA or ECC key pair where the private key is sealed inside the TPM |
| 2. **Sealing** | The key is sealed to a specific Platform Configuration Register (PCR) state — only unlocks if the machine's boot chain hasn't changed (no rootkits, no tampered firmware) |
| 3. **Challenge-response** | Before executing high-risk PS commands, the Rust backend sends a random challenge to the TPM; the TPM signs it and returns the signature |
| 4. **Verification** | The app verifies the signature using the public key — proves the app is running on the correct hardware with a trusted boot state |

### When to Use TPM vs DPAPI

| Scenario | Recommended |
|----------|-------------|
| General app launch validation | DPAPI (simpler, no special hardware) |
| High-security enviroments (finance, defense, healthcare) | TPM + PCR sealing |
| Multi-user workstations (shared technician accounts) | DPAPI with `LOCAL_MACHINE` scope |
| Remote desktop / jump box scenarios | TPM preferred (survives user context changes) |

---

## Code Signing & Application Whitelisting (WDAC)

To prevent tampered or replaced binaries from running, use Windows Defender Application Control (WDAC) to enforce that only signed ShiroScout executables and PowerShell scripts can execute on the host.

### How It Works

| Step | Description |
|------|-------------|
| 1. **Sign the binary** | Use a code-signing certificate (internal corporate CA or commercial) to sign `shiroscout.exe` and bundled PS scripts |
| 2. **Deploy WDAC policy** | Via Group Policy or Intune, push a WDAC policy to IT technician workstations: "Only allow executables signed by `CN=ShiroScout Signing, O=Corp`" |
| 3. **Runtime enforcement** | Windows kernel enforces the policy — if an attacker replaces `shiroscout.exe` with a modified version (or drops a malicious `.dll`), Windows blocks execution |

### Tauri-specific considerations

- `src-tauri/tauri.conf.json` already has `"identifier": "com.shiroscout.app"` — this can be used in WDAC rules
- The `.msi` installer produced by `cargo tauri build` can include the signing step in CI
- Third-party dependencies (Rust crates, npm packages) are compiled into the binary — only the final executable needs signing, not each dependency

---

## Software License Keys & Activation Tokens

For environments where app distribution needs to be controlled (e.g., "only 50 licensed technicians"), implement an asymmetric activation token system.

### How It Works

| Step | Description |
|------|-------------|
| 1. **Key pair generation** | Team generates a public/private key pair (e.g., Ed25519). Private key stays on a secured build machine. |
| 2. **Token creation** | For each authorized machine, create a signed token: `{machine_name, domain_sid, expiry_date, technician_count}` signed by the private key |
| 3. **Token distribution** | Embed the signed token in the MSI installer or push via SCCM/Intune |
| 4. **Runtime verification** | Rust backend uses the public key to verify the token's signature, checks `machine_name` matches the local hostname, checks expiry date |
| 5. **Offline validation** | No internet required — all validation is mathematical (asymmetric cryptography). Works on air-gapped networks. |

**Key benefit over serial numbers:** Cannot be reverse-engineered. The validation relies on cryptography, not a simple string comparison. An attacker who decompiles the Rust binary finds only the **public key**, which cannot generate valid tokens.

---

## Implementation Roadmap

| Phase | Task | Priority | Effort |
|-------|------|----------|--------|
| **Phase 1 (now)** | DPAPI-based SMTP password storage (migrate from plaintext `config.json`) | HIGH | Small |
| **Phase 1 (now)** | Environment attestation on startup (UUID + domain SID hash) | HIGH | Medium |
| **Phase 2** | Code signing pipeline (CI/GitHub Actions integration) | MEDIUM | Medium |
| **Phase 2** | WDAC policy template for Group Policy deployment | MEDIUM | Small |
| **Phase 3** | TPM challenge-response for high-security deployments | LOW | Large |
| **Phase 3** | Asymmetric license/activation token system | LOW | Medium |

---

## Roundtable Q&A Extension

### Q11: Should we implement host-level attestation before GA release?

**Answer:** *(Pending roundtable discussion)*

**Arguments for YES:**
- The app executes arbitrary PowerShell with `-ExecutionPolicy Bypass` — if it falls into the wrong hands, it's a weapon.
- DPAPI + environment fingerprint costs zero dollars and uses built-in Windows features.
- Enterprise customers will ask "how do you prevent unauthorized machines from running this?"

**Arguments for NO:**
- Adds deployment complexity — each workstation needs an enrollment step.
- For Phase 1 (workgroup/standalone), technicians may be testing on lab machines that change hardware frequently.
- Could wait until Phase 2 (domain tools) when AD infrastructure is available for centralized token distribution.

**Recommendation:** Implement DPAPI-based environment attestation as part of Phase 2 (domain tools). Phase 1 workgroup mode can skip it. Document the plan in `SHIROSCOUT-SECURITY-MEASURES.md` now so enterprise evaluators know it's on the roadmap.

---

### Q12: Deployment method for attestation secrets?

**Answer:** *(Depends on Q6 — deployment method)*

| If deployed via... | Secret distribution method |
|--------------------|---------------------------|
| **SCCM/Intune** | Push encrypted DPAPI blob + signed activation token as part of the MSI package |
| **Manual MSI** | Technician enters activation token during installation; installer generates DPAPI-bound secret locally |
| **winget** | Token embedded in manifest or fetched from internal artifact server |

---

> **Document version:** 1.0.0 | **Last updated:** 2026-05-29 | **Companion to:** `SHIROSCOUT-SECURITY-MEASURES.md`