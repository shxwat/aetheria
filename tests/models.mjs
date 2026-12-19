// Materials are assigned in Three.js. An exporter can otherwise mistake the UVs for unused data.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
const directory = new URL('../public/models/', import.meta.url);
const files = (await readdir(directory)).filter((name) => name.endsWith('.glb'));
assert.ok(files.includes('keep.glb'));
for (const name of files) {
  const data = await readFile(new URL(name, directory));
  assert.equal(data.toString('ascii', 0, 4), 'glTF');
  const model = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
  for (const mesh of model.meshes)
    for (const { attributes, material } of mesh.primitives) {
      const surface = model.materials[material].name;
      if (!/^(Ashlar|Slate|Timber|Limewash)/.test(surface)) continue;
      assert.ok(attributes.TEXCOORD_0 !== undefined, `${name} lost UVs for ${surface}`);
      assert.equal(
        model.accessors[attributes.TEXCOORD_0].count,
        model.accessors[attributes.POSITION].count,
      );
    }
}
console.log('Checked surface coordinates on', files.length, 'models');
