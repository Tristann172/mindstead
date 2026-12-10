import * as T from '../../client/vendor/three/three.module.js';
import { VALLEY_MINES, VALLEY_PONDS, valleyPondPoint, valleyMinePoint, centerFireAt, noticeBoardAt, marketAt } from '../../shared/sim.mjs';

const cube=new T.BoxGeometry();
const stone=new T.DodecahedronGeometry(1);
const post=new T.CylinderGeometry(.5,.57,1,7);
const reed=new T.CylinderGeometry(.022,.044,1,5);
const lily=new T.CylinderGeometry(1,1,.045,9);
const material=color=>new T.MeshStandardMaterial({color,roughness:.92,flatShading:true});
const timber=material(0x6d492d), plank=material(0xb1844c), iron=material(0x484943);
const rocks=[0x747775,0x838881,0x979990,0x646865].map(material);
const moss=[0x718042,0x879348,0x929d54].map(material);
const greens=[0x566b37,0x707c3e,0x84904d].map(material);
const flower=material(0xecc975), white=material(0xeee2b5), berry=material(0xab442b);
const fish=material(0x315951), darkness=material(0x242420), ore=material(0x555b56);
const water=new T.MeshStandardMaterial({vertexColors:true,roughness:.60});
const amber=new T.MeshStandardMaterial({color:0xf6c56f,emissive:0xe68c31,emissiveIntensity:.64});

function group(scene,name,previewOnly=false){
  const root=new T.Group();
  root.name=name;
  root.userData.previewOnly=previewOnly;
  scene.add(root);
  return root;
}
function put(root,geometry,mat,x,y,z,sx,sy,sz){
  const mesh=new T.Mesh(geometry,mat);
  mesh.position.set(x,y,z);
  mesh.scale.set(sx,sy,sz);
  root.add(mesh);
  return mesh;
}
function terrainProp(root,ground,geometry,mat,x,z,sx,sy,sz,lift=0){
  return put(root,geometry,mat,x,ground(x,z)+lift,z,sx,sy,sz);
}
function rail(root,from,to,mat,thickness=.15){
  const a=new T.Vector3(...from),b=new T.Vector3(...to),delta=b.clone().sub(a);
  const beam=put(root,cube,mat,...a.addScaledVector(delta,.5).toArray(),thickness,delta.length(),thickness);
  beam.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
}

function addPond(scene,ground,pond){
  const root=group(scene,pond.name);
  const level=1.7, count=80;
  const position=[],color=[];
  const deep=new T.Color(pond.willow?0x295e61:0x315f64);
  const shallow=new T.Color(0x77ad97);
  const vertex=(angle,radius)=>{
    const p=valleyPondPoint(pond,angle,radius);
    const tint=deep.clone().lerp(shallow,radius*radius*(.80+.16*Math.sin(angle)));
    position.push(p.x,level,p.z);
    color.push(tint.r,tint.g,tint.b);
  };
  for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count;
    vertex(a,0);vertex(b,.57);vertex(a,.57);
    vertex(a,.57);vertex(b,.57);vertex(b,1.005);
    vertex(a,.57);vertex(b,1.005);vertex(a,1.005);
  }
  const surface=new T.BufferGeometry();
  surface.setAttribute('position',new T.Float32BufferAttribute(position,3));
  surface.setAttribute('color',new T.Float32BufferAttribute(color,3));
  surface.computeVertexNormals();
  root.add(new T.Mesh(surface,water));

  for(let i=0;i<70;i++){
    const a=i*2*Math.PI/70;
    if(Math.abs(a-pond.dockAngle)<.24) continue;
    const p=valleyPondPoint(pond,a,1.04+.025*Math.sin(i*5));
    if(i%3===0) terrainProp(root,ground,stone,rocks[i%4],p.x,p.z,.36,.28,.46,.07);
    const cluster=pond.willow ? Math.abs(Math.cos(a))<.56 : Math.sin(a)<-.46 || Math.cos(a)>.72;
    if(!cluster && i%11!==0) continue;
    for(let j=0;j<4;j++){
      const x=p.x+.28*Math.sin(i+j),z=p.z+.31*Math.cos(j*2+i);
      const h=(cluster?.82:.38)+.38*(.5+.5*Math.sin(i*4+j));
      terrainProp(root,ground,reed,greens[j%3],x,z,1,h,1,h/2).rotation.z=.19*Math.sin(j*5+i);
      if(j===0) terrainProp(root,ground,post,timber,x,z,.077,.19,.077,h);
    }
  }
  for(const sector of (pond.willow?[3.12,5.53]:[3.02])){
    for(let i=0;i<14;i++){
      const p=valleyPondPoint(pond,sector+.22*Math.sin(i*2.2),.68+.24*(i%7)/7);
      const size=.23+.15*(.5+.5*Math.sin(i*4));
      put(root,lily,greens[i%3],p.x,level+.025,p.z,size,1,size*.84);
      if(i%5===0) put(root,stone,flower,p.x,level+.094,p.z,.095,.071,.095);
    }
  }
  const tail=new T.ConeGeometry(.12,.28,3);
  for(let i=0;i<(pond.willow?8:5);i++){
    const a=i*2.39996,p=valleyPondPoint(pond,a,.17+.38*(i%4)/4);
    put(root,stone,fish,p.x,level+.026,p.z,.31,.035,.11).rotation.y=-a;
    put(root,tail,fish,p.x-.28*Math.cos(a),level+.041,p.z-.28*Math.sin(a),1,.84,.37).rotation.set(0,-a,-Math.PI/2,'YXZ');
  }

  const shore=valleyPondPoint(pond,pond.dockAngle,1.08);
  const inner=valleyPondPoint(pond,pond.dockAngle,.70);
  const dx=inner.x-shore.x,dz=inner.z-shore.z,length=Math.hypot(dx,dz);
  const yaw=Math.atan2(dx,dz), width=pond.willow?2.8:2.15;
  const pierLevel=Math.max(1.96,ground(shore.x,shore.z)+.12);
  const boards=Math.ceil(length/.36);
  for(let i=0;i<boards;i++){
    const t=(i+.5)/boards,x=shore.x+dx*t,z=shore.z+dz*t;
    put(root,cube,plank,x,pierLevel,z,width,.16,length/boards-.014).rotation.y=yaw;
    if(i===0||i===boards-1) for(const side of [-1,1]){
      const off=side*(width/2-.13);
      put(root,post,timber,x+Math.cos(yaw)*off,pierLevel-.5,z-Math.sin(yaw)*off,.20,1.75,.20);
    }
  }
}

function addMine(scene,ground,mine){
  const root=group(scene,mine.name);
  const {x,z}=mine;
  const base=ground(x,z);
  const local=(geo,mat,forward,side,h,sx,sy,sz,onGround=false)=>{
    const p=valleyMinePoint(mine,forward,side);
    const mesh=put(root,geo,mat,p.x,(onGround?ground(p.x,p.z):base)+h,p.z,sx,sy,sz);
    mesh.rotation.y=-mine.angle;
    return mesh;
  };
  local(cube,darkness,-2.85,0,1.34,.17,2.78,3.2);
  const height=mine.moss?3.85:4.95, spread=mine.moss?1.29:1;
  const silhouette=[[-2.9,-3.7,1.1,2.1],[-3,3.7,1.1,2.1],[-4.6,0,height-.6,2.5],[-2.6,0,3.82,1.56],[-5.4,-2.1,2.1,2.2],[-5.2,2.4,2.1,2.1],[-6,0,.8,2.7]];
  for(const [i,[u,v,y,size]] of silhouette.entries()){
    local(stone,rocks[i%4],u,v*spread,y,size,v===0?size*.60:size*.9,size*spread).rotateY(i*.91);
    if(mine.moss||i===4) local(stone,moss[i%3],u+.06,v*spread,y+size*.68,size*.84,size*.26,size*.85*spread).rotateY(i*.9);
  }
  for(let i=0;i<18;i++){
    const side=(i%2?1:-1)*(2.45+((i*7)%13)/5)*spread;
    const size=.15+.55*(.5+.5*Math.sin(i*11));
    local(stone,rocks[i%4],.56-(i%6)*1.23,side,size*.32,size,size*.83,size*.86,true).rotateY(i);
  }
  for(const v of [-1.67,1.67]) local(cube,timber,-1.56,v,1.26,2.62,2.6,.16);
  local(cube,timber,-1.56,0,2.71,2.62,.14,3.43);
  for(const u of [0,-1.42]){
    for(const v of [-1.58,1.58]){
      local(cube,timber,u,v,1.36,.32,2.84,.33);
      const a=valleyMinePoint(mine,u+.06,v*.73),b=valleyMinePoint(mine,u+.06,v);
      rail(root,[a.x,base+2.73,a.z],[b.x,base+1.90,b.z],plank,.17);
    }
    local(cube,plank,u,0,2.78,.40,.34,3.82);
  }
  local(cube,timber,.01,0,2.46,.07,.39,.07);
  local(cube,amber,.01,0,2.18,.22,.25,.23);
  const sleepers=mine.moss?14:20;
  for(let i=0;i<sleepers;i++){
    const u=-2.6+i*.43;
    local(cube,timber,u,0,.06,.19,.13,1.46,true);
    for(const v of [-.48,.48]){
      const a=valleyMinePoint(mine,u-.215,v), b=valleyMinePoint(mine,u+.215,v);
      rail(root,[a.x,ground(a.x,a.z)+.149,a.z],[b.x,ground(b.x,b.z)+.149,b.z],iron,.065);
    }
  }
  if(mine.moss){
    for(const [u,v] of [[.42,-2.35],[2.45,1.58]]){
      local(cube,plank,u,v,.29,.60,.56,.58,true);
      local(cube,timber,u,v,.58,.64,.065,.64,true);
      local(cube,timber,u+.31,v,.30,.06,.54,.09,true);
    }
  }else{
    const cart=4.15;
    local(cube,timber,cart,0,.53,1.36,.38,1.07,true);
    for(const v of [-.48,.48]){
      local(cube,plank,cart,v,.76,1.43,.37,.11,true);
      for(const u of [cart-.46,cart+.46]) local(lily,iron,u,v,.32,.28,2,.28,true).rotateX(Math.PI/2);
    }
    for(const u of [cart-.66,cart+.66]) local(cube,plank,u,0,.76,.12,.37,1.08,true);
    for(let i=0;i<7;i++) local(stone,ore,cart-.46+(i%4)*.30,Math.floor(i/4)*.31-.16,.83,.22,.18,.22,true);
  }
}

function addVillageStations(scene,ground){
  const layout={mapId:'valley'};
  const fire=centerFireAt(layout);
  const camp=group(scene,'Lửa trại bờ tây');
  const y=ground(fire.x,fire.z);
  for(let i=0;i<11;i++){
    const a=i*Math.PI*2/11;
    terrainProp(camp,ground,stone,rocks[i%4],fire.x+Math.cos(a)*.78,fire.z+Math.sin(a)*.78,.25,.19,.22,.12);
  }
  for(const angle of [0,2.1,4.4]){
    const px=fire.x+Math.cos(angle)*3.55,pz=fire.z+Math.sin(angle)*3.55;
    terrainProp(camp,ground,post,timber,px,pz,.62,2.28,.62,.34).rotation.set(0,angle,Math.PI/2,'YXZ');
  }
  for(let i=0;i<5;i++) put(camp,post,timber,fire.x,y+.14,fire.z,.20,1.12,.20).rotation.set(Math.PI/2,i*.69,0,'YXZ');
  const flame=new T.ConeGeometry(1,1,5);
  for(let i=0;i<5;i++) put(camp,flame,amber,fire.x+.26*Math.sin(i*2),y+.38,fire.z+.26*Math.cos(i*2),.23,.62+i*.10,.24).rotation.z=.19*Math.sin(i);
  const board=noticeBoardAt(layout),by=ground(board.x,board.z);
  const sign=group(scene,'Bảng ủy thác cạnh đầu cầu',true);
  for(const dx of [-.74,.74]) put(sign,cube,timber,board.x+dx,by+.88,board.z,.16,1.91,.18);
  put(sign,cube,plank,board.x,by+1.29,board.z,1.60,.96,.15);
  put(sign,cube,white,board.x,by+1.31,board.z+.085,1.25,.66,.033);
  put(sign,cube,timber,board.x,by+1.91,board.z,1.96,.14,.55).rotation.x=.22;
  const market=marketAt(layout),my=ground(market.x,market.z);
  const stall=group(scene,'Quầy chợ bên vườn rau',true);
  put(stall,cube,plank,market.x,my+.49,market.z,2.06,.95,.95);
  for(const dx of [-.97,.97]) put(stall,cube,timber,market.x+dx,my+1.21,market.z-.34,.13,2.34,.13);
  put(stall,cube,material(0xb25832),market.x,my+2.17,market.z,2.33,.13,1.12).rotation.x=.26;
  for(let i=0;i<6;i++) put(stall,stone,i%2?berry:greens[1],market.x-.75+i*.3,my+1.04,market.z,.12,.11,.14);
}

function addMargins(scene,ground){
  const west=group(scene,'Rìa tây · đá thông và nấm');
  for(let i=0;i<21;i++){
    const x=-70-12*(.5+.5*Math.sin(i*2.4)),z=-75+i*7.3,size=.43+.57*(.5+.5*Math.cos(i*4));
    terrainProp(west,ground,stone,rocks[i%4],x,z,size*1.4,size,size,.3);
    if(i%4!==0) continue;
    terrainProp(west,ground,post,timber,x+1.0,z+1.3,.32,2.6,.32,.22).rotation.set(0,i,Math.PI/2,'YXZ');
    for(let j=0;j<4;j++){
      const px=x+.5+j*.31,pz=z-1.2+.35*Math.sin(j*2),y=ground(px,pz);
      put(west,post,white,px,y+.14,pz,.09,.27,.09);
      put(west,stone,berry,px,y+.28,pz,.16,.098,.16);
      put(west,stone,white,px+.04,y+.36,pz-.02,.036,.021,.036);
    }
  }
  const east=group(scene,'Rìa đông · bụi quả và đồng hoa');
  for(let i=0;i<24;i++){
    const x=68+14*(.5+.5*Math.sin(i*2.4)),z=-76+i*6.6;
    for(let j=0;j<4;j++){
      const px=x+.68*Math.sin(j*2.4),pz=z+.58*Math.cos(j*2.4);
      if(i%3===0){
        terrainProp(east,ground,stone,greens[j%3],px,pz,.64,.54,.68,.36);
        terrainProp(east,ground,stone,berry,px+.23,pz-.18,.13,.11,.12,.72);
        terrainProp(east,ground,stone,berry,px-.23,pz+.1,.10,.10,.10,.68);
      }else for(let k=0;k<3;k++) terrainProp(east,ground,stone,k%2?white:flower,px+.21*k,pz+.22*Math.sin(k*3),.082,.071,.09,.19);
    }
  }
}

export function addValleyExpansion(scene,ground){
  for(const pond of VALLEY_PONDS) addPond(scene,ground,pond);
  for(const mine of VALLEY_MINES) addMine(scene,ground,mine);
  addVillageStations(scene,ground);
  addMargins(scene,ground);
}
