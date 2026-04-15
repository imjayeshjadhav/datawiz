// Shared in-memory dataset store (survives Next.js HMR in dev via globalThis).
const g = globalThis;
if (!g.__datawizDatasets) g.__datawizDatasets = new Map();
export const datasets = g.__datawizDatasets;
