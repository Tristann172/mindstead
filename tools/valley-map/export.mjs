import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import * as T from '../../client/vendor/three/three.module.js';
import { scene } from './scene.mjs';

const folder = new URL('../../dist/map-mindstead/', import.meta.url);
const document = {
  asset: { version:'2.0', generator:'Mindstead valley' },
  scene:0, scenes:[{nodes:[0]}], nodes:[{name:scene.name,children:[]}],
  meshes:[], materials:[], accessors:[], bufferViews:[], buffers:[],
};
const blocks=[];
let totalBytes=0;
function accessor(array, role, count, dimensions, range, normalized=false) {
  const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
  const padding=Buffer.alloc((4-bytes.length%4)%4);
  blocks.push(bytes,padding);
  const bufferView=document.bufferViews.push({buffer:0,byteOffset:totalBytes,byteLength:bytes.length,target:role})-1;
  totalBytes+=bytes.length+padding.length;
  const componentType=array instanceof Float32Array?5126:array instanceof Uint8Array?5121:array instanceof Uint16Array?5123:5125;
  return document.accessors.push({bufferView,componentType,count,type:dimensions,
    ...(normalized?{normalized:true}:{}),...range,
  })-1;
}
const mats=new Map();
function exportMaterial(mat) {
  const water=mat.transparent===true;
  const emission=mat.emissive?.getHex()?mat.emissive.toArray().map(v=>Math.min(1,v*mat.emissiveIntensity)):null;
  const profile={
    name:water?'Nước suối trong':emission?'Kính đèn màu ấm':mat.side===T.DoubleSide?'Bề mặt hai phía':'Bề mặt lì',
    pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:water?.58:.91},
    ...(mat.side===T.DoubleSide?{doubleSided:true}:{}),
    ...(water?{alphaMode:'BLEND'}:{}),
    ...(emission?{emissiveFactor:emission}:{}),
  };
  const key=JSON.stringify(profile);
  if(!mats.has(key))mats.set(key,document.materials.push(profile)-1);
  return mats.get(key);
}

const position=new T.Vector3(),normal=new T.Vector3();
const normalMatrix=new T.Matrix3(),instanceMatrix=new T.Matrix4(),worldMatrix=new T.Matrix4();
const tint=new T.Color(),instanceTint=new T.Color(), identity=new T.Matrix4();
const shallow=new T.Color().setRGB(.29,.59,.47),deep=new T.Color().setRGB(.048,.24,.26),mixed=new T.Color();
const byte=value=>Math.round(T.MathUtils.clamp(value,0,1)*255);
function bucket(material){
  return {material,positions:[],normals:[],colors:[],indices:[],min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
}
function append(result,object,transform,color){
  const geometry=object.geometry;
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),c=geometry.getAttribute('color');
  const depth=geometry.getAttribute('waterDepth');
  const base=result.positions.length/3;
  normalMatrix.getNormalMatrix(transform);
  for(let i=0;i<p.count;i++){
    position.fromBufferAttribute(p,i).applyMatrix4(transform);
    normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);
    result.positions.push(position.x,position.y,position.z);
    result.normals.push(normal.x,normal.y,normal.z);
    for(let j=0;j<3;j++){
      const axis=j===0?position.x:j===1?position.y:position.z;
      const v=Math.fround(axis);
      result.min[j]=Math.min(result.min[j],v);
      result.max[j]=Math.max(result.max[j],v);
    }
    if(depth){
      const d=T.MathUtils.smoothstep(depth.getX(i),.02,1.21);
      mixed.copy(shallow).lerp(deep,d);
      result.colors.push(byte(mixed.r),byte(mixed.g),byte(mixed.b),byte(.22+.39*d));
    }else{
      result.colors.push(byte(color.r*(c?.getX(i)??1)),byte(color.g*(c?.getY(i)??1)),byte(color.b*(c?.getZ(i)??1)),255);
    }
  }
  const index=geometry.index;
  for(let i=0;i<(index?.count??p.count);i++)result.indices.push(base+(index?index.getX(i):i));
}
let baseTriangles=0,tileTriangles=0;
function primitive(result){
  const count=result.positions.length/3;
  assert(result.min.every(Number.isFinite));
  assert(result.max.every(Number.isFinite));
  assert.equal(result.positions.length,result.normals.length);
  assert.equal(count*4,result.colors.length);
  assert.equal(result.indices.length%3,0);
  baseTriangles+=result.indices.length/3;
  const indexType=count<=65536?Uint16Array:Uint32Array;
  return {
    attributes:{
      POSITION:accessor(Float32Array.from(result.positions),34962,count,'VEC3',{min:result.min,max:result.max}),
      NORMAL:accessor(Float32Array.from(result.normals),34962,count,'VEC3'),
      COLOR_0:accessor(Uint8Array.from(result.colors),34962,count,'VEC4',{},true),
    },
    indices:accessor(indexType.from(result.indices),34963,result.indices.length,'SCALAR'),
    material:result.material,
  };
}
function attach(name,parent,child={}){
  const id=document.nodes.push({name,...child})-1;
  if(!document.nodes[parent].children)document.nodes[parent].children=[];
  document.nodes[parent].children.push(id);
  return id;
}
function exportBatch(name,objects,parent,offset,extras){
  const shift=new T.Matrix4();
  if(offset)shift.makeTranslation(-offset.x,-offset.y,-offset.z);
  const shifted=new T.Matrix4();
  const groups=new Map();
  for(const root of objects)root.traverseVisible(object=>{
    if(!object.isMesh)return;
    const mat=exportMaterial(object.material);
    if(!groups.has(mat))groups.set(mat,bucket(mat));
    const current=groups.get(mat);
    tint.copy(object.material.color);
    if(object.isInstancedMesh){
      for(let i=0;i<object.count;i++){
        object.getMatrixAt(i,instanceMatrix);
        worldMatrix.multiplyMatrices(object.matrixWorld,instanceMatrix);
        if(object.instanceColor)object.getColorAt(i,instanceTint);
        else instanceTint.setRGB(1,1,1);
        instanceTint.multiply(tint);
        append(current,object,shifted.multiplyMatrices(shift,worldMatrix),instanceTint);
      }
    }else append(current,object,shifted.multiplyMatrices(shift,object.matrixWorld),tint);
  });
  const primitives=[...groups.values()].filter(g=>g.indices.length).map(primitive);
  if(primitives.length){
    const mesh=document.meshes.push({name,primitives})-1;
    attach(name,parent,{mesh,...(offset?{translation:offset.toArray()}:{}),...(extras?{extras}:{})});
  }
}
function exportForest(forest,parent){
  const root=attach(forest.name,parent,{extras:{treeInstancing:true}});
  const translate=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
  for(const object of forest.children){
    assert(object.isInstancedMesh);
    const current=bucket(exportMaterial(object.material));
    append(current,object,identity,object.material.color);
    const mesh=document.meshes.push({name:object.name,primitives:[primitive(current)]})-1;
    tileTriangles+=(object.count-1)*current.indices.length/3;
    for(let i=0;i<object.count;i++){
      object.getMatrixAt(i,instanceMatrix);
      worldMatrix.multiplyMatrices(object.matrixWorld,instanceMatrix).decompose(translate,rotation,scale);
      attach(object.name+' · '+(i+1),root,{mesh,translation:translate.toArray(),rotation:rotation.toArray(),scale:scale.toArray()});
    }
  }
}

scene.updateMatrixWorld(true);
const anonymous=[];
const resourceGroups=new Map([
  ['records', ['Vườn luống','Bụi quả bên vườn','Góc thu hoạch']],
  ['water', ['Chum và thùng','Lau cắt','Giàn phơi','Thùng dụng cụ']],
  ['other', ['Điểm gom gỗ','Dải đá sẫm','Dấu tích đá','Điểm nghỉ','Đá xếp','Lối vào','Cột chỉ','Thùng đồ']],
]);
for(const item of scene.children){
  if(!item.name){anonymous.push(item);continue;}
  if(item.name==='Cây trong thung lũng'){
    exportForest(item,0);
  }else if(item.name==='Điểm tài nguyên bổ sung'){
    const root=attach(item.name,0);
    for(const point of item.children)exportBatch(point.name,[point],root,point.position,point.userData);
  }else if(item.name.startsWith('Cụm lều trại')){
    const root=attach(item.name,0);
    for(const object of item.children)exportBatch(object.name,[object],root,object.position);
  }else if(item.name.startsWith('Nhà rải rác')){
    const root=attach(item.name,0);
    for(const object of item.children)exportBatch(object.name,[object],root,object.isGroup?object.position:undefined);
  }else if(item.name.startsWith('Vườn rau, bãi gỗ')){
    const root=attach(item.name,0);
    const moved=new Set();
    for(const group of item.children){
      if(!group.isGroup)continue;
      for(const [key,list] of resourceGroups){
        const chosen=group.children.filter(child=>list.some(prefix=>child.name.startsWith(prefix)));
        for(const child of chosen)moved.add(child);
        if(chosen.length)exportBatch({records:'Vườn rau và bụi quả',water:'Điểm lấy nước và cất lưới',other:'Điểm gom tài nguyên và phế tích'}[key],chosen,root);
      }
      const remaining=group.children.filter(child=>!moved.has(child));
      exportBatch('Lối đi, hàng rào và đạo cụ',[...remaining],root);
    }
    exportBatch('Đường đất và cây thấp',item.children.filter(child=>!child.isGroup),root);
  }else exportBatch(item.name,[item],0,undefined,item.userData.previewOnly ? item.userData : undefined);
}
exportBatch('Tài nguyên tự nhiên và thảm cỏ',anonymous,0);
const names=document.nodes.map(node=>node.name);
for(const name of [
  'Địa hình thung lũng','Mặt nước trong và vùng nước sâu','Đáy suối, rong và cá',
  'Cầu vòm gỗ và đường lên cầu','Bè gỗ, bến neo và bèo','Vườn rau và bụi quả','Nhà rải rác trên bãi thoải',
  'Cụm lều trại cuối thung lũng','Bếp lửa trại và vòng đá','Bốn ghế gỗ quanh lửa',
])assert(names.includes(name),name);
assert.equal(names.filter(name=>name.startsWith('Lều vải')).length,3);
const added=document.nodes.filter(node=>node.extras?.resourcePoint);
assert.equal(added.length,14);
assert.equal(new Set(added.map(node=>node.name)).size,14);
const kinds=new Set(added.map(node=>node.extras.kind));
assert.equal(kinds.size,7);
for(const kind of kinds)assert.equal(added.filter(node=>node.extras.kind===kind).length,2);
assert(document.nodes.some(node=>node.extras?.treeInstancing&&node.children.length>=220));
assert.equal(document.nodes.filter(n=>n.name.startsWith('Nhà mái')||n.name.startsWith('Nhà nhỏ')||n.name.startsWith('Xưởng gỗ')).length,3);
document.buffers.push({byteLength:totalBytes});
const json=Buffer.from(JSON.stringify(document));
const padded=(json.length+3)&~3;
const header=Buffer.alloc(28+padded,0x20);
header.write('glTF');
header.writeUInt32LE(2,4);
header.writeUInt32LE(header.length+totalBytes,8);
header.writeUInt32LE(padded,12);
header.write('JSON',16);
json.copy(header,20);
header.writeUInt32LE(totalBytes,20+padded);
header.write('BIN\0',24+padded);
const packed=Buffer.concat([header,...blocks],header.length+totalBytes);
await mkdir(folder,{recursive:true});
await writeFile(new URL('thung-lung-mindstead.glb',folder),packed);
console.log(JSON.stringify({bytes:packed.length,nodes:document.nodes.length,
  triangles:baseTriangles+tileTriangles,uniqueTriangles:baseTriangles,meshes:document.meshes.length}));
