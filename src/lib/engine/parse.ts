import Papa from 'papaparse';
import type { Row } from './analyze';

export interface ParsedCsv {
  headers: string[];
  rows: Row[];
  errors: string[];
}

/** Lê um CSV (vírgula ou ponto e vírgula, detectado automaticamente). */
export function parseCsv(text: string): ParsedCsv {
  const clean = text.replace(/^﻿/, '');
  const result = Papa.parse<Row>(clean, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.replace(/^﻿/, '').trim(),
  });
  const errors = result.errors
    .filter((e) => e.type !== 'Delimiter')
    .slice(0, 5)
    .map((e) => (e.row !== undefined ? `Linha ${e.row + 2}: ${e.message}` : e.message));
  return { headers: result.meta.fields ?? [], rows: result.data, errors };
}

/** Lê o arquivo no navegador tentando UTF-8 e, se houver caracteres inválidos, Windows-1252. */
export async function readFileText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('�')) return utf8;
  return new TextDecoder('windows-1252').decode(buf);
}
