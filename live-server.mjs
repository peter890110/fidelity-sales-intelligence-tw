import http from 'node:http';
import fs from 'node:fs/promises';
import {fetchPortfolio} from './portfolio-source.mjs';
import {FIDELITY_FUNDS,fetchOfficialPortfolio,preventRegression,fetchOfficialFundRecord} from './fidelity-source.mjs';
import {fetchClassCatalog} from './share-classes.mjs';
import {getMoneyDj} from './moneydj-client.mjs';
const app=await fs.readFile(new URL('./app-clean1204.js',import.meta.url),'utf8');
const codes=[...new Set([...app.matchAll(/auditedMetrics\("([A-Z0-9]+)"|verifiedPeer\("[^"]+","([A-Z0-9]+)"/g)].map(m=>m[1]||m[2]))];
const cache=new Map();let flight;
const portfolios=new Map();let portfolioFlight;
let officialFlight;
async function refreshOfficial(){
 if(officialFlight)return officialFlight;
 officialFlight=(async()=>{
  const queue=Object.keys(FIDELITY_FUNDS).filter(code=>!portfolios.get(code)||Date.now()-Date.parse(portfolios.get(code).attemptedAt||portfolios.get(code).checkedAt||0)>300000);
  await Promise.all(Array.from({length:3},async()=>{while(queue.length){const code=queue.shift();try{
   const record=preventRegression(portfolios.get(code),await fetchOfficialPortfolio(code));portfolios.set(code,{...record,status:'ok'});
  }catch(e){portfolios.set(code,{...portfolios.get(code),status:'error',attemptedAt:new Date().toISOString(),error:e.message});}}}));
 })().finally(()=>officialFlight=null);return officialFlight;
}
const due=record=>!record||Date.now()-Date.parse(record.attemptedAt||record.checkedAt||0)>(record.status==='error'?60000:300000);
let classCatalog;
async function refreshPortfolios(){
 if(portfolioFlight)return portfolioFlight;
 portfolioFlight=(async()=>{const queue=codes.filter(code=>!FIDELITY_FUNDS[code]&&due(portfolios.get(code)));await Promise.all(Array.from({length:3},async()=>{
  while(queue.length){const code=queue.shift();try{const record=FIDELITY_FUNDS[code]?preventRegression(portfolios.get(code),await fetchOfficialPortfolio(code)):await fetchPortfolio(code);portfolios.set(code,{...record,status:'ok'});}catch(e){portfolios.set(code,{...portfolios.get(code),status:'error',attemptedAt:new Date().toISOString(),error:e.message});}}
 }));})().finally(()=>portfolioFlight=null);
 return portfolioFlight;
}
const clean=t=>t.replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').trim();
const cells=t=>[...t.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m=>clean(m[1]));
const num=t=>/^[-+]?\d[\d,]*(\.\d+)?$/.test(t)?Number(t.replaceAll(',','')):null;
export function parse(html){
 const rows=[...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>cells(m[1]));
 const nav=rows.find(r=>/^\d{4}\/\d{2}\/\d{2}$/.test(r[0])&&num(r[1])>0);
 const row=rows.find(r=>r[0]==='單筆申購(原幣)');
 const header=rows.find(r=>r.includes('一年')&&r.includes('三年')&&r.length===(row||[]).length);
 if(!nav||!row||!header)throw Error('Source layout changed or missing data');
 return {asOf:nav[0],nav:num(nav[1]),y6m:num(row[header.indexOf('六個月')]),y1:num(row[header.indexOf('一年')]),y2:num(row[header.indexOf('二年')]),y3:num(row[header.indexOf('三年')])};
}
function rows(html){return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>cells(m[1]));}
function parseRisk(html){const rs=rows(html);const header=rs.find(r=>r.includes('一年')&&r.includes('三年'));const risk=rs.find(r=>r[0]==='標準差');const sharpe=rs.find(r=>r[0]==='Sharpe');if(!header||!risk||!sharpe)return {};return {risk:num(risk[header.indexOf('一年')]),sharpe:num(sharpe[header.indexOf('一年')]),riskDate:(header[0].match(/\d{2}\/\d{2}/)||[])[0]||null};}
function parseBasic(html){const rs=rows(html);const row=rs.find(r=>r[0]==='成立日期');const expenseRow=rs.find(r=>r[0]==='最高經理費(%)');return {inception:row&&/^\d{4}\/\d{2}\/\d{2}$/.test(row[1])?row[1]:null,expense:expenseRow?num(expenseRow[1]):null};}
const get=getMoneyDj;
async function fetchFund(code){const domestic=code.startsWith('AC');const base='https://www.moneydj.com/funddj/yp/';const url=`${base}${domestic?'yp012000':'yp012001'}.djhtm?a=${code}`;const [performance,risk,basic]=await Promise.all([get(url),get(`${base}wb07.djhtm?a=${code}`),get(`${base}${domestic?'yp011000':'yp011001'}.djhtm?a=${code}`)]);const data=parse(performance);const riskData=parseRisk(risk);let riskDate=null;if(riskData.riskDate){const year=Number(data.asOf.slice(0,4));riskDate=year+'/'+riskData.riskDate;if(riskDate>data.asOf)riskDate=(year-1)+'/'+riskData.riskDate;}return {...data,...riskData,...parseBasic(basic),riskDate,source:url,checkedAt:new Date().toISOString()};}
async function refresh(){if(flight)return flight;flight=(async()=>{let queue=codes.filter(code=>due(cache.get(code)));await Promise.all(Array.from({length:3},async()=>{while(queue.length){const code=queue.shift();try{const data=await fetchFund(code);const old=cache.get(code);if(old&&data.asOf<old.asOf)throw Error('Source date regressed');cache.set(code,{...data,status:'ok'});}catch(e){if(FIDELITY_FUNDS[code]){try{const official=await fetchOfficialFundRecord(code);cache.set(code,{...official,secondarySourceError:e.message});continue;}catch(officialError){}}cache.set(code,{...cache.get(code),status:'error',attemptedAt:new Date().toISOString(),error:e.message});}}}));})().finally(()=>flight=null);return flight;}
http.createServer(async(req,res)=>{res.setHeader('Access-Control-Allow-Origin','https://fidelity-sales-intelligence-tw.onrender.com');res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');if(req.url==='/health'){res.end(JSON.stringify({ok:true,count:codes.length}));return;}
 if(req.url==='/api/portfolios'){
  try{if(!portfolios.size||[...portfolios.values()].some(due))await refreshPortfolios();res.end(JSON.stringify({records:Object.fromEntries(portfolios)}));}catch(e){res.writeHead(503).end(JSON.stringify({error:e.message}));}return;
 }
 if(req.url==='/api/fidelity-portfolios'){
  try{await refreshOfficial();res.end(JSON.stringify({records:Object.fromEntries(Object.keys(FIDELITY_FUNDS).map(code=>[code,portfolios.get(code)]))}));}catch(e){res.writeHead(503).end(JSON.stringify({error:e.message}));}return;
 }
 if(req.url==='/api/classes'){
  try{if(!classCatalog||Date.now()-Date.parse(classCatalog.checkedAt)>3600000)classCatalog=await fetchClassCatalog();res.end(JSON.stringify(classCatalog));}catch(e){res.writeHead(503).end(JSON.stringify({error:e.message}));}return;
 }
 if(req.url!=='/api/funds'){res.writeHead(404).end('{}');return;}try{const old=[...cache.values()].some(due);if(!cache.size||old)await refresh();res.end(JSON.stringify({checkedAt:new Date().toISOString(),records:Object.fromEntries(cache),expected:codes.length}));}catch(e){res.writeHead(503).end(JSON.stringify({error:e.message}));}}).listen(process.env.PORT||3000);
setInterval(()=>refresh().catch(console.error),3600000).unref();
setInterval(()=>refreshPortfolios().catch(console.error),3600000).unref();
