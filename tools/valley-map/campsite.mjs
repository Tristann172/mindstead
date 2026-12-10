import * as T from '../../client/vendor/three/three.module.js';

export function addCampsite(scene, heightAt) {
  const centerX=1.6, centerZ=78.5;
  const centerY=heightAt(centerX,centerZ);
  const campsite=new T.Group();
  campsite.name='Cụm lều trại cuối thung lũng';
  scene.add(campsite);
  const box=new T.BoxGeometry();
  const cylinder=new T.CylinderGeometry(1,1,1,8);
  const rock=new T.DodecahedronGeometry(1,0);
  const flameShape=new T.IcosahedronGeometry(1,0);
  const up=new T.Vector3(0,1,0);
  const colors=new Map();
  const dark=0x5f4532,wood=0x95724d,lightWood=0xbc976a,rope=0xaa8a5f;

  function mesh(parent, geometry, tint, x,y,z, sx=1,sy=1,sz=1, emission=0) {
    const key=tint+'/'+emission;
    if(!colors.has(key))colors.set(key,new T.MeshStandardMaterial({
      color:tint,roughness:.94,flatShading:true,emissive:emission,emissiveIntensity:emission?.84:0,
    }));
    const item=new T.Mesh(geometry,colors.get(key));
    item.position.set(x,y,z);
    item.scale.set(sx,sy,sz);
    item.castShadow=!emission;
    item.receiveShadow=true;
    parent.add(item);
    return item;
  }
  function pole(parent,a,b,r,tint=dark,geometry=cylinder) {
    const start=new T.Vector3(...a),delta=new T.Vector3(...b).sub(start);
    const p=start.addScaledVector(delta,.5);
    const item=mesh(parent,geometry,tint,p.x,p.y,p.z,r,delta.length(),r);
    item.quaternion.setFromUnitVectors(up,delta.normalize());
    return item;
  }
  function sheet(parent,name,vertices,indices,tint) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const item=mesh(parent,geometry,tint,0,0,0);
    item.material=item.material.clone();
    item.material.side=T.DoubleSide;
    item.name=name;
    return item;
  }
  function at(name,x,z,yaw=0) {
    const group=new T.Group();
    group.name=name;
    group.position.set(x,heightAt(x,z),z);
    group.rotation.y=yaw;
    campsite.add(group);
    return group;
  }

  function tent(name,x,z,w,d,h,palette) {
    const yaw=Math.atan2(centerX-x,centerZ-z);
    const tent=at(name,x,z,yaw);
    const half=d/2;
    const localGround=(u,v)=>heightAt(x+Math.cos(yaw)*u+Math.sin(yaw)*v,
      z-Math.sin(yaw)*u+Math.cos(yaw)*v)-tent.position.y;
    const ridge=h+localGround(0,0);
    const edge=(side,v)=>localGround(side*w,v)+.125;
    const sections=6;
    for(const side of [-1,1]){
      for(let i=0;i<sections;i++){
        const a=-half+i*d/sections,b=a+d/sections;
        const ca=ridge-.09*Math.sin(i*Math.PI/sections);
        const cb=ridge-.09*Math.sin((i+1)*Math.PI/sections);
        const vertices=[[0,ca,a],[0,cb,b],[side*w,edge(side,b),b],[side*w,edge(side,a),a]];
        sheet(tent,'Miếng vải mái',vertices,[0,2,1,0,3,2],palette[(i+side+2)%palette.length]);
        if(i===0||i===sections-1||i===3)
          pole(tent,vertices[0],vertices[3],.022,palette[0]);
      }
      for(const end of [-1,1]){
        const v=end*half, bottom=edge(side,v);
        pole(tent,[0,ridge+.014,v],[side*w,bottom,v],.040,wood);
        const peg=[side*(w+.43),localGround(side*(w+.43),v+end*.29)+.06,v+end*.29];
        pole(tent,[side*w,bottom+.40,v],peg,.013,rope);
        pole(tent,[peg[0],peg[1]-.19,peg[2]],[peg[0]-.08*side,peg[1]+.16,peg[2]],.031,dark);
      }
      const notch=side*.34;
      sheet(tent,'Vạt cửa lều',[
        [0,ridge,half-.025],[notch,localGround(notch,half)+.34,half-.095],
        [side*(w-.04),edge(side,half)-.05,half-.035],
        [side*w*.60,localGround(side*w*.60,half)+.12,half-.19],
      ],[0,1,3,0,3,2],palette[1]);
      pole(tent,[side*w*.63,localGround(side*w*.63,half)+.67,half-.02],
        [side*w*.99,edge(side,half)+.34,half-.013],.018,rope);
    }
    sheet(tent,'Vách lều sau',[
      [-w,edge(-1,-half),-half+.025],[w,edge(1,-half),-half+.025],[0,ridge,-half+.025],
    ],[0,1,2],palette[0]);
    pole(tent,[0,ridge+.014,-half-.13],[0,ridge+.014,half+.13],.039,lightWood);
    for(const v of [-half,half])pole(tent,[0,localGround(0,v)-.045,v],[0,ridge+.10,v],.033,wood);
    const matY=localGround(-.27,-.28)+.08;
    mesh(tent,box,0x786b49,-.26,matY,-.24,w*.68,.077,d*.68);
    mesh(tent,box,0xb7a47a,-.26,matY+.049,-.24,w*.62,.021,d*.64);
    const roll=pole(tent,[-w*.49,matY+.13,-half+.47],[w*.12,matY+.13,-half+.47],.119,palette[2]);
    roll.name='Chăn cuộn';
  }
  tent('Lều vải vàng đất',-3.55,79.20,1.49,3.25,2.05,[0x89633d,0xb88d54,0xc8a66c,0xc09a61]);
  tent('Lều vải xanh rêu',.88,83.90,1.52,3.25,1.91,[0x53654e,0x78846a,0x8f9a75,0x828e70]);
  tent('Lều vải nâu đỏ',6.19,81.05,1.38,2.89,1.85,[0x805242,0xa76952,0xb77a5b,0xac6c55]);

  const fire=at('Bếp lửa trại và vòng đá',centerX,centerZ);
  const stones=[0x7a7c73,0x8c8b7c,0x656d67,0x999385];
  const coals=new T.CylinderGeometry(.67,.78,.050,14);
  mesh(fire,coals,0x43413a,0,.015,0);
  for(let i=0;i<13;i++){
    const a=(i+.32)*Math.PI*2/13,r=.75+.045*Math.sin(i*2.4);
    const item=mesh(fire,rock,stones[i%4],r*Math.cos(a),.115,r*Math.sin(a),
      .186+.039*(i%2),.153+.026*(i%3===0),.197);
    item.rotation.y=i*.79;
  }
  for(let i=0;i<5;i++){
    const a=i*2.39,r=.40,m=.14+i*.026;
    const u=[Math.cos(a)*r,m,Math.sin(a)*r],v=[-Math.cos(a)*r,m+.045,-Math.sin(a)*r];
    pole(fire,u,v,.082,i%2?0x514435:0x664731);
    const cap=[u[0]+Math.cos(a)*.014,u[1],u[2]+Math.sin(a)*.014];
    pole(fire,u,cap,.066,0xa2774d);
  }
  for(let i=0;i<9;i++){
    const a=i*2.4,r=.20+.025*(i%4);
    mesh(fire,flameShape,0xd97d28,r*Math.cos(a),.071+.012*(i%3),r*Math.sin(a),.044,.026,.048,0xd95b0d);
  }
  for(const [x,y,z,r,h,tint,emission,lean] of [
    [-.11,.42,0,.19,.45,0xf79b37,0xe65b0c,-.35],
    [.09,.57,-.11,.155,.48,0xffbb56,0xf18217,.27],
    [.06,.40,.115,.178,.39,0xef8430,0xd95112,-.21],
    [0,.69,.01,.096,.33,0xffdf84,0xffad37,.24],
  ]){
    mesh(fire,flameShape,tint,x,y,z,r,h,r*.81,emission).rotation.z=lean;
  }

  const seats=new T.Group();
  seats.name='Bốn ghế gỗ quanh lửa';
  campsite.add(seats);
  for(const [dx,dz] of [[-1.9,-1.18],[1.9,-1.15],[-1.95,1.2],[1.92,1.25]]){
    const x=centerX+dx,z=centerZ+dz,y=heightAt(x,z);
    const seat=new T.Group();
    seat.position.set(x,y,z);
    seat.rotation.y=Math.atan2(-dx,-dz);
    seats.add(seat);
    for(const u of [-.59,.59]){
      pole(seat,[u,-.075,-.14],[u,.37,-.14],.098,dark,box);
      pole(seat,[u,-.075,.14],[u,.37,.14],.098,dark,box);
      mesh(seat,box,wood,u,.255,0,.115,.095,.42);
    }
    for(const v of [-.137,0,.137])mesh(seat,box,v===0?lightWood:wood,0,.422,v,1.63,.092,.126);
    mesh(seat,box,dark,0,.23,0,1.21,.093,.075);
  }

  const supplies=at('Củi, thùng đồ và đèn cắm trại',4.84,77.45,-.42);
  for(let row=0;row<3;row++)for(let i=0;i<4-row;i++){
    const u=(i-(3-row)/2)*.190,y=.105+row*.174;
    pole(supplies,[u,y,-.36],[u,y,.36],.091,i%2?0x74543b:0x624932);
    pole(supplies,[u,y,.365],[u,y,.378],.073,lightWood);
  }
  const crate=at('Thùng ván bên lều',-.7,81.28,.25);
  mesh(crate,box,wood,0,.255,0,.56,.49,.49);
  for(const u of [-.22,.22])mesh(crate,box,dark,u,.255,.25,.092,.49,.063);
  for(const y of [.061,.465])mesh(crate,box,lightWood,0,y,.276,.54,.083,.052);
  mesh(crate,box,dark,0,.51,0,.31,.048,.30);
  mesh(crate,box,0xffcf78,0,.637,0,.15,.23,.16,0xbb6b20);
  for(const u of [-.091,.091])for(const v of [-.093,.093])
    mesh(crate,box,0x403b35,u,.644,v,.023,.24,.023);
  const shade=new T.CylinderGeometry(.075,.145,.09,4);
  mesh(crate,shade,0x463e33,0,.784,0);

  const ground=new T.Group();
  ground.name='Nền cỏ và lối vào trại';
  campsite.add(ground);
  const p=[],index=[],color=[];
  const tint=new T.Color();
  function patch(points,triangles,colors) {
    const offset=p.length/3;
    for(let i=0;i<points.length;i++){
      const [x,z]=points[i];
      p.push(x,heightAt(x,z)+.034,z);
      tint.setHex(colors[i%colors.length]);
      color.push(tint.r,tint.g,tint.b);
    }
    index.push(...triangles.map(i=>offset+i));
  }
  for(let i=0;i<28;i++){
    const a=i*Math.PI/14,b=(i+1)*Math.PI/14;
    const r=2.88+.18*Math.sin(i*1.47),rn=2.88+.18*Math.sin((i+1)*1.47);
    const x=centerX+Math.cos(a)*r,z=centerZ+Math.sin(a)*r,u=centerX+Math.cos(b)*rn,v=centerZ+Math.sin(b)*rn;
    patch([[centerX,centerZ],[u,v],[x,z]],[0,1,2],[0x9e9475,0xaaa07e,0xa8a17a]);
  }
  const path=new T.CatmullRomCurve3([
    [centerX,centerZ-2.7],[centerX-.23,centerZ-5.0],[2.9,70.7],[5.1,68.5],[12.1,66.8],
  ].map(([x,z])=>new T.Vector3(x,0,z)));
  function edge(i,sign){
    const t=i/28,p=path.getPointAt(t),v=path.getTangentAt(t);
    const w=.54+.06*Math.sin(i*1.28);
    return [p.x+sign*v.z*w,p.z-sign*v.x*w];
  }
  for(let i=0;i<28;i++)patch([edge(i,-1),edge(i,1),edge(i+1,-1),edge(i+1,1)],[0,2,1,1,2,3],
    [0xaaa084,0xb1a285]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const trail=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.96,side:T.DoubleSide}));
  trail.receiveShadow=true;
  ground.add(trail);
  return campsite;
}
