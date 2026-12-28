// Conversions between base64 data URLs and raw bytes.

export function dataUrlToBytes(dataUrl) {
  const match = /^data:([^;,]*)(?:;[^;,]+)*;base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { mime: match[1] || 'application/octet-stream', bytes };
}

export function bytesToDataUrl(bytes, mime) {
  // Chunked: spreading a multi-MB array into fromCharCode overflows the stack.
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}
