// Monta um instalador (stub + zip) juntando, sem recomprimir, as entradas de
// vários arquivos .zip já prontos (01.zip..20.zip). Cada entrada é copiada
// como está (cabeçalho local + dados comprimidos) para uma posição nova no
// arquivo final; só o índice central é reescrito, com os novos endereços.
//
// Formato ZIP: https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT

const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;

function concat(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// Lê as entradas do índice central de um zip pequeno (sem comentário).
function readEntries(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = buf.length - 22;
  while (eocd >= 0 && view.getUint32(eocd, true) !== SIG_EOCD) eocd--;
  if (eocd < 0) throw new Error("fim do índice central não encontrado");
  const numEntries = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);

  const entries = [];
  for (let i = 0; i < numEntries; i++) {
    if (view.getUint32(p, true) !== SIG_CENTRAL) {
      throw new Error("registro do índice central inválido");
    }
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const modTime = view.getUint16(p + 12, true);
    const modDate = view.getUint16(p + 14, true);
    const crc = view.getUint32(p + 16, true);
    const compSize = view.getUint32(p + 20, true);
    const uncompSize = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const intAttrs = view.getUint16(p + 36, true);
    const extAttrs = view.getUint32(p + 38, true);
    const localOffset = view.getUint32(p + 42, true);
    const nameBytes = buf.subarray(p + 46, p + 46 + nameLen);

    // cabeçalho local: pode ter nome/campo-extra de tamanho diferente do
    // registrado no índice central, então lemos o dele mesmo.
    const lFnLen = view.getUint16(localOffset + 26, true);
    const lExLen = view.getUint16(localOffset + 28, true);
    const blobStart = localOffset;
    const blobEnd = localOffset + 30 + lFnLen + lExLen + compSize;
    if (blobEnd > buf.length) throw new Error("entrada corrompida: " + new TextDecoder().decode(nameBytes));

    entries.push({
      flags, method, modTime, modDate, crc, compSize, uncompSize, intAttrs, extAttrs,
      nameBytes,
      blob: buf.subarray(blobStart, blobEnd),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function centralRecord(e, offset) {
  const h = new Uint8Array(46 + e.nameBytes.length);
  const v = new DataView(h.buffer);
  v.setUint32(0, SIG_CENTRAL, true);
  v.setUint16(4, 20, true);        // version made by
  v.setUint16(6, 20, true);        // version needed to extract
  v.setUint16(8, e.flags, true);
  v.setUint16(10, e.method, true);
  v.setUint16(12, e.modTime, true);
  v.setUint16(14, e.modDate, true);
  v.setUint32(16, e.crc, true);
  v.setUint32(20, e.compSize, true);
  v.setUint32(24, e.uncompSize, true);
  v.setUint16(28, e.nameBytes.length, true);
  v.setUint16(30, 0, true);        // campo extra: nenhum
  v.setUint16(32, 0, true);        // comentário: nenhum
  v.setUint16(34, 0, true);        // disco inicial
  v.setUint16(36, e.intAttrs, true);
  v.setUint32(38, e.extAttrs, true);
  v.setUint32(42, offset, true);
  h.set(e.nameBytes, 46);
  return h;
}

// buildInstaller(stub, zips) -> Uint8Array
// stub: Uint8Array do stub.exe
// zips: lista de Uint8Array, cada um um .zip de uma opção, na ordem desejada
export function buildInstaller(stub, zips) {
  const parts = [stub];
  let cursor = stub.length;
  const central = [];
  const seen = new Map(); // nome em minúsculas -> índice em central, p/ detectar duplicata

  for (const zipBuf of zips) {
    for (const e of readEntries(zipBuf)) {
      const name = new TextDecoder().decode(e.nameBytes);
      const key = name.toLowerCase();
      if (seen.has(key)) continue; // arquivo compartilhado entre opções, já incluído
      seen.set(key, true);
      parts.push(e.blob);
      central.push({ ...e, newOffset: cursor });
      cursor += e.blob.length;
    }
  }

  const cdStart = cursor;
  const cdParts = central.map((e) => centralRecord(e, e.newOffset));
  const cdBytes = concat(cdParts);
  cursor += cdBytes.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, SIG_EOCD, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, cdBytes.length, true);
  ev.setUint32(16, cdStart, true);

  parts.push(cdBytes, eocd);
  return concat(parts);
}
