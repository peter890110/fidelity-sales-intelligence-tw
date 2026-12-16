import fs from 'node:fs/promises';

const app = await fs.readFile(new URL('./app-clean1204.js', import.meta.url), 'utf8');
const codes = [...new Set([...app.matchAll(/auditedMetrics\("([A-Z0-9]+)"|verifiedPeer\("[^"]+","([A-Z0-9]+)"/g)].map(match => match[1] || match[2]))];
const clean = text => text.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const cells = text => [...text.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(match => clean(match[1]));
const rows = html => [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(match => cells(match[1]));
const number = text => text && /^[-+]?\d[\d,]*(\.\d+)?$/.test(text) ? Number(text.replaceAll(',', '')) : null;

async function get(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(25000)});
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return new TextDecoder('big5').decode(await response.arrayBuffer());
}

async function fetchRecord(code) {
  const domestic = code.startsWith('AC');
  const base = 'https://www.moneydj.com/funddj/yp/';
  const source = `${base}${domestic ? 'yp012000' : 'yp012001'}.djhtm?a=${code}`;
  const [performance, risk, basic] = await Promise.all([
    get(source),
    get(`${base}wb07.djhtm?a=${code}`),
    get(`${base}${domestic ? 'yp011000' : 'yp011001'}.djhtm?a=${code}`)
  ]);
  const performanceRows = rows(performance);
  const nav = performanceRows.find(row => /^\d{4}\/\d{2}\/\d{2}$/.test(row[0]) && number(row[1]) > 0);
  const performanceRow = performanceRows.find(row => row[0] === '單筆申購(原幣)');
  const performanceHeader = performanceRows.find(row => row.includes('一年') && row.includes('三年') && row.length === performanceRow?.length);
  if (!nav || !performanceRow || !performanceHeader) throw new Error(`MoneyDJ performance layout changed for ${code}`);
  const riskRows = rows(risk);
  const riskHeader = riskRows.find(row => row.includes('一年') && row.includes('三年'));
  const riskRow = riskRows.find(row => row[0] === '標準差');
  const sharpeRow = riskRows.find(row => row[0] === 'Sharpe');
  const basicRow = rows(basic).find(row => row[0] === '成立日期');
  const expenseRow = rows(basic).find(row => row[0] === '最高經理費(%)');
  const riskMonthDay = riskHeader?.[0].match(/\d{2}\/\d{2}/)?.[0];
  let riskDate = riskMonthDay ? nav[0].slice(0,4)+'/'+riskMonthDay : null;
  if (riskDate && riskDate > nav[0]) riskDate = (Number(nav[0].slice(0,4))-1)+'/'+riskMonthDay;
  return {
    asOf: nav[0],
    nav: number(nav[1]),
    y6m: number(performanceRow[performanceHeader.indexOf('六個月')]),
    y1: number(performanceRow[performanceHeader.indexOf('一年')]),
    y2: number(performanceRow[performanceHeader.indexOf('二年')]),
    y3: number(performanceRow[performanceHeader.indexOf('三年')]),
    risk: riskHeader && riskRow ? number(riskRow[riskHeader.indexOf('一年')]) : null,
    sharpe: riskHeader && sharpeRow ? number(sharpeRow[riskHeader.indexOf('一年')]) : null,
    riskDate,
    expense: expenseRow ? number(expenseRow[1]) : null,
    inception: basicRow && /^\d{4}\/\d{2}\/\d{2}$/.test(basicRow[1]) ? basicRow[1] : null,
    source
  };
}

const records = {};
const queue = [...codes];
await Promise.all(Array.from({length: 4}, async () => {
  while (queue.length) {
    const code = queue.shift();
    records[code] = await fetchRecord(code);
  }
}));
const date = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date()).replaceAll('-', '/');
const payload = {auditRunDate: date, source: 'MoneyDJ', basis: '單筆申購（原幣）累積報酬', extraction: 'MoneyDJ 基金績效頁、風險分析頁與基本資料頁，由站內更新服務逐級別擷取', records};
await fs.writeFile(new URL('./performance-data.js', import.meta.url), `(function () {\n  "use strict";\n  window.FUND_PERFORMANCE_DATA = ${JSON.stringify(payload, null, 2)};\n}());\n`);
console.log(`Updated ${Object.keys(records).length} records through ${date}`);
