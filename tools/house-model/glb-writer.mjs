import { writeFile } from 'node:fs/promises';

const WIDTHS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function writer(doc, bin = Buffer.alloc(0)) {
  const blocks = [bin];
  let offset = bin.length;
  function view(bytes) {
    const index = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length }) - 1;
    const padding = Buffer.alloc((4 - bytes.length % 4) % 4);
    blocks.push(bytes, padding);
    offset += bytes.length + padding.length;
    return index;
  }
  function accessor(values, type, bounds = false) {
    const componentType = values instanceof Float32Array ? 5126 : values instanceof Uint32Array ? 5125 : 5123;
    const width = WIDTHS[type];
    const a = { bufferView: view(Buffer.from(values.buffer, values.byteOffset, values.byteLength)), componentType, type, count: values.length / width };
    if (bounds) {
      a.min = Array(width).fill(Infinity);
      a.max = Array(width).fill(-Infinity);
      values.forEach((value, index) => {
        const axis = index % width;
        a.min[axis] = Math.min(a.min[axis], value);
        a.max[axis] = Math.max(a.max[axis], value);
      });
    }
    return doc.accessors.push(a) - 1;
  }
  async function save(path) {
    doc.buffers[0].byteLength = offset;
    const json = Buffer.from(JSON.stringify(doc));
    const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20);
    json.copy(padded);
    const header = Buffer.alloc(20);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(28 + padded.length + offset, 8);
    header.writeUInt32LE(padded.length, 12);
    header.write('JSON', 16);
    const chunk = Buffer.alloc(8);
    chunk.writeUInt32LE(offset);
    chunk.write('BIN\0', 4);
    await writeFile(path, Buffer.concat([header, padded, chunk, ...blocks]));
  }
  return { view, accessor, save };
}
