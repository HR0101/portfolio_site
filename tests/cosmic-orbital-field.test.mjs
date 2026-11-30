import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ACTIVE_GLB_PATH = path.resolve('public/models/cosmic_shallows/cosmic_orbital_field.glb');
const PARKED_GLB_PATH = path.resolve(
  'assets/cosmic_shallows/public_backup/models/cosmic_shallows/cosmic_orbital_field.glb',
);
const GLB_PATH = fs.existsSync(ACTIVE_GLB_PATH) ? ACTIVE_GLB_PATH : PARKED_GLB_PATH;

function parseGlbJson(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'GLB magic header must be glTF');
  assert.equal(buf.readUInt32LE(4), 2, 'GLB version must be 2');
  assert.equal(buf.readUInt32LE(8), buf.length, 'GLB byte length must match file size');
  const jsonLen = buf.readUInt32LE(12);
  assert.equal(buf.toString('ascii', 16, 20), 'JSON', 'First chunk must be JSON');
  return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
}

test(
  'cosmic_orbital_field.glb satisfies Web Three.js triangle, instancing, material, and size budgets',
  { skip: !fs.existsSync(GLB_PATH) && `GLB not present at ${GLB_PATH}` },
  () => {
  const buf = fs.readFileSync(GLB_PATH);
  const sizeMB = buf.length / (1024 * 1024);
  assert.ok(sizeMB <= 5.0, `Expected GLB <= 5.0 MB, got ${sizeMB.toFixed(3)} MB`);

  const gltf = parseGlbJson(buf);
  assert.ok(
    (gltf.extensionsUsed || []).includes('EXT_mesh_gpu_instancing'),
    'Must use EXT_mesh_gpu_instancing for scatter duplicates',
  );

  const matCount = (gltf.materials || []).length;
  assert.ok(
    matCount >= 3 && matCount <= 5,
    `Materials must be consolidated to 3..5 shared materials (got ${matCount})`,
  );

  // Separate Foreground / Midground / Background root layer objects for independent animation
  const rootNames = gltf.scenes[0].nodes.map(idx => gltf.nodes[idx].name);
  assert.deepEqual(rootNames, ['Foreground', 'Midground', 'Background']);

  // Every scatter base mesh (RockVar_01..05, DebrisVar_01..05) must be <= 500 triangles
  const meshTris = (gltf.meshes || []).map(mesh => {
    let tris = 0;
    for (const prim of mesh.primitives || []) {
      if (prim.indices !== undefined) {
        tris += gltf.accessors[prim.indices].count / 3;
      } else if (prim.attributes?.POSITION !== undefined) {
        tris += gltf.accessors[prim.attributes.POSITION].count / 3;
      }
    }
    if (mesh.name?.startsWith('RockVar_') || mesh.name?.startsWith('DebrisVar_')) {
      assert.ok(tris <= 500, `Scatter base mesh ${mesh.name} exceeds 500 tris (${tris})`);
    }
    return tris;
  });

  // Total expanded triangles across all scene instances must stay <= 100,000
  let expandedTris = 0;
  let instancedGroupCount = 0;
  const visitNode = nodeIdx => {
    const node = gltf.nodes[nodeIdx];
    if (node.mesh !== undefined) {
      const baseTris = meshTris[node.mesh];
      const instExt = node.extensions?.EXT_mesh_gpu_instancing;
      if (instExt) {
        instancedGroupCount++;
        const firstAcc = gltf.accessors[Object.values(instExt.attributes)[0]];
        expandedTris += baseTris * firstAcc.count;
      } else {
        expandedTris += baseTris;
      }
    }
    for (const childIdx of node.children || []) {
      visitNode(childIdx);
    }
  };
  for (const r of gltf.scenes[0].nodes) {
    visitNode(r);
  }

  assert.ok(instancedGroupCount >= 10, `Expected GPU-instanced scatter groups, got ${instancedGroupCount}`);
  assert.ok(
    expandedTris <= 100000,
    `Total expanded triangle budget must be <= 100,000 (got ${Math.round(expandedTris)})`,
  );
});
