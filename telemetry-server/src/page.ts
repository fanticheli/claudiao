export const STATS_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>claudiao usage</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 760px; margin: 2rem auto; padding: 0 1rem; color: #1f2328; }
  h1 { font-size: 1.5rem; margin-bottom: .25rem; }
  h2 { font-size: 1.05rem; margin-top: 2rem; }
  p.note { color: #59636e; margin-top: 0; }
  .big { font-size: 2.5rem; font-weight: 600; }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  th, td { text-align: left; padding: .3rem .5rem; border-bottom: 1px solid #d1d9e0; }
  td.n, th.n { text-align: right; }
  @media (prefers-color-scheme: dark) { body { background: #0d1117; color: #e6edf3; } p.note { color: #9198a1; } th, td { border-color: #3d444d; } }
</style>
</head>
<body>
<h1>claudiao usage</h1>
<p class="note">Anonymous, opt-in telemetry. Only installs that chose to share are counted. <a href="https://github.com/fanticheli/claudiao/blob/main/TELEMETRY.md">What is collected</a></p>
<div><span class="big" id="active">…</span> active installs in the last <span id="window">30</span> days</div>
<div id="sections"></div>
<p class="note" id="generated"></p>
<script>
  const sections = [
    ['Weekly active installs', 'weeklyActiveInstalls', 'week', ['installs']],
    ['Versions', 'versions', 'value', ['installs']],
    ['Commands', 'commands', 'value', ['installs', 'events', 'errors']],
    ['Modules', 'modules', 'value', ['installs']],
    ['Platforms', 'platforms', 'value', ['installs']],
    ['Node.js', 'node', 'value', ['installs']],
  ];
  function cell(tag, text, numeric) {
    const element = document.createElement(tag);
    element.textContent = String(text);
    if (numeric) element.className = 'n';
    return element;
  }
  fetch('/v1/stats').then((response) => response.json()).then((stats) => {
    document.getElementById('active').textContent = stats.activeInstalls;
    document.getElementById('window').textContent = stats.windowDays;
    document.getElementById('generated').textContent = 'Updated ' + stats.generatedAt;
    const container = document.getElementById('sections');
    for (const [title, key, label, columns] of sections) {
      container.appendChild(cell('h2', title));
      const table = document.createElement('table');
      const head = document.createElement('tr');
      head.appendChild(cell('th', label === 'week' ? 'Week of' : ''));
      for (const column of columns) head.appendChild(cell('th', column, true));
      table.appendChild(head);
      for (const row of stats[key]) {
        const line = document.createElement('tr');
        line.appendChild(cell('td', row[label]));
        for (const column of columns) line.appendChild(cell('td', row[column] ?? 0, true));
        table.appendChild(line);
      }
      container.appendChild(table);
    }
  }).catch(() => {
    document.getElementById('active').textContent = '?';
  });
</script>
</body>
</html>
`;
