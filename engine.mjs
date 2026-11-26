export const REF_AREA = Math.PI * 0.7 ** 2;
export const FOIL = {c:6.4/REF_AREA,a:14/REF_AREA};
export const SYSTEMS={cathode:'Cathode half-cell',anode:'Anode half-cell',full:'Full cell',pouch:'Pouch cell'};
export function defaults(){return {system:'full',focus:'c',geometry:'preset',target:1.1,c:{diam:1.4,w:5.7,h:4.4,tw:1,th:1,gross:22.5,pct:94,nom:180,match:200,density:3.2,low:3,high:4.3},a:{diam:1.5,w:5.8,h:4.5,tw:1,th:1,gross:28,pct:95,nom:330,match:350,density:1.6,low:0.08,high:1.0}}}
export const keys=s=>s.system==='cathode'?['c']:s.system==='anode'?['a']:['c','a'];
export function electrode(s,k){const e=s[k],p=s.system==='pouch'; const area=p?e.w*e.h:Math.PI*(e.diam/2)**2;const tab=p&&s.geometry==='custom'?e.tw*e.th:0; const foil=p&&s.geometry==='preset'?(k==='c'?105.4:238.6):FOIL[k]*(area+tab); const errors=[];
for(const f of ['gross','pct','nom','density',...(keys(s).length===2?['match']:[])])if(!Number.isFinite(e[f])||e[f]<=0)errors.push(`${f==='gross'?'Total mass':f==='pct'?'Active percentage':f==='density'?'Coating density':'Specific capacity'} must be greater than zero.`);
if(e.pct>100)errors.push('Active percentage cannot exceed 100%.');
if(!Number.isFinite(area)||area<=0)errors.push('Electrode dimensions must be greater than zero.');
if(p&&(!(e.w>0)||!(e.h>0)))errors.push('Length and width must be positive.');
if(p&&s.geometry==='custom'&&(!Number.isFinite(tab)||e.tw<0||e.th<0))errors.push('Tab dimensions must be zero or positive.');
if(p&&s.geometry==='custom'&&e.tw>e.w)errors.push('Tab width cannot exceed the electrode width.');
if(e.gross<=foil)errors.push(`Total mass must exceed the bare-foil mass (${foil.toFixed(3)} mg).`);
if(!Number.isFinite(e.low)||!Number.isFinite(e.high)||e.low<0||e.high<=e.low)errors.push('Upper voltage must exceed the nonnegative lower voltage.');
const coating=e.gross-foil,active=coating*e.pct/100,loading=active/area,nominal=active*e.nom/1000,matching=active*e.match/1000,nomAreal=nominal/area,matchAreal=matching/area,thickness=coating/area/e.density*10;
return {area,tab,foil,coating,active,loading,nominal,matching,nomAreal,matchAreal,thickness,errors,valid:errors.length===0};}
export function calculate(s){const es=Object.fromEntries(keys(s).map(k=>[k,electrode(s,k)]));const valid=Object.values(es).every(e=>e.valid);let pair=null;if(es.c&&es.a){const overlap=s.system==='pouch'?Math.min(s.c.w,s.a.w)*Math.min(s.c.h,s.a.h):Math.min(es.c.area,es.a.area);pair={np:es.a.matchAreal/es.c.matchAreal,overlap,nominal:Math.min(es.c.nomAreal,es.a.nomAreal)*overlap,matching:Math.min(es.c.matchAreal,es.a.matchAreal)*overlap,limiting:es.c.matchAreal<=es.a.matchAreal?'Cathode':'Anode',targetGross:es.a.foil+s.target*es.c.matchAreal*es.a.area*1000/s.a.match/(s.a.pct/100),coverage:s.system==='pouch'?s.a.w>=s.c.w&&s.a.h>=s.c.h:s.a.diam>=s.c.diam};}return {es,valid,pair};}
export function voltage(e,k,x){x=Math.min(1,Math.max(0,x));const t=.62*x+.38*x**7;return k==='c'?e.high-(e.high-e.low)*t:e.low+(e.high-e.low)*t;}

/** Solve for the counter-electrode balance reading, including its foil and tab. */
export function matchingMass(state, sourceKey) {
  const destKey = sourceKey === 'a' ? 'c' : 'a';
  const source = electrode(state, sourceKey);
  const dest = electrode(state, destKey);
  const material = state[destKey];
  const target = state.target;
  const geometryValid = dest.area > 0 && Number.isFinite(dest.foil) && dest.foil > 0 &&
    (state.system !== 'pouch' || (material.w > 0 && material.h > 0 &&
      (state.geometry === 'preset' || (material.tw >= 0 && material.th >= 0 && material.tw <= material.w))));
  if (!source.valid || !geometryValid || !(target > 0) || !(material.match > 0) ||
      !(material.pct > 0 && material.pct <= 100)) return null;
  const requiredAreal = sourceKey === 'a' ? source.matchAreal / target : source.matchAreal * target;
  const requiredActive = requiredAreal * dest.area * 1000 / material.match;
  const gross = dest.foil + requiredActive / (material.pct / 100);
  return Number.isFinite(gross) ? {destKey, gross} : null;
}
