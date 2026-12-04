export function ease(current,target,rate,dt) {
  return current+(target-current)*(1-Math.exp(-rate*Math.max(0,dt)));
}

export function easeAngle(current,target,rate,dt) {
  const turn=Math.atan2(Math.sin(target-current),Math.cos(target-current));
  return current+turn*(1-Math.exp(-rate*Math.max(0,dt)));
}

export function cameraYawForHeading(heading) {
  return -Math.PI/2-heading;
}
