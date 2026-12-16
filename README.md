# fidelity-sales-intelligence-tw
Fidelity Sales Intelligence TW — verified fund data and competitor sales toolkit
# 2026-12-17 data audit

Production entry is `app-clean1204.js`, not the older `app.js` file

Portfolio sectors, countries and holdings now refresh from the exact MoneyDJ portfolio page through `/api/portfolios`, using independent disclosure dates, with the most recent fetched snapshot available if the source fails

Performance, risk and fee extraction is refreshed separately, a risk date is taken from its own source header rather than copied from the NAV date, update failures are visible rather than silently reported as live

The Taiwan Growth peer pool excludes ACNB47 because its global 5G mandate is not Taiwan equity, the library exposes the share classes in the MoneyDJ Taiwan catalog and direct class/performance links

Outstanding: non-default share-class peer mappings are not verified and are explicitly pending, the catalog is not a worldwide institutional-class universe, some MoneyDJ holdings disclosures remain older than their allocation disclosures and require issuer-factsheet cross-checks, market copy is editorially verified against the 2026-12-14 weekly report and 2027 outlook dated 2026-12-02 rather than an automated live news feed

Validation: `node --test portfolio-source.test.mjs`, browser smoke checks on library, Taiwan one-pager, sales lab and mobile comparison

