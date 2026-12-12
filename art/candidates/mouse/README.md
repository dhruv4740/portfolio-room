# Candidate: Computer Mouse

## Selected Option: A4Tech Bloody V7 Gaming Mouse

- **Directory**: `art/candidates/mouse/computer_mouse_a4tech_bloody_v7/`
- **Format**: glTF 2.0 (`scene.gltf` + `scene.bin`)
- **Author**: Prokyovec (https://sketchfab.com/fipro333)
- **Source URL**: `https://sketchfab.com/3d-models/computer-mouse-a4tech-bloody-v7-69e3f3ec5cc44b14afaa85c53db09c1f`
- **License**: Creative Commons Attribution 4.0 International ([CC BY 4.0](http://creativecommons.org/licenses/by/4.0/)). Local `license.txt` present in folder.
- **Status**: **VERIFIED CC BY 4.0 (READY FOR OPUS PREPARATION / DECIMATION)**

### Measured Geometry & Hierarchy (Blender 5.2.2)
- **True Triangles (Loop Triangles)**: **136,520 triangles**
- **Polygon Faces**: 136,520
- **Vertices**: 164,079
- **Object Count**: 6 sub-meshes (`Material-material`, `Material_001-material`, `Material_002-material`, `Material_002-material.001`, `Material_005-material`, `Material_008-material`), parented to root node `Plane`.
- **Dimensions (glTF Model Units)**: X: 5.8644, Y: 2.6126, Z: 8.5115 (requires uniform scaling to real mouse scale ~7 cm × 12 cm).
- **Normals**: Custom split normals present (`has_custom_normals: True`).
- **Materials**: 5 unique material slots.
- **Preparation Requirement**: 136.5k triangles is too heavy for a small desk prop. Must be decimated to ~8k–15k triangles with baked 1K textures (≤2 MiB) by Opus prior to runtime integration.

---

## Alternate Option: Logitech G203 (Rejected / Blocked)

- **Directory**: `art/candidates/mouse/mouse-logitech-g203/`
- **Format**: GLB (`source/la putisima cabra.glb`) + textures
- **Status**: **BLOCKED FOR RUNTIME** (Missing verifiable license & source provenance)
- **Measured Geometry**: 25,001 triangles, 15,452 vertices across 12 sub-meshes, 3 materials (`standardSurface12..14`).
- **Provenance Note**: File naming (`la putisima cabra.glb`) and lack of attribution or license documentation make this asset legally unsuitable for inclusion. Marked BLOCKED FOR RUNTIME.
