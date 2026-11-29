# Roadmap

1. **Phase 1 — Audit & Plan**: Decompose remaining polish, edge-case bug fixes, and QA gates.
2. **Phase 2 — Core Fixes (`src/game.js`)**: Fix stuck input/toast/blur edge cases and rebuild `index.html`.
3. **Phase 3 — Showcase Polish (`showcase.html`)**: Add live predicted trajectory to sandbox and refine chapter bar layout.
4. **Phase 4 — Verification Gate**: Run `node tools/solve.js`, `python3 build.py`, and headless Chrome E2E checks (0 console errors, drag-launch, pause, restart, persistence, showcase).
5. **Phase 5 — Ship**: Commit polished state to `main`.
