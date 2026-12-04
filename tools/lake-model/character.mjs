import * as T from 'ben-three';

// Octagonal layers give each piece real depth and a readable faceted silhouette.
function faceted(layers) {
  const points = [], indices = [];
  for (const [y, w, d, x = 0, z = 0] of layers) {
    const corners = [[-.5,-.32],[-.32,-.5],[.32,-.5],[.5,-.32],[.5,.32],[.32,.5],[-.32,.5],[-.5,.32]];
    for (const [a,b] of corners) points.push(x+w*a,y,z+d*b);
  }
  for (let row = 1; row < layers.length; row++) {
    for (let i = 0; i < 8; i++) {
      const a = (row-1)*8+i, b = (row-1)*8+(i+1)%8;
      indices.push(a,a+8,b,b,a+8,b+8);
    }
  }
  const top = (layers.length-1)*8;
  for (let i = 1; i < 7; i++) indices.push(0,i,i+1,top,top+i+1,top+i);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function makeCourier(keeper = false) {
  const material = (name, color) => new T.MeshStandardMaterial({ name, color, roughness:.91, flatShading:true });
  const blue = material('Woven wool', keeper ? 0x75443e : 0x315262);
  const blueLight = material('Wool trim', keeper ? 0xa16752 : 0x587e83);
  const blueDark = material('Cloak folds', keeper ? 0x4e302c : 0x213640);
  const tan = material('Linen coat', 0xc0a277), tanDark = material('Linen seams', 0x8d7352);
  const dark = material('Trousers', 0x555143), boot = material('Boot leather', 0x674739);
  const sole = material('Boot soles', 0x352c2b), leather = material('Satchel leather', 0x985c43);
  const rim = material('Leather edging', 0x623a33), gold = material('Brass', 0xe9bd78);
  const red = material('Wax seal', 0x9b3b49), skin = material('Skin', 0xe2a882);
  const shade = material('Warm skin shadow', 0xb87360), hair = material('Dark hair', 0x503735);
  const eye = material('Eyes', 0x2d2826), paper = material('Folded letter', 0xefdbac);
  const root = new T.Group();
  root.name = keeper ? 'Người gác trạm' : 'An Kha';

  function group(parent, name, x, y, z) {
    const node = new T.Group();
    node.name = name; node.position.set(x,y,z); parent.add(node);
    return node;
  }
  function part(parent, name, geometry, mat, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, mat);
    mesh.name = name; mesh.position.set(x,y,z); parent.add(mesh);
    return mesh;
  }
  function block(parent, name, mat, x,y,z,w,h,d) {
    return part(parent,name,new T.BoxGeometry(w,h,d),mat,x,y,z);
  }
  function cutBox(parent, name, mat, x,y,z,w,h,d) {
    return part(parent,name,faceted([[-h/2,w*.83,d*.83],[-h*.3,w,d],[h*.31,w,d],[h/2,w*.85,d*.85]]),mat,x,y,z);
  }

  const torso = group(root, 'Chest', 0,0,0);
  part(torso,'Tunic',faceted([[13,12.6,18],[17,13,18.5],[24,10.8,14.8],[32,13,18],[35,10.4,15]]),tan);
  part(torso,'Tunic hem',faceted([[13.1,13,18.2],[14.5,13.1,18.6],[15.3,12.9,18.6]]),tanDark);
  part(torso,'Belt',faceted([[20.5,12.85,17.5],[22.7,12.8,17.6],[23,12.6,17.4]]),rim);
  cutBox(torso,'Buckle',gold,6.65,21.9,1.4,.8,2.5,3.3);
  part(torso,'Shoulder mantle',faceted([[28,13,21,-.9],[31,15,23,-.8],[35,12.5,17.5,-.4],[37,10,13,.2]]),blue);
  part(torso,'Wool collar',faceted([[34,13,18],[35,13,18],[38.6,11,15,.5]]),blueLight);
  part(torso,'Wool cape',faceted([[11,4.5,19,-8.6],[16,4.2,19,-8],[25,3.7,17.4,-6.7],[34,4.6,16,-5.5]]),blueDark);
  part(torso,'Cape border',faceted([[10.6,4.5,19.1,-8.8],[12.2,4.6,19.4,-8.6]]),blueLight);
  cutBox(torso,'Neck clasp',gold,6.2,35.2,4.65,1.9,2.2,2.1);

  const head = group(torso, 'Head', .7,37.3,0);
  part(head,'Neck',faceted([[-4.1,7.8,9],[-1,7,8.4],[2,7.5,8.6]]),shade);
  part(head,'Face',faceted([[.7,7.3,8.8,1.2],[2,10,10.9,1.35],[6.6,11.15,12,1.05],[9,10.9,12.5],[11.8,9.3,10.8,-.4]]),skin);
  cutBox(head,'Nose',skin,7.05,5.8,0,2.7,2.1,2.3);
  block(head,'Mouth',shade,6.48,3.05,0,.34,.56,2.45);
  for (const side of [-1,1]) {
    cutBox(head,'Ear',shade,.1,4.8,side*5.85,2.7,3.35,1.7);
    block(head,'Brow',hair,6.45,7.65,side*2.55,.45,.61,2.1);
    block(head,'Eye',eye,6.6,6.83,side*2.65,.65,.95,1.52);
    cutBox(head,'Sideburn',hair,-2.7,5.4,side*5.2,2.25,4.3,1.58);
  }
  part(head,'Blue cap',faceted([[7.8,12.5,13.7,-.8],[9.9,13.3,14.6,-.9],[12.5,12.5,13.9,-1.1],[14.5,8.9,11.8,-1.8],[15.05,5.1,6.5,-2]]),blue);
  part(head,'Cap band',faceted([[8.3,12.85,13.95,-.8],[9.5,13.35,14.7,-.9]]),blueLight);
  cutBox(head,'Cap brim',blueDark,5.6,8.7,0,4.6,1.55,10.4);

  const bag = group(torso, 'Letter pouch', -5.35,19.5,10.5);
  bag.rotation.x = -.1;
  if (!keeper) {
    for (const x of [-1.8,1.8]) block(bag,'Belt loop',rim,x,3.2,-2.5,1.35,3.4,2.5);
    cutBox(bag,'Pouch',leather,0,0,0,8.5,8.7,4.8);
    cutBox(bag,'Pouch flap',rim,0,2,2.2,8.25,4,1.05);
    cutBox(bag,'Letter',paper,-.8,3.8,.9,5.45,1.35,2.1);
    cutBox(bag,'Wax seal',red,.65,1.5,2.93,1.95,1.55,.65);
  }

  const arms = [], legs = [];
  for (const side of [-1,1]) {
    const suffix = side < 0 ? 'Far' : 'Near';
    const arm = group(torso,'Arm '+suffix,1.65,31.2,side*10.1);
    cutBox(arm,'Upper sleeve',tanDark,.2,-3.25,0,5.5,8.2,5.35);
    const elbow = group(arm,'Elbow '+suffix,.3,-6.25,0);
    cutBox(elbow,'Forearm',tan,0,-3.25,0,4.4,7.4,4.7);
    cutBox(elbow,'Cuff',blueDark,.08,-6.65,0,4.4,1.6,4.8);
    cutBox(elbow,'Hand',skin,.15,-8.3,0,3.55,3.65,4.35);
    arms.push({ arm, elbow });

    const leg = group(root,'Leg '+suffix,0,15.2,side*4.65);
    cutBox(leg,'Trouser leg',dark,-.55,-5.25,0,5.8,10.7,6.15);
    const knee = group(leg,'Knee '+suffix,-.25,-7.3,0);
    cutBox(knee,'Boot shaft',boot,.15,-3.3,0,5.55,7.05,6.05);
    cutBox(knee,'Boot',boot,1.28,-5.85,0,8.85,3.65,6.6);
    cutBox(knee,'Sole',sole,1.4,-7.25,0,9.35,1.26,6.8);
    legs.push({ leg, knee });
  }

  function pose(motion, phase, firstPerson=false) {
    const running = motion === 'run';
    const moving = running || motion === 'walk';
    torso.rotation.z = running ? -.075 : 0;
    torso.position.y = moving ? Math.abs(Math.sin(phase))*(running ? .89 : .74) : Math.sin(phase)*.21;
    head.rotation.z = moving ? .025*Math.sin(phase) : 0;
    bag.rotation.z = moving ? .085*Math.sin(phase) : .03;
    for (const [i,factor] of [-1,1].entries()) {
      const cycle = Math.sin(phase)*factor;
      const {arm,elbow} = arms[i], {leg,knee} = legs[i];
      arm.position.x = firstPerson ? 2.85 : 1.65;
      leg.position.x = firstPerson ? 2.1 : 0;
      arm.rotation.set(factor*.09,0,moving ? -.44*cycle : .035*factor);
      elbow.rotation.z = moving ? (running ? .68 : .22) + Math.max(0,-cycle)*.25 : firstPerson ? .27 : .12;
      leg.rotation.z = moving ? (running ? .66 : .52)*cycle : -.045*factor;
      knee.rotation.z = moving ? -.07-Math.max(0,cycle)*.49 : -.03;
      if (motion === 'jump') {
        arm.rotation.z = .42*factor; elbow.rotation.z = .55;
        leg.rotation.z = .46*factor; knee.rotation.z = -.38;
      }
      if (motion === 'wave' && i === 1) {
        arm.rotation.z = 1.06; elbow.rotation.z = 1.36 + .35*Math.sin(phase*4);
      }
    }
  }
  pose('idle',0);
  return { root, head, pose };
}
