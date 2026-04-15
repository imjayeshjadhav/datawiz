/**
 * DataProcessor - AI Analysis + Data Cleaning Engine
 */
class DataProcessor {

  static detectColumnType(values) {
    const sample = values.filter(v => v !== null && v !== undefined && v !== '').slice(0, 200);
    if (sample.length === 0) return 'unknown';
    const numCount = sample.filter(v => !isNaN(Number(v)) && String(v).trim() !== '').length;
    if (numCount / sample.length > 0.8) return 'numeric';
    const datePatterns = [/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/, /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/, /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i];
    const dateCount = sample.filter(v => datePatterns.some(p => p.test(String(v)))).length;
    if (dateCount / sample.length > 0.6) return 'temporal';
    const unique = new Set(sample.map(String));
    if (unique.size / sample.length < 0.3 || unique.size <= 20) return 'categorical';
    return 'text';
  }

  static computeStats(values, type) {
    const clean = values.filter(v => v !== null && v !== undefined && v !== '');
    const nullCount = values.length - clean.length;
    const nullPct = Math.round((nullCount / values.length) * 10000) / 100;

    if (type === 'numeric') {
      const nums = clean.map(Number).filter(n => !isNaN(n));
      if (!nums.length) return { count: 0, nullCount, nullPercentage: nullPct };
      const sorted = [...nums].sort((a, b) => a - b);
      const sum = nums.reduce((a, b) => a + b, 0);
      const mean = sum / nums.length;
      const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
      const stdDev = Math.sqrt(variance);
      const median = sorted.length % 2 === 0 ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2 : sorted[Math.floor(sorted.length / 2)];
      const q1 = sorted[Math.floor(sorted.length * 0.25)];
      const q3 = sorted[Math.floor(sorted.length * 0.75)];
      const iqr = q3 - q1;
      const skew = stdDev === 0 ? 0 : nums.reduce((a, b) => a + ((b - mean) / stdDev) ** 3, 0) / nums.length;
      const lowerFence = q1 - 1.5 * iqr;
      const upperFence = q3 + 1.5 * iqr;
      const outlierCount = nums.filter(n => n < lowerFence || n > upperFence).length;
      const R = v => Math.round(v * 100) / 100;
      // Histogram bins
      const binCount = Math.min(Math.ceil(Math.sqrt(nums.length)), 20);
      const binWidth = (sorted[sorted.length - 1] - sorted[0]) / binCount || 1;
      const histogram = [];
      for (let i = 0; i < binCount; i++) {
        const s = sorted[0] + i * binWidth, e = s + binWidth;
        histogram.push({ bin: `${Math.round(s)}-${Math.round(e)}`, binStart: R(s), binEnd: R(e), count: nums.filter(n => n >= s && (i === binCount - 1 ? n <= e : n < e)).length });
      }
      return { count: nums.length, sum: R(sum), mean: R(mean), median: R(median), min: sorted[0], max: sorted[sorted.length - 1], range: R(sorted[sorted.length - 1] - sorted[0]), stdDev: R(stdDev), variance: R(variance), q1: R(q1), q3: R(q3), iqr: R(iqr), skewness: R(skew), outlierCount, lowerFence: R(lowerFence), upperFence: R(upperFence), histogram, nullCount, nullPercentage: nullPct };
    }

    if (type === 'categorical') {
      const freq = {};
      clean.forEach(v => { freq[String(v)] = (freq[String(v)] || 0) + 1; });
      const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]);
      return { count: clean.length, unique: Object.keys(freq).length, topCategories: sorted.slice(0, 15).map(([name, count]) => ({ name, count, percentage: Math.round((count / clean.length) * 10000) / 100 })), mode: sorted[0]?.[0] || null, modeFrequency: sorted[0]?.[1] || 0, nullCount, nullPercentage: nullPct };
    }

    if (type === 'temporal') {
      const dates = clean.map(v => new Date(v)).filter(d => !isNaN(d.getTime())).sort((a, b) => a - b);
      return { count: clean.length, earliest: dates[0]?.toISOString(), latest: dates[dates.length - 1]?.toISOString(), spanDays: dates.length >= 2 ? Math.round((dates[dates.length - 1] - dates[0]) / 86400000) : 0, unique: new Set(clean.map(String)).size, nullCount, nullPercentage: nullPct };
    }

    return { count: clean.length, unique: new Set(clean.map(String)).size, nullCount, nullPercentage: nullPct };
  }

  static computeCorrelations(data, numCols) {
    if (numCols.length < 2) return [];
    const results = [];
    for (let i = 0; i < numCols.length; i++) {
      for (let j = i + 1; j < numCols.length; j++) {
        const pairs = data.map(r => [Number(r[numCols[i]]), Number(r[numCols[j]])]).filter(([a, b]) => !isNaN(a) && !isNaN(b));
        if (pairs.length < 3) continue;
        const n = pairs.length;
        const sx = pairs.reduce((s, [x]) => s + x, 0), sy = pairs.reduce((s, [, y]) => s + y, 0);
        const sxy = pairs.reduce((s, [x, y]) => s + x * y, 0);
        const sx2 = pairs.reduce((s, [x]) => s + x * x, 0), sy2 = pairs.reduce((s, [, y]) => s + y * y, 0);
        const den = Math.sqrt((n * sx2 - sx ** 2) * (n * sy2 - sy ** 2));
        const r = den === 0 ? 0 : (n * sxy - sx * sy) / den;
        results.push({ column1: numCols[i], column2: numCols[j], correlation: Math.round(r * 1000) / 1000, strength: Math.abs(r) > 0.7 ? 'strong' : Math.abs(r) > 0.4 ? 'moderate' : 'weak' });
      }
    }
    return results.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }

  // ═══════════ DATA CLEANING ═══════════

  static detectIssues(data, columns) {
    const issues = [];
    const total = data.length;

    columns.forEach(col => {
      const vals = data.map(r => r[col.name]);
      const nulls = vals.filter(v => v === null || v === undefined || v === '').length;
      const nullPct = (nulls / total) * 100;

      // Missing values
      if (nulls > 0) {
        issues.push({ type: 'missing_values', column: col.name, severity: nullPct > 30 ? 'high' : nullPct > 10 ? 'medium' : 'low', count: nulls, percentage: Math.round(nullPct * 100) / 100, message: `${nulls} missing values (${Math.round(nullPct)}%)`, fixes: col.type === 'numeric' ? ['fill_mean', 'fill_median', 'fill_zero', 'drop_rows'] : ['fill_mode', 'fill_custom', 'drop_rows'] });
      }

      // Whitespace
      if (col.type === 'categorical' || col.type === 'text') {
        const clean = vals.filter(v => v != null && v !== '');
        const wsCount = clean.filter(v => String(v) !== String(v).trim()).length;
        if (wsCount > 0) issues.push({ type: 'whitespace', column: col.name, severity: 'low', count: wsCount, message: `${wsCount} values with extra whitespace`, fixes: ['trim_whitespace'] });

        // Inconsistent casing
        const map = {};
        clean.forEach(v => { const l = String(v).toLowerCase().trim(); if (!map[l]) map[l] = new Set(); map[l].add(String(v)); });
        const inconsistent = Object.entries(map).filter(([, s]) => s.size > 1);
        if (inconsistent.length > 0) {
          const example = [...inconsistent[0][1]].join(', ');
          issues.push({ type: 'inconsistent_casing', column: col.name, severity: 'medium', count: inconsistent.length, message: `${inconsistent.length} groups with mixed casing (e.g. ${example})`, fixes: ['lowercase', 'uppercase', 'titlecase'] });
        }
      }

      // Outliers
      if (col.type === 'numeric' && col.stats?.outlierCount > 0) {
        issues.push({ type: 'outliers', column: col.name, severity: col.stats.outlierCount > total * 0.1 ? 'high' : 'medium', count: col.stats.outlierCount, message: `${col.stats.outlierCount} outliers outside [${col.stats.lowerFence}, ${col.stats.upperFence}]`, fixes: ['cap_outliers', 'remove_outliers'] });
      }
    });

    // Duplicate rows
    const strs = data.map(r => JSON.stringify(r));
    const dupes = strs.length - new Set(strs).size;
    if (dupes > 0) {
      issues.push({ type: 'duplicate_rows', column: '_all_', severity: dupes > total * 0.1 ? 'high' : 'medium', count: dupes, message: `${dupes} fully duplicate rows`, fixes: ['remove_duplicate_rows'] });
    }

    return issues;
  }

  static applyCleaningOperation(data, columns, { action, column, params }) {
    let cleaned = data.map(r => ({ ...r }));
    let affected = 0;

    const isNull = v => v === null || v === undefined || v === '';

    switch (action) {
      case 'fill_mean': case 'fill_median': {
        const col = columns.find(c => c.name === column);
        const val = action === 'fill_mean' ? col?.stats?.mean : col?.stats?.median;
        if (val != null) cleaned.forEach(r => { if (isNull(r[column])) { r[column] = val; affected++; } });
        break;
      }
      case 'fill_mode': {
        const col = columns.find(c => c.name === column);
        if (col?.stats?.mode) cleaned.forEach(r => { if (isNull(r[column])) { r[column] = col.stats.mode; affected++; } });
        break;
      }
      case 'fill_zero': cleaned.forEach(r => { if (isNull(r[column])) { r[column] = 0; affected++; } }); break;
      case 'fill_custom': { const v = params?.value ?? ''; cleaned.forEach(r => { if (isNull(r[column])) { r[column] = v; affected++; } }); break; }
      case 'drop_rows': { const b = cleaned.length; cleaned = cleaned.filter(r => !isNull(r[column])); affected = b - cleaned.length; break; }
      case 'trim_whitespace': cleaned.forEach(r => { if (r[column] != null) { const t = String(r[column]).trim(); if (t !== String(r[column])) { r[column] = t; affected++; } } }); break;
      case 'lowercase': cleaned.forEach(r => { if (r[column] && r[column] !== '') { const l = String(r[column]).toLowerCase().trim(); if (l !== String(r[column])) { r[column] = l; affected++; } } }); break;
      case 'uppercase': cleaned.forEach(r => { if (r[column] && r[column] !== '') { const u = String(r[column]).toUpperCase().trim(); if (u !== String(r[column])) { r[column] = u; affected++; } } }); break;
      case 'titlecase': cleaned.forEach(r => { if (r[column] && r[column] !== '') { const t = String(r[column]).trim().replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.substr(1).toLowerCase()); if (t !== String(r[column])) { r[column] = t; affected++; } } }); break;
      case 'remove_duplicate_rows': { const seen = new Set(); const b = cleaned.length; cleaned = cleaned.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; }); affected = b - cleaned.length; break; }
      case 'cap_outliers': { const col = columns.find(c => c.name === column); if (col?.type === 'numeric') { const lo = col.stats.lowerFence, hi = col.stats.upperFence; cleaned.forEach(r => { const v = Number(r[column]); if (!isNaN(v)) { if (v < lo) { r[column] = lo; affected++; } else if (v > hi) { r[column] = hi; affected++; } } }); } break; }
      case 'remove_outliers': { const col = columns.find(c => c.name === column); if (col?.type === 'numeric') { const lo = col.stats.lowerFence, hi = col.stats.upperFence; const b = cleaned.length; cleaned = cleaned.filter(r => { const v = Number(r[column]); return isNaN(v) || (v >= lo && v <= hi); }); affected = b - cleaned.length; } break; }
      case 'drop_column': cleaned = cleaned.map(r => { const n = { ...r }; delete n[column]; return n; }); affected = data.length; break;
    }
    return { data: cleaned, affectedCount: affected, action, column };
  }

  static autoClean(data, columns) {
    let cleaned = data.map(r => ({ ...r }));
    const log = [];
    // 1. Remove duplicate rows
    const seen = new Set(); const b = cleaned.length;
    cleaned = cleaned.filter(r => { const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
    if (b > cleaned.length) log.push({ action: 'Remove duplicate rows', affected: b - cleaned.length });
    // 2. Trim whitespace
    columns.filter(c => c.type === 'categorical' || c.type === 'text').forEach(col => { let c = 0; cleaned.forEach(r => { if (r[col.name] != null) { const t = String(r[col.name]).trim(); if (t !== String(r[col.name])) { r[col.name] = t; c++; } } }); if (c) log.push({ action: `Trim whitespace in ${col.name}`, affected: c }); });
    // 3. Fill missing numeric with median
    columns.filter(c => c.type === 'numeric' && c.stats?.nullCount > 0).forEach(col => { let c = 0; cleaned.forEach(r => { if (r[col.name] === null || r[col.name] === undefined || r[col.name] === '') { r[col.name] = col.stats.median; c++; } }); if (c) log.push({ action: `Fill ${col.name} nulls with median (${col.stats.median})`, affected: c }); });
    // 4. Fill missing categorical with mode
    columns.filter(c => c.type === 'categorical' && c.stats?.nullCount > 0 && c.stats?.mode).forEach(col => { let c = 0; cleaned.forEach(r => { if (r[col.name] === null || r[col.name] === undefined || r[col.name] === '') { r[col.name] = col.stats.mode; c++; } }); if (c) log.push({ action: `Fill ${col.name} nulls with mode ("${col.stats.mode}")`, affected: c }); });
    // 5. Standardize casing
    columns.filter(c => c.type === 'categorical').forEach(col => { let c = 0; cleaned.forEach(r => { if (r[col.name] && r[col.name] !== '') { const t = String(r[col.name]).trim().replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.substr(1).toLowerCase()); if (t !== String(r[col.name])) { r[col.name] = t; c++; } } }); if (c) log.push({ action: `Standardize casing in ${col.name}`, affected: c }); });
    // 6. Cap numeric outliers at IQR fences (non-destructive — keeps row count)
    columns.filter(c => c.type === 'numeric' && c.stats?.outlierCount > 0).forEach(col => {
      const lo = col.stats.lowerFence, hi = col.stats.upperFence;
      if (lo == null || hi == null || !isFinite(lo) || !isFinite(hi) || lo === hi) return;
      let c = 0;
      cleaned.forEach(r => {
        const v = Number(r[col.name]);
        if (!isNaN(v)) {
          if (v < lo) { r[col.name] = lo; c++; }
          else if (v > hi) { r[col.name] = hi; c++; }
        }
      });
      if (c) log.push({ action: `Cap ${col.name} outliers to [${lo}, ${hi}]`, affected: c });
    });
    return { data: cleaned, log, originalCount: data.length, cleanedCount: cleaned.length };
  }

  static analyzeDataset(data) {
    if (!data || !data.length) return { error: 'Empty dataset' };
    const colNames = Object.keys(data[0]);
    const columns = colNames.map(name => { const values = data.map(r => r[name]); const type = this.detectColumnType(values); return { name, type, stats: this.computeStats(values, type) }; });
    const numCols = columns.filter(c => c.type === 'numeric').map(c => c.name);
    const correlations = this.computeCorrelations(data, numCols);
    const issues = this.detectIssues(data, columns);
    const totalCells = data.length * columns.length;
    const nullCells = columns.reduce((s, c) => s + (c.stats.nullCount || 0), 0);
    return { summary: { rows: data.length, columns: columns.length, numericColumns: columns.filter(c => c.type === 'numeric').length, categoricalColumns: columns.filter(c => c.type === 'categorical').length, temporalColumns: columns.filter(c => c.type === 'temporal').length, textColumns: columns.filter(c => c.type === 'text').length, qualityScore: Math.round(((totalCells - nullCells) / totalCells) * 100), totalIssues: issues.length, highSeverityIssues: issues.filter(i => i.severity === 'high').length }, columns, correlations, issues, preview: data.slice(0, 20) };
  }
}
export default DataProcessor;
