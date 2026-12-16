import fs from 'node:fs/promises';
import {fetchClassCatalog} from './share-classes.mjs';
const catalog = await fetchClassCatalog();
await fs.writeFile(new URL('./share-class-data.js',import.meta.url),'window.FUND_CLASS_CATALOG = '+JSON.stringify(catalog,null,2)+';\n');
console.log('Catalog entries:',catalog.entries.length);
