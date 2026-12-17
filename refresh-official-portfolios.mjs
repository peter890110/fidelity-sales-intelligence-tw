import {FIDELITY_FUNDS,fetchOfficialPortfolio} from './fidelity-source.mjs';
// Output a source snapshot for review; publishing remains an explicit step.
const records={};
for(const code of Object.keys(FIDELITY_FUNDS))records[code]=await fetchOfficialPortfolio(code);
console.log(JSON.stringify(records));
