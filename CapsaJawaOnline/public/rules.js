/* Capsa Jawa / Big Two – standardized house rules for this app.
   Suit strength: ♦ < ♣ < ♥ < ♠; rank strength 3 ... A < 2.
   Supports 1/2/3/4/5/6-card plays: single, pair, tris, brother (2 consecutive pairs),
   5-card poker, big brother (3 consecutive pairs). Special "bom" rules intentionally
   excluded because PokJaw tables use different versions of them.
*/
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.CapsaRules = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  const SUITS = ['♦','♣','♥','♠'];
  const RANKS = ['3','4','5','6','7','8','9','10','J','Q','K','A','2'];
  function deck() {
    return Array.from({length:52},(_,id)=>({id,rank:Math.floor(id/4),suit:id%4}));
  }
  function cardOf(id){
    if (!Number.isInteger(id) || id<0 || id>=52) return null;
    return {id,rank:Math.floor(id/4),suit:id%4};
  }
  function face(id) {const c=cardOf(id); return c ? RANKS[c.rank]+SUITS[c.suit] : '?';}
  function sortIds(a, mode='rank') {
    return [...a].sort((x,y)=>{
      const A=cardOf(x),B=cardOf(y);
      return mode==='suit' ? A.suit-B.suit||A.rank-B.rank : A.rank-B.rank||A.suit-B.suit;
    });
  }
  function uniqueRanks(ranks) {
    const unique=[...new Set(ranks)];
    if (unique.length!==ranks.length) return null;
    const sorted=unique.slice().sort((a,b)=>a-b);
    // Special low straights A-2-3-4-5 and 2-3-4-5-6.
    if (sorted.length===3) {
      if (sorted.join(',')==='0,11,12') return 0; // A 2 3
      if (sorted.join(',')==='0,1,12') return 1; // 2 3 4
      if (sorted[1]===sorted[0]+1&&sorted[2]===sorted[1]+1&&sorted[2]<=11) return sorted[2]+1;
      return null;
    }
    if (sorted.length===5) {
      if (sorted.join(',')==='0,1,2,11,12') return 0;
      if (sorted.join(',')==='0,1,2,3,12') return 1;
      if (sorted.every((x,i)=>i===0||x===sorted[i-1]+1)&&sorted[4]<=11) return sorted[4]+2;
      return null;
    }
    return null;
  }
  function groupInfo(cards) {
    const m=new Map();
    for (const c of cards) {
      if (!m.has(c.rank)) m.set(c.rank,[]);
      m.get(c.rank).push(c);
    }
    return [...m.entries()].map(([rank,cs])=>({rank,count:cs.length,maxSuit:Math.max(...cs.map(c=>c.suit))})).sort((a,b)=>a.rank-b.rank);
  }
  function evaluate(ids) {
    if(!Array.isArray(ids)||![1,2,3,4,5,6].includes(ids.length)||new Set(ids).size!==ids.length) return null;
    const cards=ids.map(cardOf);
    if(cards.some(c=>!c)) return null;
    const n=cards.length, groups=groupInfo(cards), sizes=groups.map(g=>g.count).sort((a,b)=>a-b).join(','), sameSuit=cards.every(c=>c.suit===cards[0].suit);
    const seq=uniqueRanks(cards.map(c=>c.rank));
    if(n===1) return {type:'single',label:'Single',length:n,tier:0,key:[cards[0].rank,cards[0].suit]};
    if(n===2 && sizes==='2') return {type:'pair',label:'Double',length:n,tier:0,key:[groups[0].rank,groups[0].maxSuit]};
    if(n===3) {
      if(sameSuit && seq!==null) return {type:'color3',label:'Color (Tris Murni)',length:n,tier:1,key:[seq,cards[0].suit]};
      if(sizes==='3') return {type:'triple',label:'Tris',length:n,tier:0,key:[groups[0].rank,groups[0].maxSuit]};
    }
    if((n===4||n===6) && groups.length===n/2 && groups.every(g=>g.count===2)) {
      const ranks=groups.map(g=>g.rank).sort((a,b)=>a-b);
      if(ranks.every((r,i)=>i===0||r===ranks[i-1]+1) && ranks[ranks.length-1]<=11)
        return {type:n===4?'brother':'bigbrother',label:n===4?'Brother':'Big Brother',length:n,tier:0,key:[ranks[ranks.length-1],groups[groups.length-1].maxSuit]};
    }
    if(n===5) {
      const straight=seq!==null;
      const highSuit=straight ? cards.filter(c => {
        if(seq===0) return c.rank===2; // A 2 3 4 5 -> 5
        if(seq===1) return c.rank===3; // 2 3 4 5 6 -> 6
        return c.rank===Math.max(...cards.map(c=>c.rank));
      })[0].suit : 0;
      if(straight && sameSuit) return {type:'straightflush',label:'Straight Flush',length:n,tier:5,key:[seq,highSuit]};
      if(sizes==='1,4') {
        const quad=groups.find(g=>g.count===4),kicker=groups.find(g=>g.count===1);
        return {type:'fourkind',label:'Four of a Kind',length:n,tier:4,key:[quad.rank,kicker.rank,kicker.maxSuit]};
      }
      if(sizes==='2,3') {
        const tris=groups.find(g=>g.count===3),pair=groups.find(g=>g.count===2);
        return {type:'fullhouse',label:'Full House',length:n,tier:3,key:[tris.rank,tris.maxSuit,pair.rank]};
      }
      if(sameSuit) return {type:'flush',label:'Flush',length:n,tier:2,key:[cards[0].suit,...cards.map(c=>c.rank).sort((a,b)=>b-a)]};
      if(straight) return {type:'straight',label:'Straight',length:n,tier:1,key:[seq,highSuit]};
    }
    return null;
  }
  function compareKeys(a,b){
    for(let i=0;i<Math.max(a.length,b.length);i++){
      const d=(a[i]||0)-(b[i]||0); if(d) return d;
    }
    return 0;
  }
  function beats(next,previous) {
    if(!next) return false;
    if(!previous) return true;
    if(next.length!==previous.length) return false;
    if(next.tier!==previous.tier) return next.tier>previous.tier;
    return compareKeys(next.key,previous.key)>0;
  }
  function chooseHint(hand,pile,firstTurn) {
    const allowed=pile ? [pile.combo.length] : [1,2,3,4,5,6];
    // On the first move, the 3♦ must be included.
    const candidates=[];
    function combinations(n,start,arr) {
      if(arr.length===n){
        if(firstTurn&&!arr.includes(0)) return;
        const combo=evaluate(arr);
        if(combo && beats(combo,pile?.combo||null)) candidates.push({cards:[...arr],combo});
        return;
      }
      for(let i=start;i<=hand.length-(n-arr.length);i++){
        arr.push(hand[i]); combinations(n,i+1,arr); arr.pop();
      }
    }
    for(const n of allowed) if(n<=hand.length) combinations(n,0,[]);
    candidates.sort((a,b)=>a.cards.length-b.cards.length||a.combo.tier-b.combo.tier||compareKeys(a.combo.key,b.combo.key));
    return candidates[0]||null;
  }
  return {SUITS,RANKS,deck,cardOf,face,sortIds,evaluate,beats,chooseHint};
});
