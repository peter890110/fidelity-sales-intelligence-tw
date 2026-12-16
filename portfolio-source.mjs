// Source dates are independent for each section; never substitute the NAV date.
export const clean = text => text.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const cells = text => [...text.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => clean(m[1]));
const number = value => /^[-+]?\d[\d,]*(\.\d+)?%?$/.test(value || '') ? Number(value.replace(/[,%]/g, '')) : null;
export function parsePortfolio(html, code) {
  const result = {source:`https://www.moneydj.com/funddj/yp/yp01300${code.startsWith('AC') ? '0' : '1'}.djhtm?a=${code}`};
  const sections = html.split(/<tr[^>]*>\s*<td[^>]*class\s*=\s*["']?t100\b[^>]*>/i).slice(1);
  for (const section of sections) {
    const heading = clean(section.split('</td>')[0]);
    const key = /依區域/.test(heading) ? 'regions' : /依產業/.test(heading) ? 'sectors' : /投資明細/.test(heading) ? 'holdings' : null;
    if (!key) continue;
    const date = clean(section).match(/資料(?:日期|月份)[：:]\s*(\d{4}\/\d{2}(?:\/\d{2})?)/)?.[1];
    if (!date) continue;
    const data = [];
    for (const match of section.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const row = cells(match[1]);
      if (key === 'holdings' && row.length === 8) {
        for (const offset of [0,4]) {
          const value = number(row[offset+2]);
          if (value !== null && value >= 0 && value <= 100) data.push({name:row[offset],value});
        }
      } else if ((key === 'holdings' && row.length === 2) || (key !== 'holdings' && row.length === 3)) {
        const value = number(row.at(-1));
        if (value !== null && value >= 0 && value <= 100 && row[0] && number(row[0]) === null) data.push({name:row[0],value});
      }
    }
    result[key] = data.sort((a,b) => b.value-a.value).slice(0,key === 'regions' ? 3 : 5);
    result[key === 'regions' ? 'regionDate' : key === 'sectors' ? 'sectorDate' : 'holdingsDate'] = date;
  }
  if (!result.sectorDate && !result.regionDate && !result.holdingsDate) throw Error('Portfolio sections or disclosure dates not found');
  return result;
}
export async function fetchPortfolio(code) {
  const source = `https://www.moneydj.com/funddj/yp/yp01300${code.startsWith('AC') ? '0' : '1'}.djhtm?a=${code}`;
  const response = await fetch(source,{signal:AbortSignal.timeout(25000),cache:'no-store'});
  if (!response.ok) throw Error(`Portfolio HTTP ${response.status}`);
  return {...parsePortfolio(new TextDecoder('big5').decode(await response.arrayBuffer()),code),checkedAt:new Date().toISOString()};
}
