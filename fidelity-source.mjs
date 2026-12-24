// Public data endpoints used by Fidelity Taiwan's portfolio page.
// Resolve the share class from the current official catalog on every refresh.
export const FIDELITY_FUNDS = {
 FTZA66:['JVFAJ/G','Fidelity-Funds-Japan-Value-Fund-A2-JPY'],
 FTZW6:['GIAAU/G','Fidelity-Funds-Global-Income-Fund-A-ACC-USD'],
 FTH13:['GGDA/G','Fidelity-Funds-Global-Multi-Asset-Dynamic-Fund-A-ACC-USD'],
 FTZU6:['GMIAU/G','Fidelity-Funds-Global-Multi-Asset-Income-Fund-A-ACC-USD'],
 FTZX7:['GDPUA/G','Fidelity-Funds-Global-Dividend-Plus-Fund-A-ACC-USD'],
 FTZ62:['TEC/G','Fidelity-Funds-Global-Technology-Fund-A-EUR'],
 FTZF8:['FANSA/G','Fidelity-Funds-Asian-Special-Situations-Fund-A-ACC-USD'],
 ACFD02:['FTGT/T','Fidelity-Taiwan-Growth-Fund-A-ACC-TWD'],
 ACFD73:['TGRW1/T','Fidelity-Taiwan-Growth-Fund-TISA-ACC-TWD'],
 FTZ02:['EMD/G','Fidelity-Funds-Emerging-Markets-Fund-A-USD'],
 FTZA92:['GMRAU/G','Fidelity-Funds-Global-Multi-Asset-Growth-Income-Fund-A-ACC-USD']
};
const origin='https://fidelity.com.tw';
async function get(path){
 const response=await fetch(origin+path,{signal:AbortSignal.timeout(30000),headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('Fidelity HTTP '+response.status);
 return response.json();
}
let catalog, catalogAt=0, catalogFlight;
async function getCatalog(){
 if(catalog&&Date.now()-catalogAt<300000)return catalog;
 if(!catalogFlight)catalogFlight=get('/xapi/fundList').then(data=>{
  if(!Array.isArray(data)||!data.length)throw Error('Invalid Fidelity catalog');
  catalog=data;catalogAt=Date.now();return data;
 }).finally(()=>catalogFlight=null);
 return catalogFlight;
}
const label=items=>items?.find(x=>x.languageTag==='zh-TW')?.name||items?.find(x=>x.languageTag==='en-001')?.name;
const validDate=date=>/^\d{4}\/\d{2}\/\d{2}$/.test(date||'');
function entries(data,holdings=false){
 return (data||[]).map(row=>({name:holdings?row.securitiesName:label(row.breakdownName),value:row.fundWeighting===null?NaN:Number(row.fundWeighting)}))
  .filter(row=>row.name&&Number.isFinite(row.value)).sort((a,b)=>b.value-a.value);
}
export function parseOfficialPortfolio(allocation,positions,{source,scId,isin,name,assetClass}){
 if(allocation.scId!==scId)throw Error('Fidelity share-class identity mismatch');
 const result={source,sourceType:'fidelity-official',scId,isin,name,checkedAt:new Date().toISOString()};
 for(const [key,dateKey,raw,limit] of [['sectors','sectorDate',allocation.sectorAllocation,5],['regions','regionDate',allocation.countryAllocation,3]]){
  result[key]=raw&&validDate(raw.date)?entries(raw.data).slice(0,limit):[];
  result[dateKey]=result[key].length?raw.date:null;
 }
 // Balanced funds' page displays SECURITY positions, including derivatives,
 // rather than the separate issuer-level aggregation in fundAllocation.
 const raw=(assetClass==='BAL'?positions:allocation)?.holdings;
 const section=raw?.find(x=>assetClass==='BAL'?x.holdingView==='SECURITY':x.holdingLevel==='ISSUER')||raw?.[0];
 result.holdings=section&&validDate(section.topHoldingDate)?entries(section.data,true).slice(0,5):[];
 result.holdingsDate=result.holdings.length?section.topHoldingDate:null;
 result.holdingsLabel=assetClass==='BAL'?'前五大部位（含衍生性商品）':assetClass==='BOF'?'前五大持債／發債者':'前五大持股';
 if(!result.holdingsDate&&!result.sectorDate&&!result.regionDate)throw Error('Fidelity disclosure missing');
 return result;
}
export async function fetchOfficialPortfolio(code){
 const config=FIDELITY_FUNDS[code];if(!config)throw Error('Unknown Fidelity code');
 const list=await getCatalog();const fund=list.find(x=>x.shareclassFacets?.scId===config[0]);
 if(!fund?.shareclassFacets?.isin)throw Error('Official share class no longer listed: '+code);
 const scId=config[0],isin=fund.shareclassFacets.isin,assetClass=fund.assetClass.assetClassId;
 let allocation=await get('/xapi/fundAllocation?scId='+encodeURIComponent(scId));
 // TISA has a separate share class but the official catalog identifies the
 // same underlying fund; use its A-class portfolio only if TISA has no data.
 if(code==='ACFD73'&&!allocation.holdings?.length&&!allocation.sectorAllocation&&!allocation.countryAllocation){
  const base=list.find(x=>x.shareclassFacets?.scId==='FTGT/T');
  if(base?.fundId!==fund.fundId)throw Error('TISA underlying fund mismatch');
  allocation=await get('/xapi/fundAllocation?scId=FTGT%2FT');
  const result=parseOfficialPortfolio(allocation,null,{scId:'FTGT/T',isin:base.shareclassFacets.isin,assetClass,name:label(fund.fundName),source:'https://www.fidelity.com.tw/fund-and-service/fundui/funds/'+FIDELITY_FUNDS.ACFD02[1]+'/portfolio'});
  return {...result,requestedScId:scId,portfolioBasis:'同一基金 A 類別投資組合'};
 }
 const positions=assetClass==='BAL'?await get('/xapi/fundAllocation/top-holding?isin='+encodeURIComponent(isin)):null;
 return parseOfficialPortfolio(allocation,positions,{scId,isin,assetClass,name:label(fund.fundName),source:'https://www.fidelity.com.tw/fund-and-service/fundui/funds/'+config[1]+'/portfolio'});
}
export function preventRegression(previous,next){
 if(previous?.sourceType!=='fidelity-official')return next;
 for(const [key,dateKey] of [['sectors','sectorDate'],['regions','regionDate'],['holdings','holdingsDate']]){
  if(previous[dateKey]&&(!next[dateKey]||next[dateKey]<previous[dateKey]))throw Error('Official '+key+' disclosure date regressed');
 }
 return next;
}
// When the secondary daily-data source is unavailable, use only values the
// official site actually publishes and keep NAV and performance dates separate.
export async function fetchOfficialFundRecord(code){
 const config=FIDELITY_FUNDS[code];if(!config)throw Error('Unknown Fidelity fund');
 const list=await getCatalog();const fund=list.find(x=>x.shareclassFacets?.scId===config[0]);
 if(!fund?.price?.nav?.priceDate)throw Error('Official NAV missing');
 const p=fund.performance||{};
 const num=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
 return {status:'ok',sourceType:'fidelity-official-monthly',basisLabel:'富達官網月末原幣累積報酬',
  asOf:p.returnDate,navDate:fund.price.nav.priceDate,nav:num(fund.price.nav.nav),
  y6m:num(p.cumulativeReturnM6),y1:num(p.cumulativeReturnY1),y2:num(p.cumulativeReturnY2),y3:num(p.cumulativeReturnY3),
  risk:null,sharpe:null,riskDate:null,inception:fund.shareclassFacets.shareClassLaunchDate,
  source:'https://www.fidelity.com.tw/fund-and-service/fundui/funds/'+config[1]+'/performance',checkedAt:new Date().toISOString()};
}
