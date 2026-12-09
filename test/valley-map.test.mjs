import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, canWalk, findPath, hydrateGame, startNewRound, stepGame, plotsAt, noticeBoardAt, marketAt, centerFireAt, centerSeatsAt, VALLEY_BOUNDS, VALLEY_PONDS, VALLEY_MINES, valleyMinePoint, valleyGround, valleyWaterId, lakeAt, plotOf, PLOT_SIZE, plotPrice, hazardsAt, getTerrainAt, triggerIncident } from '../shared/sim.mjs';
import { saveableState } from '../shared/commands.mjs';

test('valley destinations are accessible and its resources survive saves and new rounds', () => {
  const state = createGame(false, 'valley');
  for (const point of [...state.nodes, ...state.npcs, ...plotsAt(state), noticeBoardAt(state), marketAt(state), centerFireAt(state), ...centerSeatsAt(state)]) {
    assert.ok(canWalk(point.x, point.z, state), point.name || String(point.id));
  }
  const path = findPath(state, -58, -4.25, 4, -4.25);
  assert.ok(path.length);
  for (const p of path) assert.ok(canWalk(p.x, p.z, state));
  for (let i = 0; i < 100; i++) stepGame(state, .25);
  const spot = state.nodes.find(n => n.id === 'west_mine_south');
  spot.amount = 2;
  const fish = state.nodes.find(n => n.id === 'east_fish_north');
  fish.amount = 3;
  const npc=state.npcs[0];
  Object.assign(npc,{x:0,z:2,seat:0,rest:{at:'seat',paid:true,x:-3.65,z:1}});
  const saved = hydrateGame(saveableState(state));
  assert.equal(saved.nodes.find(n => n.id === spot.id).amount, 2);
  const movedFish=saved.nodes.find(n=>n.id===fish.id);
  assert.equal(movedFish.amount,3);
  assert.ok(movedFish.x<0);
  assert.ok(canWalk(saved.npcs[0].x,saved.npcs[0].z,saved));
  assert.deepEqual(saved.npcs[0].rest,{at:'seat',paid:true,...centerSeatsAt(saved)[0]});
  assert.equal(startNewRound(saved).mapId, 'valley');
  assert.ok(!createGame().nodes.some(n => n.id === spot.id));
});

test('the square expansion has dry routes to both ponds and both mines', () => {
  const {minX,maxX,minZ,maxZ}=VALLEY_BOUNDS;
  assert.equal(maxX-minX,maxZ-minZ);
  const state=createGame(false,'valley');
  for(const pond of VALLEY_PONDS) assert.equal(canWalk(pond.x,pond.z,state),false);
  for(const mine of VALLEY_MINES){
    const back=valleyMinePoint(mine,-4);
    assert.equal(canWalk(back.x,back.z,state),false);
  }
  assert.equal(canWalk(0,2,state),false,'the old overwater platform was removed');
  for(const sign of [-1,1]){
    assert.equal(VALLEY_PONDS.filter(pond=>Math.sign(pond.x)===sign).length,1);
    assert.equal(VALLEY_MINES.filter(mine=>Math.sign(mine.x)===sign).length,1);
  }
  for(const site of [...VALLEY_PONDS,...VALLEY_MINES,...state.nodes.filter(n=>n.kind==='water').map(({x,z,name})=>({x,z,name})),noticeBoardAt(state),marketAt(state),...centerSeatsAt(state)]){
    const node=site.id ? state.nodes.find(resource=>resource.id===site.id) : site;
    assert.ok(node,site.name);
    let x=18,z=-7;
    for(const point of findPath(state,x,z,node.x,node.z)){
      const steps=Math.ceil(Math.hypot(point.x-x,point.z-z)*4);
      for(let i=1;i<=steps;i++){
        assert.ok(canWalk(x+(point.x-x)*i/steps,z+(point.z-z)*i/steps,state),site.name);
      }
      ({x,z}=point);
    }
    assert.deepEqual([x,z],[node.x,node.z]);
  }
});

test('housing pads and collection sites use the valley layout in new and saved games', () => {
  const state=createGame(false,'valley');
  const lake=createGame(false);
  assert.equal(plotsAt(state).length,plotsAt(lake).length);
  const hamlets=Map.groupBy(plotsAt(state),plot=>plot.hamlet);
  assert.equal(hamlets.size,8);
  for(const sites of hamlets.values()) assert.equal(sites.length,3);
  const angles=new Set(plotsAt(state).map(plot=>Math.round(Math.atan2(plot.faceX-plot.x,plot.faceZ-plot.z)*5)));
  assert.ok(angles.size>=8);
  for(const plot of plotsAt(state)){
    const height=valleyGround(plot.x,plot.z);
    for(const dx of [-PLOT_SIZE/2,PLOT_SIZE/2]) for(const dz of [-PLOT_SIZE/2,PLOT_SIZE/2]){
      assert.ok(canWalk(plot.x+dx,plot.z+dz,state),String(plot.id));
      assert.equal(valleyGround(plot.x+dx,plot.z+dz),height);
    }
    for(const node of state.nodes){
      assert.ok(Math.abs(node.x-plot.x)>3.5 || Math.abs(node.z-plot.z)>3.5, `${node.name} overlaps plot ${plot.id}`);
    }
    assert.ok(plotPrice(plot.id,state)>=6 && plotPrice(plot.id,state)<=20);
  }
  assert.equal(state.nodes.filter(node=>node.kind==='coal').length,2);
  assert.equal(state.nodes.filter(node=>node.kind==='water').length,3,'two ponds + the stream stop');
  assert.equal(state.nodes.at(-1).id,'river_water','added last so node indexes stay the same');
  for(const pond of VALLEY_PONDS){
    const id=valleyWaterId(pond);
    assert.equal(lakeAt(pond.x,pond.z,state),id);
    assert.equal(Math.sign(state.nodes.find(node=>node.id===id).x),Math.sign(pond.x));
  }
  Object.assign(state.npcs[0],{plotId:6,plot2Id:20,shelter:50,rest:{at:'house',plotId:6,x:0,z:2}});
  const saved=hydrateGame(saveableState(state));
  assert.equal(saved.npcs[0].plot2Id,20);
  assert.equal(saved.npcs[0].shelter,50);
  assert.deepEqual(plotOf(saved,saved.npcs[0]),plotsAt(state)[6]);
  assert.notEqual(plotOf(saved,saved.npcs[0]).x,plotsAt(lake)[6].x);
  assert.ok(Math.hypot(saved.npcs[0].rest.x-plotsAt(state)[6].x,saved.npcs[0].rest.z-plotsAt(state)[6].z)<2.201);
});

test('legacy valley rockslide warnings and blocked routes expire when loaded', () => {
  const state=createGame(false,'valley');
  const classic=createGame();
  assert.deepEqual(hazardsAt(state),[]);
  for(const hazard of hazardsAt(classic)){
    assert.equal(getTerrainAt(hazard.x,hazard.z,state).hazard,null);
    assert.equal(getTerrainAt(hazard.x,hazard.z,classic).hazard?.id,hazard.id);
  }
  const site={x:-16,z:-4.25,radius:4};
  assert.equal(triggerIncident(state,'rockslide',10,{site}).type,'none');
  state.forecast={type:'rockslide',site};
  state.incident={type:'rockslide',site,remaining:10};
  const saved=hydrateGame(saveableState(state));
  assert.equal(saved.forecast,null);
  assert.equal(saved.incident.type,'none');
  assert.ok(canWalk(site.x,site.z,saved));
  assert.equal(triggerIncident(createGame(),'rockslide',10,{site}).type,'rockslide');
});
