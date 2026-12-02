// Builds a ZIP file in memory, using only Node built-ins.
// Usage: const zip = createZipWriter(); zip.addFile({ name, data }); const buf = zip.finish();

import zlib from "zlib";

// --- ZIP file format numbers (see the PKWARE ZIP "APPNOTE" spec) ---
// Each record starts with a fixed 4-byte signature.
const ZIP_LOCAL_HEADER_SIGNATURE = 0x04034b50;
const ZIP_CENTRAL_DIR_SIGNATURE = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIR_SIGNATURE = 0x06054b50;
// Size in bytes of each record, without the file name.
const ZIP_LOCAL_HEADER_SIZE = 30;
const ZIP_CENTRAL_DIR_HEADER_SIZE = 46;
const ZIP_END_OF_CENTRAL_DIR_SIZE = 22;
// ZIP version 2.0: the lowest version that supports deflate.
const ZIP_VERSION = 20;
// Compression method 8 = deflate.
const ZIP_METHOD_DEFLATE = 8;
// ZIP (MS-DOS) dates count years from 1980.
const DOS_EPOCH_YEAR = 1980;
// Standard CRC-32 polynomial (reversed form), used by ZIP.
const CRC32_POLYNOMIAL = 0xedb88320;

export interface ZipWriter {
  addFile(input: { name: string; data: Buffer }): void;
  finish(): Buffer;
}

export function createZipWriter(): ZipWriter {
  const chunks: Buffer[] = [];
  const centralDir: Buffer[] = [];
  let offset = 0;
  let fileCount = 0;

  return {
    addFile({ name, data: fileData }) {
      const compressed = zlib.deflateRawSync(fileData);
      const crc = crc32(fileData);
      const nameBytes = Buffer.from(name, "utf8");
      const now = new Date();
      const dosDate = ((now.getFullYear() - DOS_EPOCH_YEAR) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
      const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);

      const localHeader = Buffer.alloc(ZIP_LOCAL_HEADER_SIZE + nameBytes.length);
      localHeader.writeUInt32LE(ZIP_LOCAL_HEADER_SIGNATURE, 0);
      localHeader.writeUInt16LE(ZIP_VERSION, 4);
      localHeader.writeUInt16LE(0, 6);
      localHeader.writeUInt16LE(ZIP_METHOD_DEFLATE, 8);
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(compressed.length, 18);
      localHeader.writeUInt32LE(fileData.length, 22);
      localHeader.writeUInt16LE(nameBytes.length, 26);
      localHeader.writeUInt16LE(0, 28);
      nameBytes.copy(localHeader, ZIP_LOCAL_HEADER_SIZE);

      const cdEntry = Buffer.alloc(ZIP_CENTRAL_DIR_HEADER_SIZE + nameBytes.length);
      cdEntry.writeUInt32LE(ZIP_CENTRAL_DIR_SIGNATURE, 0);
      cdEntry.writeUInt16LE(ZIP_VERSION, 4);
      cdEntry.writeUInt16LE(ZIP_VERSION, 6);
      cdEntry.writeUInt16LE(0, 8);
      cdEntry.writeUInt16LE(ZIP_METHOD_DEFLATE, 10);
      cdEntry.writeUInt16LE(dosTime, 12);
      cdEntry.writeUInt16LE(dosDate, 14);
      cdEntry.writeUInt32LE(crc, 16);
      cdEntry.writeUInt32LE(compressed.length, 20);
      cdEntry.writeUInt32LE(fileData.length, 24);
      cdEntry.writeUInt16LE(nameBytes.length, 28);
      cdEntry.writeUInt16LE(0, 30);
      cdEntry.writeUInt16LE(0, 32);
      cdEntry.writeUInt16LE(0, 34);
      cdEntry.writeUInt16LE(0, 36);
      cdEntry.writeUInt32LE(0, 38);
      cdEntry.writeUInt32LE(offset, 42);
      nameBytes.copy(cdEntry, ZIP_CENTRAL_DIR_HEADER_SIZE);

      chunks.push(localHeader, compressed);
      centralDir.push(cdEntry);
      offset += localHeader.length + compressed.length;
      fileCount += 1;
    },

    finish() {
      const cdSize = centralDir.reduce((s, b) => s + b.length, 0);
      const eocd = Buffer.alloc(ZIP_END_OF_CENTRAL_DIR_SIZE);
      eocd.writeUInt32LE(ZIP_END_OF_CENTRAL_DIR_SIGNATURE, 0);
      eocd.writeUInt16LE(0, 4);
      eocd.writeUInt16LE(0, 6);
      eocd.writeUInt16LE(fileCount, 8);
      eocd.writeUInt16LE(fileCount, 10);
      eocd.writeUInt32LE(cdSize, 12);
      eocd.writeUInt32LE(offset, 16);
      eocd.writeUInt16LE(0, 20);

      return Buffer.concat([...chunks, ...centralDir, eocd]);
    },
  };
}

// CRC-32 using only Node built-ins
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ CRC32_POLYNOMIAL : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
