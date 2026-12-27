// The single-file download must work without a module server or a network connection.
// Only named, single-line imports from this explicit list are permitted.
export const modules = [
  "connectors/sandbox.mjs",
  "agent/skills/ecn_bom_impact_trace/executor.mjs",
  "agent/skills/supplier_lot_containment/executor.mjs",
  "agent/skills/material_shortage_replan/executor.mjs",
  "agent/memory/lessons.mjs",
  "agent/runtime/ecn.mjs",
  "audit/f50.mjs",
  "evals/runner/checks.mjs",
  "ui/workbench/view.mjs",
  "ui/workbench/app.mjs"
];
export const output = 'ui/workbench/Site-Intelligence-Workbench.html';
export const golden = 'evals/golden/ecn_recovery_v1.yaml';
export function bundle(read) {
  const css=read('ui/workbench/workbench.css');
  const suite=JSON.parse(read(golden)).cases;
  const source=modules.map(file=>{
    const body=read(file).replace(/^import .*$/gm,'').replace(/^export \{.*$/gm,'').replace(/^export /gm,'');
    return '// '+file+'\n'+body;
  }).join('\n');
  if (/<\/script/i.test(source+JSON.stringify(suite)) || /<\/style/i.test(css)) throw Error('Unsafe inline content');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; object-src 'none'">
<title>Site Intelligence · Recovery Agent</title>
<style>${css}</style></head>
<body><div id="app"></div>
<dialog id="palette" aria-label="Commands">
<form method="dialog"><button>Close</button></form>
<label>Find a command<input id="search" type="search" autocomplete="off"></label><div id="matches"></div>
</dialog>
<script>
(function () {
'use strict';
const suite=${JSON.stringify(suite)};
${source}
})();
</script></body></html>
`;
}
