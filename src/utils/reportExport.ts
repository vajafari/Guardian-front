/**
 * Report Print/Excel actions are Bearer-token GET endpoints returning raw HTML/a file — a plain
 * <a href> can't carry the auth header, so the caller must fetch via httpClient (responseType
 * 'text'/'blob') and hand the result to one of these. Reusable for every report's Print/Excel
 * action, not just Annual's.
 */

export function openPrintView(html: string): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
