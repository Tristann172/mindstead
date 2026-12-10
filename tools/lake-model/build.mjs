import {registerHooks} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
registerHooks({resolve(specifier,context,next){
 if(specifier==='ben-three')return {url:new URL('../../client/vendor/three/three.module.js',import.meta.url).href,shortCircuit:true};
 return next(specifier,context);
}});
const {scene,mapSolids}=await import('./scene.mjs');
const local=name=>new URL(name,import.meta.url);
const doc={asset:{version:'2.0',generator:'Bến Sương · Bờ Hồ Trăng Sương'},scene:0,scenes:[{name:'Bờ Hồ Trăng Sương',nodes:[]}],nodes:[],meshes:[],accessors:[],bufferViews:[],buffers:[],materials:[],textures:[],images:[]};
let size=0;
const chunks=[];
function view(data,target){
 const buffer=Buffer.from(data.buffer,data.byteOffset,data.byteLength),id=doc.bufferViews.length;
 doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:buffer.length,...(target?{target}:{})});
 const pad=Buffer.alloc((4-buffer.length%4)%4);chunks.push(buffer,pad);size+=buffer.length+pad.length;return id;
}
function accessor(attr,semantic){
 const data=attr.array,type=['','SCALAR','VEC2','VEC3','VEC4'][attr.itemSize];
 const id=doc.accessors.length,acc={bufferView:view(data,semantic==='INDEX'?34963:34962),componentType:data instanceof Uint32Array?5125:data instanceof Uint16Array?5123:5126,count:attr.count,type};
 if(semantic==='POSITION'){
  acc.min=[Infinity,Infinity,Infinity];acc.max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<data.length;i++){const k=i%3;acc.min[k]=Math.min(acc.min[k],data[i]);acc.max[k]=Math.max(acc.max[k],data[i]);}
 }
 doc.accessors.push(acc);return id;
}
const textures=new Map();
for(const name of ['grass-detail.png','earth-detail.png','bo-ho-trang-suong-concept.png','mountain-backdrop.png']){
 const id=doc.images.length;doc.images.push({name,bufferView:view(await readFile(local('../../assets/'+name))),mimeType:'image/png'});
 doc.textures.push({source:id});textures.set(name,id)
}
const surfaces=new Map(),shapes=new Map(),meshes=new Map();
function surface(mat){
 if(surfaces.has(mat))return surfaces.get(mat);
 const pbr={baseColorFactor:[...mat.color.toArray(),1],metallicFactor:0,roughnessFactor:.92};
 if(mat.userData.texture)pbr.baseColorTexture={index:textures.get(mat.userData.texture)};
 const m={name:mat.name||mat.userData.texture||mat.color.getHexString(),doubleSided:mat.side===2,pbrMetallicRoughness:pbr};
 if(mat.userData.unlit){m.extensions={KHR_materials_unlit:{}};doc.extensionsUsed=['KHR_materials_unlit']}
 if([0xffa325,0xf07826,0xffcd3a,0xffe476,0xffbc49].includes(mat.color.getHex()))m.emissiveFactor=mat.color.toArray().map(x=>x*.9);
 const id=doc.materials.push(m)-1;surfaces.set(mat,id);return id;
}
function shape(g){
 if(shapes.has(g))return shapes.get(g);
 const attributes={POSITION:accessor(g.attributes.position,'POSITION'),NORMAL:accessor(g.attributes.normal,'NORMAL')};
 if(g.attributes.color)attributes.COLOR_0=accessor(g.attributes.color,'COLOR');
 if(g.attributes.uv){const uv=g.attributes.uv.clone();for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));attributes.TEXCOORD_0=accessor(uv,'UV')}
 const out={attributes};if(g.index)out.indices=accessor(g.index,'INDEX');shapes.set(g,out);return out;
}
function node(obj){
 const n={};if(obj.name)n.name=obj.name;
 if(obj.isMesh){const mat=surface(obj.material),key=obj.geometry.id+'/'+mat;
 if(!meshes.has(key))meshes.set(key,doc.meshes.push({primitives:[{...shape(obj.geometry),material:mat}]})-1);
 n.mesh=meshes.get(key)}
 if(obj.position.lengthSq())n.translation=obj.position.toArray();
 if(obj.quaternion.w!==1)n.rotation=obj.quaternion.toArray();
 if(obj.scale.x!==1||obj.scale.y!==1||obj.scale.z!==1)n.scale=obj.scale.toArray();
 const id=doc.nodes.push(n)-1;if(obj.children.length)n.children=obj.children.map(node);return id;
}
doc.scenes[0].nodes=scene.children.map(node);
doc.buffers=[{byteLength:size}];const json=Buffer.from(JSON.stringify(doc));
const jsonSize=(json.length+3)&~3,glb=Buffer.alloc(28+jsonSize+size);glb.write('glTF');glb.writeUInt32LE(2,4);glb.writeUInt32LE(glb.length,8);
glb.writeUInt32LE(jsonSize,12);glb.write('JSON',16);glb.fill(32,20,20+jsonSize);json.copy(glb,20);
glb.writeUInt32LE(size,20+jsonSize);glb.write('BIN\0',24+jsonSize);Buffer.concat(chunks).copy(glb,28+jsonSize);
await writeFile(local('../../client/model/bo-ho-trang-suong.glb'),glb);
await writeFile(local('../../shared/map-solids.mjs'),
 '// Rebuilt alongside bo-ho-trang-suong.glb by tools/lake-model/build.mjs.\nexport const MAP_SOLIDS = [\n  '+
 mapSolids.map(shape=>JSON.stringify(shape)).join(',\n  ')+'\n];\n');
const read=name=>readFile(local(name),'utf8');
const template=await read('viewer-template.html');
const modules=await Promise.all([
  read('../../client/vendor/three/three.core.js'),
  read('../../client/vendor/three/three.module.js'),
  read('../../shared/sim.mjs'),
  read('../../shared/dqn.mjs'),
  read('../../shared/map-solids.mjs'),
  read('../../shared/lakeside-house-designs.mjs'),
  read('../../shared/biome-house-designs.mjs'),
]);
const code=JSON.stringify(modules).replaceAll('<','\\u003c');
const reference=await readFile(local('../../assets/bo-ho-trang-suong-360/225-tay-nam-tham-chieu.png'));
const license=await readFile(local('../../client/vendor/three/LICENSE.txt'),'utf8');
const html=template.replace('/* MODULES */null',()=>code)
.replace('MODEL_DATA',()=>gzipSync(glb).toString('base64')).replace('REFERENCE_DATA',()=>reference.toString('base64'))
.replace('<!-- THREE_LICENSE -->',()=> '<!--\n'+license+'\n-->');

await mkdir(local('../../dist/'),{recursive:true});
await writeFile(local('../../dist/xem-mo-hinh.html'),html);
console.log(doc.nodes.length+' nodes, '+doc.meshes.length+' reusable meshes, '+glb.length+' bytes');

