import fs from 'node:fs/promises';
import {fetchPortfolio} from './portfolio-source.mjs';
const app=await fs.readFile(new URL('./app-clean1204.js',import.meta.url),'utf8');
const codes=[...new Set([...app.matchAll(/auditedMetrics\("([A-Z0-9]+)"|verifiedPeer\("[^"]+","([A-Z0-9]+)"/g)].map(m=>m[1]||m[2]))];
const allocation={},holdings={},errors=[];
await Promise.all(Array.from({length:3},async()=>{const queue=codes;while(queue.length){const code=queue.shift();try{const record=await fetchPortfolio(code);allocation[code]=record;holdings[code]={holdings:record.holdings||[],holdingsDate:record.holdingsDate,checkedAt:record.checkedAt};}catch(e){errors.push({code,error:e.message});}}}));
await fs.writeFile(new URL('./allocation-data.js',import.meta.url),'window.FUND_ALLOCATION_DATA = '+JSON.stringify(allocation,null,2)+';\n');
await fs.writeFile(new URL('./holdings-data.js',import.meta.url),'window.FUND_HOLDINGS_DATA = '+JSON.stringify(holdings,null,2)+';\n');
console.log(JSON.stringify({updated:Object.keys(allocation).length,errors}));
