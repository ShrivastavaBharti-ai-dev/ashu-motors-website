/**
 * OWNER: A2. Lazy 3D loader for the hero.
 * Contract: must NOT import three statically. Load ./scene/* with dynamic import() on the first
 * scroll/pointer/touch/key event, or 3 s after `load` on (pointer:fine). Respect the device gate.
 * Read window.__ashuHero (heroState) every frame. Emit ashu:3d-progress / ashu:3d-ready / ashu:3d-failed.
 */
export {};
