/**
 * Generates aggregated chart data from a spec and raw dataset
 */
function generateChartData(spec, data, columns) {
  const { type, x, y, y2, aggregation, category, value, stack, size, metrics } = spec;

  if (['pie', 'donut', 'treemap', 'funnel'].includes(type)) {
    const cat = category || x, val = value || y;
    const agg = {};
    data.forEach(r => { const k = String(r[cat] || 'Unknown'); agg[k] = (agg[k] || 0) + (Number(r[val]) || 0); });
    const sorted = Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 12);
    if (type === 'funnel') return sorted.map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
    return sorted.map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
  }

  if (type === 'scatter' || type === 'bubble') {
    return data.map(r => {
      const pt = { [x]: Number(r[x]), [y]: Number(r[y]) };
      if (size) pt[size] = Math.abs(Number(r[size])) || 1;
      return pt;
    }).filter(r => !isNaN(r[x]) && !isNaN(r[y])).slice(0, 500);
  }

  if (type === 'histogram') {
    const col = columns.find(c => c.name === x);
    return col?.stats?.histogram || [];
  }

  if (type === 'radar') {
    const m = metrics || columns.filter(c => c.type === 'numeric').slice(0, 6).map(c => c.name);
    const means = m.map(name => {
      const vals = data.map(r => Number(r[name])).filter(n => !isNaN(n));
      return { metric: name, value: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : 0 };
    });
    const maxV = Math.max(...means.map(m => m.value), 1);
    return means.map(m => ({ ...m, normalized: Math.round((m.value / maxV) * 100) }));
  }

  if (type === 'box_plot') {
    return [...new Set(data.map(r => String(r[x] || 'Unknown')))].slice(0, 10).map(cat => {
      const vals = data.filter(r => String(r[x]) === cat).map(r => Number(r[y])).filter(n => !isNaN(n)).sort((a, b) => a - b);
      if (!vals.length) return { category: cat, min: 0, q1: 0, median: 0, q3: 0, max: 0 };
      return { category: cat, min: vals[0], q1: vals[Math.floor(vals.length * 0.25)], median: vals[Math.floor(vals.length * 0.5)], q3: vals[Math.floor(vals.length * 0.75)], max: vals[vals.length - 1] };
    });
  }

  if (type === 'heatmap') {
    const xVals = [...new Set(data.map(r => String(r[x])))].slice(0, 12);
    const yVals = [...new Set(data.map(r => String(r[y])))].slice(0, 12);
    const val = value || columns.find(c => c.type === 'numeric')?.name;
    const result = [];
    xVals.forEach(xv => yVals.forEach(yv => {
      const sum = data.filter(r => String(r[x]) === xv && String(r[y]) === yv).reduce((s, r) => s + (Number(r[val]) || 0), 0);
      result.push({ x: xv, y: yv, value: Math.round(sum * 100) / 100 });
    }));
    return result;
  }

  if (type === 'waterfall') {
    const agg = {};
    data.forEach(r => { const k = String(r[x] || 'Unknown'); agg[k] = (agg[k] || 0) + (Number(r[y]) || 0); });
    let running = 0;
    const result = Object.entries(agg).slice(0, 15).map(([name, val]) => {
      const item = { name, value: Math.round(val * 100) / 100, start: Math.round(running * 100) / 100 };
      running += val;
      item.end = Math.round(running * 100) / 100;
      return item;
    });
    result.push({ name: 'Total', value: Math.round(running * 100) / 100, start: 0, end: Math.round(running * 100) / 100, isTotal: true });
    return result;
  }

  // ─── Default: Bar, Line, Area, Grouped, Stacked, Multi-line, Combo, Horizontal ───
  if (stack) {
    const agg = {};
    data.forEach(r => {
      const k = String(r[x] || 'Unknown'), sk = String(r[stack] || 'Other');
      const key = `${k}||${sk}`;
      if (!agg[key]) agg[key] = { x: k, stack: sk, sum: 0 };
      agg[key].sum += Number(r[y]) || 0;
    });
    const xKeys = [...new Set(Object.values(agg).map(v => v.x))].slice(0, 20);
    const stackKeys = [...new Set(Object.values(agg).map(v => v.stack))].slice(0, 8);
    const result = xKeys.map(xk => {
      const row = { [x]: xk };
      stackKeys.forEach(sk => {
        const e = Object.values(agg).find(v => v.x === xk && v.stack === sk);
        row[sk] = e ? Math.round(e.sum * 100) / 100 : 0;
      });
      return row;
    });
    result._stackKeys = stackKeys;
    return result;
  }

  const agg = {};
  data.forEach(r => {
    const k = x === 'index' ? String(data.indexOf(r)) : String(r[x] || 'Unknown');
    if (!agg[k]) agg[k] = { [x]: k, _sum: 0, _sum2: 0, _count: 0, _vals: [] };
    const val = Number(r[y]) || 0;
    agg[k]._sum += val; agg[k]._count++; agg[k]._vals.push(val);
    if (y2) agg[k]._sum2 += Number(r[y2]) || 0;
  });

  return Object.values(agg).slice(0, 50).map(e => {
    let yVal;
    switch (aggregation) {
      case 'avg': yVal = e._sum / e._count; break;
      case 'count': yVal = e._count; break;
      case 'max': yVal = Math.max(...e._vals); break;
      case 'min': yVal = Math.min(...e._vals); break;
      default: yVal = e._sum;
    }
    const row = { [x]: e[x], [y]: Math.round(yVal * 100) / 100 };
    if (y2) row[y2] = Math.round((aggregation === 'avg' ? e._sum2 / e._count : e._sum2) * 100) / 100;
    return row;
  });
}

module.exports = { generateChartData };
