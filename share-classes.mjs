const lists = ['WFundlistJS','WtFundlistJS'];
export async function fetchClassCatalog() {
  const entries = [];
  for (const list of lists) {
    const response = await fetch(`https://www.moneydj.com/funddj/js/${list}.djjs`,{signal:AbortSignal.timeout(25000),cache:'no-store'});
    if (!response.ok) throw Error(`Catalog HTTP ${response.status}`);
    const text = new TextDecoder('big5').decode(await response.arrayBuffer());
    const raw = text.match(/var g_[WT]FundList\s*=\s*'([^']+)'/)?.[1];
    if (!raw) throw Error('Class catalog format changed');
    for (const item of raw.split(/[!;]/)) {
      const index = item.indexOf(',');
      const code = item.slice(0,index),name = item.slice(index+1);
      if (/^(?:FT[A-Z0-9]+|ACFD\d+)$/.test(code)) entries.push({code,name,source:`https://www.moneydj.com/funddj/yp/yp01100${code.startsWith('AC')?'0':'1'}.djhtm?a=${code}`});
    }
  }
  return {checkedAt:new Date().toISOString(),scope:'MoneyDJ 台灣境內外基金清單',entries};
}
