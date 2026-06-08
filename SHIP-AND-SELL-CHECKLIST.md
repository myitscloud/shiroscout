# Ship & Sell Your Software — A Beginner's Checklist

From "it runs on my machine" to "people pay for it and download it." This is the broad map.
You don't do these all at once — work top to bottom, and don't let the size scare you. Each
section is a milestone, not a single day.

Legend:  [ ] = to do   ⭐ = do this before you take a single dollar   🔒 = security/legal critical

---

## 1. Business & Legal Foundation (do early, it's boring but blocking)

- [ ] ⭐ Decide your business structure (sole proprietor vs LLC). An LLC separates your
      personal assets from the business — strongly worth it once you're charging money,
      ESPECIALLY for a disk-wiping tool where a bug could destroy someone's data.
- [ ] ⭐ Get an EIN (free from the IRS) if you form an LLC.
- [ ] ⭐ Open a separate business bank account. Never mix personal and business money.
- [ ] 🔒 Write an **EULA** (End User License Agreement) — what buyers can/can't do with the software.
- [ ] 🔒 Write a **Privacy Policy** — required if you collect ANY user data (emails, payment, telemetry).
- [ ] 🔒 Write **Terms of Service** for your website.
- [ ] 🔒 Add a **liability disclaimer** — critical for a data-destruction tool. State clearly the
      software is provided "as is" and the limits of your liability for data loss.
- [ ] Decide refund policy and put it in writing.
- [ ] Note: you don't need a lawyer to start — there are reputable EULA/privacy generators —
      but have a lawyer review before serious revenue, especially given the data-loss risk.

---

## 2. The Product Itself (feature + tier readiness)

- [ ] Define exactly what's in each tier: **Free / Pro / Enterprise**. Write the feature
      matrix on one page (which features unlock at which tier).
- [ ] Make sure the core product is genuinely stable. A paid product that crashes gets refunds
      and bad reviews faster than a free one.
- [ ] Build the **tier-gating system** (see Section 3 — this is the technical heart of selling tiers).
- [ ] Add the **payment / upgrade flow** inside or alongside the app (the section you're missing now).
- [ ] Add a clear "what tier am I on / upgrade" screen in the app.
- [ ] Handle the offline case: how does the app behave for a paid user with no internet?
      (You already flagged offline/air-gapped paths for Wisk-Wipe — this matters here too.)

---

## 3. Licensing & Tier Unlocking (how "buying" turns into "unlocked")

This is the part most beginners underestimate. Conceptually:

- [ ] Decide your licensing model:
      - **License key** — user buys, gets a key, enters it in the app to unlock.
      - **Account/login** — user logs in, the app checks their tier from your server.
      - (Subscriptions usually need the account model so you can revoke when they stop paying.)
- [ ] Decide build vs buy for license management:
      - **Buy (recommended for a beginner):** a licensing service handles key generation,
        validation, activation limits, and revocation for you. (Common options: Keygen,
        Cryptolens, LemonSqueezy's built-in licensing, Paddle's. Verify current pricing/fit.)
      - **Build:** you write the key-generation + validation server yourself. More control,
        much more work and more ways to get the security wrong.
- [ ] 🔒 Validate licenses **server-side**, not just in the app. Anything checked only on the
      client can be cracked. The app asks your server "is this key valid and what tier?"
- [ ] Implement **tier gating**: features check the validated tier before running. Free tier
      features always work; Pro/Enterprise features check entitlement first.
- [ ] Decide activation limits (how many machines per license) and how transfers/deactivations work.
- [ ] Plan for grace periods and clear error messages ("your license expired," not a crash).

---

## 4. Payments (taking money safely)

- [ ] Choose a payment approach. Two beginner-friendly categories:
      - **Merchant of Record (MoR)** — e.g. Paddle, LemonSqueezy. They handle sales tax/VAT
        worldwide FOR you. Hugely less headache for a solo dev selling globally. Slightly
        higher fees, very much worth it at the start.
      - **Direct processor** — e.g. Stripe. Lower fees, but YOU are responsible for collecting
        and remitting sales tax/VAT in every jurisdiction. That's a real burden solo.
      - For a beginner selling worldwide, an MoR is usually the right first choice.
- [ ] Decide pricing: one-time flat fee vs subscription (or both — e.g. Pro one-time, Enterprise subscription).
- [ ] 🔒 NEVER handle raw credit-card data yourself. Always use the processor's hosted checkout.
- [ ] Wire up the flow: purchase → processor confirms → license key issued / account upgraded.
      (A webhook from the processor tells your system "payment succeeded, activate them.")
- [ ] Test the full purchase with the processor's test/sandbox mode before going live.
- [ ] Set up automated receipts/invoices (most processors do this for you).
- [ ] Plan subscription edge cases: failed payment, cancellation, downgrade, renewal.

---

## 5. Code Signing & Certificates (trust on the user's machine) 🔒

- [ ] ⭐ Buy a **code-signing certificate** before public distribution. Without it, Windows
      shows scary "Unknown Publisher" warnings — fatal for a security tool people must trust.
      - Standard **OV** certificate: cheaper, but new ones may still show SmartScreen warnings
        until reputation builds.
      - **EV** certificate: more expensive and more verification, but gives instant SmartScreen
        trust. For a disk-wiping tool, the extra trust is worth strong consideration.
- [ ] Configure signing in your Tauri build (and in the release pipeline) so every installer is signed.
- [ ] If you do auto-updates, set up the updater signing keys too.
- [ ] (Mac later, if you expand: Apple Developer account + notarization is the equivalent.)

---

## 6. GitHub — Repo, CI/CD, Releases

- [ ] Decide repo visibility. A commercial product is usually **private**. (You can keep parts
      open-source if you choose, but the paid code typically stays private.)
- [ ] ⭐ CI green: your `ci.yml` passes (builds + tests) on every push.
- [ ] Release pipeline works: pushing a `v*` tag builds and publishes the installer.
- [ ] 🔒 Store secrets in **GitHub Secrets**, never in code: signing cert/password, any API keys,
      license-server keys. (Repo → Settings → Secrets and variables → Actions.)
- [ ] Add the signing cert to the release workflow via secrets so released builds are signed.
- [ ] Tag a real version and confirm a signed installer lands in GitHub Releases.
- [ ] Turn on Dependabot (free) so dependency security updates are flagged automatically.

---

## 7. Distribution — Your Website & Stores

### Your own website (do this first — you control it, no store cut)
- [ ] Landing page: what it does, the tier/pricing table, screenshots, download button.
- [ ] Checkout (from Section 4) integrated.
- [ ] License delivery: after purchase, the key/account is emailed/shown automatically.
- [ ] Download hosting: where the installer file lives for download (can be GitHub Releases,
      cloud storage, or your MoR's delivery).
- [ ] A simple "my account / my license / re-download" area for customers.
- [ ] Support contact (even just an email) and basic docs/FAQ.

### Microsoft Store (add later — wider reach, but rules + a cut)
- [ ] Register for a **Microsoft Partner Center** developer account (one-time fee).
- [ ] Package the app to Store requirements (MSIX packaging for Tauri apps).
- [ ] Pass Microsoft's **certification** (they test/scan your app — plan for review time).
- [ ] Decide how Store purchases reconcile with your own licensing (avoid double-charging or
      conflicting entitlements between web buyers and Store buyers).
- [ ] Note: a security/disk-wipe tool may get extra scrutiny in store review — read their
      policies on system-level tools carefully before building the submission.

### Other marketplaces (later)
- [ ] Research fit per marketplace; each has its own packaging, review, and revenue-share rules.

---

## 8. Security, Trust & Support (especially for a data-destruction tool) 🔒

- [ ] 🔒 Independent testing/QA of the destructive features. For Wisk-Wipe specifically, wrong
      behavior = permanent data loss = lawsuits + reputation death. Test exhaustively.
- [ ] 🔒 Clear, repeated confirmations before destructive actions in the UI.
- [ ] Your tamper-evident certificate/audit features documented for buyers (a selling point).
- [ ] A way to receive and respond to security reports.
- [ ] A support channel and expected response time.
- [ ] A changelog / release notes for each version so users know what changed.

---

## 9. Pre-Launch Dress Rehearsal

- [ ] Buy your own product end-to-end in the processor's TEST mode: pay → get key → install
      signed build → activate → confirm correct tier unlocks → confirm wrong tier stays locked.
- [ ] Test on a clean Windows machine (not your dev box) so you catch "works on my machine" gaps.
- [ ] Test the free tier, each paid tier, an expired license, and an invalid key.
- [ ] Confirm refunds and cancellations work the way your policy says.
- [ ] Re-read your EULA/privacy/disclaimer one more time.

---

## 10. Launch & After

- [ ] Switch the payment processor from test/sandbox to LIVE.
- [ ] Publish the website. Make the first real purchase yourself to confirm live flow.
- [ ] Announce (your channels, relevant communities — without spamming).
- [ ] Monitor: payments landing, licenses activating, error reports.
- [ ] Keep CI green and ship updates via tagged releases.
- [ ] Track refunds/chargebacks and support volume; fix the top pain points first.

---

## The honest beginner priority order

If this list feels huge, do it in THIS order and ignore the rest until you reach it:

1. Business entity + the legal docs (EULA, privacy, disclaimer). ⭐🔒
2. Finish tier-gating + licensing (server-side validation). 🔒
3. Payments via a Merchant of Record (lets you sell worldwide without tax nightmares). ⭐
4. Code-signing certificate (so people trust the installer). ⭐🔒
5. Your own website with checkout + license delivery + download.
6. Exhaustive testing of the destructive features on a clean machine. 🔒
7. Launch from your own site.
8. ONLY THEN consider Microsoft Store / other marketplaces.

Stores and marketplaces are an amplifier, not a starting point. Get the loop working on your
own site first — you keep more money and control, and you learn the whole flow before adding
a store's rules on top.

---

## A note specific to YOU

Two of these matter extra for a disk-wiping product and deserve real attention, not a checkbox:
- **Liability/legal** — you are shipping software whose entire job is irreversible deletion.
  The disclaimer and entity protection aren't bureaucracy; they're the difference between a
  bad day and a ruinous one if something goes wrong.
- **Code signing + trust** — your buyers are trusting you with their disks. An unsigned
  "unknown publisher" installer undercuts the exact trust your product is selling. Sign it.

This is not legal or financial advice — for the entity, tax, and liability pieces, confirm
the specifics with a qualified professional in your area before you launch.
