# Candidate: Worn Leather Office Chair

- **Directory**: `art/candidates/chair/worn-leather-office-chair/`
- **Model File**: `source/Leather Chair.fbx` (FBX version 7400)
- **Status**: **BLOCKED FOR RUNTIME** (Missing verifiable license & source provenance; high draw call overhead)

---

## 1. Measured Geometry & Hierarchy (Blender 5.2.2 Headless Inspection)

- **True Triangles (Loop Triangles)**: **27,270 triangles** *(Note: Previous report stated 15,366, which was only the polygon face count; actual geometry contains quads evaluating to 27,270 triangles).*
- **Polygon Faces**: 15,366
- **Vertices**: 13,703
- **Object Count**: **6 distinct mesh objects** (flat hierarchy, no root armature/parent):
  1. `Chair Arc`: 2,316 tris | 1,158 faces | 1,164 verts | dims: [2.55 m, 2.44 m, 1.19 m]
  2. `Chair Details`: 15,280 tris | 7,400 faces | 7,680 verts | dims: [2.84 m, 1.44 m, 0.95 m]
  3. `Leather Seating`: 3,030 tris | 3,030 faces | 1,517 verts | dims: [2.39 m, 1.98 m, 0.49 m]
  4. `Leather Top`: 1,008 tris | 1,008 faces | 506 verts | dims: [2.84 m, 2.72 m, 0.55 m]
  5. `Wood  Front`: 148 tris | 74 faces | 84 verts | dims: [2.87 m, 0.96 m, 1.47 m]
  6. `Wood Legs`: 5,488 tris | 2,696 faces | 2,752 verts | dims: [2.68 m, 1.93 m, 1.76 m]
- **Dimensions & Scale**: Bounding volume extends roughly 2.87 m wide × 2.72 m deep × 1.76 m high. The raw asset units are uncalibrated and significantly oversized for a desk chair; integration requires scaling to match the desk height (y=1.165 m) and seated figure.
- **Normals**: Custom split normals present on all 6 mesh objects (`has_custom_normals: True`).
- **Materials**: 6 separate material slots (`Chair Arc`, `Chair Details`, `Leather Seating`, `Leather Top`, `Wood  Front`, `Wood Legs`).
- **Textures**: 24 distinct PNG map files (Base Color, Normal OpenGL, Roughness, and Mixed AO per material).

---

## 2. Provenance & Licensing Investigation

- **Internal FBX Metadata**:
  - Export software: Blender 2.93.1 (`Blender (stable FBX IO) - 2.93.1 - 4.22.0`)
  - Export document path: `/foobar.fbx`
  - Author, Keywords, Revision, Comments: Empty / unpopulated.
- **External Provenance & License**:
  - **NOT ESTABLISHED**. No `license.txt`, author attribution, or original source URL is present in the archive.
  - Per project instructions, licenses may NOT be inferred from file names or similarity.
- **Owner Action Required**: Please provide the original download page URL / marketplace receipt for this chair to verify license terms (CC0, CC BY, or commercial game-ready license).

---

## 3. Runtime Integration Assessment & Draw Call Cost

1. **Provenance Blocker**: Lacks verified license terms. Marked **BLOCKED FOR RUNTIME**.
2. **WebGL Draw Call Cost**:
   - 6 separate materials across 6 meshes will generate 6 separate draw calls per frame for a single prop unless batched or atlased in Blender.
   - Retaining the current box chair or preparing a single-material atlas is recommended before scene integration.
