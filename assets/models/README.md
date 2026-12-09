# 3D model assets

## `concept-car.glb.js`

The detailed car in the 3D Parts Explorer (`explorer.html`).

| | |
|---|---|
| Source | **CarConcept**, Khronos glTF Sample Assets: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept |
| Author | Eric Chadwick, Darmstadt Graphics Group (2024), based on a CC0 model by Unity Fan |
| Licence | [Creative Commons Attribution 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/) |
| Attribution | **Required by the licence and not currently shown on the page** (removed at the owner's request). Before going live, credit it somewhere visitors can see, e.g. the site footer or a credits page: *3D model: “CarConcept” by Eric Chadwick, CC BY 4.0, modified.* |

### What was changed (the licence asks that changes be indicated)

- **Removed:** the Khronos and 3D Commerce logos (licence plate, emissive logo textures and the tyre-sidewall texture). Those logos are trademarks and are **not** covered by the CC BY grant. The placeholder engine and axle meshes and the `KHR_materials_variants` paint variants were also removed.
- **Re-painted at runtime:** body paint, glass and trim materials are retuned in `model.js`.
- **Split into parts:** the hood, fenders, quarter panels, bumpers, trunk, lamps and skirts are cut out of the body shells at runtime, so each catalogue part can be picked, highlighted and exploded on its own.
- **Optimised:** geometry quantised and compressed with meshopt (`EXT_meshopt_compression`); textures converted to WebP (`EXT_texture_webp`; normal maps 512 px, others ≤ 1024 px); only the wiper mesh was simplified.

The GLB (about 2.25 MB) is embedded as base64 in a script (`window.WBX.carModelData`), so the explorer still works when the page is opened from `file://`. The decoders are `assets/js/three/GLTFLoader.js` (three.js r159, MIT) and `assets/js/three/meshopt_decoder.js` (meshoptimizer, MIT).

### Fallback

If this file, the loader or the decoder fails to load, or WebP or WebAssembly is unavailable, the explorer keeps the built-in procedural car (`assets/js/explorer/vehicle.js`).

### Rebuilding

1. Start from `CarConcept.glb` in the Khronos repository.
2. Run it through glTF-Transform with: prune, dedup, removal of the logo textures and the nodes listed above, simplification of the wiper mesh only, WebP textures, quantize, reorder, meshopt.
3. Base64-encode the result into `concept-car.glb.js` as `(window.WBX=window.WBX||{}).carModelData="…";`.
4. If you replace the model, update the node-name rules (`MAP`) and the reference geometry (`CC`) in `model.js`.
