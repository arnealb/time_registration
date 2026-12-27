/** Semicolons and a byte order mark, so Belgian Excel opens it directly. */
export function toCsv(rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    let s = String(value);
    // Text that starts like a formula would be run by Excel.
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return "\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n") + "\r\n";
}
