import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { format } from "date-fns";

export function reportMarkup({ startDate, endDate, metrics, totals, tasks, travelStatus }) {
  const period = format(startDate, "dd/MM/yyyy") + " – " + format(new Date(+endDate - 1), "dd/MM/yyyy");
  const sections = [
    ["Totals", "Metric", "Value", [...metrics, ["Travel source", travelStatus]]],
    ["By Category", "Category", "Minutes", totals.catRows.map(r => [r.name, r.mins])],
    ["By Location", "Location", "Minutes", totals.locRows.map(r => [r.name, r.mins])],
    ["Scheduled items", "Title", "Start", tasks.map(t => [t.title, t.start])],
  ];
  return renderToStaticMarkup(
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <title>{"Juno report " + format(startDate, "yyyy-MM-dd")}</title>
        <style>{`
          @page { size: A4; margin: 18mm; }
          body { font: 11pt Arial, sans-serif; color: #192338; margin: 0; }
          h1 { font-size: 22pt; margin: 0; }
          h2 { font-size: 14pt; margin: 7mm 0 2mm; break-after: avoid; }
          table { width: 100%; border-collapse: collapse; table-layout: fixed; }
          th, td { text-align: start; padding: 2mm; border-bottom: 1px solid #ddd; overflow-wrap: anywhere; }
          th:last-child, td:last-child { text-align: right; width: 30%; }
          thead { display: table-header-group; } tr { break-inside: avoid; }
        `}</style>
      </head>
      <body>
        <h1>Juno calendar report</h1><p>{period}</p>
        {sections.map(([section, label, unit, rows]) => {
          return <section key={section}><h2>{section}</h2>
            {rows.length ? <table><thead><tr><th>{label}</th>
              <th>{unit}</th></tr></thead>
              <tbody>{rows.map(([name, value], i) => <tr key={i}><td><bdi>{name}</bdi></td><td>{value}</td></tr>)}</tbody>
            </table> : <p>No entries in this range.</p>}
          </section>;
        })}
      </body>
    </html>
  );
}

export function exportReportPDF(report) {
  const frame = document.createElement("iframe");
  frame.title = "Print calendar report";
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
  frame.onload = () => {
    const page = frame.contentWindow;
    page.addEventListener("afterprint", () => frame.remove(), { once: true });
    page.focus();
    page.print();
  };
  frame.srcdoc = "<!doctype html>" + reportMarkup(report);
  document.body.appendChild(frame);
}

