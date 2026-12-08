import {deflateSync} from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
const dir='assets/pine-village';
const buildings=[], models=[];
let faces, tex;
function start(name){faces=[];buildings.push({name,faces});}
function face(points,uv){faces.push({points,uv,tex});}
const rect=(a,b,c,d)=>[a,b,c,d];
function block(x,y,z,w,h,d,uv){
 const a=[x-w/2,y,z+d/2],b=[x+w/2,y,z+d/2],c=[x+w/2,y+h,z+d/2],e=[x-w/2,y+h,z+d/2];
 const back=[a,b,c,e].map(([x,y,z])=>[x,y,z-d]);
 for(const poly of [[a,b,c,e],back,[a,back[0],back[3],e],[b,back[1],back[2],c],[e,c,back[2],back[3]],[a,b,back[1],back[0]]])face(poly,uv);
}
const wood=[[812,793],[849,793],[849,722],[812,722]],stone=[[673,248],[702,248],[702,223],[673,223]];
function materialBox(...args){const prev=tex;tex=9;block(...args);tex=prev;}
function house(w,d,h,r,front,side,gable,roof,axis=false){
 const pts=(x,y,z)=>axis?[z,y,-x]:[x,y,z];
 const quad=(p,u)=>face(p.map(v=>pts(...v)),u);
 for(const s of [-1,1]){
 quad([[-w,h,s*d],[w,h,s*d],[w,0,s*d],[-w,0,s*d]],front);
 quad([[s*w,h,d],[s*w,h,-d],[s*w,0,-d],[s*w,0,d]],side);
 quad([[-w,h,s*d],[0,h+r,s*d],[w,h,s*d]],gable);
 const mix=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
 for(let i=0;i<10;i++){
 const t=i/10,k=(i+1)/10;
 const p=(v,z)=>[s*(w+.26)*v,h+r*(1-v)**1.45,z*(d+.24)];
 quad([p(t,1),p(t,-1),p(k,-1),p(k,1)],[mix(roof[0],roof[3],t),mix(roof[1],roof[2],t),mix(roof[1],roof[2],k),mix(roof[0],roof[3],k)]);
 }
 }
}
function stairs(z,height){for(let i=0;i<5;i++)materialBox(0,0,z+(4-i)*.23,1.22,(i+1)*height/5,.26,stone);}
function fence(x,z,n,along=false){for(let i=0;i<n;i++){let a=x+(along?0:i*.24),b=z+(along?i*.24:0);materialBox(a,0,b,.23,.75,.15,wood);face([[a-.115,.75,b+.08],[a,.96,b+.08],[a+.115,.75,b+.08]],[[812,780],[825,730],[849,780]]);}}
const cottageFront=[[851,551],[1184,548],[1184,845],[851,829]], cottageSide=[[616,562],[849,550],[849,829],[615,788]],cg=[[839,543],[1022,139],[1180,542]],cr=[[807,168],[1020,106],[837,548],[575,548]];
start('nha-nho');
const cottageColors = ['d8b987','64422f','966843','ac543b','994a37','b45b41','a65038','777369','847e70','396754','ffe09b','383d38','827445','bd7950','638449','d98a65'];
function paint(points, color) {
  const a=points[0], b=points[1], c=points[2];
  const u=b.map((v,i)=>v-a[i]), v=c.map((n,i)=>n-a[i]);
  const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const mag=Math.hypot(...n)||1;
  const shade=Math.max(0,Math.min(7,Math.round(4+3*(n[1]+.35*n[2]-.35*n[0])/mag)));
  tex=0;
  face(points,points.map(()=>[(color+.5)*1920/16,(shade+.5)*1080/8]));
}
function timber(x,y,z,w,h,d,color,angle=0) {
  const corners=[];
  for(const dz of [-1,1])for(const dy of [-1,1])for(const dx of [-1,1]){
    const X=dx*w/2,Y=dy*h/2;
    corners.push([x+X*Math.cos(angle)-Y*Math.sin(angle),y+X*Math.sin(angle)+Y*Math.cos(angle),z+dz*d/2]);
  }
  for(const ids of [[4,5,7,6],[1,0,2,3],[0,4,6,2],[5,1,3,7],[6,7,3,2],[0,1,5,4]])paint(ids.map(i=>corners[i]),color);
}
timber(0,.29,0,3.55,.58,3.9,7);
for(let i=0;i<6;i++)for(const z of [-1.96,1.96])timber((i-2.5)*.58,.29,z,.55,.48,.09,7+i%2);
timber(0,1.72,0,3.44,2.32,3.8,0);
for(const x of [-1.7,1.7])for(const z of [-1.9,1.9])timber(x,1.72,z,.15,2.35,.16,1);
for(const y of [.6,2.87])timber(0,y,0,3.62,.15,3.93,1);
for(const z of [-1.91,1.91]){
  paint([[-1.72,2.87,z],[1.72,2.87,z],[0,5.09,z]],0);
  timber(0,3.91,z,.13,2.12,.13,1);
  timber(0,3.65,z,2.24,.095,.14,2);
}
for(const side of [-1,1])for(let row=0;row<9;row++){
  const y=t=>2.85+2.34*(1-t)**1.15;
  const l=row/9,r=(row+1)/9,angle=side*Math.atan2(y(r)-y(l),2.05/9),span=Math.hypot(2.05/9,y(r)-y(l));
  const x=side*2.05*(l+r)/2,h=(y(l)+y(r))/2;
  timber(x,h,0,span+.02,.12,4.32,1,angle);
  for(let j=0;j<13;j++){const from=Math.max(0,j-row%2*.5),to=Math.min(12,j+1-row%2*.5);if(to>from)timber(x,h+.073,-2.16+(from+to)*.18,span+.015,.078,(to-from)*.36-.009,3+(row*11+j*7+row*j)%4,angle);}
  for(const z of [-2.18,2.18])timber(x,h,z,span+.035,.17,.11,2,angle);
}
timber(0,5.25,0,.21,.18,4.56,1);
timber(-.69,4.48,-.75,.43,1.36,.46,7);timber(-.69,5.16,-.75,.54,.14,.57,8);timber(-.69,5.24,-.75,.33,.04,.34,11);
timber(-.47,1.43,1.97,1.07,1.75,.14,1);
for(let i=0;i<6;i++)timber(-.84+i*.15,1.43,2.05,.143,1.58,.05,2+i%2*11);
for(const y of [.85,2])timber(-.47,y,2.09,.93,.09,.05,1);
timber(-.15,1.43,2.13,.1,.11,.07,11);
for(let i=0;i<3;i++)timber(-.47,.095*(i+1),2.75-i*.29,1.23,.19*(i+1),.33,7+i%2);
for(let i=0;i<16;i++){let a=i*Math.PI/8,b=(i+1)*Math.PI/8;
  const pt=(r,t,z)=>[.87+r*Math.cos(t),1.79+r*Math.sin(t),z];
  paint([pt(.36,a,2),pt(.36,b,2),pt(.268,b,2),pt(.268,a,2)],2);
  paint([[.87,1.79,1.98],pt(.27,a,1.98),pt(.27,b,1.98)],10);
}
timber(.87,1.79,2.01,.05,.54,.05,1);timber(.87,1.79,2.01,.54,.05,.05,1);
for(const side of [-1,1])for(const z of [-.88,.88]){
  const x=side*1.76;
  timber(x,1.76,z,.12,.97,.74,1);timber(x+side*.09,1.76,z,.06,.78,.57,10);
  timber(x+side*.13,1.76,z,.045,.79,.055,2);timber(x+side*.13,1.76,z,.045,.052,.58,2);
  for(const dz of [-.47,.47])timber(x+side*.06,1.76,z+dz,.1,.83,.19,9);
  timber(x+side*.11,1.18,z,.25,.15,.79,2);
  for(let j=0;j<5;j++)timber(x+side*.13,1.29+j%2*.04,z+(j-2)*.14,.13,.12,.11,j%2?15:14);
}
for(const y of [1.79,2.08])timber(-1.18,y,2.07,.24,.06,.23,11);
timber(-1.18,1.93,2.07,.19,.24,.18,10);
// Build in local coordinates so the same joinery follows a wing or side wall.
function placed(x,z,yaw,build){
  const first=faces.length; build();
  const seen=new Set();
  for(const f of faces.slice(first))for(const p of f.points){
    if(seen.has(p))continue;seen.add(p);
    const [a,,b]=p;p[0]=x+a*Math.cos(yaw)+b*Math.sin(yaw);p[2]=z-a*Math.sin(yaw)+b*Math.cos(yaw);
  }
}
function windowFrame(x,y,z){
  timber(x,y,z,.87,1,.12,1);timber(x,y,z+.08,.68,.79,.06,10);
  timber(x,y,z+.13,.06,.81,.045,2);timber(x,y,z+.13,.69,.06,.045,2);
  for(const s of [-1,1]){
    timber(x+s*.56,y,z,.21,.86,.11,9);
    for(const dy of [-.27,.27])timber(x+s*.56,y+dy,z+.068,.21,.055,.035,14);
  }
  timber(x,y-.53,z+.06,.99,.09,.24,2);
}
function door(y,z){timber(0,y+.83,z,1.12,1.76,.16,1);
  for(let j=0;j<6;j++)timber((j-2.5)*.15,y+.82,z+.106,.145,1.57,.055,j%2?2:13);
  for(const dy of [.27,1.32])timber(0,y+dy,z+.15,.89,.09,.04,1);
  timber(.32,y+.77,z+.18,.09,.12,.07,11);
}
function flight(z,h){const n=Math.ceil(h/.21);for(let i=0;i<n;i++)timber(0,.5*h*(i+1)/n,z+(n-1-i)*.25,1.32,h*(i+1)/n,.27,7+i%2);}
function shell(w,d,base,levels){
  const e=base+levels*2.05;
  timber(0,base/2,0,w,base,d,7);
  for(const side of [-1,1])for(let j=0;j<Math.ceil(w/.62);j++){
    const cell=w/Math.ceil(w/.62);timber(-w/2+(j+.5)*cell,base/2,side*(d/2+.025),cell-.025,base-.045,.065,7+j%2);
  }
  timber(0,(base+e)/2,0,w, e-base,d,0);
  for(let i=0;i<=levels;i++)timber(0,base+i*2.05,0,w+.14,.15,d+.14,1);
  for(const x of [-w/2,w/2])for(const z of [-d/2,0,d/2])timber(x,(base+e)/2,z,.16,e-base,.16,1);
  for(const z of [-d/2,d/2])for(const x of [-w/4,w/4])timber(x,(base+e)/2,z,.12,e-base,.12,2);
  return e;
}
function tiledSlope(sign,run,rise,depth,eave,uniform=false){
  const spacing=uniform?.24:.37;
  const rows=Math.ceil(Math.hypot(run,rise)/spacing), cols=Math.ceil(depth/spacing);
  for(let row=0;row<rows;row++){
    const t=row/rows,k=(row+1)/rows,H=q=>eave+rise*(1-q)**1.18;
    const a=sign*Math.atan2(H(k)-H(t),run/rows),len=Math.hypot(H(k)-H(t),run/rows),x=sign*run*(k+t)/2,y=(H(t)+H(k))/2;
    timber(x,y,0,len+.012,.12,depth,1,a);
    for(let j=0;j<=cols;j++){const l=Math.max(0,j-row%2*.5),r=Math.min(cols,j+1-row%2*.5);
      if(l<r)timber(x,y+.076,(l+r-cols)*depth/(2*cols),len+.009,.066,(r-l)*depth/cols-.012,uniform?3:3+(j*7+row*11+j*row)%4,a);}
    for(const z of [-depth/2,depth/2])timber(x,y,z,len+.025,.15,.11,2,a);
  }
}
function roofShape(w,d,e,h,uniform=false){
  for(const z of [-d/2,d/2]){paint([[-w/2,e,z],[w/2,e,z],[0,e+h,z]],0);timber(0,e+h*.46,z,.14,h*.92,.16,1);}
  for(const s of [-1,1])tiledSlope(s,w/2+.28,h,d+.55,e,uniform);
  timber(0,e+h+.09,0,.21,.19,d+.76,1);
}
function chimney(x,y,z){timber(x,y,z,.45,1.45,.48,7);timber(x,y+.73,z,.58,.15,.59,8);timber(x,y+.82,z,.36,.04,.38,11);}
function rail(x,y,z,width){timber(x,y+.68,z,width,.1,.1,2);for(let j=0;j<=4;j++)timber(x-width/2+j*width/4,y+.34,z,.075,.68,.085,1);}
function facadeWindows(w,d,levels,base){for(const side of [-1,1])placed(side*w/2,0,side*Math.PI/2,()=>{for(let i=0;i<levels;i++)for(const x of [-d/4,d/4])windowFrame(x,base+i*2.05+1.11,.055);});}
function balconyWindow(x,y,z){
  const segments=12;
  const arch=(r,i,depth)=>[x+r*Math.cos(i*Math.PI/segments),y+.2+r*Math.sin(i*Math.PI/segments),depth];
  timber(x,y-.17,z+.035,.84,.76,.13,1);
  timber(x,y-.15,z+.112,.65,.70,.046,10);
  for(let i=0;i<segments;i++){
    paint([arch(.42,i,z+.1),arch(.42,i+1,z+.1),arch(.325,i+1,z+.1),arch(.325,i,z+.1)],1);
    paint([arch(.42,i,z+.025),arch(.42,i+1,z+.025),arch(.42,i+1,z+.1),arch(.42,i,z+.1)],2);
    paint([[x,y+.2,z+.135],arch(.326,i,z+.135),arch(.326,i+1,z+.135)],10);
  }
  for(const dx of [-.108,.108])timber(x+dx,y+.035,z+.15,.038,1.05,.041,1);
  timber(x,y+.2,z+.15,.67,.048,.04,1);
  timber(x,y-.56,z+.075,.98,.115,.25,2);
  for(const side of [-1,1])timber(x+side*.385,y-.64,z+.075,.09,.105,.16,1);
}
function balconyRail(y,z,width,count){
  timber(0,y+.74,z,width+.13,.11,.16,2);
  timber(0,y+.13,z,width,.07,.09,1);
  for(let j=0;j<=count;j++){
    const x=(j/count-.5)*width;
    timber(x,y+.39,z,.078,.68,.085,1);
    timber(x,y+.45,z,.118,.118,.115,2,Math.PI/4);
  }
}
start('nha-ban-cong');
{
  const base=.49, deck=base+2.05;
  const e=shell(7.6,4.5,base,2);
  placed(0,0,Math.PI/2,()=>roofShape(4.5,7.6,e,2.65,true));
  for(const z of [-2.29,2.29])placed(0,z,z<0?Math.PI:0,()=>{
    for(const x of [-2.96,-1.53,1.53,2.96])for(const y of [1.6,3.65])balconyWindow(x,y,0);
  });
  for(const side of [-1,1])placed(side*3.8,0,side*Math.PI/2,()=>{
    for(const y of [1.6,3.65])for(const x of [-1.13,1.13])balconyWindow(x,y,.05);
  });
  door(base,2.29);
  door(deck,2.29);
  flight(2.43,base);
  timber(0,deck-.09,2.94,2.08,.17,1.45,1);
  for(let i=0;i<11;i++)timber((i-5)*.185,deck+.012,2.94,.181,.05,1.44,2);
  balconyRail(deck+.04,3.62,1.97,8);
  for(const x of [-.99,.99]){
    timber(x,1.27,3.59,.185,2.5,.185,1);
    timber(x,.12,3.59,.25,.24,.25,7);
    timber(x*.76,2.28,3.59,.61,.1,.14,2,Math.sign(x)*Math.PI/4);
    placed(x,2.95,Math.PI/2,()=>balconyRail(deck+.04,0,1.29,5));
  }
  for(const x of [-.8,.8]){
    timber(x,1.99,2.42,.12,.29,.13,11);
    timber(x,1.99,2.5,.13,.17,.1,10);
  }
  for(const x of [-2.96,2.96]){
    timber(x,1.015,2.43,.88,.14,.29,2);
    for(let i=0;i<6;i++){
      timber(x+(i-2.5)*.13,1.12,2.49,.11,.13,.13,14);
      timber(x+(i-2.5)*.13,1.2,2.5,.062,.062,.064,15,Math.PI/4);
    }
  }
  placed(0,1.15,0,()=>{
    timber(0,5.69,0,1.51,1.28,1.38,0);
    roofShape(1.51,1.38,6.33,.81,true);
    balconyWindow(0,5.77,.74);
  });
  chimney(-2.47,6.62,-.6);
}
start('nha-san-trong');
for(const x of [-2.68,2.68])placed(x,0,0,()=>{const e=shell(3.14,5.8,.35,1);roofShape(3.14,5.8,e,1.47);for(const dx of [-.78,.78])windowFrame(dx,1.53,2.96);facadeWindows(3.14,5.8,1,.35);});
placed(0,-1.84,0,()=>{const e=shell(2.24,2.12,.35,1);placed(0,0,Math.PI/2,()=>roofShape(2.12,2.24,e,1.24));door(.35,1.1);flight(1.25,.35);});
for(const x of [-2.73,2.73]){rail(x,.05,4.25,3.04);placed(x+Math.sign(x)*1.48,3.54,Math.PI/2,()=>rail(0,.05,0,1.4));}
chimney(-2.94,3.66,-1.72);
start('nha-go-cau-thang');
{
 const e=shell(3.5,4.25,1.02,2);roofShape(3.5,4.25,e,2.68);door(1.02,2.17);flight(2.3,1.02);
 for(const a of [-.72,.72])windowFrame(a,4.09,2.18);
 for(const s of [-1,1])placed(s*1.73,-.35,0,()=>{timber(s*.66,1.01,0,1.33,2.02,2.82,0);tiledSlope(s,1.54,1.02,3.13,1.94);timber(s*.66,.42,0,1.38,.84,2.9,7);windowFrame(s*.65,1.41,1.43);});
 facadeWindows(3.5,4.25,2,1.02);chimney(.65,7,-.65);
}
start('nha-coi-xay');
{
 const e=shell(3.4,3.95,.73,2);roofShape(3.4,3.95,e,2.49);door(.73,2);flight(2.13,.73);
 for(const x of [-.77,.77])windowFrame(x,3.87,2.03);
 facadeWindows(3.4,3.95,2,.73);chimney(.61,6.46,-.67);
 for(let j=0;j<15;j++)timber((j-7)*.35,.13,3.22,.335,.19,1.46,2+j%2*11);
 rail(-1.67,.24,3.9,1.76);rail(1.65,.24,3.9,1.76);
 placed(-2.23,.03,Math.PI/2,()=>{for(let j=0;j<16;j++){
  const a=j*Math.PI/8,r=1.38,x=r*Math.cos(a),y=1.48+r*Math.sin(a);
  for(const z of [-.24,.24])timber(x,y,z,.56,.115,.09,1,a+Math.PI/2);
  timber(x,y,0,.41,.11,.64,2,a+Math.PI/2);
  if(j<8)timber(0,1.48,0,2.69,.075,.11,2,a);
 }timber(0,1.48,0,.32,.32,1.36,1);});
}

function palettePNG(){
  const pixels=Buffer.alloc(8*(1+16*3));
  for(let y=0;y<8;y++)for(let x=0;x<16;x++)for(let c=0;c<3;c++)
    pixels[y*49+1+x*3+c]=Math.min(255,Math.round(parseInt(cottageColors[x].slice(c*2,c*2+2),16)*(.70+y*.048)));
  function chunk(name,data){const type=Buffer.from(name),buf=Buffer.alloc(data.length+12);buf.writeUInt32BE(data.length);type.copy(buf,4);data.copy(buf,8);let crc=-1;
    for(const n of buf.subarray(4,-4)){crc^=n;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    buf.writeUInt32BE((~crc)>>>0,buf.length-4);return buf;}
  const header=Buffer.alloc(13);header.writeUInt32BE(16);header.writeUInt32BE(8,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
function save(name,sets){
const chunks=[],doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],buffers:[{}],bufferViews:[],accessors:[],materials:[],textures:[],images:[]};let len=0;
function view(buf){let i=doc.bufferViews.push({buffer:0,byteOffset:len,byteLength:buf.length})-1;chunks.push(buf);const pad=Buffer.alloc((4-buf.length%4)%4);chunks.push(pad);len+=buf.length+pad.length;return i;}
const mats=new Map();
function mat(t){if(!mats.has(t)){const img=t===0?palettePNG():fs.readFileSync(dir+'/references/'+String(t).padStart(2,'0')+'.png');const i=doc.images.push({bufferView:view(img),mimeType:'image/png'})-1;doc.textures.push({source:i});doc.materials.push({doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:i}},extensions:{KHR_materials_unlit:{}}});mats.set(t,i);}return mats.get(t);}
function attr(vals,n){const a=Float32Array.from(vals);const info={bufferView:view(Buffer.from(a.buffer)),count:a.length/n,type:n===3?'VEC3':'VEC2',componentType:5126};if(n===3){info.min=[Infinity,Infinity,Infinity];info.max=[-Infinity,-Infinity,-Infinity];a.forEach((v,i)=>{i%=3;info.min[i]=Math.min(info.min[i],v);info.max[i]=Math.max(info.max[i],v);});}return doc.accessors.push(info)-1;}
for(const [b,x,z,rot] of sets){const primitives=[];for(const t of new Set(b.faces.map(f=>f.tex))){const pos=[],uv=[];for(const f of b.faces.filter(f=>f.tex===t))for(let k=1;k<f.points.length-1;k++)for(const j of [0,k,k+1]){pos.push(...f.points[j]);uv.push(f.uv[j][0]/1920,f.uv[j][1]/1080);}primitives.push({attributes:{POSITION:attr(pos,3),TEXCOORD_0:attr(uv,2)},material:mat(t)});}
doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push({name:b.name,mesh:doc.meshes.push({primitives})-1,translation:[x,0,z],rotation:[0,Math.sin(rot/2),0,Math.cos(rot/2)]});}
doc.extensionsUsed=['KHR_materials_unlit'];doc.buffers[0].byteLength=len;const s=Buffer.from(JSON.stringify(doc));const j=Buffer.alloc(Math.ceil(s.length/4)*4,32);s.copy(j);const head=Buffer.alloc(20);head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+j.length+len,8);head.writeUInt32LE(j.length,12);head.write('JSON',16);const bin=Buffer.alloc(8);bin.writeUInt32LE(len);bin.write('BIN\0',4);fs.writeFileSync(dir+'/'+name+'.glb',Buffer.concat([head,j,bin,...chunks]));}
for(const b of buildings)save(b.name,[[b,0,0,0]]);
const layout=[[7,-7,-.65],[-7,-2,1],[0,-8,.15],[7,5,-.3],[-9,6,1.5]];
const sets=buildings.map((b,i)=>[b,...layout[i]]);
start('Sân làng');tex=2;const ground=[[829,839],[950,840],[956,900],[812,900]];
face([[-15,-.04,-14],[15,-.04,-14],[15,-.04,13],[-15,-.04,13]],ground);
face([[-15,-.08,10],[-5,-.08,10],[-5,-.08,13],[-15,-.08,13]],[[664,1010],[766,1014],[765,1054],[665,1053]]);faces[0].points[2][2]=10;faces[0].points[3][2]=10;face([[-5,-.04,10],[15,-.04,10],[15,-.04,13],[-5,-.04,13]],ground);
for(let i=0;i<40;i++){const x=i<20?-14+i*1.45:(i%2?14:-14),z=i<20?-12.6:-10+(i-20)*.99,h=1.75+(i*7%9)*.19;
for(let j=0;j<3;j++)for(let k=0;k<7;k++){let a=k*Math.PI*2/7,b=(k+1)*Math.PI*2/7,r=(1-j*.21)*h*.32;face([[x+r*Math.cos(a),h*j*.245,z+r*Math.sin(a)],[x+r*Math.cos(b),h*j*.245,z+r*Math.sin(b)],[x,h*(.53+j*.245),z]],[[1765,830],[1827,829],[1795,779]]);}}
fence(-13,-11,100);fence(13,-10,78,true);fence(-13,-10,50,true);
tex=9;for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6;face([[2+.62*Math.cos(a),0,1+.62*Math.sin(a)],[2+.62*Math.cos(b),0,1+.62*Math.sin(b)],[2+.62*Math.cos(b),.65,1+.62*Math.sin(b)],[2+.62*Math.cos(a),.65,1+.62*Math.sin(a)]],stone);}
for(const x of [1.37,2.63])materialBox(x,0,1,.09,1.5,.12,wood);materialBox(2,1.53,1,1.58,.12,1.37,wood);
for(let i=0;i<3;i++){const x=-5+i*1.75,z=3+i%2*1.5;materialBox(x,.38,z,1.14,.69,.65,wood);for(const k of [-.54,.54])materialBox(x+k,.78,z,.06,1.22,.06,wood);tex=2;block(x,1.41,z,1.34,.16,.95,i===1?[[769,666],[798,664],[798,670],[768,673]]:[[992,749],[1027,759],[1020,785],[986,774]]);}
sets.push([buildings.at(-1),0,0,0]);save('khu-lang',sets);

const core=fs.readFileSync('client/vendor/three/three.core.js','utf8'),three=fs.readFileSync('client/vendor/three/three.module.js','utf8');
const data=fs.readFileSync(dir+'/khu-lang.glb');
const script= `const src=SOURCE;const blob=s=>URL.createObjectURL(new Blob([s],{type:'text/javascript'}));const T=await import(blob(src[1].replaceAll('./three.core.js',blob(src[0]))));const raw=Uint8Array.from(atob(__VILLAGE_BINARY__),c=>c.charCodeAt(0));const dv=new DataView(raw.buffer),len=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(raw.subarray(20,20+len)));function bytes(i){const v=doc.bufferViews[i];return raw.subarray(28+len+v.byteOffset,28+len+v.byteOffset+v.byteLength);}
const renderer=new T.WebGLRenderer({antialias:true});document.body.prepend(renderer.domElement);const scene=new T.Scene();scene.background=new T.Color(0x95bccb);const camera=new T.PerspectiveCamera(35,1,.05,250);const mats=await Promise.all(doc.images.map(async im=>{const u=URL.createObjectURL(new Blob([bytes(im.bufferView)],{type:'image/png'}));const t=await new T.TextureLoader().loadAsync(u);URL.revokeObjectURL(u);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.flipY=false;t.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:t,side:T.DoubleSide});}));const groups=doc.nodes.map(n=>{const g=new T.Group();for(const p of doc.meshes[n.mesh].primitives){const geo=new T.BufferGeometry();for(const [key,attr,w] of [['position','POSITION',3],['uv','TEXCOORD_0',2]]){const b=bytes(doc.accessors[p.attributes[attr]].bufferView);geo.setAttribute(key,new T.BufferAttribute(new Float32Array(b.buffer,b.byteOffset,b.length/4),w));}g.add(new T.Mesh(geo,mats[p.material]));}scene.add(g);return g;});let yaw=.13,pitch=.45,dist=45,target=new T.Vector3(),drag;const select=document.querySelector('select');function draw(){camera.position.set(target.x+dist*Math.sin(yaw)*Math.cos(pitch),target.y+dist*Math.sin(pitch),target.z+dist*Math.cos(yaw)*Math.cos(pitch));camera.lookAt(target);renderer.render(scene,camera);}function show(){const i=select.selectedIndex-1;const balcony=i===1;const quality=balcony?Math.max(3,devicePixelRatio):Math.max(2,devicePixelRatio);renderer.setPixelRatio(Math.min(balcony?4:3,quality,Math.sqrt((balcony?18874368:12582912)/(innerWidth*innerHeight))));renderer.setSize(innerWidth,innerHeight);groups.forEach((g,j)=>{g.visible=i<0||i===j;g.position.fromArray(i<0?doc.nodes[j].translation:[0,0,0]);g.quaternion.fromArray(i<0?doc.nodes[j].rotation:[0,0,0,1]);});const box=new T.Box3();groups.filter(g=>g.visible).forEach(g=>box.expandByObject(g));box.getCenter(target);const sz=box.getSize(new T.Vector3());dist=Math.max(sz.x,sz.z,sz.y)*1.68*Math.max(1,1/camera.aspect);yaw=i<0?.13:.48;pitch=i<0?.48:.23;draw();}const selectedHouse=doc.nodes.findIndex(n=>'#'+n.name===location.hash);if(selectedHouse>=0&&selectedHouse<select.options.length-1)select.selectedIndex=selectedHouse+1;select.onchange=show;const c=renderer.domElement;c.onpointerdown=e=>{drag=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(!drag)return;yaw-=(e.clientX-drag[0])*.008;pitch=Math.max(.02,Math.min(1.5,pitch+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];draw()};c.onlostpointercapture=()=>drag=null;c.onwheel=e=>{e.preventDefault();dist=Math.max(3,Math.min(130,dist*Math.exp(e.deltaY*.001)));draw()};function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();show()}onresize=resize;resize();document.querySelector('small').textContent='Kéo để xoay · Cuộn để thu phóng';`;
const html='<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Khu làng ven nước</title><style>*{box-sizing:border-box}body{margin:0;background:#95bccb;font:16px system-ui}canvas{display:block;touch-action:none}nav{position:fixed;top:15px;left:15px;background:#fffffff0;padding:12px;border-radius:8px}select{font:inherit}small{display:block;margin-top:5px}</style><nav><select aria-label="Chọn mô hình">'+['Toàn khu làng','Nhà nhỏ','Nhà ban công','Nhà sân trong','Nhà gỗ cầu thang','Nhà cối xay'].map(n=>'<option>'+n+'</option>').join('')+'</select><small>Đang tải…</small></nav><!--'+fs.readFileSync('client/vendor/three/LICENSE.txt','utf8')+'--><script type="module">'+script.replace('SOURCE',()=>JSON.stringify([core,three]).replaceAll('<','\\u003c')).replace('__VILLAGE_BINARY__',()=>JSON.stringify(data.toString('base64')))+'</script></html>';
fs.writeFileSync('dist/xem-khu-lang.html',html);
