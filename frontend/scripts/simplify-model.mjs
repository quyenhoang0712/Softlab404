// Fewer triangles for a model in public/models, holding on to its normals and uvs: without them flat metal gets false shine.
// Its packages are not the app's; install them for the occasion:
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node scripts/simplify-model.mjs in.glb out.glb <share of triangles to aim for> <largest error, of the mesh's size>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, dequantize, prune, compactPrimitive, meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier as M } from 'meshoptimizer'
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, M.ready])
const [src, out, ratio, error] = process.argv.slice(2)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(src); await doc.transform(dequantize(), weld())
let was = 0, now = 0
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices(), n = pos.getCount()
  const P = new Float32Array(n * 3), A = new Float32Array(n * 5), e = []
  for (let i = 0; i < n; i++) { P.set(pos.getElement(i, e), i * 3); if (nor) A.set(nor.getElement(i, e), i * 5); if (uv) A.set(uv.getElement(i, []), i * 5 + 3) }
  const I = new Uint32Array(idx.getArray()); was += I.length / 3
  const target = Math.max(3, Math.floor(I.length * ratio / 3) * 3)
  const [res] = M.simplifyWithAttributes(I, P, 3, A, 5, [1, 1, 1, .5, .5], null, target, +error, [])
  now += res.length / 3; idx.setArray(new Uint32Array(res))
}
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) compactPrimitive(p)
await doc.transform(prune({ keepLeaves: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
await io.write(out, doc); console.log(out, was, '->', now)
