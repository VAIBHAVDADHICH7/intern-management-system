/**
 * Lightweight RFC-4180 CSV & TSV (Excel/Sheets paste) parser and exporter.
 */

export interface ParsedTable {
  headers: string[]
  rows: Record<string, string>[]
}

export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
}

function detectDelimiter(headerLine: string): ',' | '\t' {
  const tabCount = (headerLine.match(/\t/g) ?? []).length
  const commaCount = (headerLine.match(/,/g) ?? []).length
  return tabCount > commaCount ? '\t' : ','
}

function parseRows(text: string, delimiter: ',' | '\t'): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentField = ''
  let inQuotes = false

  const cleaned = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]
    const next = cleaned[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentField += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      currentRow.push(currentField.trim())
      currentField = ''
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField.trim())
      rows.push(currentRow)
      currentRow = []
      currentField = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField.trim())
      rows.push(currentRow)
      currentRow = []
      currentField = ''
    } else {
      currentField += ch
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim())
    rows.push(currentRow)
  }

  return rows.filter((row) => row.some((cell) => cell !== ''))
}

export function parseCsvOrTsv(input: string): ParsedTable {
  const trimmed = input.trim()
  if (!trimmed) {
    return { headers: [], rows: [] }
  }

  const firstLineEnd = trimmed.search(/\r?\n/)
  const headerSample =
    firstLineEnd === -1 ? trimmed : trimmed.slice(0, firstLineEnd)
  const delimiter = detectDelimiter(headerSample)
  const matrix = parseRows(trimmed, delimiter)

  if (matrix.length === 0) {
    return { headers: [], rows: [] }
  }

  const rawHeaders = matrix[0]
  const headers = rawHeaders.map(normalizeHeader)
  const rows = matrix.slice(1).map((cells) => {
    const record: Record<string, string> = {}
    headers.forEach((header, idx) => {
      if (!header) return
      record[header] = (cells[idx] ?? '').trim()
    })
    return record
  })

  return { headers, rows }
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ]
  const blob = new Blob([lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
