import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePortfolio} from './portfolio-source.mjs';
test('independent dates, sorted portfolios and percentage units',()=>{
 const html='<tr><td class=t100 colspan=2>基金投資分佈(依產業)</td></tr><div>資料日期：2026/10/31</div><tr><td>科技</td><td>50,000</td><td>20.5</td></tr><tr><td>金融</td><td>40,000</td><td>30.0</td></tr><tr><td class=t100 colspan=2>基金投資明細</td></tr><div>資料月份:2026/11</div><tr><td>A</td><td>4.2%</td></tr>';
 const result=parsePortfolio(html,'FTZF8');
 assert.equal(result.sectorDate,'2026/10/31');assert.equal(result.holdingsDate,'2026/11');
 assert.deepEqual(result.sectors,[{name:'金融',value:30},{name:'科技',value:20.5}]);
 assert.equal(result.holdings[0].value,4.2);assert.equal(result.regions,undefined);
});
test('domestic two-column holdings are sorted by weight, not shares or change',()=>{
 const html='<tr><td class=t100 colspan=8>基金投資明細</td></tr><div>資料月份：2026/11/30</div><tr><td>A</td><td>123</td><td>9.21</td><td>2.59%</td><td>B</td><td>366</td><td>3.97</td><td>-0.92%</td></tr>';
 const result=parsePortfolio(html,'ACFD02');assert.deepEqual(result.holdings,[{name:'A',value:9.21},{name:'B',value:3.97}]);
});
test('changed source layout fails closed',()=>assert.throws(()=>parsePortfolio('<html>Access Denied</html>','FTZF8')));
