import { useMemo, useState } from "react";
import Icon from "./Icon";
import Pagination from "./Pagination";
import useUrlQuery from "./useUrlQuery";

const FILTER_KEYS = ["status","category","role","payment","settlement","type","state","stage","risk","method","range","period","date"];
// Column header text: a column may be a plain string or { key, label }.
// An empty label (e.g. an actions column) must render nothing, not the object.
const headerOf = c => typeof c === "string" ? c : (c.label ?? "");
const labelFor = key => key ? key.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase()) : "Filter";
const csvCell = value => `"${String(value ?? "").replace(/"/g,'""')}"`;
const plainValue = (row,col) => {
  const value = row?.[col.key];
  if (value == null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

// The one table of the dashboards: search, filter, CSV, pagination, empty and
// loading states. On phones each row becomes a labelled card (dashboard.css).
export default function SmartTable({ columns, rows=[], rowKey, pageSize=6, searchPlaceholder="Search…", empty="No records found.", actions, enableTools=true, exportName="mvec-records", loading=false }) {
  const [q,setQ]=useState("");
  const [page,setPage]=useState(1);
  useUrlQuery(v=>{setQ(v);setPage(1)});
  const filterKey=useMemo(()=>FILTER_KEYS.find(key=>rows.some(row=>row?.[key]!==undefined && row?.[key]!==null && String(row[key]).trim()!=="")),[rows]);
  const filterOptions=useMemo(()=>filterKey?[...new Set(rows.map(row=>String(row?.[filterKey]??"")).filter(Boolean))].sort():[],[rows,filterKey]);
  const [filterValue,setFilterValue]=useState("");
  const filtered=useMemo(()=>rows.filter(row=>{
    const matchesSearch=JSON.stringify(row).toLowerCase().includes(q.toLowerCase());
    const matchesFilter=!filterValue || !filterKey || String(row?.[filterKey]??"")===filterValue;
    return matchesSearch && matchesFilter;
  }),[rows,q,filterKey,filterValue]);
  const totalPages=Math.max(1,Math.ceil(filtered.length/pageSize));
  const current=Math.min(page,totalPages);
  const shown=filtered.slice((current-1)*pageSize,current*pageSize);
  const changeSearch=e=>{setQ(e.target.value);setPage(1)};
  const exportCsv=()=>{
    const header=columns.map(c=>csvCell(headerOf(c)||c.key||"")).join(",");
    const body=filtered.map(row=>columns.map(c=>csvCell(plainValue(row,c))).join(",")).join("\n");
    const blob=new Blob(["\uFEFF"+header+"\n"+body],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob); const a=document.createElement("a");
    a.href=url; a.download=`${exportName}-${new Date().toISOString().slice(0,10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const narrowed=Boolean(q||filterValue);
  const clear=()=>{setQ("");setFilterValue("");setPage(1)};
  const span=columns.length+(actions?1:0);
  return <>
    {enableTools&&<div className="smart-table-tools">
      <div className="dash-filter"><Icon name="search" size={16}/><input value={q} onChange={changeSearch} placeholder={searchPlaceholder} aria-label={searchPlaceholder}/></div>
      {filterKey&&<select className="table-filter-select" value={filterValue} onChange={e=>{setFilterValue(e.target.value);setPage(1)}} aria-label={`Filter by ${labelFor(filterKey)}`}><option value="">All {labelFor(filterKey).toLowerCase()}</option>{filterOptions.map(v=><option key={v} value={v}>{v}</option>)}</select>}
      <button type="button" className="filter-btn table-export-btn" onClick={exportCsv} disabled={!filtered.length}>Export CSV</button>
      <span className="table-count">{filtered.length} {filtered.length === 1 ? "record" : "records"}</span>
    </div>}
    <div className="table-scroll">
      <table className="smart-table is-stackable" aria-busy={loading}>
        <colgroup>{columns.map(c=><col key={c.key||c} />)}{actions&&<col />}</colgroup>
        <thead><tr>{columns.map(c=><th key={c.key||c}>{headerOf(c)}</th>)}{actions&&<th>Actions</th>}</tr></thead>
        <tbody>
          {loading ? [0,1,2].map(n=><tr key={n} className="table-loading"><td colSpan={span}><span className="dash-skel"/></td></tr>)
          : shown.length ? shown.map((row,index)=><tr key={rowKey?rowKey(row,index):index}>{columns.map(c=><td key={c.key||c} data-label={headerOf(c)}><div className="cell">{c.render?c.render(row):row[c.key]}</div></td>)}{actions&&<td className="row-actions" data-label="">{actions(row)}</td>}</tr>)
          : <tr><td className="table-empty" colSpan={span}>{narrowed&&rows.length ? <><span>No records match your search.</span> <button type="button" className="text-btn" onClick={clear}>Clear</button></> : empty}</td></tr>}
        </tbody>
      </table>
    </div>
    <Pagination page={current} setPage={setPage} total={filtered.length} perPage={pageSize}/>
  </>;
}
