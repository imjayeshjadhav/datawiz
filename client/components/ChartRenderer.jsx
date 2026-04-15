'use client';
import { memo, useMemo } from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  ScatterChart, Scatter, AreaChart, Area, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, Treemap as RTreemap,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  ComposedChart, ZAxis,
} from 'recharts';
import { CHART_PALETTE, COLORS } from '@/lib/tokens';

// Extended palette wraps around when a chart has more series than the
// core wiz palette. All colors live in lib/tokens.js.
const C = [
  ...CHART_PALETTE,
  '#F472B6', '#2DD4BF', '#F97316', '#06B6D4',
];
const tt = {
  background: 'rgba(12,18,32,0.92)',
  border: '1px solid rgba(129,140,248,0.25)',
  borderRadius: '12px',
  color: COLORS.text,
  fontSize: '12px',
  fontFamily: '"DM Sans"',
  boxShadow: '0 12px 40px rgba(0,0,0,0.45)',
  backdropFilter: 'blur(18px) saturate(180%)',
  padding: '10px 14px',
};
const ax = { fontSize: 12, fill: COLORS.muted, fontFamily: '"JetBrains Mono"' };
const gr = { strokeDasharray: '3 3', stroke: 'rgba(30,41,59,0.5)' };
const legendStyle = { fontSize: 12, fontFamily: '"DM Sans"', color: COLORS.textSecondary };

function BoxPlotShape({ data, height }) {
  if (!data?.length) return <div className="flex items-center justify-center h-32 t-body text-wiz-muted">No data</div>;
  const maxVal = Math.max(...data.map(d => d.max));
  const w = Math.min(50, Math.max(30, 400 / data.length));
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${data.length * (w + 20) + 40} ${height}`}>
      {data.map((d, i) => {
        const cx = 30 + i * (w + 20) + w / 2;
        const sc = (v) => height - 40 - ((v) / (maxVal || 1)) * (height - 60);
        return (<g key={i}><line x1={cx} y1={sc(d.min)} x2={cx} y2={sc(d.max)} stroke={COLORS.faint} strokeWidth="1" strokeDasharray="3 2"/><line x1={cx - w/4} y1={sc(d.min)} x2={cx + w/4} y2={sc(d.min)} stroke={COLORS.dim} strokeWidth="2"/><line x1={cx - w/4} y1={sc(d.max)} x2={cx + w/4} y2={sc(d.max)} stroke={COLORS.dim} strokeWidth="2"/><rect x={cx - w/2} y={sc(d.q3)} width={w} height={Math.max(1, sc(d.q1) - sc(d.q3))} fill={COLORS.accent} fillOpacity="0.25" stroke={COLORS.accent} strokeWidth="1.5" rx="4"/><line x1={cx - w/2} y1={sc(d.median)} x2={cx + w/2} y2={sc(d.median)} stroke={COLORS.accentLight} strokeWidth="2.5"/><text x={cx} y={height - 6} textAnchor="middle" fill={COLORS.muted} fontSize="12" fontFamily="JetBrains Mono">{d.category}</text></g>);
      })}
    </svg>
  );
}

function HeatmapChart({ data, height }) {
  if (!data?.length) return null;
  const xV = [...new Set(data.map(d => d.x))], yV = [...new Set(data.map(d => d.y))];
  const maxV = Math.max(...data.map(d => Math.abs(d.value)), 1);
  const cw = Math.max(40, Math.min(70, 500 / xV.length)), ch = Math.max(28, Math.min(40, (height - 50) / yV.length));
  return (
    <svg width="100%" height={Math.max(height, yV.length * ch + 60)} viewBox={`0 0 ${xV.length * cw + 100} ${yV.length * ch + 60}`}>
      {data.map((d, i) => { const xi = xV.indexOf(d.x), yi = yV.indexOf(d.y); const int = Math.abs(d.value) / maxV; return (<g key={i}><rect x={80 + xi * cw} y={10 + yi * ch} width={cw - 2} height={ch - 2} fill={`rgba(129,140,248,${0.08 + int * 0.85})`} rx="4"/><text x={80 + xi * cw + cw / 2} y={10 + yi * ch + ch / 2 + 4} textAnchor="middle" fill={int > 0.5 ? COLORS.text : COLORS.textSecondary} fontSize="12" fontFamily="JetBrains Mono">{d.value}</text></g>); })}
      {xV.map((v, i) => <text key={`x${i}`} x={80 + i * cw + cw / 2} y={yV.length * ch + 34} textAnchor="middle" fill={COLORS.muted} fontSize="11" fontFamily="JetBrains Mono">{v}</text>)}
      {yV.map((v, i) => <text key={`y${i}`} x={75} y={10 + i * ch + ch / 2 + 4} textAnchor="end" fill={COLORS.muted} fontSize="11" fontFamily="JetBrains Mono">{v}</text>)}
    </svg>
  );
}

function FunnelChart({ data, height }) {
  if (!data?.length) return null;
  const maxV = data[0]?.value || 1;
  const stepH = Math.min(50, (height - 20) / data.length);
  return (
    <svg width="100%" height={height} viewBox={`0 0 500 ${data.length * stepH + 20}`}>
      {data.map((d, i) => { const w = Math.max(60, (d.value / maxV) * 400); return (<g key={i}><rect x={(500 - w) / 2} y={i * stepH + 5} width={w} height={stepH - 6} fill={C[i % C.length]} fillOpacity="0.7" rx="6"/><text x={250} y={i * stepH + stepH / 2 + 5} textAnchor="middle" fill={COLORS.text} fontSize="13" fontWeight="600" fontFamily="DM Sans">{d.name}: {d.value}</text></g>); })}
    </svg>
  );
}

function ChartRenderer({ spec, chartData, stackKeys, height = 280 }) {
  const data = useMemo(() => chartData || [], [chartData]);
  if (!data.length) return <div className="flex items-center justify-center h-32 t-body text-wiz-muted">No data available</div>;
  const cm = { data, margin: { top: 12, right: 20, bottom: 28, left: 10 } };
  const xP = { tick: ax, angle: -30, textAnchor: 'end', height: 64, interval: 0, tickLine: false, axisLine: { stroke: 'rgba(30,41,59,0.4)' } };

  switch (spec.type) {
    case 'bar': return <ResponsiveContainer width="100%" height={height}><BarChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt} cursor={{fill:'rgba(129,140,248,0.04)'}}/><Bar dataKey={spec.y} radius={[6,6,0,0]} maxBarSize={44}>{data.map((_,i)=><Cell key={i} fill={C[i%C.length]} fillOpacity={0.8}/>)}</Bar></BarChart></ResponsiveContainer>;
    case 'horizontal_bar': return <ResponsiveContainer width="100%" height={height}><BarChart {...cm} layout="vertical"><CartesianGrid {...gr}/><XAxis type="number" tick={ax} tickLine={false} axisLine={false}/><YAxis dataKey={spec.x} type="category" tick={ax} width={100} tickLine={false}/><Tooltip contentStyle={tt}/><Bar dataKey={spec.y} radius={[0,6,6,0]} maxBarSize={26}>{data.map((_,i)=><Cell key={i} fill={C[i%C.length]} fillOpacity={0.8}/>)}</Bar></BarChart></ResponsiveContainer>;
    case 'grouped_bar': return <ResponsiveContainer width="100%" height={height}><BarChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Legend wrapperStyle={legendStyle}/><Bar dataKey={spec.y} fill={COLORS.accent} radius={[5,5,0,0]} fillOpacity={0.8}/>{spec.y2&&<Bar dataKey={spec.y2} fill={COLORS.emerald} radius={[5,5,0,0]} fillOpacity={0.8}/>}</BarChart></ResponsiveContainer>;
    case 'stacked_bar': return <ResponsiveContainer width="100%" height={height}><BarChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Legend wrapperStyle={legendStyle}/>{(stackKeys||[]).map((k,i)=><Bar key={k} dataKey={k} stackId="a" fill={C[i%C.length]} fillOpacity={0.8}/>)}</BarChart></ResponsiveContainer>;
    case 'line': return <ResponsiveContainer width="100%" height={height}><LineChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Line type="monotone" dataKey={spec.y} stroke={COLORS.accent} strokeWidth={2.5} dot={{fill:COLORS.accent,r:3,strokeWidth:0}} activeDot={{r:6,fill:COLORS.accentLight,stroke:COLORS.accent,strokeWidth:2}}/></LineChart></ResponsiveContainer>;
    case 'multi_line': return <ResponsiveContainer width="100%" height={height}><LineChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Legend wrapperStyle={legendStyle}/><Line type="monotone" dataKey={spec.y} stroke={COLORS.accent} strokeWidth={2.5} dot={{r:3}}/>{spec.y2&&<Line type="monotone" dataKey={spec.y2} stroke={COLORS.emerald} strokeWidth={2.5} dot={{r:3}}/>}</LineChart></ResponsiveContainer>;
    case 'area': return <ResponsiveContainer width="100%" height={height}><AreaChart {...cm}><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COLORS.accent} stopOpacity={0.3}/><stop offset="100%" stopColor={COLORS.accent} stopOpacity={0}/></linearGradient></defs><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Area type="monotone" dataKey={spec.y} stroke={COLORS.accent} fill="url(#ag)" strokeWidth={2}/></AreaChart></ResponsiveContainer>;
    case 'stacked_area': return <ResponsiveContainer width="100%" height={height}><AreaChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Legend wrapperStyle={legendStyle}/>{(stackKeys||[]).map((k,i)=><Area key={k} type="monotone" dataKey={k} stackId="1" stroke={C[i%C.length]} fill={C[i%C.length]} fillOpacity={0.3}/>)}</AreaChart></ResponsiveContainer>;
    case 'scatter': return <ResponsiveContainer width="100%" height={height}><ScatterChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} name={spec.x} tick={ax} type="number" tickLine={false} axisLine={{stroke:'rgba(30,41,59,0.4)'}}/><YAxis dataKey={spec.y} name={spec.y} tick={ax} type="number" tickLine={false} axisLine={false}/><Tooltip contentStyle={tt} cursor={{strokeDasharray:'3 3',stroke:COLORS.faint}}/><Scatter name="Data" fill={COLORS.accent} fillOpacity={0.65} r={5}/></ScatterChart></ResponsiveContainer>;
    case 'bubble': return <ResponsiveContainer width="100%" height={height}><ScatterChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} tick={ax} type="number" tickLine={false}/><YAxis dataKey={spec.y} tick={ax} type="number" tickLine={false} axisLine={false}/><ZAxis dataKey={spec.size} range={[40,400]}/><Tooltip contentStyle={tt}/><Scatter fill={COLORS.accent} fillOpacity={0.55}/></ScatterChart></ResponsiveContainer>;
    case 'pie': return <ResponsiveContainer width="100%" height={height}><PieChart><Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={height/3} stroke={COLORS.bg} strokeWidth={2} label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={{stroke:COLORS.dim}}>{data.map((_,i)=><Cell key={i} fill={C[i%C.length]}/>)}</Pie><Tooltip contentStyle={tt}/></PieChart></ResponsiveContainer>;
    case 'donut': return <ResponsiveContainer width="100%" height={height}><PieChart><Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={height/3} innerRadius={height/5} stroke={COLORS.bg} strokeWidth={2} label={({name,percent})=>`${name} ${(percent*100).toFixed(0)}%`} labelLine={{stroke:COLORS.dim}}>{data.map((_,i)=><Cell key={i} fill={C[i%C.length]}/>)}</Pie><Tooltip contentStyle={tt}/></PieChart></ResponsiveContainer>;
    case 'histogram': return <ResponsiveContainer width="100%" height={height}><BarChart data={data} margin={{top:12,right:20,bottom:24,left:10}}><CartesianGrid {...gr}/><XAxis dataKey="bin" tick={ax} angle={-30} textAnchor="end" height={56} tickLine={false}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Bar dataKey="count" radius={[5,5,0,0]}>{data.map((_,i)=><Cell key={i} fill={`rgba(129,140,248,${0.35+i/data.length*0.55})`}/>)}</Bar></BarChart></ResponsiveContainer>;
    case 'radar': return <ResponsiveContainer width="100%" height={height}><RadarChart data={data} cx="50%" cy="50%" outerRadius={height/3}><PolarGrid stroke="rgba(30,41,59,0.5)"/><PolarAngleAxis dataKey="metric" tick={{fontSize:12,fill:COLORS.textSecondary}}/><PolarRadiusAxis tick={{fontSize:11,fill:COLORS.dim}}/><Radar dataKey="normalized" stroke={COLORS.accent} fill={COLORS.accent} fillOpacity={0.2} strokeWidth={2}/><Tooltip contentStyle={tt}/></RadarChart></ResponsiveContainer>;
    case 'treemap': return <ResponsiveContainer width="100%" height={height}><RTreemap data={data} dataKey="value" nameKey="name" stroke={COLORS.bg} strokeWidth={2} content={({x,y,width:w,height:h,name,value,index})=>(<g><rect x={x} y={y} width={w} height={h} fill={C[(index||0)%C.length]} fillOpacity={0.7} rx={5}/>{w>50&&h>25&&<text x={x+w/2} y={y+h/2-6} textAnchor="middle" fill={COLORS.text} fontSize="12" fontWeight="600">{name}</text>}{w>40&&h>25&&<text x={x+w/2} y={y+h/2+12} textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize="11">{value}</text>}</g>)}/></ResponsiveContainer>;
    case 'combo': return <ResponsiveContainer width="100%" height={height}><ComposedChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey={spec.x} {...xP}/><YAxis yAxisId="left" tick={ax} tickLine={false} axisLine={false}/><YAxis yAxisId="right" orientation="right" tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Legend wrapperStyle={legendStyle}/><Bar yAxisId="left" dataKey={spec.y} fill={COLORS.accent} fillOpacity={0.65} radius={[5,5,0,0]} maxBarSize={38}/>{spec.y2&&<Line yAxisId="right" type="monotone" dataKey={spec.y2} stroke={COLORS.emerald} strokeWidth={2.5} dot={{r:3}}/>}</ComposedChart></ResponsiveContainer>;
    case 'waterfall': return <ResponsiveContainer width="100%" height={height}><BarChart {...cm}><CartesianGrid {...gr}/><XAxis dataKey="name" {...xP}/><YAxis tick={ax} tickLine={false} axisLine={false}/><Tooltip contentStyle={tt}/><Bar dataKey="start" stackId="a" fill="transparent"/><Bar dataKey="value" stackId="a" radius={[5,5,0,0]}>{data.map((d,i)=><Cell key={i} fill={d.isTotal?COLORS.sky:d.value>=0?COLORS.emerald:COLORS.rose} fillOpacity={0.8}/>)}</Bar></BarChart></ResponsiveContainer>;
    case 'box_plot': return <BoxPlotShape data={data} height={height}/>;
    case 'heatmap': return <HeatmapChart data={data} height={height}/>;
    case 'funnel': return <FunnelChart data={data} height={height}/>;
    default: return <div className="flex items-center justify-center h-32 t-body text-wiz-muted">Chart: {spec.type}</div>;
  }
}

export default memo(ChartRenderer);
