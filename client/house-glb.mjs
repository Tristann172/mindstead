export function decodeHouseModel(THREE, data) {
  const jsonSize = new DataView(data).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, jsonSize)));
  const binary = 28 + jsonSize;
  const sourceRoot = doc.scenes[doc.scene ?? 0].nodes[0];
  const colored = new Set(doc.meshes.flatMap(mesh => mesh.primitives
    .filter(primitive => primitive.attributes.COLOR_0 !== undefined).map(primitive => primitive.material)));
  const materials = doc.materials.map((material, i) => {
    const pbr = material.pbrMetallicRoughness ?? {};
    const transparent = material.alphaMode === 'BLEND';
    return new THREE.MeshStandardMaterial({
      name: material.name,
      color: new THREE.Color().fromArray(pbr.baseColorFactor ?? [1, 1, 1]),
      emissive: new THREE.Color().fromArray(material.emissiveFactor ?? [0, 0, 0]),
      roughness: pbr.roughnessFactor ?? 1,
      metalness: pbr.metallicFactor ?? 1,
      side: material.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      vertexColors: colored.has(i),
      opacity: pbr.baseColorFactor?.[3] ?? 1,
      transparent,
      depthWrite: !transparent,
    });
  });
  const arrayTypes = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  function attribute(index, width) {
    const accessor = doc.accessors[index];
    const view = doc.bufferViews[accessor.bufferView];
    const ArrayType = arrayTypes[accessor.componentType];
    if (!ArrayType || view.byteStride) throw Error('Thuộc tính GLB không đúng định dạng mẫu nhà mái đỏ.');
    const values = new ArrayType(data, binary + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0), accessor.count * width);
    return new THREE.BufferAttribute(values, width, accessor.normalized ?? false);
  }
  const meshes = new Map();
  function loadNode(i) {
    const source = doc.nodes[i];
    const node = new THREE.Group();
    node.name = source.name;
    if (source.extras) node.userData = { ...source.extras };
    if (source.translation) node.position.fromArray(source.translation);
    if (source.rotation) node.quaternion.fromArray(source.rotation);
    if (source.scale) node.scale.fromArray(source.scale);
    if (source.mesh !== undefined) {
      for (const primitive of doc.meshes[source.mesh].primitives) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', attribute(primitive.attributes.POSITION, 3));
        geometry.setAttribute('normal', attribute(primitive.attributes.NORMAL, 3));
        if (primitive.attributes.COLOR_0 !== undefined) geometry.setAttribute('color', attribute(primitive.attributes.COLOR_0, 3));
        geometry.setIndex(attribute(primitive.indices, 1));
        const mesh = new THREE.Mesh(geometry, materials[primitive.material]);
        mesh.castShadow = !mesh.material.transparent;
        mesh.receiveShadow = true;
        node.add(mesh);
      }
      meshes.set(i, node);
    }
    for (const child of source.children ?? []) node.add(loadNode(child));
    return node;
  }

  return { doc, root: loadNode(sourceRoot), meshes };
}
