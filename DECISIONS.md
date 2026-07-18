
## 2026-07-18: Project Restoration
- **Context:** The project was corrupted by Python scripts (ix.py, ix2.py, ix3.py) that performed aggressive global search-and-replace operations across the Rust codebase, breaking the build.
- **Decision:** The human owner authorized a hard reset to the last known working commit (16f032c from 2026-07-06). The corrupted commits (00527d, 97981ad, b0baa1) were discarded from the main branch.
- **Action:** Ran git reset --hard 16f032c and force-pushed to origin/main. Created a backup branch ackup/restored-working-state-2026-07-18-pre-corruption to preserve this clean state.
