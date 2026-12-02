/** Leitura e escrita de WAV (PCM 16/24 bits e float 32) sem dependências. */
import { readFileSync, writeFileSync } from 'node:fs';

export type Estereo = { L: Float32Array; R: Float32Array; taxa: number };

export const lerWav = (caminho: string): Estereo => {
  const b = readFileSync(caminho);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') throw new Error(`não é WAV: ${caminho}`);
  let p = 12;
  let formato = 1, canais = 2, taxa = 48000, bits = 16;
  let dados: Buffer | null = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4);
    const tam = b.readUInt32LE(p + 4);
    if (id === 'fmt ') {
      formato = b.readUInt16LE(p + 8);
      canais = b.readUInt16LE(p + 10);
      taxa = b.readUInt32LE(p + 12);
      bits = b.readUInt16LE(p + 22);
      if (formato === 0xfffe) formato = b.readUInt16LE(p + 32); // WAVE_FORMAT_EXTENSIBLE
    } else if (id === 'data') {
      dados = b.subarray(p + 8, p + 8 + Math.min(tam, b.length - p - 8));
      break;
    }
    p += 8 + tam + (tam % 2);
  }
  if (!dados) throw new Error(`WAV sem dados: ${caminho}`);
  const bytes = bits / 8;
  const n = Math.floor(dados.length / (bytes * canais));
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < Math.min(canais, 2); c++) {
      const o = (i * canais + c) * bytes;
      let v: number;
      if (formato === 3 && bits === 32) v = dados.readFloatLE(o);
      else if (bits === 16) v = dados.readInt16LE(o) / 32768;
      else if (bits === 24) v = dados.readIntLE(o, 3) / 8388608;
      else if (bits === 32) v = dados.readInt32LE(o) / 2147483648;
      else throw new Error(`formato não suportado: ${bits} bits`);
      if (c === 0) L[i] = v;
      else R[i] = v;
    }
    if (canais === 1) R[i] = L[i];
  }
  return { L, R, taxa };
};

/** Escreve WAV estéreo. bits: 16, 24 ou 32 (float). */
export const escreverWav = (caminho: string, L: Float32Array, R: Float32Array, taxa: number, bits: 16 | 24 | 32 = 32): void => {
  const n = L.length;
  const bytes = bits / 8;
  const tamDados = n * 2 * bytes;
  const b = Buffer.alloc(44 + tamDados);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + tamDados, 4);
  b.write('WAVE', 8, 'ascii');
  b.write('fmt ', 12, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(bits === 32 ? 3 : 1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(taxa, 24);
  b.writeUInt32LE(taxa * 2 * bytes, 28);
  b.writeUInt16LE(2 * bytes, 32);
  b.writeUInt16LE(bits, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(tamDados, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (const v of [L[i], R[i]]) {
      if (bits === 32) b.writeFloatLE(v, o);
      else if (bits === 16) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), o);
      else b.writeIntLE(Math.max(-8388608, Math.min(8388607, Math.round(v * 8388607))), o, 3);
      o += bytes;
    }
  }
  writeFileSync(caminho, b);
};
