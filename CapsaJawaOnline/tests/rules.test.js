const test=require('node:test');
const assert=require('node:assert/strict');
const R=require('../public/rules.js');
const id=(rank,suit)=>rank*4+suit;
test('52 unique cards and correct sort',()=>{assert.equal(R.deck().length,52);assert.equal(new Set(R.deck().map(c=>c.id)).size,52);assert.equal(R.face(0),'3♦');assert.equal(R.face(51),'2♠');});
test('single, pair and triple compare rank and suit',()=>{
  assert(R.beats(R.evaluate([id(0,1)]),R.evaluate([id(0,0)])));
  assert(R.beats(R.evaluate([id(1,0),id(1,1)]),R.evaluate([id(0,2),id(0,3)])));
  assert.equal(R.evaluate([id(1,0),id(1,1),id(0,3)]),null);
  assert(R.beats(R.evaluate([id(2,0),id(2,1),id(2,2)]),R.evaluate([id(1,0),id(1,1),id(1,3)])));
});
test('color-3 dominates tris and brothers supported',()=>{
  assert.equal(R.evaluate([id(0,0),id(1,0),id(2,0)]).type,'color3');
  assert(R.beats(R.evaluate([id(0,0),id(1,0),id(2,0)]),R.evaluate([id(11,0),id(11,1),id(11,2)])));
  assert.equal(R.evaluate([id(0,0),id(0,1),id(1,1),id(1,2)]).type,'brother');
  assert.equal(R.evaluate([id(0,0),id(0,1),id(1,1),id(1,2),id(2,0),id(2,1)]).type,'bigbrother');
});
test('5 card hierarchy and invalid combos',()=>{
  const straight=R.evaluate([id(0,0),id(1,1),id(2,1),id(3,3),id(4,1)]);
  const flush=R.evaluate([id(0,0),id(2,0),id(5,0),id(7,0),id(9,0)]);
  const full=R.evaluate([id(1,0),id(1,1),id(1,2),id(4,0),id(4,3)]);
  const quad=R.evaluate([id(1,0),id(1,1),id(1,2),id(1,3),id(4,3)]);
  const sf=R.evaluate([id(0,2),id(1,2),id(2,2),id(3,2),id(4,2)]);
  assert.equal(straight?.type,'straight');assert.equal(flush?.type,'flush');assert.equal(full?.type,'fullhouse');assert.equal(quad?.type,'fourkind');assert.equal(sf?.type,'straightflush');
  [flush,full,quad,sf].reduce((prev,c)=>{assert(R.beats(c,prev));return c;},straight);
  assert.equal(R.evaluate([1,2,3,4,5,6,7]),null);
  assert.equal(R.evaluate([1,1]),null);
});
test('A-2-3-4-5 low straight and 10-J-Q-K-A high straight',()=>{
  const low=R.evaluate([id(11,0),id(12,1),id(0,1),id(1,1),id(2,2)]);
  const high=R.evaluate([id(7,0),id(8,1),id(9,1),id(10,1),id(11,1)]);
  assert.equal(low?.type,'straight');assert.equal(high?.type,'straight');assert(R.beats(high,low));
});
test('hint includes 3 diamond on first turn',()=>{
  const hand=[id(0,0),id(0,1),id(3,2),id(11,0),id(12,3)];
  const hint=R.chooseHint(hand,null,true);
  assert(hint.cards.includes(0));assert(R.evaluate(hint.cards));
});
