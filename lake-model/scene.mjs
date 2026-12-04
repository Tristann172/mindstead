import * as T from 'ben-three';
import {makeCourier} from '../vendor/character.mjs';
import {makePhuc,makeLanh,makeMoc} from '../vendor/ben-suong-models.mjs';
import {BIOMES,CORRIDORS,pointInCorridor} from './sim.mjs';

export const scene=new T.Group();
let zone=scene,seed=9275;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const range=(a,b)=>a+(b-a)*rnd(), pick=a=>a[Math.floor(rnd()*a.length)], tau=2*Math.PI;
function section(name){zone=new T.Group();zone.name=name;scene.add(zone)}
const mats=new Map();
function material(color, doubleSided=false){
  const key = doubleSided ? color + '_ds' : color;
  if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color,roughness:.92,side:doubleSided?T.DoubleSide:T.FrontSide}));
  return mats.get(key);
}
function mesh(geo,col,x=0,y=0,z=0,sx=1,sy=1,sz=1,ry=0){
  const obj=new T.Mesh(geo,typeof col==='object'?col:material(col));
  obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.y=ry;zone.add(obj);return obj;
}
const cube=new T.BoxGeometry(),stone=new T.IcosahedronGeometry(1,0),round=new T.IcosahedronGeometry(1,1);
const tube=new T.CylinderGeometry(1,1,1,9,1), tapered=new T.CylinderGeometry(.78,1,1,8);
const point=new T.ConeGeometry(1,1,7);
const box=(x,y,z,w,h,d,col,ry=0)=>mesh(cube,col,x,y,z,w,h,d,ry);
const blob=(x,y,z,w,h,d,col,ry=0)=>mesh(stone,col,x,y,z,w,h,d,ry);
const cyl=(x,y,z,r,h,col)=>mesh(tube,col,x,y,z,r,h,r);
const vec=a=>new T.Vector3(...a);
function beam(a,b,r,col,geo=tube){
  const d=vec(b).sub(vec(a)),o=mesh(geo,col,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,d.length(),r);
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o;
}
function geom(vertices,idx,colors,uv){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(idx);
  if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
}
const colored=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.9});
const coloredFlat=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true,side:T.DoubleSide});
const flatStone=(col)=>new T.MeshStandardMaterial({color:col,roughness:.92,flatShading:true,side:T.FrontSide});
const leaf=geom([0,0,0,-.38,.55,0,0,.61,.18,.38,.55,0,0,1,-.1],[0,2,1,0,3,2,1,2,4,2,3,4]);
const wood=0x865830,bark=0x69482c,cut=0xd4a46a,rope=0xd1b689;
const greens=[0x76983b,0x8ca745,0x647d31,0xa0aa42,0x526f34],rocks=[0x93866e,0xa1977e,0x817968,0xa9a496,0x797966];
function mergeParts(parts,withColors=false){
 const v=[],n=[],c=[],idx=[];
 const m=new T.Matrix4(),nm=new T.Matrix3(),pos=new T.Vector3(),norm=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),sc=new T.Vector3(),t=new T.Vector3();
 for(const p of parts){
  const g=p.geo;if(!g)continue;
  e.set(p.rx||0,p.ry||0,p.rz||0,'YXZ');q.setFromEuler(e);
  t.set(...(p.pos||[0,0,0]));sc.set(...(p.scale||[1,1,1]));
  m.compose(t,q,sc);nm.getNormalMatrix(m);
  const pa=g.attributes.position,na=g.attributes.normal,ca=g.attributes.color,base=v.length/3;
  const col=p.color!==undefined?new T.Color(p.color):null;
  for(let i=0;i<pa.count;i++){
   pos.fromBufferAttribute(pa,i).applyMatrix4(m);v.push(pos.x,pos.y,pos.z);
   if(na){norm.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();n.push(norm.x,norm.y,norm.z)}else n.push(0,1,0);
   if(withColors){
    if(ca)c.push(ca.getX(i),ca.getY(i),ca.getZ(i));
    else if(col)c.push(col.r,col.g,col.b);
    else c.push(1,1,1);
   }
  }
  if(g.index){for(let i=0;i<g.index.count;i++)idx.push(base+g.index.getX(i))}
  else{for(let i=0;i<pa.count;i++)idx.push(base+i)}
 }
 const out=new T.BufferGeometry();
 out.setAttribute('position',new T.Float32BufferAttribute(v,3));
 out.setAttribute('normal',new T.Float32BufferAttribute(n,3));
 if(withColors)out.setAttribute('color',new T.Float32BufferAttribute(c,3));
 out.setIndex(idx);return out;
}
const tuftGeo=mergeParts(Array.from({length:6},(_,k)=>({
 geo:leaf,pos:[Math.cos(k*1.05)*.06,0,Math.sin(k*1.05)*.06],
 scale:[.095,.28+(k%3)*.08,.095],rx:.22+(k%2)*.28,ry:k*1.05
})));
const fernGeo=mergeParts(Array.from({length:7},(_,k)=>({
 geo:leaf,pos:[0,0,0],scale:[.16,.58,.16],rx:.68+(k%2)*.2,ry:k*tau/7
})));
const reedClumpGeo=mergeParts(Array.from({length:6},(_,k)=>({
 geo:leaf,pos:[Math.cos(k*1.1)*.09,0,Math.sin(k*1.1)*.09],
 scale:[.095,1.05+(k%3)*.18,.095],rx:.14+(k%2)*.14,ry:k*1.05
})));
const flowerVariants=[0xf1d999,0xffedbd,0xe7b633,0xb68ec0,0xe6bbc1].map(petalCol=>{
 const parts=[];
 for(let k=0;k<5;k++)parts.push({geo:leaf,pos:[Math.cos(k*1.25)*.08,0,Math.sin(k*1.25)*.08],scale:[.085,.32,.085],rx:.38,ry:k*1.25,color:greens[k%greens.length]});
 for(let k=0;k<3;k++){
  const bx=Math.cos(k*2.1)*.11,bz=Math.sin(k*2.1)*.11,bh=.38+(k%2)*.12;
  parts.push({geo:tube,pos:[bx,bh*.5,bz],scale:[.014,bh,.014],color:0x6f8539});
  parts.push({geo:stone,pos:[bx,bh,bz],scale:[.075,.038,.075],ry:k,color:petalCol});
  parts.push({geo:stone,pos:[bx,bh+.022,bz],scale:[.032,.025,.032],color:0xe9ae32});
 }
 return mergeParts(parts,true);
});
function facetedPolyGeo(sides=7,seedVal=1){
 const v=[],idx=[];
 v.push(0,.085,0);
 for(let i=0;i<sides;i++){
  const a=i/sides*tau,r=.78+.22*Math.sin(i*2.7+seedVal)+.14*Math.cos(i*4.1+seedVal);
  v.push(Math.cos(a)*r,.065+.025*Math.sin(i*3.1+seedVal),Math.sin(a)*r);
  v.push(Math.cos(a)*r*1.06,0,Math.sin(a)*r*1.06);
 }
 for(let i=0;i<sides;i++){
  const t0=1+i*2,b0=2+i*2,t1=1+((i+1)%sides)*2,b1=2+((i+1)%sides)*2;
  idx.push(0,t1,t0,t0,t1,b0,b0,t1,b1);
 }
 return geom(v,idx);
}
const slabGeos=[facetedPolyGeo(6,1.2),facetedPolyGeo(7,2.9),facetedPolyGeo(8,4.7)];
function sprig(x,y,z,l,w,col,az,tilt){const o=mesh(leaf,material(col,true),x,y,z,w,l,w);o.rotation.order='YXZ';o.rotation.set(tilt,az,0,'YXZ');return o}
function log(x,y,z,len,r,along=0){
  const dx=Math.sin(along),dz=Math.cos(along);
  const end=(dist)=>[x+dx*dist,y,z+dz*dist];
  beam(end(-len/2),end(len/2),r,bark);
  for(const sign of [-1,1]){
    const e=len/2*sign;beam(end(e),end(e+sign*.014),r*.94,cut);
    beam(end(e+sign*.016),end(e+sign*.021),r*.62,0xa77949);
    beam(end(e+sign*.022),end(e+sign*.028),r*.48,0xc7995d);
  }
}
const meadow=material(0xdaecc9,true).clone(),earth=material(0xd9dbca,true).clone();
meadow.userData.texture='grass-detail.png';earth.userData.texture='earth-detail.png';
function groundRibbon(points,width,closed=true){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>vec([x,0,z])),closed,'centripetal');
  const v=[],uv=[],idx=[];const n=points.length*14;
  for(let i=0;i<=n;i++){
    const p=curve.getPoint(i/n),t=curve.getTangent(i/n);
    for(const side of [-1,1]){const w=side*width*(1+.1*Math.sin(i*.62)+.045*Math.cos(i*2.3));
      const x=p.x+t.z*w,z=p.z-t.x*w;v.push(x,.032,z);uv.push(x/9,z/9)}
    if(i){const j=i*2;idx.push(j-2,j,j-1,j,j+1,j-1)}
  }
  mesh(geom(v,idx,null,uv),earth);return curve;
}
section('Đồng cỏ và lối mòn');
const yard=new T.PlaneGeometry(340,340);yard.rotateX(-Math.PI/2);
const u=yard.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*34,u.getY(i)*34);
mesh(yard,meadow);
const path=groundRibbon([[-13,-9],[-6,-12],[2,-13],[9,-9],[10,-3],[8,3],[9,10],[4,12],[-3,10],[-11,8],[-15,4],[-13,0],[-16,-4]],.92);
const branches=[[[8,3],[4,4],[-1,3],[-5,1]], [[-11,8],[-9,5],[-4,4],[0,4]], [[-15,4],[-18,7],[-18,12],[-13,13],[-11,8]], [[-3,10],[-6,13],[-5,18],[3,19],[9,16],[9,10]], [[-16,-4],[-19,-6],[-18,-10],[-13,-9]]].map(p=>groundRibbon(p,.66,false));
for(const c of CORRIDORS)groundRibbon(c.points,1.25,false);
const patch=new T.CircleGeometry(1,60);patch.rotateX(-Math.PI/2);
for(let i=0;i<patch.attributes.uv.count;i++)patch.attributes.uv.setXY(i,patch.attributes.uv.getX(i)*1.6,patch.attributes.uv.getY(i)*1.3);
mesh(patch,earth,-2,.046,-.4,6.8,1,5.15);
const roads=[path,...branches].flatMap(c=>c.getPoints(120));
function onPath(x,z,r=1){return roads.some(p=>(p.x-x)**2+(p.z-z)**2<r*r)}
section('Hồ, đá bờ và thác');
const outline=[[8,-13],[11,-17],[18,-19],[26,-16],[30,-8],[31,1],[28,11],[24,16],[18,18],[13,16],[11.5,12],[12,7],[10,3],[12,-2],[11,-7]];
const bank=new T.CatmullRomCurve3(outline.map(([x,z])=>vec([x,0,z])),true,'centripetal').getPoints(136).slice(0,-1);
function inLake(x,z){let inside=false; for(let i=0,j=bank.length-1;i<bank.length;j=i++){const a=bank[i],b=bank[j];if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside}return inside}
{
 const v=[],c=[],uv=[],idx=[];
 const mirrored=t=>1-Math.abs((t%2+2)%2-1);
 const water=material(0xffffff,true).clone();water.userData.texture='bo-ho-trang-suong-concept.png';water.vertexColors=true;
 // Map a clear patch of lake pigment from the approved painting onto the 3D water.
 for(let ring=0;ring<=32;ring++)for(let i=0;i<bank.length;i++){
   const f=1-ring/32,p=bank[i],x=20.5+(p.x-20.5)*f,z=-.5+(p.z+.5)*f;
   const y=.12+.004*Math.sin(x*2+z*1.5);
   v.push(x,y,z);uv.push((1380+mirrored(x/4)*104)/1672,1-(465+mirrored(z/4)*60)/941);
   const tint=new T.Color(ring===0?0xc4dcac:ring===1?0xa0d3bd:0x91c8c9);
   c.push(tint.r,tint.g,tint.b);
   if(ring){const j=ring*bank.length+i,n=ring*bank.length+(i+1)%bank.length;idx.push(j-bank.length,j,n-bank.length);if(ring<32)idx.push(n-bank.length,j,n)}
 }
 mesh(geom(v,idx,c,uv),water);
}
for(let i=0;i<bank.length;i++){const p=bank[i];if(rnd()<.72)blob(p.x,.18,p.z,range(.35,1.1),range(.24,.65),range(.35,.89),pick(rocks),rnd()*6);
 if(i%4===0){for(let j=0;j<2;j++){mesh(reedClumpGeo,material(pick(greens),true),p.x+range(-.55,.55),.16,p.z+range(-.55,.55),range(.8,1.25),range(.6,1.15),range(.8,1.25),rnd()*tau)}}
}
for(let i=0;i<220;i++){const x=range(8,30),z=range(-19,18);if(inLake(x,z))blob(x,.153,z,range(.15,.76),.009,range(.015,.085),pick([0x6abeb6,0x429e9c,0x81c6c1,0x459998]),range(-.3,.3))}
for(let i=0;i<72;i++){const p=pick(bank),x=p.x*.9+2.05,z=p.z*.9-.05,r=range(.15,.4);mesh(tube,0x769456,x,.18,z,r,.035,r*.84);
 if(i%5===0){for(let j=0;j<7;j++)sprig(x,.21,z,.18,.12,0xffe7d8,tau*j/7,.9);blob(x,.25,z,.07,.07,.07,0xe6b450)}}
for(let i=0;i<23;i++){const a=rnd()*tau,r=range(0,2.3);const x=12+Math.cos(a)*r,z=-15+Math.sin(a)*r,h=2.5-r*.55;
 blob(x,h*.62,z,range(.66,1.25),h,1,pick(rocks),a);blob(x,h*1.47,z,.6,.24,.64,pick(greens),a)}
for(let j=0;j<12;j++){const x=11.16+j*.12;const col=pick([0xd5f5ed,0x84d5cf,0x57bbc3]);
 const curve=new T.CatmullRomCurve3([[x,2.75,-14.6],[x,2.64,-14],[x,2.05,-13.65],[x,.25,-13.2]].map(vec));mesh(new T.TubeGeometry(curve,8,.09,5,false),col);blob(x,.25,-13.1,.25,.12,.35,0xc1e7dc)}
function barrel(x,z,r,h,filled=false){mesh(tapered,wood,x,h/2,z,r,h,r);
 for(const f of [.16,.8])cyl(x,h*f,z,r*(1-.18*f)+.012,.065,0x594d41);
 cyl(x,h+.015,z,r*.79,.035,filled?0x61aaa8:cut)}
barrel(8,-13,.61,.85,true);beam([7.1,0,-13],[7.1,1.65,-13],.12,wood);beam([6.9,1.64,-13],[8,1.4,-13],.11,cut);beam([8,1.39,-13],[8,.88,-13],.035,0x9edbd0);
section('Trại vải, giường và đèn');
const cloth=[0xd6b388,0xe1c39a,0xe9cda6,0xd8ba93,0xf1d9b1];
const roofCloth=colored.clone();roofCloth.name='Vải bạt';
const tx=-4.4,tz=-1.4;
for(const s of [-1,1]){
 const v=[],idx=[],colors=[];
 for(let iz=0;iz<=10;iz++)for(let ix=0;ix<=8;ix++){
   const t=ix/8,u=iz/10, fold=Math.cos(iz*Math.PI)*.065*t, sag=Math.sin(Math.PI*u);
   v.push(tx+s*t*(2.95+.18*Math.cos(u*tau)),3.95-1.8*t-.28*Math.sin(t*Math.PI)-.32*sag+fold,tz+(u-.5)*5.4);
   const col=new T.Color(cloth[ix%5===0?1:2]).multiplyScalar(1-.1*Math.sin(t*9+u*4)**2);colors.push(col.r,col.g,col.b);
   if(ix&&iz){const j=iz*9+ix;idx.push(j-10,j-9,j,j-10,j,j-1)}
 }mesh(geom(v,idx,colors),roofCloth);
 for(const z of [tz-2.7,tz+2.7]){
   beam([tx+s*3.1,0,z],[tx+s*3.1,2.24,z],.075,wood);
   beam([tx+s*3.08,2.2,z],[tx+s*4.0,.18,z+(z<tz?-.55:.55)],.028,rope);
   beam([tx+s*4,0,z+(z<tz?-.55:.55)],[tx+s*4.06,.4,z+(z<tz?-.55:.55)],.065,bark);
 }}
for(const z of [tz-2.7,tz+2.7])beam([tx,0,z],[tx,4.25,z],.115,wood);
beam([tx,4,tz-3],[tx,4,tz+3],.095,wood);
for(const z of [tz-2,tz-.7,tz+.6])for(const x of [tx-2.1,tx-.45])cyl(x,.28,z,.12,.56,bark);
box(tx-1.25,.52,tz-.7,1.95,.23,3.5,wood);box(tx-1.25,.75,tz-.7,1.83,.28,3.42,0xb28a53);
box(tx-1.25,.93,tz-1.9,1.49,.25,.68,0xddc599);box(tx-1.25,.94,tz-.11,1.85,.13,1.72,0xb88954);
for(let i=0;i<5;i++)box(tx-1.25,1.011,tz-.84+i*.13,1.84,.014,.045,0x92633c);
function lantern(x,y,z){
 box(x,y,z,.33,.49,.33,0xffbc49);box(x,y+.32,z,.48,.09,.48,bark);box(x,y-.31,z,.43,.1,.43,bark);
 for(const a of [-.18,.18])for(const b of [-.18,.18])box(x+a,y,z+b,.035,.57,.035,bark);
 mesh(point,bark,x,y+.44,z,.35,.21,.35);beam([x,y+.51,z],[x,y+.78,z],.022,rope)
}
beam([-1.4,0,.95],[-1.4,3.05,.95],.11,wood);beam([-1.65,2.96,.95],[-.64,2.96,.95],.085,wood);lantern(-.73,2.18,.95);
function crate(x,z,s=1){
 box(x,.5*s,z,s*.96,s*.96,s*.94,0x6b472a);
 for(let i=0;i<5;i++){const p=(i-2)*s*.19;box(x+p,.51*s,z+s*.49,.18*s,.96*s,.055*s,wood);box(x+p,1.01*s,z,.178*s,.06*s,s,cut)}
 for(const y of [.14,.86])for(const dz of [-.5,.5])box(x,y*s,z+dz*s,1.07*s,.13*s,.074*s,cut);
 for(const dx of [-.51,.51])for(const dz of [-.51,.51])box(x+dx*s,.52*s,z+dz*s,.11*s,s,.11*s,cut)
}
crate(-6.5,2.22,1.08);crate(-5.36,2.56,.73);crate(3.72,-.1,.87);barrel(.45,-1.8,.39,1.0);barrel(.07,-.85,.34,.83);
section('Kho củi và giàn phơi cá');
for(const x of [1.3,5.7])for(const z of [-4.25,-1.0])beam([x,0,z],[x,z< -2?2.95:2.63,z],.14,wood);
for(const z of [-4.25,-1.0])beam([.94,z< -2?2.85:2.54,z],[6.03,z< -2?2.85:2.54,z],.13,bark);
for(let j=0;j<13;j++){const o=box(1.06+j*.395,2.79+range(-.025,.025),-2.63,.378,.16,4.0+range(-.17,.17),pick([wood,0xa0774f,0x966d4e,0xab8459]));o.rotation.x=.09}
for(const x of [1.3,5.7])beam([x,.45,-4.2],[x,2.5,-1.0],.084,bark);
for(let row=0;row<3;row++)for(let j=0;j<6-row;j++)log(1.65+j*.68+row*.33,.35+row*.56,-2.57,range(2.25,2.65),.34);
const fx=3.8,fz=2.9;
for(const x of [fx-1.45,fx+1.45])for(const s of [-1,1])beam([x,0,fz+s*.55],[x+s*.09,1.96,fz-s*.08],.068,wood);
beam([fx-1.79,1.7,fz],[fx+1.83,1.7,fz],.085,cut);
for(let j=0;j<6;j++){const x=fx-1.11+j*.44,y=range(.91,1.1);beam([x,1.75,fz],[x,y+.24,fz],.014,rope);
 blob(x,y,fz,.115,.32,.08,pick([0x83988c,0x899d9b,0x73877b]));mesh(point,0x697d76,x,y-.34,fz,.13,.21,.06);blob(x+.058,y+.19,fz+.05,.022,.022,.022,0x222c2a)}
section('Bếp lửa');
for(let j=0;j<13;j++){const a=j*tau/13;blob(-1+Math.cos(a)*1.08,.18,2.85+Math.sin(a)*.91,.36,.29,.31,pick(rocks),a)}
for(let j=0;j<4;j++)log(-1,.24+j*.07,2.85,1.48,.12,j*1.04);
for(let j=0;j<12;j++){const a=j*2.39,r=range(.05,.51),h=range(.58,1.35);const flame=mesh(point,pick([0xffa325,0xf07826,0xffcd3a]),-1+r*Math.cos(a),h*.46+.31,2.85+r*Math.sin(a),.24,h,.2);flame.rotation.z=range(-.28,.28)}
mesh(point,0xffe476,-1,.91,2.86,.29,1.22,.27);


section('Rừng thông và bãi gỗ');
const pineColors=[0x677b41,0x728146,0x82904e,0x596f42,0x4c6840,0x577347];
function pineTier(lobes,phase){
 const vertices=[],idx=[],c=[];
 // Jagged hanging boughs with a sunlit ridge on each branch.
 for(let k=0;k<lobes;k++){
  const a=k*tau/lobes+phase,da=tau/lobes*.57,r=.91+.1*Math.cos(k*2.4);
  const p=(rad,y,t)=>[rad*Math.cos(t),y,rad*Math.sin(t)];
  const pts=[p(.08,1,a),p(.68,.33,a-da),p(r,-.07,a-.09),p(.79,.23,a+da),p(.55,.48,a),p(.46,.04,a)];
  const j=vertices.length/3;for(const pt of pts)vertices.push(...pt);
  for(const q of [.87,.74,.68,.78,1,.57])c.push(q,q,q);
  for(const i of [0,4,1,1,4,2,4,3,2,0,3,4,1,2,5,2,3,5])idx.push(i+j)
 }return geom(vertices,idx,c);
}
const pineShapes=[pineTier(8,.18),pineTier(9,0),pineTier(7,.53)];
function pine(x,z,h){
 const a=rnd()*tau;mesh(tapered,bark,x,h*.35,z,h*.034,h*.7,h*.034,a);
 for(let j=0;j<5;j++){
   const t=j/5;mesh(pineShapes[j%3],material(pick(pineColors),true),x,h*(.24+t*.75),z,h*.27*(1-.82*t),h*(.40-.18*t),h*.24*(1-.82*t),a+j*.78)
 }
}
for(const [x,z,h] of [[-19,-13,8.6],[-22,-11,7.8],[-17,-15,9.5],[-14,-17,6.7],[-23,-16,9],[-24,-7,6.4],[-16,-20,8.7],[-20,-19,9]])pine(x,z,h);
for(let i=0;i<14;i++){const x=range(-22,-12),z=range(-17,-10);if(onPath(x,z,1.1))continue;const a=rnd()*tau;log(x,.22,z,range(1.3,3.6),.18,a);beam([x,.24,z],[x+.7,.57,z+.5],.065,bark)}
for(let j=0;j<5;j++)log(-16.9+j%3*.53+(j>2?.24:0),j>2?.67:.25,-8.15,2.6,.265,1.12);
cyl(-14,.42,-7.85,.73,.84,bark);cyl(-14,.852,-7.85,.7,.035,cut);
beam([-14.12,.91,-7.9],[-13.54,1.71,-7.83],.055,wood);
box(-14.13,.99,-7.9,.38,.22,.085,0x697677,.16);
section('Vườn cây ăn quả và bụi mọng');
const fruitColors=[0xc64b2a,0xb74924,0xd68b31,0xe0a13f],berries=[0xb5392a,0xce4735,0x942e25];
function crown(x,y,z,r){
 blob(x,y,z,r,.51*r,.93*r,pick(greens),rnd()*tau);
 for(let j=0;j<14;j++){
   const a=rnd()*tau,d=Math.sqrt(rnd()),yy=y+(1-d)*.58*r;
   sprig(x+r*d*Math.sin(a),yy,z+r*d*Math.cos(a),r*range(.28,.54),r*.31,pick(greens),a,range(.8,1.8))
 }}
for(const [x,z,s] of [[-19,5,1],[-21,8,.89],[-17.4,3.7,.83],[-21,1,.8]]){
 beam([x,0,z],[x+.17,2.7*s,z],.23*s,bark,tapered);
 for(let k=0;k<6;k++){const a=k*tau/6+.3,d=range(.85,1.48)*s,h=range(2.6,3.7)*s;
 const bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d;
 beam([x,1.25*s,z],[bx,h,bz],.105*s,bark,tapered);crown(bx,h,bz,1.14*s);
 for(let j=0;j<5;j++){const b=rnd()*tau;blob(bx+.77*s*Math.cos(b),h-.26*s,bz+.77*s*Math.sin(b),.167*s,.18*s,.17*s,pick(fruitColors))}}
}
for(let j=0;j<31;j++){const x=range(-21,-13),z=range(7.3,15);if(onPath(x,z,1.15))continue;
 const r=range(.6,1.12);crown(x,.61,z,r);for(let i=0;i<16;i++){const a=rnd()*tau;blob(x+r*.88*Math.cos(a),range(.45,.92),z+r*.82*Math.sin(a),.092,.104,.094,pick(berries))}}
section('Bốn luống rau');
for(const [xx,zz,kind] of [[-3.85,13.2,0],[.65,13.2,1],[-3.85,16.6,2],[.65,16.6,3]]){
 box(xx,.095,zz,3.89,.18,2.7,0x715438);
 for(let row=0;row<3;row++){
 const z=zz+(row-1)*.79;blob(xx,.18,z,2,.21,.34,0x87623f);
 for(let i=0;i<6;i++){
 const x=xx+(i-2.5)*.61;
 if(kind===0){beam([x,.18,z],[x+.04,1.62,z],.032,cut);
 for(let j=0;j<10;j++){const a=j*2.399;const y=.3+j*.115; sprig(x,y,z,.43,.22,pick(greens),a,1.03);
 if(j%2===0)blob(x+.17*Math.sin(a),y+.06,z+.17*Math.cos(a),.114,.105,.109,0xc5462e)}
 }else{if(kind===3)mesh(point,0xdc7a24,x,.24,z,.103,.33,.103).rotation.z=Math.PI;
 if(kind===2)blob(x,.41,z,.25,.21,.24,0xa8bd6a);
 for(let j=0;j<7;j++)sprig(x,.2,z,kind===2?.47:.59,kind===3?.08:.34,pick(kind===2?[0x93af59,0xb0c66f,0x779847]:greens),j*tau/7,range(.38,1.12))}
 }}
 if(kind===0)for(const h of [.7,1.24])beam([xx-1.69,h,zz],[xx+1.7,h,zz],.028,rope)
}
section('Đồng hoa, dương xỉ và đá rêu');
for(let j=0;j<1300;j++){
 const x=range(-29,33),z=range(-24,24);
 if(inLake(x,z)||onPath(x,z,.99)||((x+2)/7)**2+((z+.4)/5.2)**2<1||
   (x>-6&&x<3&&z>11.6&&z<18.2))continue;
 const s=range(.75,1.45),a=rnd()*tau;
 mesh(tuftGeo,material(pick(greens),true),x,.02,z,s,s*range(.8,1.35),s,a);
 if(j%5===0){
  mesh(pick(flowerVariants),coloredFlat,x+range(-.25,.25),.02,z+range(-.25,.25),s*.85,s*.95,s*.85,rnd()*tau);
 }}
for(let i=0;i<55;i++){
 const p=path.getPoint(rnd()),x=p.x+range(-1.35,1.35),z=p.z+range(-1.35,1.35);
 blob(x,.057,z,range(.08,.25),range(.03,.075),range(.08,.25),pick(rocks));
}
for(let i=0;i<72;i++){const x=range(-29,29),z=range(-23,24);if(inLake(x,z)||onPath(x,z,1.8)||Math.hypot(x,z)<12||(z>9&&Math.abs(x)<8))continue;
 const s=range(.22,.8);blob(x,.21*s,z,s,.68*s,s*.78,pick(rocks),rnd()*6);blob(x,.59*s,z,s*.5,.15*s,s*.48,0x839057)}
section('Rừng xa và các dãy núi');
function nearPlayable(x,z,pad=2.8){
 for(const b of BIOMES)if(Math.hypot(x-b.x,z-b.z)<b.radius+pad)return true;
 for(const c of CORRIDORS)if(pointInCorridor(x,z,{...c,halfWidth:c.halfWidth+pad}))return true;
 return false;
}
for(let i=0;i<220;i++){const a=(i*.61803398875%1)*tau,r=range(32,54),px=Math.cos(a)*r,pz=Math.sin(a)*r;if(!nearPlayable(px,pz,2.6))pine(px,pz,range(4.4,10))}
for(let i=0;i<160;i++){const a=(i*.61803398875%1)*tau,r=range(85,108),px=Math.cos(a)*r,pz=Math.sin(a)*r;if(!nearPlayable(px,pz,3.0))pine(px,pz,range(5.2,11))}
for(let layer=0;layer<3;layer++){
 const v=[],idx=[],c=[];const n=160,rad=116+layer*16;
 for(let i=0;i<=n;i++){const a=i/n*tau;const h=8+layer*3.2+Math.pow(.5+.5*Math.sin(a*(7+layer)+.7*layer),2)*7+Math.sin(a*17)*1.4+Math.cos(a*33)*.6;
 for(const [r,y,col] of [[rad-6,-.2,0x637567],[rad,h*.64,0x778777],[rad+2,h,0x899389]]){
 v.push(Math.cos(a)*r,y,Math.sin(a)*r);const color=new T.Color(col).lerp(new T.Color(0xb9b9b8),layer*.22);c.push(color.r,color.g,color.b)}
 if(i){const k=i*3;idx.push(k-3,k,k+1,k-3,k+1,k-2,k-2,k+1,k+2,k-2,k+2,k-1)}
 }mesh(geom(v,idx,c),colored)
}
section('An Kha, Phúc, Lành và Mộc');
for(const [create,x,z,angle] of [[()=>makeCourier().root,6.65,-11.8,1.8],[makePhuc,6.7,12.8,-.4],[makeLanh,-14.7,10.9,-2.9],[makeMoc,-15.25,-7.6,-.1]]){
 const actor=create();actor.scale.multiplyScalar(.041);actor.rotation.y=angle;actor.position.set(x,.08,z);zone.add(actor);
}


section('Vách đan và đồ dùng trong trại');
for(const s of [-1,1]){
 const x=tx+s*2.82;
 for(let j=0;j<6;j++)beam([x,.08,tz-2.5+j*.88],[x,1.9,tz-2.5+j*.88],.055,wood);
 for(let j=0;j<6;j++)beam([x,.15+j*.26,tz-2.55],[x,.16+j*.26,tz+2.14],.043,pick([wood,cut,0xa78151]));
}
for(let i=0;i<13;i++){
 const dx=(i-6)*.42,h=3.67-Math.abs(dx)*.57;box(tx+dx,h*.5,tz-2.6,.415,h,.07,pick([0xc5a67a,0xcdb188,0xd0b68e]));
}
for(const [x,z,r] of [[3.5,-.1,.42],[-6.8,2.8,.32]]){
 cyl(x,.35,z,r,.66,0x966a3b);for(let i=0;i<7;i++)cyl(x,.07+i*.092,z,r+.014,.034,0xc5a166);
 for(let i=0;i<13;i++){const a=i*tau/13;beam([x+r*Math.cos(a),0,z+r*Math.sin(a)],[x+r*Math.cos(a),.65,z+r*Math.sin(a)],.02,0xc9a775)}
 cyl(x,.7,z,r*.88,.035,0x765433);
}
function rotateZone(name,x,z,r){
 const group=scene.children.find(o=>o.name===name);
 group.position.set(x*(1-Math.cos(r))-z*Math.sin(r),0,z*(1-Math.cos(r))+x*Math.sin(r));
 group.rotation.y=r;
}
rotateZone('Trại vải, giường và đèn',tx,tz,.48);
rotateZone('Vách đan và đồ dùng trong trại',tx,tz,.48);
rotateZone('Kho củi và giàn phơi cá',3,-2,-.32);
section('Dải cỏ ven đường và hoa dại');
for(let j=0;j<1000;j++){
 const curve=pick([path,path,path,...branches]),t=rnd(),p=curve.getPoint(t),n=curve.getTangent(t),side=rnd()<.5?-1:1;
 const off=(curve===path?.94:.67)*range(.86,1.4)*side;
 const x=p.x+n.z*off,z=p.z-n.x*off;
 if(inLake(x,z)||Math.hypot(x+2,z-.5)<6)continue;
 mesh(tuftGeo,material(pick(greens),true),x,.03,z,range(.75,1.25),range(.65,1.2),range(.75,1.25),rnd()*tau)
}
for(let j=0;j<90;j++){const bx=range(-24,18),bz=range(-18,21);
 if(onPath(bx,bz,1.6)||inLake(bx,bz)||Math.hypot(bx+2,bz)<7||(Math.abs(bx)<7&&bz>11))continue;
 const fGeo=pick(flowerVariants);
 for(let i=0;i<5;i++){const x=bx+range(-.65,.65),z=bz+range(-.65,.65),s=range(.8,1.35);
 mesh(fGeo,coloredFlat,x,0,z,s,s,s,rnd()*tau);
 }}
for(let i=0;i<22;i++){const x=range(12,26),z=range(17,21);if(inLake(x,z))continue;
 const r=range(.45,1.1);blob(x,.33*r,z,r,.63*r,r*.8,pick(rocks),rnd()*tau);
 mesh(fernGeo,material(pick(greens),true),x+r*.65,0,z,r*1.1,r*1.1,r*1.1,rnd()*tau)}
section('Cây thông ngoài rìa');
for(let j=0;j<230;j++){const a=j*2.4,r=range(38,55),px=Math.sin(a)*r,pz=Math.cos(a)*r;if(!nearPlayable(px,pz,2.6))pine(px,pz,range(3.7,8.2))}
section('Nền trời quanh thung lũng');
const backdrop=material(0xffffff,true).clone();backdrop.userData.texture='mountain-backdrop.png';backdrop.userData.unlit=true;
const drum=new T.CylinderGeometry(176,176,130,120,1,true);
const du=drum.attributes.uv;
for(let i=0;i<du.count;i++)du.setX(i,1-Math.abs((du.getX(i)*4)%2-1));
mesh(drum,backdrop,0,42,0);
section('Lau sậy, gợn sóng và đá quanh bếp');
const reeds=[0x6b8534,0x9da43e,0x9eb748,0xb8b34d,0x819840];
for(let i=0;i<bank.length;i+=3){
 if(rnd()>.82)continue;
 const p=bank[i],x=p.x,z=p.z;
 for(let j=0;j<2;j++){
  const dx=range(-.4,.4),dz=range(-.4,.4),s=range(.85,1.35);
  mesh(reedClumpGeo,material(pick(reeds),true),x+dx,.12,z+dz,s,s*range(.85,1.3),s,rnd()*tau);
  if(j===0){
   const b=[x+dx,.12,z+dz],t=[x+dx+.18,1.15*s,z+dz-.12];
   beam(b,t,.021,0x869945);
   beam([t[0]-.027,1.15*s-.19,t[2]+.018],[t[0]+.003,1.15*s+.038,t[2]-.002],.053,0xab722c);
  }
 }
}
for(let i=0;i<52;i++){
 const p=pick(bank),x=p.x*.95+1.025,z=p.z*.95-.025,r=range(.13,.31);
 blob(x,.123,z,r,.058,r*.77,pick([0x528e83,0x649f91,0x568c81,0x619a89]),rnd()*tau);
}
for(let i=0;i<4;i++){
 const arc=new T.TorusGeometry(.4+i*.23,.015,5,36,Math.PI*(1.1+i*.14));
 mesh(arc,pick([0xb3d5c4,0xc2e1d9,0x83c6bc]),11.9,.18+i*.005,-13.01,1,1,1).rotation.x=-Math.PI/2;
}
for(const [x,z,h,r] of [[-3,3.69,.43,.44],[.58,4.49,.43,.54],[.57,1.01,.34,.37]]){
 mesh(tapered,bark,x,h/2,z,r,h,r);cyl(x,h+.006,z,r*.78,.021,cut);
 for(let j=0;j<4;j++){const a=j*tau/4;beam([x+r*.9*Math.cos(a),.013,z+r*.9*Math.sin(a)],[x+r*1.44*Math.cos(a),.013,z+r*1.44*Math.sin(a)],.045,bark)}
}

// =====================================================================
// CRAFTSMANSHIP HELPERS FOR EXPANSION BIOMES (y = 0 flat plane, 1:1 detail)
// =====================================================================
const waterMat=material(0xffffff,true).clone();waterMat.userData.texture='bo-ho-trang-suong-concept.png';waterMat.vertexColors=true;

function organicClearing(cx,cz,rx,rz,mat,y=.036,seedVal=3,segs=48){
 const pts=[];
 for(let i=0;i<16;i++){
  const a=i/16*tau,w=1+.11*Math.sin(i*2.7+seedVal)+.07*Math.cos(i*4.3+seedVal);
  pts.push(vec([cx+Math.cos(a)*rx*w,0,cz+Math.sin(a)*rz*w]));
 }
 const curve=new T.CatmullRomCurve3(pts,true,'centripetal').getPoints(segs);
 const v=[cx,y,cz],uv=[cx/9,cz/9],idx=[];
 for(let i=0;i<curve.length;i++){
  const p=curve[i];v.push(p.x,y,p.z);uv.push(p.x/9,p.z/9);
  idx.push(0,1+(i+1)%curve.length,1+i);
 }
 mesh(geom(v,idx,null,uv),mat);
 return curve;
}

function dressCurveEdges(curve,tuftDensity=1,flowerChance=.32,pebbleChance=.4,skipFn=null){
 for(let i=0;i<curve.length;i++){
  const p=curve[i],n=curve[(i+1)%curve.length],tx=n.x-p.x,tz=n.z-p.z,len=Math.hypot(tx,tz)||1;
  const nx=-tz/len,nz=tx/len;
  for(let k=0;k<tuftDensity;k++){
   const off=range(-.28,.48),x=p.x+nx*off+range(-.25,.25),z=p.z+nz*off+range(-.25,.25);
   if(skipFn&&skipFn(x,z))continue;
   mesh(tuftGeo,material(pick(greens),true),x,.02,z,range(.8,1.35),range(.8,1.4),range(.8,1.35),rnd()*tau);
   if(rnd()<flowerChance)mesh(pick(flowerVariants),coloredFlat,x+range(-.2,.2),.02,z+range(-.2,.2),range(.85,1.25),range(.85,1.3),range(.85,1.25),rnd()*tau);
  }
  if(rnd()<pebbleChance){
   const x=p.x+range(-.45,.45),z=p.z+range(-.45,.45);
   if(!skipFn||!skipFn(x,z))blob(x,.05,z,range(.08,.24),range(.035,.08),range(.08,.24),pick(rocks),rnd()*tau);
  }
 }
}

function organicWater(outline,cx,cz,y=.10,rippleCount=110,rockSkipFn=null){
 const bankPts=new T.CatmullRomCurve3(outline.map(([x,z])=>vec([x,0,z])),true,'centripetal').getPoints(84).slice(0,-1);
 const v=[],c=[],uv=[],idx=[];
 const mirrored=t=>1-Math.abs((t%2+2)%2-1);
 for(let ring=0;ring<=14;ring++)for(let i=0;i<bankPts.length;i++){
  const f=1-ring/14,p=bankPts[i],x=cx+(p.x-cx)*f,z=cz+(p.z-cz)*f;
  v.push(x,y+.003*Math.sin(x*2+z*1.5),z);
  uv.push((1380+mirrored(x/4)*104)/1672,1-(465+mirrored(z/4)*60)/941);
  const tint=new T.Color(ring===0?0xc4dcac:ring===1?0xa0d3bd:0x91c8c9);
  c.push(tint.r,tint.g,tint.b);
  if(ring){const j=ring*bankPts.length+i,n=ring*bankPts.length+(i+1)%bankPts.length;idx.push(j-bankPts.length,j,n-bankPts.length);if(ring<14)idx.push(n-bankPts.length,j,n)}
 }
 mesh(geom(v,idx,c,uv),waterMat);
 // Bank stones & reeds along water perimeter (exact lake_camp technique)
 for(let i=0;i<bankPts.length;i++){
  const p=bankPts[i];
  if(rockSkipFn&&rockSkipFn(p.x,p.z))continue;
  if(rnd()<.68)blob(p.x,.14,p.z,range(.28,.85),range(.18,.48),range(.28,.75),pick(rocks),rnd()*6);
  if(i%3===0)mesh(tuftGeo,material(pick(greens),true),p.x+range(-.35,.35),.12,p.z+range(-.35,.35),range(.9,1.4),range(1.0,1.6),range(.9,1.4),rnd()*tau);
 }
 // Water surface shimmer flecks
 const xs=bankPts.map(p=>p.x),zs=bankPts.map(p=>p.z);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
 const inside=(x,z)=>{let ins=false;for(let i=0,j=bankPts.length-1;i<bankPts.length;j=i++){const a=bankPts[i],b=bankPts[j];if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)ins=!ins}return ins};
 for(let i=0;i<rippleCount;i++){
  const rx=range(minX,maxX),rz=range(minZ,maxZ);
  if(inside(rx,rz))blob(rx,y+.025,rz,range(.14,.62),.008,range(.015,.07),pick([0x6abeb6,0x429e9c,0x81c6c1,0x459998]),range(-.25,.25));
 }
 return {bankPts,inside};
}

function warningX(x,z,ry=0){
 const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;zone.add(g);
 const post=new T.Mesh(tube,material(bark));post.position.set(0,.78,0);post.scale.set(.085,1.56,.085);g.add(post);
 for(const ang of [.64,-.64]){
  const slat=new T.Mesh(cube,material(wood));slat.position.set(0,1.18,.09);slat.scale.set(.95,.14,.07);slat.rotation.z=ang;g.add(slat);
 }
 const lash=new T.Mesh(cube,material(rope));lash.position.set(0,1.18,.1);lash.scale.set(.2,.2,.12);g.add(lash);
}
function fireRing(cx,cz,r=1.05){
 for(let j=0;j<13;j++){const a=j*tau/13;blob(cx+Math.cos(a)*r,.18,cz+Math.sin(a)*r,.36,.28,.31,pick(rocks),a)}
 for(let j=0;j<4;j++)log(cx,.24+j*.07,cz,1.42,.11,j*1.04);
 for(let j=0;j<11;j++){const a=j*2.39,rr=range(.05,.46),h=range(.58,1.28);const f=mesh(point,pick([0xffa325,0xf07826,0xffcd3a]),cx+rr*Math.cos(a),h*.46+.28,cz+rr*Math.sin(a),.23,h,.19);f.rotation.z=range(-.25,.25)}
 mesh(point,0xffe476,cx,.88,cz,.27,1.15,.25);
}
function postLantern(x,z,dirX=1){
 beam([x,0,z],[x,2.65,z],.11,wood);beam([x-.2*dirX,2.56,z],[x+.92*dirX,2.56,z],.085,wood);
 beam([x,2.05,z],[x+.48*dirX,2.54,z],.05,bark);
 lantern(x+.82*dirX,1.95,z);
}
function wovenBasket(x,z,r=.36,h=.62){
 cyl(x,h*.5,z,r,h,0x966a3b);
 for(let i=0;i<6;i++)cyl(x,.06+i*(h*.14),z,r+.012,.03,0xc5a166);
 for(let i=0;i<11;i++){const a=i*tau/11;beam([x+r*Math.cos(a),0,z+r*Math.sin(a)],[x+r*Math.cos(a),h,z+r*Math.sin(a)],.018,0xc9a775)}
 cyl(x,h+.02,z,r*.88,.03,0x765433);
}
function fishTrap(x,z,ang=0){
 const dx=Math.sin(ang),dz=Math.cos(ang),len=1.05,r=.24;
 beam([x-dx*len*.48,.16,z-dz*len*.48],[x+dx*len*.48,.16,z+dz*len*.48],r*.72,0x3a4842);
 for(let i=0;i<5;i++){
  const t=(i/4-.5)*len;
  beam([x+dx*(t-.02),.16,z+dz*(t-.02)],[x+dx*(t+.02),.16,z+dz*(t+.02)],r*(1-.08*Math.abs(t)),0xc5a166);
 }
 for(let k=0;k<8;k++){
  const a=k*tau/8,ox=Math.cos(a)*r*.95,oy=Math.sin(a)*r*.95;
  beam([x-dx*len*.5+ox*dz,.16+oy,z-dz*len*.5-ox*dx],[x+dx*len*.5+ox*dz,.16+oy,z+dz*len*.5-ox*dx],.016,0xd0ae7f);
 }
 beam([x-dx*.45,0,z-dz*.45],[x-dx*.45,.85,z-dz*.45],.05,bark);
}
function fernCluster(x,z,s=1){
 mesh(fernGeo,material(pick(greens),true),x,.04,z,s,s,s,rnd()*tau);
}

// =====================================================================
// BIOME 2: RỪNG SÂU PHÍA BẮC (0, -58) — 1:1 with rung-sau/*.jpg
// =====================================================================
section('Rừng sâu phía Bắc');
{
 const cx=0,cz=-58;
 const clearingCurve=organicClearing(cx,cz,7.4,6.9,earth,.038,11,48);
 dressCurveEdges(clearingCurve,2,.38,.55);
 fireRing(cx,cz,1.02);
 for(const [sx,sz] of [[-1.95,1.45],[1.95,1.45],[-1.95,-1.5],[1.95,-1.5]]){
  cyl(cx+sx,.22,cz+sz,.31,.44,bark);cyl(cx+sx,.45,cz+sz,.29,.025,cut);
  for(let k=0;k<4;k++){const a=k*tau/4;beam([cx+sx+.28*Math.cos(a),.02,cz+sz+.28*Math.sin(a)],[cx+sx+.44*Math.cos(a),.02,cz+sz+.44*Math.sin(a)],.04,bark)}
 }
 postLantern(cx-3.2,cz,1);
 crate(cx-3.8,cz+1.05,.92);crate(cx-2.65,cz-1.1,.78);crate(cx-4.3,cz-.5,.7);
 // Covered timber woodshed (+3.2, -60)
 for(const x of [cx+1.8,cx+4.6])for(const z of [cz-2.9,cz-1.1])beam([x,0,z],[x,1.75,z],.11,wood);
 for(let j=0;j<9;j++){const o=box(cx+1.65+j*.39,1.78,cz-2.0,.36,.12,2.4,pick([wood,0xa0774f]));o.rotation.x=.1}
 for(let r=0;r<2;r++)for(let j=0;j<3-r;j++)log(cx+2.4+j*.55+r*.25,.25+r*.42,cz-2.0,1.9,.22);
 crate(cx+2.2,cz-.35,.78);crate(cx+4.1,cz-.35,.82);barrel(cx+1.3,cz-2.1,.32,.8);
 // North mossy fallen logs + chopping stump with embedded axe + stacked logs
 for(const [lx,lz,ang] of [[-2.4,-66.5,.25],[1.2,-67.8,-.18],[.8,-69.8,.38]]){
  log(lx,.42,lz,3.5,.39,ang);
  for(let m=-2;m<=2;m++){
   const mx=lx+Math.sin(ang)*m*.52+range(-.06,.06),mz=lz+Math.cos(ang)*m*.52+range(-.06,.06);
   blob(mx,.78,mz,range(.28,.45),range(.12,.22),range(.25,.4),pick([0x6d8f44,0x7fa04d,0x5a7938]),rnd()*tau);
  }
 }
 cyl(3.8,.35,-67.2,.5,.7,bark);cyl(3.8,.71,-67.2,.47,.03,cut);
 beam([3.7,.76,-67.25],[4.15,1.42,-67.18],.045,wood);box(3.7,.83,-67.25,.32,.18,.07,0x697677,.16);
 for(let i=0;i<10;i++){const a=i*.62,r=range(1.2,4.5);log(1.2+Math.cos(a)*r,.14,-67.6+Math.sin(a)*r*.65,range(.9,1.8),.11,rnd()*tau)}
 for(let r=0;r<3;r++)for(let j=0;j<4-r;j++)log(5.2+j*.52+r*.24,.28+r*.44,cz-9.6,2.4,.24,.22);
 // East expressive mushroom & herb glade (+10.5, -57.5)
 const mushCoords=[[8.4,-56.0,.72,true],[9.8,-57.2,.62,true],[10.9,-55.6,.48,false],[11.6,-58.1,.68,true],[9.4,-59.1,.52,false],[8.3,-58.5,.45,false],[12.3,-56.9,.58,true],[10.4,-59.8,.62,true],[11.5,-59.6,.46,false],[7.8,-57.2,.50,false]];
 for(const [mx,mz,s,red] of mushCoords){
  cyl(mx,.24*s,mz,.13*s,.48*s,0xe8d9b8);
  mesh(point,red?0xc6493f:0xe09644,mx,.62*s,mz,.46*s,.38*s,.46*s);
  if(red)for(let k=0;k<4;k++){const a=k*tau/4;blob(mx+Math.cos(a)*.22*s,.58*s,mz+Math.sin(a)*.22*s,.06*s,.05*s,.06*s,0xf6efd9)}
 }
 for(const [bx,bz] of [[9.7,-55.1],[12.1,-59.2],[8.8,-59.6],[11.8,-55.8]]){crown(bx,.58,bz,.95);fernCluster(bx+range(-.9,.9),bz+range(-.9,.9),range(.7,1.1))}
 // West jagged thorny bramble vines (-10.5, -58) + 2 rope-lashed X-stakes
 for(let i=0;i<15;i++){
  const t=i/14,bx=-10.0-Math.sin(t*Math.PI)*3.1,bz=-63.5+t*11.0,h=range(.75,1.25),span=range(.85,1.25);
  const segs=[[bx,.05,bz-span],[bx-.18,h*.7,bz-span*.4],[bx+.1,h,bz],[bx-.12,h*.65,bz+span*.45],[bx,.05,bz+span]];
  for(let k=0;k<segs.length-1;k++){
   beam(segs[k],segs[k+1],.065,i%2?0x362b3b:0x47384d);
   if(k===1||k===2)mesh(point,0x271e2b,segs[k][0],segs[k][1]+.14,segs[k][2],.055,.22,.055).rotation.z=range(-.4,.4);
  }
 }
 warningX(-8.0,-55.4,.32);warningX(-8.0,-60.6,-.32);
 // Lush ground ferns, wildflowers, mossy rocks & dense multi-ring ancient pines
 for(let i=0;i<42;i++){
  const a=rnd()*tau,r=range(8.0,19.5),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
  if(nearPlayable(x,z,-1)&&Math.hypot(x-cx,z-cz)<8.5)continue;
  if(i%2===0)fernCluster(x,z,range(.75,1.25));
  else mesh(pick(flowerVariants),coloredFlat,x,.02,z,range(.85,1.25),range(.9,1.3),range(.85,1.25),rnd()*tau);
  if(i%5===0){const rs=range(.35,.75);blob(x,.22*rs,z,rs,.68*rs,rs*.8,pick(rocks),rnd()*6);blob(x,.56*rs,z,rs*.5,.14*rs,rs*.48,0x738a49)}
 }
 for(let i=0;i<54;i++){
  const a=i/54*tau+(i%3)*.06,r=18.2+(i%3)*2.9+range(-.6,.8),px=cx+Math.cos(a)*r,pz=cz+Math.sin(a)*r;
  if(!nearPlayable(px,pz,2.0)||Math.hypot(px-cx,pz-cz)>18.0){
   if(!CORRIDORS.some(c=>pointInCorridor(px,pz,{...c,halfWidth:c.halfWidth+1.2})))pine(px,pz,range(5.6,9.8));
  }
 }
}

// =====================================================================
// BIOME 3: BÃI ĐÁ & KHE GIÓ PHÍA TÂY (-58, 0) — 1:1 with bai-da-khe-gio/*.jpg
// =====================================================================
section('Bãi đá và khe gió phía Tây');
{
 const cx=-58,cz=0;
 const clearingCurve=organicClearing(cx,cz,8.4,7.9,earth,.036,23,52);
 dressCurveEdges(clearingCurve,2,.45,.65);
 // Gravel loop pebbles inside clearing
 for(let i=0;i<85;i++){
  const a=rnd()*tau,r=range(2.2,9.8),px=cx+Math.cos(a)*r,pz=cz+Math.sin(a)*r;
  blob(px,.055,pz,range(.09,.28),range(.04,.11),range(.09,.28),pick(rocks),rnd()*tau);
 }
 fireRing(cx,cz,1.18);
 // Sturdy L-shaped wooden windbreak fence SE
 for(const [fx,fz,ry] of [[cx+1.55,cz+2.05,0],[cx+2.95,cz+.65,Math.PI/2]]){
  for(const d of [-.9,0,.9])beam([fx+Math.cos(ry)*d,0,fz-Math.sin(ry)*d],[fx+Math.cos(ry)*d,1.25,fz-Math.sin(ry)*d],.085,bark);
  for(const h of [.36,.68,1.0])box(fx,h,fz,2.05,.15,.08,pick([wood,0x94704c]),ry);
 }
 postLantern(cx+1.9,cz-2.0,-1);
 // 2 Blacksmith anvils on root-flared stumps + crates
 for(const [ax,az] of [[cx-3.1,cz+.7],[cx+2.8,cz-3.1]]){
  cyl(ax,.3,az,.46,.6,bark);cyl(ax,.61,az,.43,.03,cut);
  box(ax,.75,az,.62,.25,.32,0x494e56);box(ax+.35,.82,az,.26,.12,.18,0x494e56);
 }
 crate(cx-.5,cz+2.8,.82);crate(cx+.6,cz+2.9,.82);
 // West faceted cliff amphitheater + glossy black coal mineral seam (-68.5, -1.2)
 for(let i=0;i<24;i++){
  const z=-17.5+i*1.55,h=4.6+(i%5)*1.9,x=-72.2-(i%3)*1.6;
  blob(x,h*.44,z,range(2.0,3.2),h,range(2.1,3.4),pick([0x7a766a,0x8a8376,0x646762,0x989182]),i*.5);
  if(i%2===0)blob(x+2.0,h*.22,z+range(-.5,.5),1.5,h*.42,1.6,pick(rocks),i);
 }
 for(const [ox,oy,oz,r] of [[-68.5,.55,-1.2,.98],[-67.8,1.1,-2.1,.82],[-68.1,.6,-.1,.78],[-67.3,.4,-2.4,.58],[-69.0,1.4,-1.2,.72],[-67.1,.2,-.9,.35],[-66.6,.18,-1.8,.28]]){
  blob(ox,oy,oz,r,r*.95,r*.9,ox>-67.2?0x2e353d:0x20252b,ox);
 }
 // Coal crates + pickaxe props
 crate(-65.4,-3.3,.85);crate(-65.4,1.0,.85);
 for(const [px,pz] of [[-65.4,-3.3],[-65.4,1.0]]){
  for(let k=0;k<4;k++)blob(px+range(-.2,.2),.8,pz+range(-.2,.2),.16,.14,.16,0x22272d,k);
  beam([px+.55,.04,pz+.45],[px+.35,.72,pz+.25],.035,wood);
  box(px+.35,.72,pz+.25,.42,.08,.08,0x585f68,.6);
 }
 // North rockslide rubble & 3 double-plank warning posts (-58, -12.5)
 for(let i=0;i<22;i++){
  const rx=-66+i*.75,rz=-13.2+Math.sin(i*1.4)*2.4,r=range(.45,1.05);
  blob(rx,.38*r,rz,r,.72*r,r*.82,pick(rocks),i);
  if(i%4===0)mesh(pick(flowerVariants),coloredFlat,rx+range(-.4,.4),.02,rz+.8,1,1,1,rnd()*tau);
 }
 warningX(-61.8,-10.2,.25);warningX(-58,-11.2,0);warningX(-54.2,-10.2,-.25);
 // East split-rail gate fences + mossy boulders + flower clumps
 for(const gz of [-3.2,3.2]){
  cyl(-44,.6,gz,.2,1.2,bark);box(-44,.52,gz+(gz<0?-.9:.9),.16,.14,1.8,wood);box(-44,.9,gz+(gz<0?-.9:.9),.16,.14,1.8,wood);
  blob(-44.3,.28,gz+(gz<0?-1.9:1.9),.85,.55,.78,pick(rocks),gz);
 }
 for(let i=0;i<24;i++){
  const a=rnd()*tau,r=range(9.0,17.5),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
  if(x<-67)continue;
  mesh(pick(flowerVariants),coloredFlat,x,.02,z,range(.9,1.3),range(.9,1.3),range(.9,1.3),rnd()*tau);
  if(i%3===0)mesh(tuftGeo,material(pick(greens),true),x+range(-.4,.4),.02,z+range(-.4,.4),1.1,1.2,1.1,rnd()*tau);
 }
 for(let i=0;i<20;i++){
  const a=-Math.PI*.35+i/19*(Math.PI*1.35),r=16.5+(i%2)*2.8,px=cx+Math.cos(a)*r,pz=cz+Math.sin(a)*r;
  if(px>-67&&!CORRIDORS.some(c=>pointInCorridor(px,pz,{...c,halfWidth:c.halfWidth+1.2})))pine(px,pz,range(4.4,7.2));
 }
}

section('Đá lở chặn đường');
{
 const rx=-41,rz=-41;
 for(let i=0;i<14;i++){const a=i/14*tau,rr=.7+(i%3)*1.15,sz=.75+(i%3)*.38;blob(rx+Math.cos(a)*rr,.44*sz,rz+Math.sin(a)*rr,sz,.78*sz,sz*.88,pick(rocks),a)}
 warningX(rx+2.0,rz+2.8,.6);warningX(rx-2.2,rz-2.4,-.6);
}

// =====================================================================
// BIOME 4: ĐẦM LẦY LAU SẬY PHÍA NAM (0, +58) — 1:1 with dam-lay-lau-say/*.jpg
// =====================================================================
section('Đầm lầy lau sậy phía Nam');
{
 const cx=0,cz=58;
 const isletCurve=organicClearing(cx,cz,6.8,6.2,earth,.04,37,48);
 dressCurveEdges(isletCurve,2,.4,.5,(x,z)=>x>5.5||x<-5.5);

 // West organic textured wet mudflat (-10.5, 58.2) + flat glossy puddles (no rock walls) + faceted stepping stones
 const mudMat=earth.clone();mudMat.color.setHex(0x82654c);
 const mudCurve=organicClearing(-10.5,58.2,6.4,6.6,mudMat,.044,41,44);
 dressCurveEdges(mudCurve,2,.2,.35,(x,z)=>x>-5.5);
 const noRocks=()=>true;
 organicWater([[-12.2,55.5],[-10.0,55.2],[-9.0,56.5],[-10.6,57.6],[-12.4,56.8]],-10.8,56.4,.065,12,noRocks);
 organicWater([[-13.2,58.8],[-10.4,58.4],[-9.4,59.8],[-11.0,61.0],[-13.5,60.2]],-11.5,59.6,.065,14,noRocks);
 organicWater([[-9.5,59.8],[-7.6,59.5],[-7.4,61.2],[-9.2,61.5]],-8.4,60.5,.065,8,noRocks);
 for(const [i,[sx,sz]] of [[-7.8,56.0],[-9.1,57.5],[-10.6,58.6],[-12.1,60.1],[-8.9,61.1],[-11.8,57.3],[-9.9,60.2]].entries()){
  mesh(slabGeos[i%3],flatStone(pick(rocks)),sx,.06,sz,.56,.75,.48,i*1.1);
 }

 // Single continuous organic East & South jade marsh lake (exact lake_camp shader!)
 const marshOutline=[[6.2,51.2],[12.5,50.8],[19.5,53.5],[22.0,61.0],[19.0,69.5],[11.5,74.5],[1.5,75.2],[-5.8,72.2],[-4.2,66.2],[2.5,64.8],[5.8,61.8],[5.4,56.5]];
 const marshLake=organicWater(marshOutline,10.5,63.0,.088,135,(x,z)=>x<6.5&&z<64.5);
 // Lily pads & blooming lotus flowers inside the marsh lake
 for(let i=0;i<36;i++){
  const lx=range(-3.0,19.5),lz=range(52.5,73.5);
  if(!marshLake.inside(lx,lz))continue;
  mesh(tube,0x769456,lx,.115,lz,range(.28,.48),.032,range(.24,.42));
  if(i%3===0){for(let k=0;k<7;k++)sprig(lx,.145,lz,.17,.12,0xf5c8cd,tau*k/7,.9);blob(lx,.18,lz,.06,.06,.06,0xe6b450)}
 }
 // Dense golden cattails & marsh reeds around marsh rim
 for(let i=0;i<54;i++){
  const p=marshLake.bankPts[Math.floor((i/54)*marshLake.bankPts.length)];
  const rx=p.x+range(-.65,.65),rz=p.z+range(-.65,.65);
  if(rx<5.2&&rz<64.5)continue;
  mesh(reedClumpGeo,material(pick(reeds),true),rx,.08,rz,range(.85,1.3),range(.9,1.45),range(.85,1.3),rnd()*tau);
  if(i%2===0){beam([rx,.08,rz],[rx+.1,1.15,rz-.08],.018,0x869945);beam([rx+.08,.96,rz-.06],[rx+.11,1.22,rz-.09],.045,0x694225)}
 }

 // Center Islet: A-frame reed-drying rack + 5 thick waist-tied golden reed sheaves
 for(const sx of [-1.45,1.45])for(const s of [-1,1])beam([cx+sx,0,cz+s*.58],[cx+sx,1.68,cz],.075,bark);
 beam([cx-1.85,1.6,cz],[cx+1.85,1.6,cz],.072,wood);
 for(let i=-2;i<=2;i++){
  const rx=cx+i*.55;
  mesh(tapered,0xd6b152,rx,1.12,cz,.22,.78,.22);
  mesh(point,0xc9a140,rx,1.38,cz,.14,.32,.14);
  cyl(rx,1.24,cz,.18,.06,rope);
 }
 postLantern(cx-3.2,cz-2.0,1);
 for(const [rx,rz] of [[-2.3,59.5],[-2.95,60.05]]){log(rx,.24,rz,1.25,.22,0);cyl(rx,0.24,rz,.23,.05,0xd6b152)}
 // 3 Detailed ribbed woven bamboo baskets + 1 square basket
 for(const [bx,bz,r,h] of [[2.5,59.1,.34,.58],[3.4,59.8,.29,.50]])wovenBasket(bx,bz,r,h);
 crate(4.1,58.8,.48);
 // 4 Hollow ribbed bamboo fish traps in East shallow water (+7.8, 58.6)
 for(let i=0;i<4;i++)fishTrap(7.5+(i%2)*1.25,56.2+i*1.65,.15-i*.08);
 // Framing North/NW/NE pines & wildflowers
 for(let i=0;i<26;i++){
  const a=Math.PI+i/25*Math.PI,r=17.5+(i%2)*2.6,px=cx+Math.cos(a)*r,pz=cz+Math.sin(a)*r;
  if(!CORRIDORS.some(c=>pointInCorridor(px,pz,{...c,halfWidth:c.halfWidth+1.2})))pine(px,pz,range(4.8,8.2));
 }
}

// =====================================================================
// BIOME 5: BÃI BỒI TÀN TÍCH CỔ PHÍA ĐÔNG (+62, 0) — 1:1 with tan-tich-co/*.jpg
// =====================================================================
section('Bãi bồi tàn tích cổ phía Đông');
{
 const cx=62,cz=0;
 // Looping dirt ring + natural meadow center (NO solid green plastic disc!)
 const ringCurve=groundRibbon(Array.from({length:13},(_,i)=>{const a=i/12*tau;return [cx+Math.cos(a)*6.8,cz+Math.sin(a)*6.8]}),1.05,true);
 dressCurveEdges(ringCurve.getPoints(48),1,.42,.45);
 // 35 Irregular faceted stone flagstones + grass tufts peeking between slabs
 mesh(slabGeos[0],flatStone(0xa9aa95),cx,.02,cz,1.1,1,1.0,0);
 for(let ring=1;ring<=2;ring++){
  const n=ring===1?8:14,rad=ring*1.75;
  for(let i=0;i<n;i++){
   const a=i/n*tau+ring*.4,sx=cx+Math.cos(a)*rad,sz=cz+Math.sin(a)*rad;
   mesh(slabGeos[(i+ring)%3],flatStone(i%4===0?0x7d925c:pick(rocks)),sx,.02,sz,range(.68,.95),range(.8,1.15),range(.62,.9),a+i);
   if(i%3===0)mesh(tuftGeo,material(pick(greens),true),sx+range(-.4,.4),.02,sz+range(-.4,.4),.75,.85,.75,rnd()*tau);
  }
 }
 // Weathered mossy stone archway (stacked stone blocks + moss cushions + base rubble)
 for(const px of [cx-1.4,cx+1.4]){
  box(px,.22,cz-1,.86,.44,.86,0x5e6661);
  for(let k=0;k<4;k++)box(px+range(-.03,.03),.68+k*.5,cz-1,range(.64,.72),.46,range(.64,.72),pick(rocks),k*.04);
  blob(px,2.52,cz-1,.42,.14,.42,0x6d8f44,px);
 }
 for(let i=0;i<=6;i++){
  const a=i/6*Math.PI,ax=cx-Math.cos(a)*1.4,ay=2.45+Math.sin(a)*1.15;
  const v=box(ax,ay,cz-1,.62,.54,.64,i%2?0xa9aa95:0x879187,0);v.rotation.z=a-Math.PI/2;
  if(i%2)blob(ax,ay+.28,cz-1,.35,.12,.35,0x6d8f44,i);
 }
 for(const [rx,rz] of [[cx-2.1,cz-.5],[cx+2.0,cz-1.4]])blob(rx,.16,rz,.34,.24,.32,pick(rocks),rx);
 // Tripod expedition lantern (62, +1.0) + open tool crate
 for(let i=0;i<3;i++){const a=i*tau/3;beam([cx+Math.cos(a)*.54,0,cz+1+Math.sin(a)*.54],[cx,1.78,cz+1],.06,bark)}
 beam([cx-.14,1.6,cz+1],[cx+.14,1.6,cz+1],.04,rope);
 lantern(cx,1.15,cz+1);crate(cx+1.0,cz+1.3,.74);
 // North chunky stone-walled heritage seed beds (62, -10.5) & ancient stone well (57.2, -8.6)
 for(const bx of [cx-2.3,cx+2.4]){
  box(bx,.16,-10.5,3.7,.32,2.4,0x715438);
  for(let s=-1.7;s<=1.75;s+=.68){
   blob(bx+s,.22,-11.8,.42,.3,.34,pick(rocks),s);blob(bx+s,.22,-9.2,.42,.3,.34,pick(rocks),-s);
  }
  for(let s=-1.0;s<=1.0;s+=.66){
   blob(bx-1.9,.22,-10.5+s,.34,.3,.42,pick(rocks),s);blob(bx+1.9,.22,-10.5+s,.34,.3,.42,pick(rocks),-s);
  }
  for(let ox=-1.1;ox<=1.1;ox+=.65)for(let oz=-.65;oz<=.65;oz+=.6){
   mesh(tuftGeo,material((ox+oz)>.05?0xdab856:0x76983b,true),bx+ox,.28,-10.5+oz,.65,.9,.65,ox*2);
  }
 }
 for(let i=0;i<11;i++){const a=i*tau/11;blob(57.2+Math.cos(a)*.62,.32,-8.6+Math.sin(a)*.62,.32,.42,.24,pick(rocks),-a)}
 cyl(57.2,.24,-8.6,.52,.06,0x4f8790);
 cyl(56.2,.16,-8.2,.18,.32,wood);
 // East organic alluvial river bend (x = 70..81) + submerged pebbles + driftwood
 const riverOutline=[[71.5,-19.5],[77.5,-17.5],[80.5,-8.0],[79.2,2.0],[81.0,11.5],[77.5,19.0],[71.0,17.5],[70.2,8.5],[72.0,-1.0],[70.0,-10.5]];
 const river=organicWater(riverOutline,75.0,0,.088,95);
 for(let i=0;i<50;i++){const rx=range(70.5,80.0),rz=range(-17,17);if(river.inside(rx,rz))blob(rx,.06,rz,range(.22,.48),range(.14,.28),range(.22,.45),pick(rocks),rnd()*6)}
 for(const [dx,dz,ry] of [[68.5,-4.5,.55],[69.2,3.6,-.45],[69.8,-10.5,.9]]){
  log(dx,.22,dz,2.6,.24,ry);beam([dx,.22,dz],[dx+.45,.62,dz+.35],.07,bark);
 }
 // West curved crumbling stone colonnade (51.2, -1.0) + fallen masonry blocks
 for(let i=0;i<5;i++){
  const a=Math.PI*.65+i/4*Math.PI*.7,px=cx+Math.cos(a)*10.8,pz=cz+Math.sin(a)*10.8,h=i<3?2.9:i===3?1.6:.9;
  box(px,.16,pz,.84,.32,.84,0x5e6661);
  for(let k=0;k<Math.ceil(h/.65);k++)box(px+range(-.02,.02),.55+k*.62,pz,.62,.58,.62,pick(rocks),k*.03);
  if(i>0&&i<3){const pa=Math.PI*.65+(i-1)/4*Math.PI*.7;beam([cx+Math.cos(pa)*10.8,3.02,cz+Math.sin(pa)*10.8],[px,3.02,pz],.28,0xa9aa95)}
 }
 for(const [fx,fz,ang] of [[52.5,5.6,.4],[54.5,6.8,1.1],[50.2,-6.5,-.5],[53.2,-7.6,.8]]){
  box(fx,.22,fz,.95,.44,.52,pick(rocks),ang);
 }
 // Surrounding wildflowers, ferns & framing pines
 for(let i=0;i<36;i++){
  const a=rnd()*tau,r=range(7.8,16.5),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r;
  if(x>69)continue;
  mesh(pick(flowerVariants),coloredFlat,x,.02,z,range(.85,1.2),range(.85,1.25),range(.85,1.2),rnd()*tau);
  if(i%3===0)fernCluster(x+range(-.4,.4),z+range(-.4,.4),range(.7,1.0));
 }
 for(let i=0;i<30;i++){
  const a=i/30*tau,r=17.5+(i%2)*2.6,px=cx+Math.cos(a)*r,pz=cz+Math.sin(a)*r;
  if(!river.inside(px,pz)&&!CORRIDORS.some(c=>pointInCorridor(px,pz,{...c,halfWidth:c.halfWidth+1.2})))pine(px,pz,range(4.6,8.0));
 }
}

// =====================================================================
// CORRIDOR EDGE GRASS, WILDFLOWERS & PEBBLES (matches lake_camp roads)
// =====================================================================
section('Cỏ ven đường nối vùng');
for(const c of CORRIDORS){
 const pts=new T.CatmullRomCurve3(c.points.map(([x,z])=>vec([x,0,z])),false,'centripetal').getPoints(32);
 for(let i=0;i<pts.length;i++){
  const p=pts[i],n=pts[Math.min(pts.length-1,i+1)],p0=pts[Math.max(0,i-1)],tx=n.x-p0.x,tz=n.z-p0.z,len=Math.hypot(tx,tz)||1;
  const nx=-tz/len,nz=tx/len;
  for(const side of [-1,1]){
   const x=p.x+nx*side*range(1.15,1.75),z=p.z+nz*side*range(1.15,1.75);
   mesh(tuftGeo,material(pick(greens),true),x,.02,z,range(.85,1.3),range(.85,1.35),range(.85,1.3),rnd()*tau);
   if(i%2===0&&rnd()<.42)mesh(pick(flowerVariants),coloredFlat,x+range(-.2,.2),.02,z+range(-.2,.2),1,1,1,rnd()*tau);
  }
  if(i%2===0)blob(p.x+range(-.9,.9),.052,p.z+range(-.9,.9),range(.07,.2),range(.03,.06),range(.07,.2),pick(rocks),rnd()*tau);
 }
}



