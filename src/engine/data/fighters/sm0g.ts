import type { CharacterDefinition } from '../characters';
import { bob } from './bob';
import { RAGE_LEVEL } from '../../combat/rage';

// Dados provisórios próprios do SM0G-000: golpes mais lentos que os de Bob e caixas ampliadas (15% e, na tela, mais 10%).
const SIZE = 1.15 * 1.1;
const WALK_SPEED = bob.movement.walkSpeed * .85 * 1.15;
const scaleBox = (box: CharacterDefinition['collision']['hurtboxes']['standing']) => ({
  offsetX: box.offsetX * SIZE, offsetY: box.offsetY * SIZE, width: box.width * SIZE, height: box.height * SIZE,
});
export const sm0g: CharacterDefinition = {
  id: 'sm0g', name: 'SM0G-000', maxHealth: bob.maxHealth, defaultUltimateId:'ultimate-grab',
  movement: { ...bob.movement, walkSpeed: WALK_SPEED,
    backwardWalkSpeed: WALK_SPEED * .85,
    dashSpeed: bob.movement.dashSpeed * .85, backdashSpeed: bob.movement.backdashSpeed * .85, backdash: false, dash: false },
  collision: { bodyWidth: bob.collision.bodyWidth * SIZE, hurtboxes: {
    standing: scaleBox(bob.collision.hurtboxes.standing), crouching: scaleBox(bob.collision.hurtboxes.crouching),
    airborne: scaleBox(bob.collision.hurtboxes.airborne), knockdown: scaleBox(bob.collision.hurtboxes.knockdown),
  } },
  juggle: bob.juggle, rage: bob.rage, moves: [
    { id:'light-punch', name:'Soco fraco', category:'basic', input:{buttons:['1']}, startup:10, activeFrames:3, recovery:18, damage:20, hitstun:15, blockstun:8, pushback:{hit:1, block:4}, hitLevel:'high', hitbox:{forward:27.935,yOffset:-194.24,width:89.43,height:49.28} },
    { id:'heavy-punch', name:'Soco forte', category:'basic', input:{buttons:['2']}, startup:16, activeFrames:4, recovery:28, damage:35, hitstun:18, blockstun:10, pushback:{hit:1, block:6}, hitLevel:'high', hitbox:{forward:34.5,yOffset:-192.5,width:77,height:55} },
    { id:'light-kick', name:'Chute fraco', category:'basic', input:{buttons:['3']}, startup:12, activeFrames:4, recovery:23, damage:25, hitstun:20, blockstun:9, pushback:{hit:1, block:5}, hitLevel:'low', hitbox:{forward:20.625,yOffset:-40.425,width:78.65,height:42.35} },
    { id:'heavy-kick', name:'Chute forte', category:'basic', oncePerCombo:'heavy-kick', input:{buttons:['4']}, startup:20, activeFrames:5, recovery:34, damage:45, hitstun:20, blockstun:11, pushback:{hit:1, block:8}, hitLevel:'mid', overhead:true, hitbox:{forward:50.5,yOffset:-195,width:99,height:110} },
    { id:'air-light-punch', name:'Soco fraco aéreo', category:'basic', input:{buttons:['1']}, airborne:true, notation:'no ar + 1', startup:10, activeFrames:3, recovery:18, damage:20, hitstun:15, blockstun:8, pushback:{hit:1, block:4}, hitLevel:'high', hitbox:{forward:37.25,yOffset:-77.75,width:60.5,height:60.5} },
    { id:'air-heavy-punch', name:'Soco forte aéreo', category:'basic', input:{buttons:['2']}, airborne:true, notation:'no ar + 2', startup:16, activeFrames:4, recovery:28, damage:35, hitstun:18, blockstun:10, pushback:{hit:1, block:6}, hitLevel:'high', hitbox:{forward:31.75,yOffset:-103.25,width:71.5,height:71.5} },
    { id:'crouch-punch', name:'Soco rápido abaixado', category:'crouching', input:{buttons:['1']}, crouching:true, notation:'d+1', startup:8, activeFrames:3, recovery:17, damage:18, hitstun:14, blockstun:8, pushback:{hit:1, block:3}, hitLevel:'low', hitbox:{forward:52.25,yOffset:-67.25,width:60.5,height:49.5} },
    { id:'crouch-uppercut', name:'Soco forte abaixado', category:'crouching', input:{buttons:['2']}, crouching:true, notation:'d+2', startup:14, activeFrames:6, recovery:34, damage:42, hitstun:24, blockstun:11, pushback:{hit:1, block:7}, hitLevel:'low', comboFinisher:true, hitbox:{forward:42.25,yOffset:-47.25,width:60.5,height:49.5} },
    { id:'crouch-light-kick', name:'Rasteiro rápido', category:'crouching', input:{buttons:['3']}, crouching:true, notation:'d+3', startup:11, activeFrames:4, recovery:15, damage:22, hitstun:15, blockstun:9, pushback:{hit:1, block:4}, hitLevel:'low', hitbox:{forward:46.5,yOffset:-72.25,width:77,height:49.5} },
    { id:'crouch-heavy-kick', name:'Chute baixo de longo alcance', category:'crouching', oncePerCombo:'heavy-kick', input:{buttons:['4']}, crouching:true, notation:'d+4', startup:18, activeFrames:5, recovery:36, damage:40, hitstun:23, blockstun:13, pushback:{hit:1, block:8}, hitLevel:'low', hitbox:{forward:41.5,yOffset:-82.5,width:77,height:55} },
    { id:'ultimate-grab', name:'Ultimate — Agarrão giratório', category:'ultimate', notation:'d,df,f,d,df,f,2', input:{buttons:['2'],sequence:['D','DF','F','D','DF','F']}, rageCost:RAGE_LEVEL, commandGrab:{launch:{velocity:-15,forward:0,recovery:20},airTarget:'also'}, startup:20, activeFrames:4, recovery:60, damage:480, hitstun:40, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'mid', hitbox:{forward:27.935,yOffset:-193.75,width:89.43,height:192.5} },
    { id:'ultimate-soco', name:'Ultimate — Soco veloz', category:'ultimate', notation:'d,db,b,db,d,df,f,1+2', input:{buttons:['1','2'],sequence:['D','DB','B','DB','D','DF','F']}, sequenceWindowFrames:24, rageCost:RAGE_LEVEL, movement:{speed:0,from:20,until:35,distance:586}, startup:20, activeFrames:15, recovery:35, damage:360, hitstun:40, blockstun:15, pushback:{hit:300,block:10}, knockdown:true, throwFlight:{frames:22,liftSpeed:-5}, hitLevel:'mid', hitbox:{forward:33.5,yOffset:-195,width:99,height:110} },
    { id:'throw-13', name:'Agarrão normal', category:'throw', oncePerCombo:true, input:{buttons:['1','3']}, startup:20, activeFrames:4, recovery:35, damage:75, hitstun:33, blockstun:0, pushback:{hit:45,block:0}, hitLevel:'mid', knockdown:true, throwFlight:{frames:18,liftSpeed:-5}, hitbox:{forward:10.5,yOffset:-193.75,width:99,height:192.5} },
    { id:'double-punch', name:'Soco duplo', category:'power', oncePerCombo:true, input:{buttons:['1','2']}, startup:15, activeFrames:4, recovery:35, damage:50, hitstun:25, blockstun:15, pushback:{hit:4,block:10}, hitLevel:'mid', hitbox:{forward:30.25,yOffset:-183.25,width:104.5,height:71.5} },
    { id:'far-arc-punch', name:'Soco em arco distante', category:'power', oncePerCombo:true, opener:true, input:{buttons:['2'],sequence:['F','F']}, movement:{speed:0,from:2,until:10,distance:43}, stopOnContact:true, startup:14, activeFrames:5, recovery:30, damage:60, hitstun:25, blockstun:15, pushback:{hit:4,block:10}, hitLevel:'mid', hitbox:{forward:64.5,yOffset:-174,width:121,height:88} },
    { id:'hammer-punch', name:'Martelada', category:'special', input:{buttons:['1','2'],sequence:['D','DF','F']}, startup:22, activeFrames:5, recovery:38, damage:100, hitstun:28, blockstun:16, pushback:{hit:5,block:10}, hitLevel:'mid', overhead:true, hitbox:{forward:20.5,yOffset:-99.75,width:99,height:104.5} },
    { id:'grab-headbutt', name:'Agarrão com cabeçada', category:'throw', oncePerCombo:true, commandGrab:{}, input:{buttons:['1'],sequence:['D','DF','F']}, startup:22, activeFrames:14, recovery:25, damage:100, hitstun:52, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'mid', hitbox:{forward:10.5,yOffset:-193.75,width:99,height:192.5} },
    { id:'grab-slam', name:'Agarrão ao chão', category:'throw', oncePerCombo:true, commandGrab:{}, input:{buttons:['2'],sequence:['D','DF','F']}, startup:24, activeFrames:14, recovery:24, damage:120, hitstun:45, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'mid', knockdown:true, hitbox:{forward:10.5,yOffset:-193.75,width:99,height:192.5} },
    { id:'grab-launcher', name:'Agarrão lançador', category:'throw', oncePerCombo:true, commandGrab:{launch:{velocity:-12,forward:35,recovery:5}}, input:{buttons:['2'],sequence:['D','DB','B']}, startup:24, activeFrames:4, recovery:32, damage:80, hitstun:35, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'mid', hitbox:{forward:10.5,yOffset:-193.75,width:99,height:192.5} },
    { id:'grab-throw', name:'Arremesso distante', category:'throw', oncePerCombo:true, commandGrab:{}, input:{buttons:['2'],sequence:['B','DB','D','DF','F']}, startup:27, activeFrames:4, recovery:20, damage:190, hitstun:35, blockstun:0, pushback:{hit:300,block:0}, hitLevel:'mid', knockdown:true, wallBounce:true, throwFlight:{frames:22,liftSpeed:-5}, hitbox:{forward:10.5,yOffset:-193.75,width:99,height:192.5} },
    { id:'air-grab', name:'Agarrão aéreo', category:'throw', oncePerCombo:true, airborne:true, commandGrab:{downwardVelocity:9,airTarget:'only'}, input:{buttons:['1','2']}, startup:18, activeFrames:4, recovery:25, damage:180, hitstun:35, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'mid', knockdown:true, hitbox:{forward:4.75,yOffset:-146.75,width:115.5,height:148.5} },
    { id:'grab-low', name:'Agarrão baixo', category:'throw', oncePerCombo:true, comboFinisher:true, commandGrab:{canGrabKnockdown:true}, input:{buttons:['3'],sequence:['D','DB','B']}, startup:34, activeFrames:4, recovery:30, damage:140, hitstun:35, blockstun:0, pushback:{hit:0,block:0}, hitLevel:'low', knockdown:true, hitbox:{forward:4.5,yOffset:-68.25,width:121,height:71.5} },
  ],
  combos: [{ id:'grab-chain', name:'A TODO VAPOR!', notation:'d,df,f,1 · d,df,f,2 · d,db,b,3', moveIds:['grab-headbutt','grab-slam','grab-low'] },
    { id:'grab-ground-followup', name:'LEVANTA!', notation:'d,df,f,2 · d,db,b,3', moveIds:['grab-slam','grab-low'] },
    { id: 'dev-mwcsxgt5', name: 'TIRO DE CANHÃO!', notation: '1,2,1+2', moveIds: ['light-punch', 'heavy-punch', 'double-punch'] },
    { id: 'dev-mwiizx4f', name: '111', notation: '1,1,1', moveIds: ['light-punch', 'light-punch', 'light-punch'], recoveryFrames: 10, hitstunFrames: 24 },],
};
