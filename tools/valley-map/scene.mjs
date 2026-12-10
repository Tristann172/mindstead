import * as T from '../../client/vendor/three/three.module.js';
import { VALLEY_BOUNDS, VALLEY_PONDS, VALLEY_MINES, VALLEY_PLOTS, insideValleyHousing, valleyPlotGround, centerFireAt, marketAt, noticeBoardAt, valleyPondPoint, valleyMinePoint, valleyPondDistance, valleyPondBed } from '../../shared/sim.mjs';
import { addValleyExpansion } from './expansion.mjs';
import { forestMesh } from './trees.mjs';
import { addCampsite } from './campsite.mjs';
import { addResourceStations } from './resource-stations.mjs';
import { createBuildings } from '../woodland-village/buildings.mjs';
const scene=new T.Group();
scene.name='Mindstead – Thung lũng ven suối';
function layer(name,build){
  const oldCount=scene.children.length;
  build();
  const objects=scene.children.slice(oldCount);
  const group=new T.Group();
  group.name=name;
  group.add(...objects);
  scene.add(group);
}
let state=193167;
const random=()=>{ state=(Math.imul(1664525,state)+1013904223)>>>0; return state/4294967296; };
const range=(a,b)=>a+(b-a)*random();
const pick=a=>a[Math.floor(random()*a.length)];
const ridge=(x,z,cx,cz,w,d)=>Math.exp(-(((x-cx)/w)**2)-((z-cz)/d)**2);
const center=z=>6.1*Math.sin(z*.043)+3.2*Math.sin(z*.085)+0.28*z;
const width=z=>4.3+0.95*Math.cos(z*.086)+0.34*Math.sin(z*.2);
const path=z=>15.6+5.4*Math.sin(z*.073+0.4);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const clearings=[
  [17,-15,13,12,1.75],[24,14,15,15,1.80],[-16,-17,13,13,1.72],
  [-20,18,16,12,1.88],[15,38,13,13,1.76],
];
function height(x,z){
  const crossValley=Math.abs(x-center(z));
  const distance=crossValley-width(z);
  const meadow=1.61+.41*Math.cos(z*.038)+.22*Math.sin(x*.079+z*.064);
  const shoulders=3.1*smooth(19,65,crossValley)
    +4.4*ridge(x,z,-76,5,35,62)+5.2*ridge(x,z,76,-17,36,59)
    +6.9*ridge(x,z,-42,-103,54,42)+7.8*ridge(x,z,63,105,49,44);
  let grade=meadow+shoulders;
  for(const [cx,cz,rx,rz,level] of clearings){
    const influence=ridge(x,z,cx,cz,rx,rz)*.76;
    grade+=(level-grade)*influence;
  }
  const bank=-.48+(grade+.48)*smooth(-2.25,5.20,distance);
  const channel=Math.pow(1-smooth(.1,width(z)*.89,crossValley),1.55);
  const basins=.44+.23*Math.sin(z*.145)+.15*Math.cos(z*.27);
  return valleyPlotGround(valleyPondBed(bank-channel*basins+.047*Math.sin(x*.24+z*.16)*smooth(0,7,distance),x,z),x,z);
}

function triangleStore(){
  const p=[],c=[], tint=new T.Color();
  function tri(a,b,d,color){
    tint.setHex(color);
    for(const v of [a,b,d]){p.push(...v);c.push(tint.r,tint.g,tint.b);}
  }
  function mesh(roughness=.96){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness}));
    mesh.receiveShadow=true;
    scene.add(mesh);
    return mesh;
  }
  return {tri,mesh};
}

const {minX,maxX,minZ,maxZ}=VALLEY_BOUNDS;
const groundBase=-4.15;
const mapSides=()=>[minX,maxX];
const land=triangleStore();
const grass=[0x929c70,0x959d72,0x90996c,0x929970,0x98a074,0x8e996d,0x949e71];
const bank=[0xa9956e,0xaaa081,0xb3a888,0x9e916f];
const trail=[0xb1a17b,0xafa282,0xa69a76,0xb6a683];
const baseAcross=[-245,-210,-178,-150,-129,-110,-94,-82,-73,-64,-56,-49,-43,-37,-32,-28,-24,-20,-17,-14,-11,-9,-7.5,-6,-5.0,-4,-3,-1.5,0,1.5,3,4,5.0,6,7.5,9,11,14,17,20,24,28,32,37,43,49,56,64,73,82,94,110,129,150,178,210,245];
const across=baseAcross.flatMap((offset,i)=>{
  const next=baseAcross[i+1];
  return next!==undefined && next-offset>4 ? [offset,offset+(next-offset)/3,offset+(next-offset)*2/3] : [offset];
});
const rows=[];
const rowCount=102;
for(let row=0;row<=rowCount;row++){
  const z=minZ+(maxZ-minZ)*row/rowCount;
  const ends=mapSides(z),cx=center(z);
  rows.push(across.map((offset,i)=>{
    const distance=Math.abs(offset);
    const side=offset<0?0:1;
    const edge=ends[side]-cx;
    const lateral=distance<=26?offset:Math.sign(offset)*26+(edge-Math.sign(offset)*26)*(distance-26)/(245-26);
    const border=i===0||i===across.length-1||row===0||row===rowCount;
    const x=cx+lateral+(border?0:range(-.16,.16));
    const zz=z+(border?0:range(-.19,.19));
    return [x,height(x,zz),zz];
  }));
}
const pondRoutes=VALLEY_PONDS.map(pond=>{
  const dock=valleyPondPoint(pond,pond.dockAngle,1.2);
  const bend=valleyPondPoint(pond,pond.willow?1.55:2.10,1.33);
  return [[dock.x,dock.z,bend.x,bend.z],[bend.x,bend.z,pond.willow?32:-25,pond.willow?31:-22]];
});
const paths = [
  ...pondRoutes.flat(),
  ...VALLEY_MINES.flatMap(mine=>{
    const approach=valleyMinePoint(mine,5),bend=valleyMinePoint(mine,12);
    return [[approach.x,approach.z,bend.x,bend.z],[bend.x,bend.z,mine.moss?26:-27,mine.moss?-21:27]];
  }),
  ...VALLEY_PLOTS.map(plot=>[plot.x,plot.z,plot.faceX,plot.faceZ]),
  [-69,-21,-45,-22],[-45,-22,-23,-9],[27,-24,22,-18],[41,-52,28,-31],
  [28,16,44,18],[44,18,63,21],[-53,56,-39,43],[-53,56,-36,67],
  [-28,24,-24,18],[-16,-4.7,-10,-4.25],[17,-10,20,-15],
];
function onResourcePath(x,z){
  return paths.some(([ax,az,bx,bz])=>{
    const dx=bx-ax,dz=bz-az;
    const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-ax-dx*t,z-az-dz*t)<1.5;
  });
}
function landColor(a,b,c){
  const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
  const d=Math.abs(x-center(z))-width(z);
  const y=(a[1]+b[1]+c[1])/3;
  if(VALLEY_PONDS.some(pond=>Math.abs(valleyPondDistance(pond,x,z)-1)<.15)) return pick(bank);
  if(y<-.55)return pick([0x8a907a,0x878c78,0x989983,0x8e927d]);
  if(y<.05)return pick([0xaea489,0xa2997f,0xb3a990,0x9b9784]);
  if(d<1.7)return pick(bank);
  if(onResourcePath(x,z))return pick(trail);
  if(VALLEY_PLOTS.some(plot=>Math.abs(plot.x-x)<2.55 && Math.abs(plot.z-z)<2.55)) return pick([0xa5a37b,0xaba77d,0xa7a57c]);
  if(Math.abs(x-path(z))<1.65 && Math.abs(z)<115)return pick(trail);
  if(Math.hypot(x,z)>92)return pick([0x748763,0x788a69,0x7c8d6b,0x7e8e6c]);
  return pick(grass);
}
for(let i=0;i<rows.length-1;i++)for(let j=0;j<across.length-1;j++){
  const a=rows[i][j], b=rows[i+1][j], c=rows[i+1][j+1], d=rows[i][j+1];
  land.tri(a,b,c,landColor(a,b,c));land.tri(a,c,d,landColor(a,c,d));
}
const rim=[
  ...rows[0],
  ...rows.slice(1).map(row=>row.at(-1)),
  ...rows.at(-1).slice(0,-1).reverse(),
  ...rows.slice(1,-1).reverse().map(row=>row[0]),
];
for(let i=0;i<rim.length;i++){
  const a=rim[i], b=rim[(i+1)%rim.length];
  const p=[a[0],groundBase,a[2]], q=[b[0],groundBase,b[2]];
  const h=[a[0],groundBase+1.08,a[2]], k=[b[0],groundBase+1.08,b[2]];
  land.tri(a,b,k, i%3===0?0x81725a:0x887b60);
  land.tri(a,k,h, i%3===0?0x81725a:0x887b60);
  land.tri(h,k,q,0x6d6252);land.tri(h,q,p,0x6d6252);
  land.tri([0,groundBase,0],p,q,0x6d6252);
}
const riverbed=land.mesh();
riverbed.name="Địa hình thung lũng";
riverbed.material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`
    #include <common>
    varying vec3 vTerrainPoint;
  `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vTerrainPoint=position;
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
    #include <common>
    varying vec3 vTerrainPoint;
  `).replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 p=vTerrainPoint;
    float below=1.-smoothstep(-.075,.04,p.y);
    float reach=smoothstep(-1.20,-.28,p.y)*below;
    float rays=sin(p.x*7.8+sin(p.z*5.7)*1.72)+sin(p.z*8.6+sin(p.x*4.35-p.z*.8)*1.53);
    float caustics=smoothstep(1.46,1.94,rays)*reach;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.70,.88,.85),below*.47);
    diffuseColor.rgb+=vec3(.15,.19,.145)*caustics;
  `);
};

const waterLevel=.05;
const surfaceVertices=[],surfaceDepths=[],surfaceIndices=[];
const riverColumns=20;
for(let row=0;row<=rowCount;row++){
  const z=minZ+(maxZ-minZ)*row/rowCount;
  for(let col=0;col<=riverColumns;col++){
    const x=center(z)+(col/riverColumns*2-1)*(width(z)+.55);
    surfaceVertices.push(x,waterLevel,z);
    surfaceDepths.push(Math.max(0,waterLevel-height(x,z)));
    if(row<rowCount&&col<riverColumns){
      const a=row*(riverColumns+1)+col,b=a+riverColumns+1;
      surfaceIndices.push(a,b,b+1,a,b+1,a+1);
    }
  }
}
const waterGeometry=new T.BufferGeometry();
waterGeometry.setAttribute('position',new T.Float32BufferAttribute(surfaceVertices,3));
waterGeometry.setAttribute('waterDepth',new T.Float32BufferAttribute(surfaceDepths,1));
waterGeometry.setIndex(surfaceIndices);
waterGeometry.computeVertexNormals();

const waterMaterial=new T.MeshStandardMaterial({
  color:0xffffff,roughness:.58,transparent:true,depthWrite:false,
});
waterMaterial.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`
    #include <common>
    attribute float waterDepth;
    varying float vWaterDepth;
    varying vec2 vSurfaceXZ;
  `).replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vWaterDepth=waterDepth;
    vSurfaceXZ=position.xz;
  `);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`
    #include <common>
    varying float vWaterDepth;
    varying vec2 vSurfaceXZ;
  `).replace('#include <color_fragment>',`
    #include <color_fragment>
    float depth=smoothstep(.02,1.21,vWaterDepth);
    float facing=clamp(normalize(cameraPosition-vec3(vSurfaceXZ.x,.05,vSurfaceXZ.y)).y,0.,1.);
    float fresnel=pow(1.-facing,3.2);
    vec2 spot=vSurfaceXZ;
    float wake=sin(spot.y*10.3+sin(spot.x*1.2)*1.65)+.55*sin(spot.y*16.1+spot.x*.74);
    float breakUp=.5+.5*sin(spot.x*1.65+spot.y*.7)+.3*sin(spot.x*2.81-spot.y*1.2);
    float glint=smoothstep(1.25,1.51,wake)*smoothstep(.42,.91,breakUp)*(.27+fresnel*.54);
    vec3 shallows=vec3(.29,.59,.47);
    vec3 channel=vec3(.045,.23,.238);
    diffuseColor.rgb=mix(mix(shallows,channel,depth),vec3(.42,.60,.56),fresnel*.53);
    diffuseColor.rgb+=vec3(.42,.50,.40)*glint*.27;
    diffuseColor.a=clamp(.16+depth*.30+fresnel*.48+glint*.17,.15,.91);
  `);
};
const stream=new T.Mesh(waterGeometry,waterMaterial);
stream.name='Mặt nước trong và vùng nước sâu';
stream.receiveShadow=true;
stream.renderOrder=5;
scene.add(stream);

const matrix=new T.Matrix4(), q=new T.Quaternion(), v=new T.Vector3(), s=new T.Vector3(), e=new T.Euler(), color=new T.Color();
function instances(geometry, values, shadows=true, roughness=.92){
  values=values.filter(([x,,z])=>{
    const [left,right]=mapSides(z);
    return !insideValleyHousing(x,z) && z>=minZ && z<=maxZ && x>left+.45 && x<right-.45;
  });
  if(!values.length)return;
  const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness,flatShading:true}),values.length);
  values.forEach(([x,y,z,sx,sy,sz,tint,angle=0,tilt=0],i)=>{
    matrix.compose(v.set(x,y,z),q.setFromEuler(e.set(0,angle,tilt)),s.set(sx,sy,sz));
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setHex(tint));
  });
  mesh.castShadow=shadows;
  mesh.receiveShadow=true;
  scene.add(mesh);
}
function addStreambed(){
  let state=46203;
  const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const between=(a,b)=>a+(b-a)*next();
  const selected=list=>list[Math.floor(next()*list.length)];
  const pebbles=[],rocks=[],fish=[];
  const stems=triangleStore();
  const stones=[0x827e6f,0x989481,0xb3a487,0x767c70,0x9d9f88,0x9d8b73];
  for(let i=0;i<1190;i++){
    const z=between(-76,83),side=next()<.5?-1:1;
    const offset=width(z)*between(.13,.89);
    const x=center(z)+side*offset;
    const bed=height(x,z),depth=waterLevel-bed;
    if(depth<.08)continue;
    const radius=between(.035,offset>width(z)*.56?.19:.12);
    pebbles.push([x,bed+radius*.06,z,radius,radius*between(.34,.61),radius*between(.65,1.28),selected(stones),between(0,6.28)]);
    if(i%27===0&&depth>.24){
      const big=between(.23,.58);
      rocks.push([x,bed+.05,z,big,Math.min(depth*.53,big*.56),big*.84,selected(stones),between(0,6.28)]);
    }
  }
  for(const [z,side,count] of [[-17,1,9],[-11.9,-1,9],[-7.8,1,12],[3.7,-1,9],[8.3,1,15],[14.8,-1,13],[23.4,1,12],[31,-1,10]]){
    for(let i=0;i<count;i++){
      const zz=z+between(-1.03,1.03),x=center(zz)+side*width(zz)*between(.45,.75);
      const bed=height(x,zz),depth=waterLevel-bed;
      if(depth<.15)continue;
      const length=Math.min(depth*.80,between(.21,.51));
      for(let frond=0;frond<6;frond++){
        const a=frond*2.4+between(-.15,.15),dx=Math.cos(a),dz=Math.sin(a);
        const blade=length*between(.46,1.0),bend=between(.12,.31),clr=selected([0x364e39,0x486742,0x52784c,0x597d4c]);
        stems.tri([x-dz*.043,bed,zz+dx*.043],[x+dz*.043,bed,zz-dx*.043],
          [x+dx*bend,bed+blade,zz+dz*bend+blade*.33],clr);
      }
    }
  }
  const stone=new T.IcosahedronGeometry(1,0);
  instances(stone,pebbles,false);
  instances(new T.DodecahedronGeometry(1),rocks,false);
  stems.mesh().material.side=T.DoubleSide;

  const fishGeometry=new T.BufferGeometry();
  fishGeometry.setAttribute('position',new T.Float32BufferAttribute([
    0,0,.23, -.060,0,.014, 0,.043,-.021, .060,0,.014, 0,-.033,-.021, 0,0,-.157,
    -.064,.016,-.247, .064,.016,-.247, 0,0,-.157,
  ],3));
  fishGeometry.setIndex([0,2,1,0,3,2,0,4,3,0,1,4,5,1,2,5,2,3,5,3,4,5,4,1,6,8,7,7,8,6]);
  fishGeometry.computeVertexNormals();
  for(const [z,offset,count] of [[-11.4,.51,5],[-5.1,-.43,4],[8.3,.54,6],[13.4,-.46,4],[21.8,.37,5]]){
    for(let i=0;i<count;i++){
      const zz=z+between(-.91,.91);
      const x=center(zz)+offset*width(zz)+between(-.53,.53);
      const floor=height(x,zz);
      if(floor>-.27)continue;
      const s=between(.58,1.05);
      fish.push([x,Math.min(-.10,floor+between(.18,.33)),zz,s,s,s,selected([0x617467,0x687b6f,0x718579,0x6d725f]),between(.22,.61)]);
    }
  }
  instances(fishGeometry,fish,false);
}
layer("Đáy suối, rong và cá",addStreambed);

const rocks=[],berries=[],bushes=[],tufts=[],gravel=[];
const rockPalette=[0x757c72,0x87867b,0x949189,0x7c857c,0x8e8f81];
function nearClearing(x,z){
  return clearings.some(([cx,cz,rx,rz])=>((x-cx)/rx)**2+((z-cz)/rz)**2<1);
}
const bridgeZ=-4.25;
const bridgeTrail=[
  [center(bridgeZ)-9.65,bridgeZ,center(bridgeZ)-11.65,bridgeZ-.2],
  [center(bridgeZ)-11.65,bridgeZ-.2,-16,-7],[-16,-7,-17,-13],
  [center(bridgeZ)+9.65,bridgeZ,11,-3.6],[11,-3.6,path(-3.1),-3.1],
];
function nextToTrail(x,z){
  if(Math.abs(x-path(z))<2.9)return true;
  return bridgeTrail.some(([a,b,c,d])=>{
    const dx=c-a,dz=d-b;
    const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(x-a-t*dx,z-b-t*dz)<2.7;
  });
}
let plantingSeed=124857;
function plantingRandom(){
  plantingSeed=(Math.imul(plantingSeed,1664525)+1013904223)>>>0;
  return plantingSeed/4294967296;
}
const specimens=[];
function plant(type,x,z,size){
  const bank=Math.abs(x-center(z))-width(z);
  const margin=type==='willow'?1.7:3.35;
  const village=[centerFireAt({mapId:'valley'}),noticeBoardAt({mapId:'valley'}),marketAt({mapId:'valley'})];
  if(insideValleyHousing(x,z,2)||bank<margin||nearClearing(x,z)||nextToTrail(x,z)||onResourcePath(x,z)
    ||village.some(spot=>Math.hypot(x-spot.x,z-spot.z)<5)
    ||VALLEY_PONDS.some(pond=>valleyPondDistance(pond,x,z)<1.19)
    ||VALLEY_MINES.some(mine=>{
      const entry=valleyMinePoint(mine,6);
      return Math.hypot(x-mine.x,z-mine.z)<8 || Math.hypot(x-entry.x,z-entry.z)<7;
    }))return false;
  const spacing=(type==='oak'||type==='willow'?3.0:2.12)*size;
  if(specimens.some(p=>Math.hypot(p.x-x,p.z-z)<p.spacing+spacing))return false;
  specimens.push({type,x,y:height(x,z)-.075,z,size,spacing,turn:plantingRandom()*Math.PI*2,
    variant:plantingRandom()<.5?0:1});
  return true;
}
function grove(type,cx,cz,rx,rz,count,min=.61,max=.98){
  let planted=0;
  for(let i=0;i<count*18&&planted<count;i++){
    const a=plantingRandom()*Math.PI*2,r=Math.sqrt(plantingRandom());
    const x=cx+Math.cos(a)*r*rx,z=cz+Math.sin(a)*r*rz;
    const size=min+(max-min)*plantingRandom();
    if(plant(type,x,z,size))planted++;
  }
}
const willowPond=VALLEY_PONDS.find(pond=>pond.willow);
for(const [angle,size] of [[3.1,1.03],[5.33,.90],[2.2,.68]]){
  const {x,z}=valleyPondPoint(willowPond,angle,1.11);
  specimens.push({type:'willow',x,z,y:height(x,z),size,spacing:3,turn:angle,variant:0});
}
for(const [x,z,n] of [[-76,-62,9],[-78,-13,7],[-79,32,9],[-70,69,8]]){
  grove('pine',x,z,10,14,n,.60,.95);
  grove('spruce',x+4,z+6,8,9,4,.61,.89);
}
for(const [x,z] of [[76,-64],[79,-12],[77,27],[73,69]]){
  grove('oak',x,z,10,13,4,.55,.84);
  grove('birch',x-3,z+4,8,9,3,.58,.83);
}
for(const [x,z] of [[-54,-51],[-34,-53],[-58,-41]]) grove('oak',x,z,4,4,2,.68,.91);
const riparian=[[-23,-26],[-4,-10],[6,-13],[-3,7],[12,8],[-1,21],[20,25],[9,37],[26,49],[-10,-43]];
for(const [x,z] of riparian)grove('willow',x,z,6.6,5.7,2,.59,.84);
for(const [x,z,rx,rz,n] of [[-28,-15,14,15,10],[-26,21,15,15,10],[28,-11,14,17,9],[30,25,14,15,8]]){
  grove('oak',x,z,rx,rz,n,.61,.91);
  grove('maple',x+2.3,z-2.4,rx*.70,rz*.80,3,.62,.83);
}
for(const [x,z,rx,rz,n] of [[-35,-28,17,14,13],[-39,2,14,18,13],[-42,39,16,13,13],[40,-28,16,15,12],[43,12,16,19,13],[34,46,18,14,12]]){
  grove('pine',x,z,rx,rz,n,.62,1.02);
  grove('birch',x*.76,z+2,rx*.8,rz*.8,6,.64,.92);
}
for(const [x,z,rx,rz,n] of [[-24,-62,25,19,24],[32,-72,22,22,22],[-27,67,24,21,25],[49,70,23,21,20]]){
  grove('spruce',x,z,rx,rz,n,.61,.93);
  grove('pine',x,z,rx,rz,7,.59,.92);
}
for(const [type,x,z,size] of [
  ['birch',-8.2,-7.9,.62],['oak',17.6,2.8,.68],['maple',-12.5,4.8,.72],['birch',22,-4,.58],
  ['willow',6.6,-13.8,.75],['pine',28.2,7.4,.82],['birch',-29.9,10,.69],
]){
  plant(type,x,z,size);
}
scene.add(forestMesh(specimens.filter(p=>{
  const [left,right]=mapSides(p.z);
  return p.x>left+1&&p.x<right-1&&p.z>minZ+2&&p.z<maxZ-2;
})));

for(const [cx,cz] of [[8.0,-10.2],[-10,-10],[-22,-26],[22.5,-21],[31,15],[-23,14],[11.2,24],[-8.6,33]]){
  for(let i=0;i<12;i++){
    const x=cx+range(-2.9,2.9),z=cz+range(-2,2), y=height(x,z);
    const m=range(.19,i<3?1.31:.57);
    if(y<.03)continue;
    rocks.push([x,y+m*.17,z,m,m*range(.41,.96),m*range(.75,1.17),pick(rockPalette),range(0,6.28),range(-.2,.2)]);
  }
}
for(let i=0;i<330;i++){
  const z=range(-85,88),side=random()<.5?-1:1;
  const x=center(z)+side*(width(z)+range(.5,2.4)), y=height(x,z);
  const m=range(.073,.33);
  if(y>0.01)gravel.push([x,y+m*.10,z,m,m*.42,m*.85,pick(rockPalette),range(0,6.28)]);
}
for(const [cx,cz,n] of [[11.5,-4.4,6],[11,6.8,7],[-6.6,-10.3,4],[-12.5,20,7],[23,-23,6],[32,15,6],[-17,-27,7]]){
  for(let i=0;i<n;i++){
    let x=cx+range(-2.0,2.0);
    const z=cz+range(-1.6,1.6),flowX=center(z);
    if(height(x,z)<.35){
      const side=cx<flowX?-1:1;
      x=flowX+side*(width(z)+1.05+(i%4)*.32);
    }
    const y=height(x,z);
    for(let j=0;j<4;j++){
      const a=j*2.4,m=range(.27,.53),xx=x+Math.cos(a)*.28,zz=z+Math.sin(a)*.28;
      bushes.push([xx,y+.2+m*.24,zz,m,m*.76,m*.92,pick([0x456748,0x57764a,0x637f50])]);
      for(let k=0;k<3;k++){
        const h=k*2.09+a;
        berries.push([xx+Math.cos(h)*m*.67,y+.26+m*.54+range(-.07,.08),zz+Math.sin(h)*m*.66,
          .054,.063,.054,pick([0xa22f3c,0xbe4338,0xa53043,0x833747])]);
      }
    }
  }
}
for(let i=0;i<2100;i++){
  const x=range(-65,66),z=range(-79,79),d=Math.abs(x-center(z))-width(z);
  if(insideValleyHousing(x,z) || d<.78 || Math.abs(x-path(z))<1.75 || (nearClearing(x,z)&&random()<.76))continue;
  const y=height(x,z),m=range(.063,.19);
  tufts.push([x,y+m*.43,z,m,m*range(1.3,3.3),m*.71,pick([0x6e844e,0x7f9255,0xa2a363,0xa9a466]),range(0,6.28),range(-.35,.35)]);
}
for(const [x,z] of [[10.2,-2.4],[10.8,7.3],[-8.3,-8.5],[8.4,-15.7],[-10.6,15.2],[23,19]])for(let i=0;i<15;i++){
  const dx=x+range(-1.25,1.25),dz=z+range(-1.2,1.2),y=height(dx,dz);
  tufts.push([dx,y+.09,dz,.045,range(.16,.30),.045,pick([0xd6b95d,0xd5d1ac,0xc5a9a5]),range(0,6.3)]);
}
const rock=new T.DodecahedronGeometry(1);
instances(rock,rocks);
instances(rock,gravel,false);
instances(rock,bushes);
instances(new T.IcosahedronGeometry(1,0),berries,false);
instances(new T.ConeGeometry(1,1,4),tufts,false);

function buildFootbridge(){
  const z=-4.25, mid=center(z), half=9.65, lane=2.82;
  const start=mid-half,end=mid+half;
  const groundAt=(x,zz)=>height(x,zz)+.10;
  const low=groundAt(start,z),high=groundAt(end,z);
  const deckY=x=>{
    const u=(x-start)/(end-start);
    return low+(high-low)*u+.88*Math.sin(u*Math.PI);
  };

  const bridge=new T.Group();
  bridge.name='Cầu gỗ qua suối';
  scene.add(bridge);
  const box=new T.BoxGeometry(), rock=new T.DodecahedronGeometry(1);
  const material=new Map();
  function part(geometry,color,x,y,zz,sx,sy,sz){
    if(!material.has(color)) material.set(color,new T.MeshStandardMaterial({color,roughness:.93,flatShading:true}));
    const mesh=new T.Mesh(geometry,material.get(color));
    mesh.position.set(x,y,zz);mesh.scale.set(sx,sy,sz);
    mesh.castShadow=mesh.receiveShadow=true;
    bridge.add(mesh);
    return mesh;
  }
  function beam(a,b,w,d,color){
    const point=new T.Vector3(...a),vector=new T.Vector3(...b).sub(point);
    const center=point.addScaledVector(vector,.5);
    const mesh=part(box,color,center.x,center.y,center.z,w,vector.length(),d);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),vector.normalize());
  }

  const hues=[0x94704d,0xa17d54,0xab8357,0x906d49,0x9c7750];
  const timber=0x67482f, warm=0x815839, post=0x735338;
  const count=66, step=(end-start)/count;
  for(let i=0;i<count;i++){
    const left=start+i*step,right=left+step,x=(left+right)/2;
    const plank=part(box,hues[(i*7+Math.floor(i/4))%hues.length],x,deckY(x)-.086,z,step-.013,.17,lane);
    plank.rotation.z=Math.atan2(deckY(right)-deckY(left),step);
  }
  const iron=0x393638, trim=0xb88b55, stone=[0x85877e,0x96978a,0x727970,0xa1a093];
  const cap=new T.CylinderGeometry(.12,.27,.14,4,1,false,Math.PI/4);
  const finial=new T.DodecahedronGeometry(.1);
  const archHalf=7.05;
  const archY=x=>{
    const u=(x-mid)/archHalf;
    return .32+(deckY(mid)-.59-.32)*(1-u*u);
  };
  for(const side of [-1,1]){
    const edge=z+side*(lane/2-.13);
    const profile=new T.Shape();
    for(let i=0;i<=40;i++){
      const x=mid+archHalf*(i/20-1),y=archY(x)+.19;
      if(i===0)profile.moveTo(x,y);else profile.lineTo(x,y);
    }
    for(let i=40;i>=0;i--){
      const x=mid+archHalf*(i/20-1);
      profile.lineTo(x,archY(x)-.19);
    }
    profile.closePath();
    const rib=new T.ExtrudeGeometry(profile,{depth:.20,bevelEnabled:true,bevelSize:.031,bevelThickness:.027,bevelSegments:1,steps:1});
    part(rib,timber,0,0,edge-.10,1,1,1);
    part(rib,warm,0,.075,edge-.14,1,1,1);
    for(let i=0;i<14;i++){
      const x=start+i*(end-start)/14,next=start+(i+1)*(end-start)/14;
      beam([x,deckY(x)-.235,edge],[next,deckY(next)-.235,edge],.22,.20,timber);
      beam([x,deckY(x)+.90,edge],[next,deckY(next)+.90,edge],.147,.151,warm);
      beam([x,deckY(x)+.33,edge],[next,deckY(next)+.33,edge],.105,.11,timber);
    }
    for(let i=0;i<=12;i++){
      const x=start+.16+i*(end-start-.32)/12,y=deckY(x);
      part(box,post,x,y+.43,edge,.185,1.04,.188);
      part(box,trim,x,y+.941,edge,.226,.078,.226);
      part(box,iron,x,y+.06,edge,.203,.085,.204);
      if(i===12)continue;
      const next=x+(end-start-.32)/12;
      for(const f of [.23,.5,.77]){
        const u=x+(next-x)*f;
        part(box,warm,u,deckY(u)+.595,edge,.072,.55,.075);
      }
      beam([x+.12,y+.34,edge],[next-.12,deckY(next)+.868,edge],.063,.073,warm);
    }
    for(const sign of [-1,1]){
      for(let i=1;i<=4;i++){
        const x=mid+sign*i*1.44, y=archY(x), top=deckY(x)-.24;
        if(top-y>.35){
          beam([x,y+.06,edge],[x-sign*.25,top,edge],.15,.13,warm);
          if(i>1){
            beam([x,y+.09,edge],[x-sign*.97,deckY(x-sign*.97)-.24,edge],.10,.11,post);
          }
        }
      }
      const shoeX=mid+sign*archHalf;
      part(box,stone[2],shoeX,-.10,edge,1.30,.79,.91);
      for(let j=0;j<3;j++)for(let k=0;k<3;k++){
        const x=shoeX+(k-1)*.40+(j%2?.07:-.05),y=-.29+j*.215;
        part(rock,stone[(j+k)%stone.length],x,y,edge+side*.32,.30,.17,.26);
      }
      part(box,stone[1],shoeX,.31,edge,1.42,.15,1.03);

      const x=sign<0?start+.40:end-.40,y=deckY(x);
      part(box,timber,x,y+.63,edge,.24,1.42,.242);
      part(box,trim,x,y+1.31,edge,.30,.092,.30);
      const lanternY=y+1.61;
      part(box,iron,x,lanternY-.17,edge,.34,.081,.34);
      const glass=part(box,0xe9ad60,x,lanternY,edge,.242,.28,.242);
      glass.material.emissive.setHex(0xc87726);
      glass.material.emissiveIntensity=.60;
      for(const dx of [-.128,.128])for(const dz of [-.128,.128]){
        part(box,iron,x+dx,lanternY,edge+dz,.031,.316,.031);
      }
      part(cap,iron,x,lanternY+.189,edge,1,1,1);
      part(finial,trim,x,lanternY+.298,edge,.51,.62,.51);
    }
  }
  for(const sign of [-1,1]){
    const x=sign<0?start:end,y=deckY(x);
    part(box,stone[2],x,y-.25,z,.82,.36,lane+.42);
    for(let row=0;row<2;row++)for(let i=0;i<8;i++){
      const zz=z+(i-3.5)*.423+(row%2?.08:0);
      part(rock,stone[(i+row)%stone.length],x-sign*.24,y-.49+row*.23,zz,.34,.18,.265);
    }
    part(box,stone[1],x+sign*.21,y-.055,z,.58,.105,lane+.17);
  }

  const trailMesh=triangleStore();
  for(const points of [
    [[start,z],[start-2,z-.2],[-16,-7],[-17,-13]],
    [[end,z],[end+2,z+.2],[11,-3.6],[path(-3.1),-3.1]],
  ]){
    const curve=new T.CatmullRomCurve3(points.map(([x,zz])=>new T.Vector3(x,0,zz)));
    const stepCount=Math.ceil(curve.getLength()/.40);
    const strip=(i,side)=>{
      const t=i/stepCount,p=curve.getPointAt(t),v=curve.getTangentAt(t);
      const halfWidth=1.14+.21*Math.cos(i*.53);
      const x=p.x+side*v.z*halfWidth,zz=p.z-side*v.x*halfWidth;
      return [x,groundAt(x,zz)+.026,zz];
    };
    for(let i=0;i<stepCount;i++){
      const a=strip(i,-1),b=strip(i,1),c=strip(i+1,-1),d=strip(i+1,1);
      const tone=i%5===1?0xaea17b:0xb3a27c;
      trailMesh.tri(a,c,b,tone);trailMesh.tri(b,c,d,tone);
    }
  }
  const trailObject=trailMesh.mesh();
  trailObject.material.side=T.DoubleSide;
}
layer("Cầu vòm gỗ và đường lên cầu",buildFootbridge);


function addBiomeDetails(){
  const boulders=[],moss=[],revetment=[],shingle=[],reedStems=[],reedHeads=[],fallen=[],cutFaces=[];
  const stoneColors=[0x81867e,0x92948a,0x747d75,0x9c9e90,0x89958b];
  let seed=712504;
  const sample=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const between=(a,b)=>a+(b-a)*sample();
  const shade=palette=>palette[Math.floor(sample()*palette.length)];

  const outcrops=[
    [-33,-2,2.25,1.90,2.05,-.46],[34,-19,2.43,2.35,1.77,.34],[-36,19,2.08,1.73,1.92,-.21],
    [42,30,2.30,2.05,2.15,.78],[-18,37,2.92,2.42,2.27,-.52],[-31,-39,2.71,2.71,2.20,.26],
    [53,-45,3.10,2.88,2.60,.95],
  ];
  for(const [x,z,sx,sy,sz,angle] of outcrops){
    boulders.push([x,height(x,z)-.30,z,sx,sy,sz,shade(stoneColors),angle]);
    for(let i=0;i<5;i++){
      const around=i*2.40+angle;
      const rx=x+Math.cos(around)*sx*1.30,rz=z+Math.sin(around)*sz*1.22;
      if(insideValleyHousing(rx,rz,2)||nearClearing(rx,rz)||nextToTrail(rx,rz)||specimens.some(tree=>Math.hypot(tree.x-rx,tree.z-rz)<1.42))continue;
      const s=between(.59,1.52);
      boulders.push([rx,height(rx,rz)-.14,rz,s,s*between(.5,.92),s*.79,shade(stoneColors),between(0,6.28)]);
    }
    for(let i=0;i<5;i++){
      const a=i*2.4,dx=Math.cos(a)*sx*.58,dz=Math.sin(a)*sz*.58;
      moss.push([x+dx,height(x+dx,z+dz)+.045,z+dz,between(.19,.48),.085,between(.17,.39),
        shade([0x5d7550,0x71825a,0x667b56]),a]);
    }
  }
  const irregularRock=new T.BufferGeometry();
  const vertices=[],faces=[];
  const rings=[[.87,-.22],[1.01,.13],[.86,.72],[.51,1.19]];
  const lobes=[.97,.81,1.05,.91,1.08,.88,1.03];
  for(const [r,y] of rings){
    for(let i=0;i<7;i++){
      const a=i*2*Math.PI/7;
      const rr=r*lobes[i];
      vertices.push(Math.cos(a)*rr+y*.13,y+Math.sin(i*7.3)*.065,Math.sin(a)*rr-y*.15);
    }
  }
  for(let j=0;j<3;j++)for(let i=0;i<7;i++){
    const a=j*7+i,b=j*7+(i+1)%7,c=a+7,d=b+7;
    faces.push(a,c,b,b,c,d);
  }
  for(let i=1;i<6;i++)faces.push(21,21+i+1,21+i);
  irregularRock.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  irregularRock.setIndex(faces);
  irregularRock.computeVertexNormals();
  instances(irregularRock,boulders);

  for(const side of [-1,1]){
    for(let row=0;row<3;row++){
      for(let i=0;i<14;i++){
        const z=bridgeZ-5.8+i*.87+row*.21+between(-.13,.15);
        const taper=Math.max(.18,1-Math.abs(z-bridgeZ)/7);
        if(sample()>taper+(row===0?.43:.16))continue;
        const x=center(z)+side*(width(z)+.06+row*.55+between(-.13,.20));
        const y=height(x,z),size=between(.36,.61);
        revetment.push([x,Math.max(y+.05,.085),z,size,between(.24,.42),size*.88,shade(stoneColors),between(0,6.28),between(-.26,.30)]);
        if((row+i)%6===0&&y>.15){
          moss.push([x+.14,y+.27,z+.03,size*.60,.072,size*.65,shade([0x718454,0x637a52,0x82925d]),i]);
        }
      }
    }
    for(let i=0;i<46;i++){
      const z=bridgeZ+between(-10.5,11.4);
      const x=center(z)+side*(width(z)+between(-.37,1.65));
      const y=height(x,z),size=between(.055,.20);
      if(y>-.12){
        shingle.push([x,Math.max(y+.022,.079),z,size,size*.38,size*.74,shade([0xb1aa92,0xa09e8b,0xa8ad9b,0x919c91]),between(0,6.28)]);
      }
    }
  }
  const reeds=triangleStore();
  for(const [z,side,count] of [[-14,1,17],[-10.4,-1,24],[-8.3,1,12],[-.7,-1,16],[1.6,1,19],[7.6,-1,21],[12.8,1,15],[29.2,-1,18],[-29,1,14]]){
    for(let i=0;i<count;i++){
      const zz=z+between(-.95,.95),x=center(zz)+side*(width(zz)+between(-.13,1.22));
      const y=Math.max(.065,height(x,zz))-.012,h=between(.28,.87),a=between(0,Math.PI*2);
      const dx=Math.cos(a),dz=Math.sin(a),tx=x+dx*h*.29,tz=zz+dz*h*.29;
      const col=shade([0x657b44,0x75864e,0x87965b,0xa0a66d]);
      reeds.tri([x-dz*.048,y,zz+dx*.048],[x+dz*.048,y,zz-dx*.048],[tx,y+h,tz],col);
      if(i%4===0){
        reedStems.push([x,y+h*.45,zz,.022,h,.021,0x829152]);
        reedHeads.push([x,y+h*.98,zz,.040,.136,.039,0x705539]);
      }
    }
  }
  reeds.mesh().material.side=T.DoubleSide;
  const fern=triangleStore();
  for(const [x,z] of [[-33,-2],[32,-24],[-36,19],[42,30],[-18,37],[-31,-39],[11,-12],[-15,-22],[29,26],[-24,31],[-26,-6],[6,-16]]){
    for(let i=0;i<8;i++){
      const cx=x+between(-3,3),cz=z+between(-2.7,2.7);
      if(insideValleyHousing(cx,cz)||nearClearing(cx,cz)||nextToTrail(cx,cz)||height(cx,cz)<.13)continue;
      const y=height(cx,cz),size=between(.34,.78);
      for(let j=0;j<5;j++){
        const a=j*Math.PI*.4+sample()*.34,d=[Math.cos(a),Math.sin(a)],flat=.085*size;
        for(let leaf=1;leaf<=4;leaf++){
          const t=leaf/5,u=t+.19,r=(1-t)*size*.23;
          const point=(k,w)=>[cx+d[0]*k*size-d[1]*w,y+Math.sin(Math.PI*k*.8)*size*.44,cz+d[1]*k*size+d[0]*w];
          fern.tri(point(t,0),point(u,flat+r),point(u+.11,0),shade([0x54794a,0x668950,0x74934f]));
          fern.tri(point(t,0),point(u+.11,0),point(u,-flat-r),shade([0x4c7045,0x5d804a,0x6a8b51]));
        }
      }
    }
  }
  fern.mesh().material.side=T.DoubleSide;
  for(const [x,z,length,turn] of [[-25,-8,3.10,-.68],[-15,33,2.74,.46],[34,27,2.83,.96],[-33,-34,3.55,1.23],[11,-12,1.67,-.74]]){
    const h=height(x,z),r=length*.081;
    fallen.push([x,h+r*.59,z,r,length,r,0x71583f,turn,Math.PI/2]);
    for(const side of [-1,1]){
      const offset=side*(length/2+.015);
      const cx=x+Math.cos(turn)*offset,cz=z-Math.sin(turn)*offset;
      cutFaces.push([cx,h+r*.59,cz,r*.87,.025,r*.87,0xb79862,turn,Math.PI/2]);
      cutFaces.push([cx+Math.cos(turn)*side*.014,h+r*.59,cz-Math.sin(turn)*side*.014,r*.47,.026,r*.47,0x96744a,turn,Math.PI/2]);
    }
  }
  const detailRock=new T.DodecahedronGeometry(1);
  const stem=new T.CylinderGeometry(.79,1,1,7);
  instances(detailRock,revetment);
  instances(detailRock,shingle,false);
  instances(detailRock,moss,false);
  instances(stem,reedStems,false);
  instances(stem,reedHeads,false);
  instances(stem,fallen);
  instances(stem,cutFaces);
}
layer("Chỏm đá, bờ kè và chi tiết rừng",addBiomeDetails);


function addRaftsAndFloatingPlants(){
  let seed=398271;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const range=(a,b)=>a+(b-a)*random();
  const pick=palette=>palette[Math.floor(random()*palette.length)];
  const box=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,9);
  const oval=new T.IcosahedronGeometry(1,0);
  const raftWood=[0x856343,0x9e7650,0x926845,0xb18455,0xa27b52];
  const ropeColor=0xaf8d5e, endgrain=0xbc9768;
  const material=new Map();
  function piece(root,geo,color,x,y,z,sx,sy,sz){
    if(!material.has(color))material.set(color,new T.MeshStandardMaterial({color,roughness:.91,flatShading:true}));
    const item=new T.Mesh(geo,material.get(color));
    item.position.set(x,y,z);
    item.scale.set(sx,sy,sz);
    item.castShadow=item.receiveShadow=true;
    root.add(item);
    return item;
  }
  function rod(root,a,b,r,color,geo=cylinder){
    const start=new T.Vector3(...a),delta=new T.Vector3(...b).sub(start);
    const center=start.addScaledVector(delta,.5);
    const item=piece(root,geo,color,center.x,center.y,center.z,r,delta.length(),r);
    item.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  }
  function tieRaft(root,cleat,anchor){
    const sag=[(cleat[0]+anchor[0])/2,Math.min(cleat[1],anchor[1])-.09,(cleat[2]+anchor[2])/2];
    rod(root,cleat,sag,.019,ropeColor);
    rod(root,sag,anchor,.019,ropeColor);
  }

  const rafts=[
    {z:11.6,side:-1,angle:.43,size:1.0},
    {z:-15.7,side:1,angle:.40,size:.82},
  ].map((spec,i)=>({...spec,x:center(spec.z)+spec.side*width(spec.z)*.55+(i===0?.65:0)}));

  rafts.forEach(({x,z,angle,size,side},i)=>{
    const raft=new T.Group();
    raft.name=i===0?'Bè đánh cá ở bến':'Bè gỗ neo ven bờ';
    raft.position.set(x,waterLevel,z);
    raft.rotation.y=angle;
    raft.scale.setScalar(size);
    scene.add(raft);

    for(let log=0;log<8;log++){
      const dx=(log-3.5)*.269,front=-1.68+(log%3)*.075,back=1.69-(log%2)*.09;
      rod(raft,[dx,.028,front],[dx,.028,back],.157,raftWood[log%5]);
      for(const end of [front-.013,back+.013]){
        const cap=piece(raft,cylinder,endgrain,dx,.028,end,.135,.032,.135);
        cap.rotation.x=Math.PI/2;
        const core=piece(raft,cylinder,0x9a744c,dx,.028,end+Math.sign(end)*.019,.068,.013,.068);
        core.rotation.x=Math.PI/2;
      }
    }
    for(let plank=0;plank<12;plank++){
      const zz=(plank-5.5)*.237;
      piece(raft,box,raftWood[plank%5],0,.22,zz,2.23+(plank%3)*.017,.084,.223);
    }
    for(const zz of [-1.13,1.13]){
      piece(raft,box,0x654a34,0,.264,zz,2.43,.10,.125);
      for(const dx of [-1.03,1.03])for(let j=0;j<4;j++){
        const winding=piece(raft,new T.TorusGeometry(.17,.023,5,11),ropeColor,dx,.043,zz+(j-1.5)*.040,1,1,1);
        winding.rotation.y=j%2?.11:-.09;
      }
    }
    for(const dx of [-.91,.91]){
      const postZ=side<0?1.20:-1.20;
      piece(raft,cylinder,0x6a4e34,dx,.38,postZ,.070,.33,.070);
      piece(raft,cylinder,ropeColor,dx,.42,postZ,.078,.055,.078);
    }
    const handleStart=[.62,.31,-1.19],handleEnd=[.32,.31,.91];
    rod(raft,handleStart,handleEnd,.035,0xb48a57);
    const blade=piece(raft,oval,0xc19666,.285,.311,1.06,.165,.048,.26);
    blade.rotation.y=-.14;

    if(i===0){
      const bx=-.42,bz=-.47,by=.270;
      const basketColor=0xab8453;
      for(let j=0;j<14;j++){
        const a=j*2*Math.PI/14,cos=Math.cos(a),sin=Math.sin(a);
        rod(raft,[bx+.27*cos,by,bz+.27*sin],[bx+.103*cos,by+.45,bz+.103*sin],.020,basketColor);
      }
      for(let j=0;j<5;j++){
        const t=j/4,r=.27-.167*t;
        const hoop=piece(raft,new T.TorusGeometry(r,.022,5,14),j%2?0xbd9a62:0x917043,bx,by+t*.45,bz,1,1,1);
        hoop.rotation.x=Math.PI/2;
      }
    }

    if(i===1){
      const shore=center(z)+side*(width(z)+1.18),anchorZ=z+.39;
      const shoreY=height(shore,anchorZ),postY=Math.max(shoreY+.65,.76);
      rod(scene,[shore,shoreY-.24,anchorZ],[shore,postY,anchorZ],.119,0x795739);
      raft.updateMatrixWorld(true);
      const tether=raft.localToWorld(new T.Vector3(side*.91,.42,-1.20));
      tieRaft(scene,tether.toArray(),[shore,postY-.11,anchorZ]);
    }


    if(i===0){
      const dock=new T.Group();
      dock.name='Bến gỗ đứng trên cọc riêng';
      dock.position.set(x,0,z);
      dock.rotation.y=angle;
      scene.add(dock);

      const bankEnd=-3.22,waterEnd=-1.47;
      const bankDeck=.83,waterDeck=.465,halfWidth=.63;
      const deckY=u=>bankDeck+(waterDeck-bankDeck)*(u-bankEnd)/(waterEnd-bankEnd);
      const localGround=(u,v)=>height(
        x+Math.cos(angle)*u+Math.sin(angle)*v,
        z-Math.sin(angle)*u+Math.cos(angle)*v,
      );
      const anchorX=bankEnd-.92;
      const anchorOffset=.96;
      const anchorTop=Math.max(localGround(anchorX,-anchorOffset),localGround(anchorX,anchorOffset))+.68;
      for(const sign of [-1,1]){
        const v=sign*anchorOffset,base=localGround(anchorX,v);
        rod(dock,[anchorX,base-.23,v],[anchorX,anchorTop,v],.118,0x795739);
        piece(dock,cylinder,0xa17950,anchorX,anchorTop-.026,v,.137,.070,.137);
        piece(dock,cylinder,ropeColor,anchorX,anchorTop-.17,v,.128,.052,.128);
        if(sign<0){
          piece(raft,cylinder,0x6a4e34,-.91,.38,-1.20,.070,.33,.070);
          piece(raft,cylinder,ropeColor,-.91,.42,-1.20,.078,.055,.078);
        }
        tieRaft(dock,[-.91,waterLevel+.42,sign*1.20],[anchorX,anchorTop-.17,v]);
      }


      const course=8;
      for(let j=0;j<course;j++){
        const step=(waterEnd-bankEnd)/course;
        const u=bankEnd+(j+.5)*step;
        const plank=piece(dock,box,raftWood[(j+2)%5],u,deckY(u)-.053,0,step-.012,.106,halfWidth*2);
        plank.rotation.z=Math.atan2(waterDeck-bankDeck,waterEnd-bankEnd);
      }
      for(const v of [-.51,.51]){
        rod(dock,[bankEnd,deckY(bankEnd)-.134,v],[waterEnd,deckY(waterEnd)-.134,v],.104,0x66482f,box);
        for(const u of [bankEnd+.29,waterEnd-.20]){
          rod(dock,[u,localGround(u,v)-.21,v],[u,deckY(u)-.016,v],.118,0x755436);
        }
      }

      const stone=[0x83867b,0xa7a294,0x928e81];
      for(let j=0;j<3;j++){
        const u=bankEnd-.215-(j*.39);
        const surface=bankDeck+.063+j*.185;
        const ground=localGround(u,0),bottom=ground-.16;
        piece(dock,box,stone[j],u,(surface+bottom)/2,0,.38,surface-bottom,1.34);
        piece(dock,box,stone[(j+1)%3],u,surface-.043,0,.386,.086,1.38);
      }
    }
  });

  const padShape=new T.Shape();
  padShape.moveTo(.085,0);
  for(let i=0;i<=15;i++){
    const angle=.39+i/15*(Math.PI*2-.78);
    padShape.lineTo(Math.cos(angle),Math.sin(angle));
  }
  padShape.closePath();
  const padGeo=new T.ShapeGeometry(padShape).rotateX(-Math.PI/2);
  const pads=[],duckweed=[],flowers=[];
  const green=[0x496444,0x577447,0x6e8a54,0x779454,0x8b9e5d,0x627f4d];
  for(const [z,side,n] of [[-25.8,1,17],[-19,-1,12],[-13.5,1,16],[-8.9,1,12],[-2.1,-1,14],
    [5.3,1,17],[14.5,1,19],[16.4,-1,15],[22.7,1,18],[32.3,-1,14]]){
    const patchZ=z+range(-.29,.29);
    for(let i=0;i<n;i++){
      const zz=patchZ+range(-1.7,1.7),x=center(zz)+side*width(zz)*range(.53,.79);
      if(height(x,zz)>waterLevel-.12||rafts.some(r=>Math.hypot(x-r.x,zz-r.z)<2.15))continue;
      const r=range(.11,.28),turn=range(0,6.28),y=waterLevel+range(.010,.032);
      pads.push([x,y,zz,r,1,r*range(.88,1.11),pick(green),turn]);
      if(i%11===2&&r>.19){
        flowers.push([x,y+.025,zz,.082,.048,.079,0xd3a16a,turn]);
        for(let j=0;j<6;j++){
          const a=j*Math.PI/3+turn;
          flowers.push([x+Math.cos(a)*.079,y+.049,zz+Math.sin(a)*.079,
            .102,.037,.051,j%2?0xe3c4bf:0xf0dbcc,a]);
        }
      }
      for(let j=0;j<8;j++){
        const u=x+range(-.40,.41),v=zz+range(-.39,.37),s=range(.028,.075);
        if(height(u,v)<waterLevel-.04)duckweed.push([u,y-.003,v,s,.016,s*.70,pick(green),range(0,6.28)]);
      }
    }
  }
  instances(padGeo,pads,false);
  instances(oval,duckweed,false);
  instances(oval,flowers,false);
}
layer("Bè gỗ, bến neo và bèo",addRaftsAndFloatingPlants);


function addSurroundings(){
  const box=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,10),rock=new T.DodecahedronGeometry(1);
  const up=new T.Vector3(0,1,0),colors=new Map();
  const dark=0x62452f,wood=0x906947,edge=0xa78053,cut=0xc4a077,iron=0x41413a;
  const stone=[0x929287,0x7d847c,0xa19e90,0x83887e];
  const decor=new T.Group();
  decor.name='Trang trí thử quanh thung lũng';
  scene.add(decor);
  function part(root,geo,tint,position,scale){
    if(!colors.has(tint))colors.set(tint,new T.MeshStandardMaterial({color:tint,roughness:.93,flatShading:true}));
    const mesh=new T.Mesh(geo,colors.get(tint));
    mesh.position.fromArray(position);
    mesh.scale.fromArray(scale);
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  const board=(root,tint,x,y,z,sx,sy,sz)=>part(root,box,tint,[x,y,z],[sx,sy,sz]);
  function beam(root,from,to,thickness,tint=wood,geometry=box){
    const a=new T.Vector3(...from),delta=new T.Vector3(...to).sub(a);
    const p=a.addScaledVector(delta,.5).toArray();
    const item=part(root,geometry,tint,p,[thickness,delta.length(),thickness]);
    item.quaternion.setFromUnitVectors(up,delta.normalize());
  }
  function groundGroup(name,x,z,yaw=0){
    const group=new T.Group();
    group.name=name;
    group.position.set(x,height(x,z),z);
    group.rotation.y=yaw;
    decor.add(group);
    return group;
  }
  function fence(points,scale=1,sampleHeight=height){
    for(const [x,z] of points){
      const y=sampleHeight(x,z);
      board(decor,dark,x,y+.41*scale,z,.18,.94*scale,.18);
      board(decor,edge,x,y+.88*scale,z,.22,.087*scale,.22);
    }
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[xx,zz]=points[i];
      const y=sampleHeight(x,z),yy=sampleHeight(xx,zz);
      for(const level of [.30*scale,.67*scale])beam(decor,[x,y+level,z],[xx,yy+level,zz],.114*scale);
    }
  }
  function bench(root,x,z){
    for(const offset of [-.71,.71]){
      board(root,dark,x+offset,.23,z,.14,.46,.41);
      board(root,wood,x+offset,.69,z-.22,.12,.61,.13);
    }
    for(let i=0;i<3;i++)board(root,edge,x,.48,z+(i-1)*.145,1.81,.09,.129);
    for(const y of [.68,.86])board(root,wood,x,y,z-.23,1.77,.116,.076);
  }
  function crate(root,x,y,z,size){
    board(root,wood,x,y+size/2,z,size*.95,size*.94,size);
    for(const side of [-1,1]){
      for(const v of [-.41,.41]){
        board(root,dark,x+v*size,y+size/2,z+side*size*.493,size*.11,size,size*.12);
        board(root,edge,x,y+size*(v+.5),z+side*size*.541,size,.10*size,.06*size);
      }
    }
    board(root,edge,x,y+size*.97,z,size,.075*size,size*1.03);
  }
  const dirt=triangleStore();
  const groundRay=new T.Raycaster();
  const terrainOrigin=new T.Vector3(),down=new T.Vector3(0,-1,0);
  function groundSurface(x,z){
    terrainOrigin.set(x,35,z);
    groundRay.set(terrainOrigin,down);
    return groundRay.intersectObject(riverbed,false)[0]?.point.y??height(x,z);
  }
  function trail(points,width){
    const path=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
    const count=Math.ceil(path.getLength()/.26);
    const vertex=(i,side)=>{
      const t=i/count,p=path.getPointAt(t),v=path.getTangentAt(t);
      const w=width*.5*(1+.09*Math.sin(i*1.7));
      const x=p.x+v.z*side*w,z=p.z-v.x*side*w;
      return [x,groundSurface(x,z)+.035,z];
    };
    for(let i=0;i<count;i++){
      const a=vertex(i,-1),b=vertex(i,1),c=vertex(i+1,-1),d=vertex(i+1,1);
      const tint=i%3===0?0xb3a68a:0xb3a17e;
      dirt.tri(a,c,b,tint);dirt.tri(b,c,d,tint);
    }
  }

  const meadow=groundGroup('Lối vào bãi xây và xe kéo',17.6,-11.55,-.19);
  fence([[13.4,-13.6],[15.6,-13.3],[17.8,-13.2]]);
  fence([[21.4,-13.2],[23.6,-13.35],[25.7,-13.85]]);
  trail([[path(-10.0),-10.0],[15.6,-11.4],[19.5,-13.2],[20.1,-15.4]],2.1);
  const sign=groundGroup('Cột chỉ đường ở ngã rẽ',13.3,-10.8,.22);
  board(sign,dark,0,.88,0,.14,1.76,.15);
  const arrow=new T.Shape();
  arrow.moveTo(-.55,-.11);arrow.lineTo(.35,-.11);arrow.lineTo(.55,0);arrow.lineTo(.35,.11);arrow.lineTo(-.55,.11);arrow.closePath();
  const arrowGeo=new T.ExtrudeGeometry(arrow,{depth:.10,bevelEnabled:false});
  part(sign,arrowGeo,0xae885a,[.035,1.43,-.035],[1,1,1]);
  const lower=part(sign,arrowGeo,wood,[-.065,1.17,.032],[.83,.9,1]);
  lower.rotation.y=Math.PI;
  for(const x of [-.22,.19])board(sign,iron,x,1.43,.073,.033,.034,.023);

  const cart=new T.Group();
  cart.position.set(.11,0,.16);
  cart.rotation.y=.7;
  meadow.add(cart);
  for(let i=0;i<6;i++)board(cart,i%2?wood:edge,(i-2.5)*.17,.54,0,.154,.083,1.39);
  for(const x of [-.53,.53]){
    for(const y of [.66,.81])board(cart,wood,x,y,0,.083,.12,1.41);
    beam(cart,[x,.47,.43],[x,.48,1.30],.071,dark);
  }
  beam(cart,[-.81,.355,-.21],[.81,.355,-.21],.070,iron,round);
  for(const x of [-.665,.665]){
    const hoop=part(cart,new T.TorusGeometry(.345,.045,5,10),dark,[x,.355,-.21],[1,1,1]);
    hoop.rotation.y=Math.PI/2;
    for(let j=0;j<6;j++){
      const a=j*Math.PI/3;
      beam(cart,[x,.355,-.21],[x,.355+Math.cos(a)*.335,-.21+Math.sin(a)*.335],.04,edge);
    }
    const hub=part(cart,round,iron,[x,.355,-.21],[.09,.144,.09]);
    hub.rotation.z=Math.PI/2;
  }
  crate(cart,.03,.58,-.22,.40);
  crate(groundGroup('Thùng đồ cạnh lối vào',20.48,-12.62,.21),0,0,0,.54);

  const timber=groundGroup('Điểm gom gỗ ở rìa rừng',29.4,-11.05,.51);
  trail([[24.7,-12],[26.3,-11.5],[29.9,-10.7]],1.18);
  const stump=part(timber,round,0x77583d,[-.92,.24,.35],[.29,.48,.25]);
  stump.rotation.z=.11;
  part(timber,round,cut,[-.945,.466,.35],[.26,.047,.224]).rotation.z=.11;
  for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
    const x=(j-(3-row)/2)*.30+.63,y=.205+row*.245;
    beam(timber,[x,y,-1.21],[x,y,.31],.147,dark,round);
    for(const z of [-1.235,.334]){
      const disk=part(timber,round,cut,[x,y,z],[.127,.039,.127]);
      disk.rotation.x=Math.PI/2;
    }
  }
  board(timber,dark,.67,.11,-.86,1.49,.12,.13);
  board(timber,dark,.67,.11,.20,1.49,.12,.13);
  crate(timber,1.94,0,.02,.45);
  for(let j=0;j<6;j++){
    const x=-1.4+j*.19,z=.69+Math.sin(j*6.27)*.24;
    const chip=part(timber,rock,cut,[x,.045,z],[.093,.048,.073]);
    chip.rotation.y=j;
  }

  const granite=groundGroup('Điểm nghỉ cạnh chỏm đá',-13.88,38.1,.85);
  bench(granite,0,0);
  trail([[-11.5,32.7],[-12.2,35.7],[-13.6,37.8],[-16.2,38.8]],1.19);
  for(const [x,z] of [[-11.8,34.3],[-12.4,37.0],[-15.7,39.35]]){
    const cairn=groundGroup('Đá xếp đánh dấu mép đường',x,z);
    for(let j=0;j<3;j++){
      const r=.27-j*.059;
      const layer=part(cairn,rock,stone[j],[j*.036,.15+j*.19,0],[r,.155,r*.91]);
      layer.rotation.y=j*.78;
    }
  }
  const flowers=[];
  for(let i=0;i<57;i++){
    const a=i*2.39996,r=Math.sqrt(i/57)*3.45;
    const x=-17.7+Math.cos(a)*r,z=38.6+Math.sin(a)*r;
    if(Math.hypot(x+18,z-37)<2.1||i%4===2)continue;
    const y=height(x,z),h=.12+i%4*.039;
    flowers.push([x,y+h,z,.039,h*.7,.038,i%3?0xd1b469:0xc1a6ac,a]);
  }
  instances(new T.IcosahedronGeometry(1,0),flowers,false);

  const bank=groundGroup('Giàn phơi lưới bên bến',.91,13.08,.31);
  for(const x of [-.80,.80]){
    board(bank,dark,x,.63,0,.115,1.26,.11);
    beam(bank,[x,.17,.30],[x,.69,0],.058,wood);
  }
  beam(bank,[-.95,1.22,0],[.95,1.22,0],.065,wood,round);
  const net=0x9f815b;
  for(let i=0;i<10;i++){
    const x=(i-4.5)*.137;
    beam(bank,[x,1.19,.03],[x*.87,.465+.07*Math.abs(x),.13],.012,net,round);
  }
  for(let i=0;i<7;i++){
    const t=i/6;
    beam(bank,[-.62+t*.065,1.19-t*.71,.035+t*.095],[.62-t*.065,1.19-t*.71,.035+t*.095],.012,net,round);
  }
  for(const x of [-.51,.51]){
    const peg=part(bank,round,cut,[x,1.15,.04],[.037,.118,.036]);
    peg.rotation.z=.15;
  }
  const store=groundGroup('Thùng dụng cụ sát bến',1.44,13.67,.27);
  crate(store,0,0,0,.48);
  const bucket=part(store,new T.CylinderGeometry(.24,.17,.33,10),dark,[-.54,.175,.05],[1,1,1]);
  const lip=part(store,new T.TorusGeometry(.224,.024,6,10),edge,[-.54,.339,.05],[1,1,1]);
  lip.rotation.x=Math.PI/2;
  part(store,round,0x5c4d3c,[-.54,.284,.05],[.173,.026,.173]);
  const ring=part(store,new T.TorusGeometry(.23,.017,5,10),iron,[-.54,.259,.05],[1,1,1]);
  ring.rotation.x=Math.PI/2;
  trail([[.13,14.15],[.56,13.63],[1.49,12.55]],.78);

  // Small gathering places placed beside paths and outside the broad building clearings.
  const herbs=[],mushroomStems=[],mushroomCaps=[],fruit=[];
  let resourceSeed=532701;
  const random=()=>{
    resourceSeed=(Math.imul(resourceSeed,1664525)+1013904223)>>>0;
    return resourceSeed/4294967296;
  };
  const span=(a,b)=>a+(b-a)*random();
  const soil=[0x674b37,0x71533b,0x795940],leaf=[0x568048,0x679450,0x76a15a,0x819f57];
  function surface(x,z){
    const ray=new T.Raycaster(new T.Vector3(x,35,z),new T.Vector3(0,-1,0));
    return ray.intersectObject(riverbed,false)[0]?.point.y??height(x,z);
  }
  const waterPoint=groundGroup('Chum và thùng ven bến',.33,10.46,.32);
  const jar=new T.LatheGeometry([
    new T.Vector2(0,0),new T.Vector2(.17,0),new T.Vector2(.21,.14),new T.Vector2(.23,.30),
    new T.Vector2(.18,.40),new T.Vector2(.105,.47),new T.Vector2(.115,.51),
    new T.Vector2(.086,.51),new T.Vector2(.073,.45),new T.Vector2(.09,.39),
  ],10);
  part(waterPoint,jar,0xa86f53,[-.20,.13,.04],[1,1,1]);
  part(waterPoint,jar,0x75866c,[-.68,.022,-.15],[.76,.76,.76]);
  part(waterPoint,rock,0xa5a698,[-.18,.065,.02],[.43,.14,.34]);
  const barrel=new T.LatheGeometry([
    new T.Vector2(0,0),new T.Vector2(.21,0),new T.Vector2(.245,.14),new T.Vector2(.275,.30),
    new T.Vector2(.254,.48),new T.Vector2(.223,.56),new T.Vector2(.189,.56),new T.Vector2(.208,.44),
  ],12);
  part(waterPoint,barrel,wood,[.44,.026,-.35],[1,1,1]);
  part(waterPoint,round,0x65918e,[.44,.478,-.35],[.202,.014,.202]);
  for(const y of [.15,.44]){
    const band=part(waterPoint,new T.TorusGeometry(y<.2?.249:.255,.025,5,12),iron,[.44,y,-.35],[1,1,1]);
    band.rotation.x=Math.PI/2;
  }
  for(let i=0;i<4;i++){
    const x=.75+i*.48,z=10.18+Math.sin(i*1.16)*.13;
    part(decor,rock,stone[i], [x,surface(x,z)-.04,z],[.36,.15,.29]);
  }
  trail([[-.55,12.4],[-.02,11.26],[.65,10.16]],.82);
  const reedBundle=groundGroup('Lau cắt bó gọn',1.15,11.15,-.23);
  for(let i=0;i<13;i++){
    const x=(i%5-2)*.069,y=.065+Math.floor(i/5)*.075;
    beam(reedBundle,[x,y,-.40+span(-.09,.09)],[x,y,.43+span(-.10,.10)],.028,
      i%3===0?0xb29b65:0x8c874e,round);
  }
  for(const z of [-.23,.23]){
    const tie=part(reedBundle,new T.TorusGeometry(.14,.020,5,8),dark,[0,.133,z],[1,.75,1]);
  }

  const garden=groundGroup('Vườn luống và dải bụi quả',22.4,-18.35,.105);
  const loam=[0x6a4830,0x775239,0x7d583e,0x825b41];
  const lettuce=[0x4c763e,0x608e4c,0x7da65a,0x8eb268,0x9eb879];
  const peas=[0x48703b,0x5d873e,0x72984d,0x7d9e57];
  const berryLeaf=[0x365a3d,0x456b43,0x527b4b,0x648454,0x72935e];
  const bark=0x75583d;
  const nail=new T.CylinderGeometry(.022,.022,1,6);
  const bulb=new T.IcosahedronGeometry(1,1);

  function groundInGarden(x,z){
    const turn=garden.rotation.y;
    const wx=garden.position.x+Math.cos(turn)*x+Math.sin(turn)*z;
    const wz=garden.position.z-Math.sin(turn)*x+Math.cos(turn)*z;
    return surface(wx,wz)-garden.position.y;
  }
  function markPlant(x,y,z,tint){
    board(garden,dark,x,y+.29,z,.041,.58,.043);
    board(garden,cut,x,y+.53,z,.19,.13,.039);
    board(garden,tint,x,y+.54,z+.025,.076,.054,.018);
  }

  trail([[19.5,-15.4],[20.3,-16.15],[20.0,-17.4],[19.85,-19.2]],.97);
  trail([[19.9,-17.35],[21.65,-17.45],[23.2,-17.6],[24.8,-17.74]],.52);
  trail([[19.85,-19.2],[21.69,-19.07],[23.25,-19.16],[24.8,-19.21]],.50);

  for(let row=0;row<3;row++){
    const z=1.55-row*1.55,length=4.25,halfWidth=.52,steps=10;
    const soilAt=x=>groundInGarden(x,z)+.22;
    for(let i=0;i<steps;i++){
      const step=length/steps,a=-length/2+i*step,b=a+step,x=(a+b)/2;
      const cy=soilAt(x);
      const soilPiece=board(garden,loam[(row+i)%loam.length],x,cy-.052,z,step+.008,.13,1.01);
      soilPiece.rotation.z=Math.atan2(soilAt(b)-soilAt(a),step);
      for(const s of [-1,1]){
        const v=z+s*halfWidth;
        beam(garden,[a,soilAt(a)-.018,v],[b,soilAt(b)-.018,v],.14,i%4===0?wood:dark);
        const foot=groundInGarden(x,v)-.024,lower=cy-.071;
        if(lower-foot>.021){
          const skirt=board(garden,dark,x,(foot+lower)/2,v,step+.006,lower-foot,.105);
          skirt.rotation.z=Math.atan2(soilAt(b)-soilAt(a),step);
        }
      }
      const side=a+.044;
      for(const s of [-1,1]){
        part(garden,nail,iron,[side,soilAt(side)+.053,z+s*halfWidth],[1,.014,1]);
      }
      for(let j=0;j<4;j++){
        const px=x+span(-.15,.15),pz=z+span(-.42,.42),r=span(.019,.055);
        part(garden,rock,loam[(j+1)%loam.length],[px,soilAt(px)+.018,pz],[r,r*.50,r*.76]);
      }
    }
    for(const x of [-length/2,length/2]){
      board(garden,wood,x,soilAt(x)-.035,z,.13,.19,halfWidth*2+.15);
      part(garden,nail,iron,[x,soilAt(x)+.071,z-.36],[1,.014,1]);
      part(garden,nail,iron,[x,soilAt(x)+.071,z+.36],[1,.014,1]);
      for(const v of [z-.47,z+.47]){
        const foot=groundInGarden(x,v)-.096,top=soilAt(x)+.089;
        board(garden,wood,x,(foot+top)/2,v,.11,top-foot,.11);
      }
    }
    markPlant(-2.31,groundInGarden(-2.31,z),z,[0x789c59,0xba7444,0x62854b][row]);

    if(row===0){
      for(let i=0;i<13;i++){
        const x=(i-6)*.305+span(-.035,.035),zz=z+(i%2===0?-.18:.19),y=soilAt(x)+.026;
        const size=span(.83,1.17);
        for(let k=0;k<7;k++){
          const a=k*Math.PI*2/7+.1*i;
          const item=part(garden,bulb,lettuce[k%5],[x+Math.cos(a)*.105*size,y+.057,zz+Math.sin(a)*.105*size],
            [.164*size,.058*size,.101*size]);
          item.rotation.y=-a;
          item.rotation.z=.13*Math.cos(a);
        }
        for(let k=0;k<4;k++){
          const a=k*Math.PI/2+i*.18;
          const item=part(garden,bulb,lettuce[3+k%2],[x+Math.cos(a)*.049,y+.097,zz+Math.sin(a)*.05],
            [.099*size,.054*size,.075*size]);
          item.rotation.y=a;
        }
      }
    }else if(row===1){
      for(let i=0;i<18;i++){
        const x=(i-8.5)*.221+span(-.018,.024),y=soilAt(x)+.023,zz=z+(i%2===0?-.20:.21);
        const shoulder=.037+span(0,.022);
        part(garden,rock,0xc67b40,[x,y-.004,zz],[shoulder,.042,shoulder]);
        for(let a=0;a<5;a++){
          const angle=a*2.399+i*.22;
          const vx=Math.cos(angle),vz=Math.sin(angle);
          const tip=[x+vx*.105,y+span(.16,.236),zz+vz*.109];
          beam(garden,[x,y+.020,zz],tip,.014,lettuce[(a+i)%5],round);
          const leaf=part(garden,rock,lettuce[(a+i+1)%5],[tip[0],tip[1]-.022,tip[2]],[.037,.064,.025]);
          leaf.rotation.y=angle;
          leaf.rotation.z=.22*vx;
        }
      }
    }else{
      const xs=[-1.86,-.63,.63,1.86];
      for(const x of xs){
        const y=soilAt(x);
        beam(garden,[x,y-.20,z-.37],[x,y+1.60,z],.064,wood,round);
        beam(garden,[x,y-.20,z+.37],[x,y+1.60,z],.064,wood,round);
        part(garden,round,0xb39970,[x,y+1.51,z],[.097,.060,.097]);
      }
      for(let i=1;i<xs.length;i++){
        const a=xs[i-1],b=xs[i];
        for(const h of [.55,1.03,1.54])beam(garden,[a,soilAt(a)+h,z],[b,soilAt(b)+h,z],.025,edge,round);
      }
      for(let i=0;i<13;i++){
        const x=(i-6)*.283,side=i%2?1:-1,y=soilAt(x);
        const base=[x,y,z+side*.31],mid=[x+Math.sin(i)*.10,y+.64,z+side*.20];
        const top=[x+Math.sin(i)*.17,y+span(1.01,1.47),z+side*.027];
        beam(garden,base,mid,.018,peas[0],round);
        beam(garden,mid,top,.017,peas[1],round);
        for(let j=1;j<=7;j++){
          const t=j/8,py=y+(top[1]-y)*t;
          const dx=Math.sin(i+j*2.4)*.12,pz=z+side*(.31*(1-t)+.05);
          const leaf=part(garden,rock,peas[(i+j)%peas.length],[x+dx,py,pz],[.090,.065,.053]);
          leaf.rotation.z=Math.sin(j)*.42;
          if((i+j)%4===0){
            const pod=part(garden,bulb,0x8ba654,[x+dx*.8,py-.051,pz+side*.036],[.032,.11,.039]);
            pod.rotation.z=.25;
          }
        }
      }
    }
  }

  function berryBush(x,z,size,style){
    const y=surface(x,z)-.02;
    const root=groundGroup('Bụi quả bên vườn',x,z,style*.43);
    root.position.y=y;
    root.scale.setScalar(size);
    const palettes=[
      [0x904238,0xb34e43,0xcb6350,0xa2a367],
      [0x6f7c64,0x6f647a,0x525875,0x717f93],
      [0x9ba76a,0xb9a55e,0xb17356,0x8f9961],
    ];
    for(let j=0;j<9;j++){
      const a=j*2.39996,r=span(.27,.79);
      const end=[Math.cos(a)*r,span(.49,.91),Math.sin(a)*r];
      beam(root,[.06,.02,0],[end[0]*.72,end[1]*.89,end[2]*.72],.043,bark,round);
      part(root,bulb,berryLeaf[j%berryLeaf.length],end,[span(.29,.48),span(.21,.31),span(.29,.45)])
        .rotation.y=a;
      for(let k=0;k<3;k++){
        const a2=a+(k-1)*.52;
        part(root,rock,berryLeaf[(j+k+2)%berryLeaf.length],
          [end[0]+Math.cos(a2)*.29,end[1]+span(-.08,.19),end[2]+Math.sin(a2)*.27],[.192,.121,.151]).rotation.y=a2;
      }
      if(style===2&&j%3===1)continue;
      for(let k=0;k<(style===2?4:7);k++){
        const a2=a+span(-.65,.65),r2=span(.24,.36),d=.038+span(0,.018);
        const px=end[0]+Math.cos(a2)*r2,pz=end[2]+Math.sin(a2)*r2,py=end[1]+span(-.12,.14);
        part(root,bulb,palettes[style][(j+k)%4],[px,py,pz],[d,d*.91,d]);
      }
    }
  }
  for(const [x,z,size,style] of [
    [19.01,-19.36,.89,0],[18.94,-20.85,1.02,0],[20.11,-21.30,.88,1],
    [21.63,-21.56,1.01,1],[23.15,-21.55,.91,2],[24.54,-21.19,.85,2],
  ])berryBush(x,z,size,style);

  // Three detached sections frame the sides and rear of the garden.
  fence([[26.24,-17.64],[26.42,-18.92],[26.25,-20.22]],.76,surface);
  fence([[20.35,-23.06],[21.80,-23.23],[23.23,-23.10]],.76,surface);
  fence([[17.56,-21.43],[17.34,-20.29],[17.44,-19.18]],.76,surface);

  const stock=groundGroup('Góc thu hoạch trong vườn',19.57,-17.97,.26);
  crate(stock,.03,.02,.12,.55);
  const basket=new T.CylinderGeometry(.294,.199,.27,13,1,true);
  const bowl=part(stock,basket,edge,[-.06,.69,.1],[1,1,1]);
  bowl.material=bowl.material.clone();
  bowl.material.side=T.DoubleSide;
  part(stock,round,wood,[-.06,.56,.1],[.207,.032,.207]);
  for(let i=0;i<6;i++){
    const y=.56+i*.045,r=.197+i*.017;
    const band=part(stock,new T.TorusGeometry(r,.015,5,13),i%2?0xb88f5b:0x8d6b46,[-.06,y,.10],[1,1,1]);
    band.rotation.x=Math.PI/2;
  }
  for(let i=0;i<24;i++){
    const a=i*2.4,r=.235*Math.sqrt((i+.3)/24);
    part(stock,bulb,i%4===0?0xb9574b:0x943c43,[-.06+Math.cos(a)*r,.729+span(-.02,.053),.10+Math.sin(a)*r],
      [.044,.042,.042]);
  }
  const waterCan=new T.CylinderGeometry(.148,.174,.255,10);
  const can=part(stock,waterCan,0x75897e,[.59,.156,.20],[1,1,1]);
  can.rotation.z=.067;
  const handle=part(stock,new T.TorusGeometry(.104,.026,6,12),0x647568,[.71,.231,.20],[1,1,1]);
  handle.rotation.y=Math.PI/2;
  beam(stock,[.50,.104,.20],[.29,.279,.29],.038,0x74847b,round);
  part(stock,round,0x88978d,[.27,.295,.30],[.059,.050,.057]).rotation.z=-.75;


  for(const [x,z,n] of [[27.9,-9.25,20],[27.1,-8.3,11],[30.6,-8.6,18],[27.7,-10.2,10]]){
    for(let i=0;i<n;i++){
      const px=x+span(-.51,.51),pz=z+span(-.52,.52),floor=surface(px,pz),h=span(.13,.34);
      if(i%3===0){
        mushroomStems.push([px,floor+h*.38,pz,.033,h*.76,.034,0xc7ad83]);
        mushroomCaps.push([px,floor+h*.78,pz,h*.54,h*.31,h*.47,i%2?0xa68053:0xbb9564,span(0,6.28)]);
      }else{
        herbs.push([px,floor+h*.34,pz,.075,h*.65,.067,leaf[i%leaf.length],span(0,6.28)]);
        if(i%4===0)fruit.push([px,floor+h*.69,pz,.044,.052,.040,i%2?0x9c85a9:0xbcb0cf,0]);
      }
    }
  }

  const seam=groundGroup('Dải đá sẫm bên đường',-31.1,-1.65,-.48);
  trail([[-26.35,-4.75],[-28.2,-4.3],[-30.72,-2.06]],1.05);
  for(let i=0;i<7;i++){
    const r=.48+span(.06,.47),x=-1.1+(i%4)*.56,z=-.15-Math.floor(i/4)*.54,y=span(.12,.50);
    part(seam,rock,stone[i%stone.length],[x,y,z],[r,.61+r*.61,r*.89]).rotation.y=i*.66;
  }
  for(let row=0;row<3;row++)for(let i=0;i<8;i++){
    const x=-1.19+i*.255,z=.36+Math.sin(i*.63)*.16,y=.36+row*.175+.071*i;
    const size=span(.13,.26);
    part(seam,rock,[0x353d37,0x424744,0x4a504b][(i+row)%3],[x,y,z],
      [size,.45*size,.66*size]).rotation.z=.25;
  }
  for(let i=0;i<17;i++){
    const x=span(-1.2,1.02),z=span(.62,1.45),size=span(.057,.17);
    part(seam,rock,i%3===0?stone[i%stone.length]:0x404743,[x,.032,z],[size,size*.53,size*.71]).rotation.y=i;
  }
  crate(seam,1.03,0,.99,.47);
  for(let i=0;i<6;i++){
    part(seam,rock,0x404843,[.89+span(-.08,.39),.48,1.0+span(-.16,.14)],[.091,.069,.072]);
  }

  const ruins=groundGroup('Dấu tích đá và hũ hạt giống',-36.35,26.2,.30);
  trail([[-29.2,29],[-32.25,28.4],[-35.74,27.4]],1.02);
  for(const side of [-1,1]){
    for(let row=0;row<(side<0?4:3);row++){
      const off=row%2?.05:-.04;
      part(ruins,rock,stone[(side+row+1)%stone.length],[side*.69+off,.21+row*.32,0],
        [.355,.216,.314]).rotation.y=.27*row;
    }
    part(ruins,rock,stone[0],[side*.78,.093,.04],[.47,.19,.42]);
  }
  for(let i=0;i<5;i++){
    const theta=Math.PI*i/4;
    if(i===1)continue;
    const block=board(ruins,stone[(i+2)%stone.length],.71*Math.cos(theta),
      1.09+.61*Math.sin(theta),.00,.37,.27,.47);
    block.rotation.z=theta-Math.PI/2;
  }
  for(let i=0;i<13;i++){
    const a=i*2.4,r=span(.65,1.46),x=Math.cos(a)*r,z=Math.sin(a)*r;
    part(ruins,rock,stone[i%stone.length],[x,.057,z],[.19,.125,.16]).rotation.y=a;
  }
  part(ruins,jar,0xad7353,[.22,.098,.70],[.71,.71,.71]);
  part(ruins,round,0x79553e,[.22,.473,.70],[.075,.062,.075]);
  part(ruins,rock,0x72917d,[-.50,.107,.63],[.143,.122,.094]).rotation.z=.22;
  for(let i=0;i<11;i++){
    part(ruins,rock,i%2?0x637956:0x71835a,[-.76+span(-.22,.21),.16+span(0,.69),.29+span(0,.08)],
      [.11,.075,.056]);
  }

  const littleLeaf=new T.IcosahedronGeometry(1,0);
  instances(littleLeaf,herbs,false);
  instances(littleLeaf,fruit,false);
  instances(round,mushroomStems,false);
  instances(littleLeaf,mushroomCaps,false);

  dirt.mesh().material.side=T.DoubleSide;
}
layer("Vườn rau, bãi gỗ và các điểm tài nguyên",addSurroundings);



const available = createBuildings();
const buildings = new T.Group();
buildings.name='Nhà rải rác trên bãi thoải';
scene.add(buildings);
const route = triangleStore();
const pads = triangleStore();
const footings = [
  {asset:0,name:'Nhà mái đỏ trên bờ tây',x:-20.35,z:17.15,yaw:1.00,w:6.65,d:5.8,path:[[-16.9,18.0],[-12.3,19.1],[-10.40,20.4]]},
  {asset:1,name:'Nhà nhỏ cạnh vườn rau',x:15.97,z:-20.40,yaw:.99,w:5.15,d:4.7,path:[[18.45,-18.7],[19.24,-17.90],[19.90,-17.02]]},
  {asset:10,name:'Xưởng gỗ bên bãi cỏ bờ đông',x:24.40,z:17.10,yaw:-1.18,w:6.50,d:5.4,path:[[21.97,18.0],[19.87,18.33],[16.75,17.5]]},
];
const g=new T.Raycaster();
const rayOrigin=new T.Vector3(),rayDown=new T.Vector3(0,-1,0);
function landAt(x,z){
  g.set(rayOrigin.set(x,40,z),rayDown);
  return g.intersectObject(riverbed,false)[0]?.point.y??height(x,z);
}
for(const plot of footings){
  const {x,z,yaw,w,d} = plot;
  const point=(u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
  const corners=[point(-w*.5,-d*.5),point(w*.5,-d*.5),point(w*.5,d*.5),point(-w*.5,d*.5)];
  const level=Math.max(...corners.map(([x,z])=>landAt(x,z)))+.06;
  const apron=corners.map(([x,z])=>[x,level,z]);
  pads.tri(apron[0],apron[2],apron[1],0xa09872);
  pads.tri(apron[0],apron[3],apron[2],0xa09973);
  for(let i=0;i<4;i++){
    const a=apron[i],b=apron[(i+1)%4], c=[a[0],landAt(a[0],a[2])-.12,a[2]],d=[b[0],landAt(b[0],b[2])-.12,b[2]];
    pads.tri(a,b,d,0x817e6d);pads.tri(a,d,c,0x898574);
  }
  const model=available[plot.asset];
  model.name=plot.name;
  model.position.set(x,level,z);
  model.rotation.y=yaw;
  buildings.add(model);
  const [fx,fz]=point(0,d*.51);
  const curve=new T.CatmullRomCurve3([[fx,fz],...plot.path].map(([x,z])=>new T.Vector3(x,0,z)));
  const count=Math.ceil(curve.getLength()/.24);
  const edge=(i,side)=>{
    const t=i/count, p=curve.getPointAt(t), v=curve.getTangentAt(t);
    const width=.57+.06*Math.sin(i*1.7);
    const x=p.x+v.z*side*width,z=p.z-v.x*side*width;
    return [x,Math.max(landAt(x,z)+.044,level+.014-(i*.061)),z];
  };
  for(let i=0;i<count;i++){
    const a=edge(i,-1),b=edge(i,1),c=edge(i+1,-1),d=edge(i+1,1);
    route.tri(a,c,b,0xb3a282);route.tri(b,c,d,0xada080);
  }
}
const padMesh=pads.mesh();
padMesh.name='Nền đất quanh nhà';
padMesh.material.side=T.DoubleSide;
const roadMesh=route.mesh();
roadMesh.name='Lối đi tới nhà';
roadMesh.material.side=T.DoubleSide;
buildings.add(padMesh,roadMesh);
addValleyExpansion(scene,landAt);
addCampsite(scene,landAt);
addResourceStations(scene,landAt);
export { scene };
