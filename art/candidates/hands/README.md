# Hand Asset Candidates (After Hours Realism Pass)

This directory stores evaluation metadata, candidate manifests, and research findings for realistic first-person hands/arms to support the "After Hours" physical realism upgrade.

Per `docs/TEAM-COORDINATION.md` and `docs/OPUS-GEMINI-CONTINUATION.md`, Codex reserves hand anatomy, retargeting, and final asset selection. The live default remains the stylized procedural hand rig (`src/v3/desktop/seatedHands.js`).

---

## 1. Explicit Retraction: DJMaesen `FP arms` (Historical Correction)

> [!WARNING]
> **Retraction of Bare-Hands Claim (2026-09-20)**:  
> The previous Gemini candidate report (`docs/reviews/GEMINI-HAND-ASSETS.md`) claimed that DJMaesen's `FP arms` featured "bare hands and forearms", "zero tactical gear, sleeves, or gloves", and "exposed wrist anatomy".  
> **These claims were factually incorrect.**  
> Direct texture atlas inspection (`fparmsColor.png`) and Codex room renders confirm that the model depicts **fingerless leather gloves** (with stitched seams, palm padding, and wrist straps) and **fabric sleeves**. Only the exposed fingers themselves are bare skin.  
> The retargeted asset in `art/after-hours/authored-hands/` is an opt-in comparison prototype (`?hands=authored`), NOT an approved bare-hand replacement.

---

## 2. Verified Genuinely BARE Hand & Forearm Candidates

The following two candidates have been researched, visually inspected via rendered previews and API metadata, and verified to be **100% genuinely BARE skin** (no gloves, no sleeves, no cuffs, no military gear):

### Candidate A: BAMEN (`bamenwo05`) — `FREE GameReady [FPS Female Arms]` (Top Recommended)

- **Title**: `FREE GameReady [FPS Female Arms]`
- **Author**: BAMEN ([@bamenwo05](https://sketchfab.com/bamenwo05))
- **Source URL**: `https://sketchfab.com/3d-models/free-gameready-fps-female-arms-007f5dd998ad4376943ed6fb3dfa2e15`
- **Sketchfab Model UID**: `007f5dd998ad4376943ed6fb3dfa2e15`
- **License**: Creative Commons Attribution 4.0 International (**CC BY 4.0**) — Commercial OK, derivatives OK, no copyleft.
- **Topology**: 38,800 faces (clean quad-topology), 19,474 vertices.
- **Textures**: Full 4K PBR texture set (BaseColor, Roughness, Normal).
- **Armature & Rig**: Complete FPS skeleton included with example poses, ready for animation/retargeting.
- **Visual Inspection Proof**: Inspected preview image confirms seamless biological bare skin from fingertips across palms, wrists, forearms, and elbows to the upper arm. Natural fingernails, palm creases, and knuckle definition. **Zero gloves, zero cloth cuffs, zero wristbands.**
- **Downscale / WebGL Suitability**: Clean quad structure allows easy decimation to ~10k triangles in Blender; textures can be downscaled to 1K/2K.

### Candidate B: mrgyarmati (`mrgyarmati`) — `Rigged Arms` (Lightweight Alternative)

- **Title**: `Rigged Arms`
- **Author**: mrgyarmati ([@mrgyarmati](https://sketchfab.com/mrgyarmati))
- **Source URL**: `https://sketchfab.com/3d-models/rigged-arms-76f4c7ae0b3e4cf9a57613ab991fad06`
- **Sketchfab Model UID**: `76f4c7ae0b3e4cf9a57613ab991fad06`
- **License**: Creative Commons Attribution 4.0 International (**CC BY 4.0**) — Commercial OK, derivatives OK, no copyleft.
- **Topology**: 8,236 faces, 4,142 vertices. Highly optimized and budget-friendly for WebGL.
- **Textures**: 2K texture maps.
- **Armature & Rig**: Rigged armature with basic FPS arm/finger controls.
- **Visual Inspection Proof**: Inspected preview image confirms **100% bare arms and hands** extending past the elbow to the mid-bicep. Relaxed open-palm bind pose. **Zero gloves, zero sleeves, zero clothing.**

---

## 3. Candidate Comparison Matrix

| Candidate | Creator | License | Topology (Faces / Verts) | Textures | Anatomy / Aesthetic | Suitability Verdict |
|---|---|---|---|---|---|---|
| **FREE GameReady [FPS Female Arms]** | BAMEN (`bamenwo05`) | **CC BY 4.0** | 38,800 / 19,474 | 4K PBR (Color, Rough, Norm) | 100% genuine bare skin, fingernails, knuckles, bare forearms to bicep | **TOP CANDIDATE (Owner Download Recommended)** |
| **Rigged Arms** | mrgyarmati | **CC BY 4.0** | 8,236 / 4,142 | 2K maps | 100% genuine bare skin, lightweight, bare forearms to bicep | **LIGHTWEIGHT BACKUP** |
| **FP arms** (Acquired) | DJMaesen (`bumstrum`) | **CC BY 4.0** | 9,860 / 4,982 | 4K PBR | Fingerless leather gloves + cloth sleeves; exposed fingertips only | Opt-in prototype only (`?hands=authored`); not bare hands |
| **FREE [FPS Arms] GameReady** | BAMEN (`bamenwo05`) | CC BY 4.0 | 13,728 / 6,942 | 1K PBR | Fingerless tactical combat gloves + camo sleeves | Rejected (Tactical gear / gloves) |
| **Hand for VR** | FFeller | CC BY 4.0 | 9,286 / 4,645 | PBR for UE4 | Bare hand, but wrist stub only (no forearm) | Rejected (Lacks forearm geometry) |
| **Free Pack - VR Hands** | PolyOne Studio | CC BY 4.0 | 3,324 / 1,666 | PBR | Flat circular wrist caps; no forearms | Rejected (Lacks forearm geometry) |
