import * as T from '../../client/vendor/three/three.module.js';
let seed=24831;
const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
const range=(a,b)=>a+(b-a)*rand();
const pick=a=>a[Math.floor(rand()*a.length)];
const golden=2.399963;
const ball = new T.IcosahedronGeometry(1,1);
const coarse = new T.DodecahedronGeometry(1,0);
const box = new T.BoxGeometry();
const up = new T.Vector3(0,1,0);
const materials = new Map();
function material(tint){
  if(!materials.has(tint)) materials.set(tint,new T.MeshStandardMaterial({color:tint,roughness:.89,flatShading:true}));
  return materials.get(tint);
}
function mesh(root,geometry,tint,position,scale){
  const object=new T.Mesh(geometry,material(tint));
  object.position.fromArray(position);
  object.scale.fromArray(scale);
  object.castShadow=object.receiveShadow=true;
  root.add(object);
  return object;
}
const radiusGeometries=new Map();
function branch(root,a,b,r0,r1,tint,sides=7){
  const key=[r0,r1,sides].join('/');
  if(!radiusGeometries.has(key))radiusGeometries.set(key,new T.CylinderGeometry(r1,r0,1,sides));
  const from=new T.Vector3(...a),delta=new T.Vector3(...b).sub(from);
  const x=from.addScaledVector(delta,.5);
  const object=mesh(root,radiusGeometries.get(key),tint,x.toArray(),[1,delta.length(),1]);
  object.quaternion.setFromUnitVectors(up,delta.normalize());
}
function clump(root,at,spread,palette,coarseShape=false){
  const leaf=mesh(root,coarseShape?coarse:ball,pick(palette),at,spread);
  leaf.rotation.set(range(-.23,.23),range(0,Math.PI),range(-.23,.23));
}
function roots(root,r,tint){
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.1,radius=r*range(1.65,2.55);
    branch(root,[0,.30,0],[Math.cos(a)*radius,.05,Math.sin(a)*radius],r*.51,r*.10,tint,6);
  }
}
function trunk(root,points,radii,palette){
  for(let i=0;i<points.length-1;i++)branch(root,points[i],points[i+1],radii[i],radii[i+1],palette[i%palette.length],9);
}

function umbrellaPine(root){
  const bark=[0x77533c,0x8b6042,0x9c6950],leaf=[0x365b46,0x476b4c,0x557b56,0x60855b,0x426a4f];
  roots(root,.36,bark[0]);
  trunk(root,[[0,0,0],[.12,3.1,-.09],[-.18,5.35,.13],[.04,8.25,.13]],[.40,.30,.20,.055],bark);
  for(let i=0;i<9;i++){
    const a=i*golden+.45,u=i/8,y=3.72+3.45*u;
    const r=(1-u*.59)*range(1.78,2.54),x=Math.cos(a)*r,z=Math.sin(a)*r;
    const elbow=[x*.61,y+.17,z*.61],tip=[x,y+.66,z];
    branch(root,[.05,y,0],elbow,.13*(1-u*.55),.087,bark[1]);
    branch(root,elbow,tip,.091,.036,bark[2]);
    for(const j of [-1,0,1]){
      clump(root,[x+Math.cos(a+Math.PI/2)*j*.45,y+.59+(j===0?.23:0),z+Math.sin(a+Math.PI/2)*j*.45],
        [range(.77,1.11),range(.48,.62),range(.74,1.05)],leaf);
    }
  }
  clump(root,[.02,8.12,.12],[1.02,.65,.94],leaf);
}

function spruce(root){
  const bark=0x6a5140,leaf=[0x284d4b,0x335d58,0x3b6a62,0x47786e,0x4d8273];
  roots(root,.27,bark);
  trunk(root,[[0,0,0],[-.06,5.2,.06],[.02,9.75,.04]],[.32,.19,.025],[bark]);
  for(let i=0;i<9;i++){
    const radius=2.02*(1-i/10.6),base=1.50+i*.91;
    const geo=new T.CylinderGeometry(.13,1,1,9,1,false,.31+i*.42);
    mesh(root,geo,leaf[i%leaf.length],[0,base+.45,0],[radius,1.86,radius*.88]);
    for(let j=0;j<5;j++){
      const a=j*2*Math.PI/5+i*golden,r=radius*.80;
      const x=Math.cos(a)*r,z=Math.sin(a)*r;
      const lower=mesh(root,new T.ConeGeometry(1,1,5),leaf[(j+i+1)%leaf.length],[x,base-.057,z],[.49*radius,.64*radius,.36*radius]);
      lower.quaternion.setFromUnitVectors(up,new T.Vector3(-x,.77,-z).normalize());
    }
  }
  mesh(root,new T.ConeGeometry(1,1,7),leaf[3],[0,9.24,0],[.62,2.05,.54]);
}

function birch(root){
  const bark=[0xd3d2bb,0xe0dfcc,0xefebd4],marks=[0x514d44,0x676053,0x7b7566];
  const leaf=[0x8c984c,0x9bac55,0xacb963,0xb9c877,0x78944d];
  for(const [base,lean,h] of [[-.54,-1.08,7.45],[.17,.30,8.83],[.64,.92,7.44]]){
    const line=t=>[base+lean*t*t,h*t,.14*t+base*.13];
    for(let i=0;i<7;i++)branch(root,line(i/7),line((i+1)/7),.20-i*.022,.18-i*.023,bark[i%3]);
    for(let i=0;i<15;i++){
      const t=.065+i*.052,a=range(0,Math.PI*2),p=line(t),r=.204-.154*t;
      const patch=mesh(root,box,pick(marks),[p[0]+Math.cos(a)*r,p[1],p[2]+Math.sin(a)*r],[.084,.025+rand()*.025,.068]);
      patch.rotation.y=-a;
    }
    for(let i=0;i<7;i++){
      const t=.48+i*.068,a=i*golden+base,r=(1-t)*2.92;
      const p=line(t),tip=[p[0]+r*Math.cos(a),p[1]+range(.72,1.24),p[2]+r*Math.sin(a)];
      branch(root,p,tip,.063*(1-t)+.027,.018,bark[1],6);
      clump(root,tip,[range(.62,1.0),range(.79,1.15),range(.64,.92)],leaf);
      clump(root,[tip[0]+.26,tip[1]+.37,tip[2]-.21],[.51,.66,.52],leaf);
    }
    clump(root,line(1),[.59,.92,.58],leaf);
  }
}
function oak(root){
  const bark=[0x68513a,0x7c5e41,0x8c6b4a],leaf=[0x405b39,0x567346,0x648252,0x729354,0x7b9a59];
  roots(root,.56,bark[0]);
  trunk(root,[[0,0,0],[.13,2.37,.02],[-.05,4.03,-.13],[.4,6.28,-.05]],[.59,.43,.32,.10],bark);
  for(let i=0;i<11;i++){
    const u=i/10,a=i*golden,r=range(2.04,3.15)*(1-u*.50),y=2.84+u*2.8;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    const p=[x*.57,y+.77,z*.57],top=[x,y+range(1.3,1.81),z];
    branch(root,[.16,y,0],p,.24-u*.12,.115,bark[i%3]);
    branch(root,p,top,.125,.041,bark[2]);
    clump(root,top,[range(1.08,1.52),range(.90,1.18),range(1.02,1.43)],leaf);
    clump(root,[x*.88,y+2.24,z*.79],[range(.85,1.22),range(.91,1.24),range(.85,1.21)],leaf);
  }
  clump(root,[.16,7.52,.10],[1.44,1.10,1.48],leaf);
}

function maple(root){
  const bark=[0x70513f,0x826044,0x927452],leaf=[0xac4f34,0xbf5c33,0xcc7039,0xd58643,0xd69a53,0xb96642];
  roots(root,.36,bark[0]);
  trunk(root,[[0,0,0],[-.20,2.4,-.07],[.03,4.15,.04],[.22,6.57,.1]],[.42,.34,.23,.065],bark);
  for(let i=0;i<10;i++){
    const t=i/9,a=i*golden+.46,r=range(1.54,2.42)*(1-t*.31),y=2.75+t*3.32;
    const x=r*Math.cos(a),z=r*Math.sin(a);
    const fork=[x*.63,y+.94,z*.63],tip=[x,y+1.34,z];
    branch(root,[.02,y,.05],fork,.18-t*.08,.085,bark[1]);
    branch(root,fork,tip,.089,.029,bark[2]);
    clump(root,tip,[range(.86,1.19),range(.76,1.13),range(.82,1.12)],leaf,true);
    const tip2=[x*.77-.28,y+1.82,z*.83+.39];
    branch(root,fork,tip2,.054,.016,bark[2]);
    clump(root,tip2,[.83,.77,.81],leaf,true);
  }
  clump(root,[.27,7.96,.10],[.95,.92,.84],leaf,true);
}
function willow(root){
  const bark=[0x665342,0x7d684e,0x887554],leaf=[0x52704c,0x617c53,0x738b58,0x809661,0x8e9e68];
  roots(root,.49,bark[0]);
  trunk(root,[[0,0,0],[.21,2,-.06],[.46,3.94,0],[.03,5.71,.15]],[.52,.41,.27,.12],bark);
  for(let i=0;i<12;i++){
    const a=i*golden,r=range(2.09,3.38),y=4.86+range(-.28,1.55),x=Math.cos(a)*r,z=Math.sin(a)*r;
    const p=[x*.54,y+.60,z*.54],tip=[x*.96,y+.12,z*.96];
    branch(root,[.36,3.48+i*.12,0],p,.18,.093,bark[i%3]);
    branch(root,p,tip,.10,.043,bark[2]);
    clump(root,p,[range(.91,1.22),range(.78,1.08),range(.92,1.23)],leaf);
    for(let j=0;j<4;j++){
      const arc=a+(j-1.5)*.13,reach=r*range(.86,1.08);
      const xx=Math.cos(arc)*reach,zz=Math.sin(arc)*reach,dy=range(1.18,2.11);
      branch(root,tip,[xx,y-dy+.29,zz],.023,.009,bark[2],5);
      const veil=mesh(root,new T.ConeGeometry(1,1,5),pick(leaf),[xx,y-dy*.57,zz],[range(.34,.52),dy*1.52,range(.28,.42)]);
      veil.rotation.z=Math.PI+range(-.20,.20);
      clump(root,[xx*.93,y+.01,zz*.93],[.57,.40,.56],leaf);
    }
  }
  clump(root,[.16,6.48,.15],[1.38,1.03,1.4],leaf);
}

const species={pine:umbrellaPine,spruce,birch,oak,maple,willow};
function bakeTree(author,variant){
  seed=24831+variant*1537;
  const source=new T.Group();
  author(source);
  source.updateMatrixWorld(true);
  const positions=[],normals=[],colors=[],indices=[];
  const p=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3();
  for(const item of source.children){
    const geometry=item.geometry;
    const position=geometry.getAttribute('position');
    const normal=geometry.getAttribute('normal');
    const {r,g,b}=item.material.color;
    const offset=positions.length/3;
    normalMatrix.getNormalMatrix(item.matrixWorld);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(item.matrixWorld);
      n.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
      positions.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      colors.push(r,g,b);
    }
    const index=geometry.index;
    for(let i=0;i<(index?.count??position.count);i++)indices.push(offset+(index?index.getX(i):i));
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  return geometry;
}

export function forestMesh(specimens){
  const root=new T.Group();
  root.name='Cây trong thung lũng';
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.9,flatShading:true});
  const transform=new T.Matrix4(),p=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion();
  for(const [name,author] of Object.entries(species)){
    for(const variant of [0,1]){
      const group=specimens.filter(p=>p.type===name&&p.variant===variant);
      if(!group.length)continue;
      const forest=new T.InstancedMesh(bakeTree(author,variant),material,group.length);
      forest.name=name+' '+(variant+1);
      group.forEach(({x,y,z,size,turn},i)=>{
        p.set(x,y,z);
        scale.setScalar(size);
        q.setFromAxisAngle(up,turn);
        forest.setMatrixAt(i,transform.compose(p,q,scale));
      });
      forest.castShadow=forest.receiveShadow=true;
      root.add(forest);
    }
  }
  return root;
}
