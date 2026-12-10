import * as T from '../../client/vendor/three/three.module.js';
import { VALLEY_PONDS, VALLEY_MINES, valleyWaterPoint, valleyMinePoint } from '../../shared/sim.mjs';

const [reedPond, willowPond]=VALLEY_PONDS;
const [grayMine, mossMine]=VALLEY_MINES;
const waterStation=(pond,index)=>{
  const {x,z}=valleyWaterPoint(pond);
  return ['Nước',pond.name+' · Lấy nước',x,z,-.43,.66,'water',index];
};
const mineStation=(mine,index)=>{
  const {x,z}=valleyMinePoint(mine,mine.moss?2.7:2.2,2.35);
  return ['Đá và than',mine.name+' · Đá và than',x,z,-mine.angle,mine.moss?-.65:.67,'coal',index];
};


const locations=[
  waterStation(reedPond,0),
  waterStation(willowPond,1),
  ['Thức ăn','Bụi mâm xôi sau nhà bờ tây',-15.5,25.4,.31,.785,'food',0],
  ['Thức ăn','Bụi việt quất sườn đông',34,-6,-.25,5.498,'food',1],
  ['Gỗ','Bãi gỗ rơi Rừng Bắc',-25,-45,.66,1.309,'wood',0],
  ['Gỗ','Bãi củi gần xưởng',28.8,24.2,-.49,-2.10,'wood',1],
  mineStation(grayMine,0),
  mineStation(mossMine,1),
  ['Cá và lau sậy','Nơm cá ở khúc suối phía bắc',-10.78,-31,-1.57,1.309,'reeds',0],
  ['Cá và lau sậy','Bãi lau và vó phía nam',11.14,66,1.57,5.236,'reeds',1],
  ['Thảo dược','Cụm nấm sát rừng bờ tây',-24.4,-16.6,.3,1.571,'herbs',0],
  ['Thảo dược','Bụi thuốc tím bên sườn đông',43.3,-24.5,-.38,5.498,'herbs',1],
  ['Hạt giống và cổ vật','Bệ đá rêu ở rìa rừng nam',-32,56,.66,1.571,'relic',0],
  ['Hạt giống và cổ vật','Chân cổng vỡ trên sườn đông bắc',63,-53,-.61,.262,'relic',1],
];
const box=new T.BoxGeometry(),rock=new T.DodecahedronGeometry(1),ball=new T.IcosahedronGeometry(1);
const round=new T.CylinderGeometry(1,1,1,9),up=new T.Vector3(0,1,0);
const clayPot=new T.LatheGeometry([[0,0],[.17,0],[.24,.19],[.20,.36],[.105,.43],[.122,.48],
  [.092,.48],[.086,.41]].map(([x,y])=>new T.Vector2(x,y)),10);
const gray=[0x838981,0x97978c,0x737d76,0xa19b8b];
const green=[0x456b45,0x567e4e,0x608c52,0x729558];
const bark=0x715138,wood=0x98734d,cut=0xc6a579,iron=0x434744;
const cache=new Map();

function add(group,geometry,tint,position,dimensions){
  if(!cache.has(tint))cache.set(tint,new T.MeshStandardMaterial({color:tint,roughness:.92,flatShading:true}));
  const mesh=new T.Mesh(geometry,cache.get(tint));
  mesh.position.fromArray(position);
  mesh.scale.fromArray(dimensions);
  mesh.castShadow=mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}
function beam(group,a,b,r,tint=bark){
  const first=new T.Vector3(...a),delta=new T.Vector3(...b).sub(first);
  const middle=first.addScaledVector(delta,.5).toArray();
  const mesh=add(group,round,tint,middle,[r,delta.length(),r]);
  mesh.quaternion.setFromUnitVectors(up,delta.normalize());
}
const block=(group,tint,x,y,z,w,h,d)=>add(group,box,tint,[x,y,z],[w,h,d]);
function pebble(group,tint,x,y,z,r){
  return add(group,rock,tint,[x,y,z],[r,r*.61,r*.85]);
}
function ring(group,x,y,z,r,tint){
  const hoop=add(group,new T.TorusGeometry(r,.019,5,13),tint,[x,y,z],[1,1,1]);
  hoop.rotation.x=Math.PI/2;
}

function decorate(group,type,variant,ground,water,random){
  const rng=(a,b)=>a+(b-a)*random();
  const stone=(x,z,r,i)=>pebble(group,gray[i%4],x,ground(x,z)+r*.14,z,r);
  const crate=(x,z)=>{
    const y=ground(x,z);
    block(group,wood,x,y+.179,z,.52,.39,.47);
    for(const side of [-1,1])block(group,bark,x+side*.187,y+.19,z+.235,.084,.39,.065);
    return y;
  };
  if(type==='water'){
    if(!variant){
      for(let i=0;i<5;i++){
        const z=-.28+i*.43,y=Math.max(water+.055,ground(0,z)+.072);
        block(group,gray[i%4],0,y-.105,z,1.19-i*.042,.21,.422).rotation.y=(i-2)*.022;
        stone(-.69,z,.23,i);stone(.66,z,.19,i+1);
      }
    }else{
      const y=ground(0,0);
      for(const x of [-.58,.58])block(group,bark,x,y+.12,0,.17,.38,.61);
      block(group,wood,0,y+.31,0,1.43,.15,.68);
      for(const z of [-.32,.32])block(group,bark,0,y+.46,z,1.43,.26,.09);
      for(const x of [-.70,.70])block(group,wood,x,y+.46,0,.09,.26,.68);
      block(group,0x71918a,0,y+.421,0,1.3,.025,.54);
      for(let i=0;i<5;i++)stone(-.7+i*.33,1.02,.22,i);
    }
    for(const [x,z,tint,s] of [[-1.06,-.59,0xb18065,1.14],[.95,-.40,0x74867a,.82]]){
      add(group,clayPot,tint,[x,ground(x,z),z],[s,s,s]);
    }
  }else if(type==='food'){
    const fruit=variant?[0x505f82,0x707c9b,0x9ca778]:[0xaa403c,0xc66050,0x8fa068];
    for(const [x,z,size] of [[-.88,.42,.95],[.23,-.43,1.06],[1.02,.52,.85],[-.92,-.71,.76]]){
      const base=ground(x,z);
      for(let i=0;i<7;i++){
        const a=i*2.4,r=(.18+i%3*.10)*size,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,y=base+.46+(i%4)*.077;
        beam(group,[x,base-.025,z],[px,y-.055,pz],.033);
        add(group,rock,green[i%4],[px,y,pz],[.36*size,.25*size,.31*size]).rotation.y=a;
        for(let j=0;j<6;j++){
          const angle=a+(j-2.5)*.23;
          add(group,ball,fruit[(i+j)%3],[px+Math.cos(angle)*.28*size,y+rng(-.05,.18),pz+Math.sin(angle)*.24*size],[.050,.047,.050]);
        }
      }
    }
    const y=crate(-.85,1.39);
    const basket=new T.CylinderGeometry(.24,.16,.18,11,1,true);
    const item=add(group,basket,wood,[-.85,y+.482,1.39],[1,1,1]);
    item.material=item.material.clone();
    item.material.side=T.DoubleSide;
    add(group,round,bark,[-.85,y+.419,1.39],[.18,.042,.18]);
    ring(group,-.85,y+.573,1.39,.234,cut);
    for(let i=0;i<15;i++){
      const a=i*2.4,r=.16*Math.sqrt(i/15);
      add(group,ball,fruit[i%2],[-.85+Math.cos(a)*r,y+.53,1.39+Math.sin(a)*r],[.043,.047,.043]);
    }
  }else if(type==='wood'){
    function log(a,b,r){
      beam(group,a,b,r);
      const delta=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize().multiplyScalar(.029);
      beam(group,b,[b[0]+delta.x,b[1]+delta.y,b[2]+delta.z],r*.81,cut);
    }
    if(variant){
      const h=Math.max(ground(-.85,0),ground(.85,0),ground(0,.66),ground(0,-.66));
      for(const z of [-.59,.59])block(group,bark,0,h-.075,z,1.86,.28,.16);
      for(let row=0;row<3;row++)for(let i=0;i<5-row;i++){
        const x=(i-(4-row)/2)*.305,y=h+.158+row*.248;
        log([x,y,-.62],[x,y,.62+i%3*.084],.153);
      }
      for(const x of [-.91,.91])block(group,bark,x,h+.236,.49,.135,.68,.14);
    }else{
      for(const [x,z,dx,dz,r] of [[-.52,.26,.91,.23,.22],[.55,-.52,.59,-.45,.151],[1.14,.63,.42,-.49,.124]]){
        const a=[x-dx,ground(x-dx,z-dz)+r*.62,z-dz],b=[x+dx,ground(x+dx,z+dz)+r*.62,z+dz];
        log(a,b,r);
        beam(group,[x,(a[1]+b[1])/2+.08,z],[x-.38,ground(x-.38,z+.56)+.31,z+.56],.058);
      }
    }
    const h=ground(-1.4,1.0);
    add(group,round,bark,[-1.4,h+.185,1.0],[.32,.46,.30]);
    add(group,round,cut,[-1.4,h+.409,1.0],[.267,.041,.265]);
  }else if(type==='coal'){
    for(let i=0;i<7;i++){
      const x=(i-3)*.49,z=-.24+.18*Math.sin(i*.9),r=.50+.22*Math.sin((i+1)*Math.PI/8),y=ground(x,z)+r*.42;
      add(group,rock,gray[(i+1)%4],[x,y,z],[r,r*(variant?1.35:1.63),r*.83]).rotation.y=i*.65;
      for(let j=0;j<4;j++){
        const face=add(group,rock,i%2?0x39423d:0x464a43,
          [x+(j-1.5)*.125,y+.096+j*.071,z+r*.64],[.132,.063,.14]);
        face.rotation.z=.39;
      }
    }
    for(let i=0;i<14;i++){
      const x=rng(-1.65,1.65),z=rng(.73,1.56);
      pebble(group,i%3===0?gray[i%4]:0x414842,x,ground(x,z)+.047,z,rng(.073,.17));
    }
    if(variant){
      const y=crate(1.48,1.04);
      for(let i=0;i<10;i++)pebble(group,0x424741,1.48+rng(-.19,.19),y+.39,1.04+rng(-.16,.16),rng(.071,.10));
    }
  }else if(type==='reeds'){
    for(const side of [-1,1])for(let i=0;i<22;i++){
      const z=rng(.67,2.63),x=side*rng(.62,1.67),base=Math.max(water-.025,ground(x,z));
      const h=rng(.29,.84),tip=x+rng(-.09,.09);
      beam(group,[x,base,z],[tip,base+h,z+.086],.019,i%3?0x7e9155:0x697f47);
      if(i%4===0)add(group,round,0x816642,[tip,base+h-.048,z+.086],[.039,.159,.039]);
    }
    const z=2.54,y=Math.max(water-.045,ground(0,z)+.03);
    if(!variant){
      for(let i=0;i<13;i++){
        const a=i*Math.PI*2/13;
        beam(group,[Math.cos(a)*.35,y,z+Math.sin(a)*.35],[Math.cos(a)*.105,y+.54,z+Math.sin(a)*.105],.021,wood);
      }
      for(let i=0;i<4;i++)ring(group,0,y+i*.161,z,.35-i*.071,i%2?0xb4915d:bark);
    }else{
      const y0=ground(-.72,.71),head=[.18,y+.56,z];
      beam(group,[-.72,y0-.135,.71],[-.72,y0+1.27,.71],.082);
      beam(group,[-.72,y0+1.13,.71],head,.045,wood);
      for(const x of [-.49,.49])for(const v of [z-.41,z+.41])beam(group,head,[x,y+.03,v],.015,cut);
      for(let i=0;i<=6;i++){
        const x=-.49+i*.98/6,v=z-.41+i*.82/6;
        beam(group,[x,y+.033,z-.41],[x,y+.033,z+.41],.014,cut);
        beam(group,[-.49,y+.033,v],[.49,y+.033,v],.014,cut);
      }
    }
    for(let i=0;i<10;i++){
      const x=-.73+(i%5-2)*.087,z=-.59,y=ground(-.73,z)+.067+Math.floor(i/5)*.074;
      beam(group,[x,y,z-.30],[x,y,z+.32],.029,i%2?0x9f945c:0xad9965);
    }
  }else if(type==='herbs'){
    for(const [cx,cz] of [[-.95,.56],[.08,-.45],[1.00,.45],[.43,1.06]])for(let i=0;i<8;i++){
      const x=cx+rng(-.3,.3),z=cz+rng(-.26,.26),y=ground(x,z)+.018,h=rng(.13,.32);
      if(!variant&&i%3!==2){
        add(group,round,0xc4ad85,[x,y+h*.37,z],[.036,h*.76,.033]);
        add(group,ball,[0xb39667,0xa87654,0xc09466][i%3],[x,y+h*.76,z],[h*.49,h*.25,h*.43]);
      }else{
        beam(group,[x,y,z],[x+.04,y+h,z],.022,0x64864c);
        for(const sign of [-1,1]){
          add(group,ball,green[i%4],[x+sign*.055,y+h*.47,z],[.095,.033,.057]).rotation.z=sign*.30;
        }
        add(group,ball,[0x9b82a9,0xb08bac,0xb5acc8][i%3],[x+.044,y+h,z],[.063,.061,.061]);
      }
    }
    for(let i=0;i<5;i++)stone(-1.32+i*.65,-.88,.16+i%2*.09,i);
    if(!variant){
      const x=-1.39,z=-.1,y=ground(x,z);
      add(group,round,bark,[x,y+.14,z],[.35,.34,.31]);
      add(group,round,cut,[x,y+.304,z],[.291,.021,.263]);
    }
  }else if(type==='relic'){
    for(const side of [-1,1]){
      const x=side*(variant?.79:.62),y=ground(x,0);
      block(group,gray[0],x,y+.066,0,.65,.22,.64).rotation.y=side*.11;
      const layers=side<0?variant?4:2:2;
      for(let row=0;row<layers;row++){
        block(group,gray[(row+side+1)%4],x+Math.sin(row)*.045,y+.25+row*.26,0,.48,.268,.49).rotation.y=row*.095;
      }
      pebble(group,0x687f56,x,y+.148,.275,.224);
    }
    if(variant){
      const y=ground(-.64,-.19);
      block(group,gray[3],-.62,y+1.21,-.13,.32,.43,.48).rotation.z=-.38;
    }else{
      const y=ground(0,-.60);
      block(group,gray[1],0,y+.18,-.60,1.18,.35,.49).rotation.y=.13;
      pebble(group,0x5b7653,.13,y+.36,-.62,.29);
    }
    const y=ground(.19,.66);
    add(group,clayPot,0xa97359,[.19,y,.66],[.85,.91,.85]);
    add(group,round,0x7b5540,[.19,y+.451,.66],[.107,.056,.107]);
    add(group,rock,0x78a193,[-.45,ground(-.45,.54)+.093,.54],[.151,.095,.113]).rotation.z=.23;
    for(let i=0;i<11;i++)stone(rng(-1.46,1.46),rng(.31,1.30),rng(.094,.19),i);
  }
}

export function addResourceStations(scene,heightAt){
  const root=new T.Group();
  root.name='Điểm tài nguyên bổ sung';
  scene.add(root);
  locations.forEach(([kind,name,x,z,yaw,viewYaw,type,variant],i)=>{
    const group=new T.Group();
    group.name=name;
    const baseline=heightAt(x,z);
    group.position.set(x,baseline,z);
    group.rotation.y=yaw;
    const focus=(type==='water'||type==='reeds')?.80:0;
    const viewPitch=type==='coal'?(variant?.79:.91):.68;
    group.userData={kind,resourcePoint:true,viewYaw,viewPitch,
      focus:[Math.sin(yaw)*focus,Math.cos(yaw)*focus]};
    root.add(group);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const ground=(u,v)=>heightAt(x+c*u+s*v,z-s*u+c*v)-baseline;
    let seed=64193+i*1879;
    const random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    };
    decorate(group,type,variant,ground,.05-baseline,random);
  });
  return root;
}
