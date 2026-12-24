import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {FIDELITY_FUNDS,parseOfficialPortfolio,preventRegression} from './fidelity-source.mjs';
test('official fallback never labels monthly performance with daily NAV date',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,json:async()=>[{shareclassFacets:{scId:'GGDA/G',shareClassLaunchDate:'2006/09/25'},price:{nav:{priceDate:'2026/12/23',nav:'21.59'}},performance:{returnDate:'2026/11/30',cumulativeReturnY1:'9.07708'}}]});
 try{
  const {fetchOfficialFundRecord}=await import('./fidelity-source.mjs?fallback-test');
  const record=await fetchOfficialFundRecord('FTH13');
  assert.equal(record.asOf,'2026/11/30');assert.equal(record.navDate,'2026/12/23');
  assert.equal(record.risk,null);assert.equal(record.sharpe,null);assert.match(record.basisLabel,/月末/);
 }finally{globalThis.fetch=originalFetch;}
});
const ctx={window:{FUND_ALLOCATION_DATA:{},FUND_HOLDINGS_DATA:{}}};
vm.runInNewContext(fs.readFileSync(new URL('./official-portfolio-data.js',import.meta.url),'utf8'),ctx);
const records=ctx.window.FIDELITY_OFFICIAL_PORTFOLIOS;
test('every included Fidelity portfolio has a separate dated official snapshot',()=>{
 assert.deepEqual(Object.keys(records).sort(),Object.keys(FIDELITY_FUNDS).sort());
 for(const [code,r] of Object.entries(records)){
  assert.equal(r.sourceType,'fidelity-official',code);
  assert.match(r.source,/^https:\/\/www\.fidelity\.com\.tw\/.*\/portfolio$/);
  for(const key of ['sectorDate','regionDate','holdingsDate'])assert.match(r[key],/^\d{4}\/\d{2}\/\d{2}$/);
  assert.equal(r.holdings.length,5,code);
  assert.ok(r.isin&&r.scId&&r.checkedAt);
 }
});
test('dynamic official SECURITY positions match November page, not October snapshot',()=>{
 assert.equal(records.FTH13.holdingsDate,'2026/11/30');
 assert.equal(records.FTH13.holdings[0].name,'E-Mini Russ 1000 VDec26');
 assert.equal(records.FTH13.holdings[0].value,5.56454178);
 assert.match(records.FTH13.holdingsLabel,/部位/);
});
test('official parser rejects wrong share class and missing disclosure',()=>{
 assert.throws(()=>parseOfficialPortfolio({scId:'wrong'},null,{scId:'correct'}),/identity/);
 assert.throws(()=>parseOfficialPortfolio({scId:'correct'},null,{scId:'correct'}),/missing/);
});
test('dates are independent and absent sections are not fabricated',()=>{
 const r=parseOfficialPortfolio({scId:'x',countryAllocation:{date:'2026/11/30',data:[{breakdownName:[{languageTag:'zh-TW',name:'美國'}],fundWeighting:'40'}]},holdings:[{holdingLevel:'ISSUER',topHoldingDate:'2026/10/31',data:[{securitiesName:'A',fundWeighting:'2.5'}]}]},null,{scId:'x'});
 assert.equal(r.regionDate,'2026/11/30');assert.equal(r.holdingsDate,'2026/10/31');assert.equal(r.sectorDate,null);
 assert.deepEqual(r.sectors,[]);
});
test('dated official data cannot regress or disappear',()=>{
 assert.throws(()=>preventRegression(records.FTH13,{...records.FTH13,holdingsDate:'2026/10/31'}),/regressed/);
 assert.throws(()=>preventRegression(records.FTH13,{...records.FTH13,sectorDate:null}),/regressed/);
 assert.equal(preventRegression(records.FTH13,records.FTH13),records.FTH13);
});
