// GST reference data and validation shared by the accounting module.
// State codes are the official GST codes — the first two digits of a GSTIN —
// and decide CGST+SGST (intra-state) vs IGST (inter-state) on invoices.

export const INDIAN_STATES = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
  { code: '97', name: 'Other Territory' },
]

// 22AAAAA0000A1Z5 → 2 digit state code, 10 char PAN, entity no, 'Z', checksum
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/

export function isValidGstin(value) {
  return GSTIN_RE.test(String(value || '').toUpperCase().trim())
}

export function isValidPan(value) {
  return PAN_RE.test(String(value || '').toUpperCase().trim())
}

export function stateCodeFromGstin(value) {
  const v = String(value || '').trim()
  if (!isValidGstin(v)) return null
  const code = v.slice(0, 2)
  return INDIAN_STATES.some(s => s.code === code) ? code : null
}

// PAN is embedded in a GSTIN (chars 3-12)
export function panFromGstin(value) {
  const v = String(value || '').toUpperCase().trim()
  return isValidGstin(v) ? v.slice(2, 12) : null
}

export function stateNameFromCode(code) {
  return INDIAN_STATES.find(s => s.code === String(code))?.name || null
}

/**
 * Validates the accounting-party fields of a customer/supplier.
 * Returns an error string, or null when valid.
 * Only called when the record is marked for the accounting module.
 */
export function validateAccountingParty({ firm_name, gstin, pan, address_line1, city, state_code, pincode }) {
  if (!firm_name?.trim()) return 'Firm name is required for accounting customers'
  if (!address_line1?.trim()) return 'Address is required for accounting customers'
  if (!city?.trim()) return 'City is required for accounting customers'
  if (!state_code) return 'State is required for accounting customers'
  if (!/^[0-9]{6}$/.test(String(pincode || '').trim())) return 'A valid 6-digit pincode is required'

  // Exactly one tax identifier per party: GSTIN (registered) or PAN (unregistered)
  const g = String(gstin || '').toUpperCase().trim()
  const p = String(pan || '').toUpperCase().trim()
  if (!g && !p) return 'A GSTIN or PAN is required for accounting customers'
  if (g && p) return 'Enter either a GSTIN or a PAN, not both'
  if (g && !isValidGstin(g)) return 'Invalid GSTIN format (e.g. 27AAAAA0000A1Z5)'
  if (p && !isValidPan(p)) return 'Invalid PAN format (e.g. AAAAA0000A)'
  if (g && stateCodeFromGstin(g) !== state_code) {
    return "GSTIN's state code does not match the selected state"
  }
  return null
}

// ---------------------------------------------------------------------------
// Units of measure (UQC codes used in GST returns)
// ---------------------------------------------------------------------------
export const GST_UNITS = [
  { code: 'NOS', label: 'NOS - Numbers' },
  { code: 'PCS', label: 'PCS - Pieces' },
  { code: 'SQF', label: 'SQF - Square Feet' },
  { code: 'SQM', label: 'SQM - Square Metres' },
  { code: 'CBM', label: 'CBM - Cubic Metres' },
  { code: 'CFT', label: 'CFT - Cubic Feet' },
  { code: 'MTR', label: 'MTR - Metres' },
  { code: 'RFT', label: 'RFT - Running Feet' },
  { code: 'KGS', label: 'KGS - Kilograms' },
  { code: 'LTR', label: 'LTR - Litres' },
  { code: 'BOX', label: 'BOX - Box' },
  { code: 'BAG', label: 'BAG - Bags' },
  { code: 'BDL', label: 'BDL - Bundles' },
  { code: 'SET', label: 'SET - Sets' },
  { code: 'ROL', label: 'ROL - Rolls' },
  { code: 'TUB', label: 'TUB - Tubes' },
  { code: 'OTH', label: 'OTH - Others' },
]

export const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28]

// ---------------------------------------------------------------------------
// Indian financial year: 1 Apr - 31 Mar, formatted '26-27'
// ---------------------------------------------------------------------------
export function financialYearOf(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date()
  const year = d.getFullYear()
  const startYear = d.getMonth() >= 3 ? year : year - 1   // month 3 = April
  const yy = (n) => String(n).slice(-2)
  return `${yy(startYear)}-${yy(startYear + 1)}`
}

// ---------------------------------------------------------------------------
// Amount in words, Indian numbering (lakh / crore) — for the invoice footer
// ---------------------------------------------------------------------------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
  'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function twoDigits(n) {
  if (n < 20) return ONES[n]
  const t = Math.floor(n / 10)
  const o = n % 10
  return TENS[t] + (o ? ' ' + ONES[o] : '')
}

function threeDigits(n) {
  const h = Math.floor(n / 100)
  const rest = n % 100
  let out = ''
  if (h) out += ONES[h] + ' Hundred'
  if (rest) out += (out ? ' ' : '') + twoDigits(rest)
  return out
}

// 1234567 -> "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven"
function indianWords(num) {
  if (num === 0) return 'Zero'
  const crore = Math.floor(num / 10000000)
  const lakh = Math.floor((num % 10000000) / 100000)
  const thousand = Math.floor((num % 100000) / 1000)
  const rest = num % 1000
  const parts = []
  if (crore) parts.push(`${indianWords(crore)} Crore`)
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`)
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`)
  if (rest) parts.push(threeDigits(rest))
  return parts.join(' ')
}

/** "INR Ninety Six Lakh Thirty Two Thousand Only" (Tally-style) */
export function amountInWords(amount) {
  const value = Math.abs(Number(amount) || 0)
  const rupees = Math.floor(value)
  const paise = Math.round((value - rupees) * 100)
  let out = `INR ${indianWords(rupees)}`
  if (paise > 0) out += ` and ${twoDigits(paise)} Paise`
  return out + ' Only'
}

// ---------------------------------------------------------------------------
// Tax computation
// ---------------------------------------------------------------------------
/** Inter-state (IGST) when the buyer's state differs from the seller's. */
export function isInterState(sellerStateCode, buyerStateCode) {
  if (!sellerStateCode || !buyerStateCode) return false
  return String(sellerStateCode) !== String(buyerStateCode)
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/**
 * Computes one invoice line. Returns taxable value and the tax split —
 * IGST when inter-state, otherwise CGST + SGST at half the rate each.
 */
export function computeInvoiceLine({ quantity, rate, discount_percent = 0, gst_rate = 0 }, igst = false) {
  const qty = parseFloat(quantity) || 0
  const price = parseFloat(rate) || 0
  const disc = parseFloat(discount_percent) || 0
  const gross = qty * price
  const taxable = round2(gross - (gross * disc) / 100)
  const tax = round2((taxable * (parseFloat(gst_rate) || 0)) / 100)

  return {
    taxable_value: taxable,
    cgst_amount: igst ? 0 : round2(tax / 2),
    sgst_amount: igst ? 0 : round2(tax / 2),
    igst_amount: igst ? tax : 0,
  }
}

/** Totals + the HSN/SAC summary rows the invoice footer table needs. */
export function summariseInvoice(lines, igst = false) {
  const totals = { taxable_value: 0, cgst_amount: 0, sgst_amount: 0, igst_amount: 0 }
  const byHsn = new Map()

  for (const line of lines) {
    const computed = computeInvoiceLine(line, igst)
    totals.taxable_value = round2(totals.taxable_value + computed.taxable_value)
    totals.cgst_amount = round2(totals.cgst_amount + computed.cgst_amount)
    totals.sgst_amount = round2(totals.sgst_amount + computed.sgst_amount)
    totals.igst_amount = round2(totals.igst_amount + computed.igst_amount)

    const key = `${line.hsn_sac}|${line.gst_rate}`
    const row = byHsn.get(key) || {
      hsn_sac: line.hsn_sac,
      gst_rate: Number(line.gst_rate) || 0,
      taxable_value: 0, cgst_amount: 0, sgst_amount: 0, igst_amount: 0,
    }
    row.taxable_value = round2(row.taxable_value + computed.taxable_value)
    row.cgst_amount = round2(row.cgst_amount + computed.cgst_amount)
    row.sgst_amount = round2(row.sgst_amount + computed.sgst_amount)
    row.igst_amount = round2(row.igst_amount + computed.igst_amount)
    byHsn.set(key, row)
  }

  const beforeRound = round2(
    totals.taxable_value + totals.cgst_amount + totals.sgst_amount + totals.igst_amount
  )
  const total_amount = Math.round(beforeRound)

  return {
    ...totals,
    hsn_summary: [...byHsn.values()],
    round_off: round2(total_amount - beforeRound),
    total_amount,
    total_tax: round2(totals.cgst_amount + totals.sgst_amount + totals.igst_amount),
  }
}

// ---------------------------------------------------------------------------
// Challan → invoice item merging
// ---------------------------------------------------------------------------
/**
 * Merges challan lines into invoice items.
 *
 * Same item at the SAME rate → one row with quantities added.
 * Same item at a DIFFERENT rate → kept as separate rows (a tax invoice cannot
 * average two agreed prices), and reported back so the UI can flag it.
 *
 * Returns { items, conflicts } where conflicts lists descriptions that ended up
 * on more than one row because their rates differed.
 */
export function mergeChallanItems(challanLines) {
  const norm = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const byKey = new Map()
  const ratesByDesc = new Map()

  for (const line of challanLines) {
    const desc = norm(line.description)
    const rate = Number(line.rate) || 0
    const unit = line.rate_unit === 'sqft' ? 'SQF'
      : line.rate_unit === 'cft' ? 'CFT'
      : line.rate_unit === 'rft' ? 'RFT'
      : 'NOS'
    const key = `${desc}|${rate}|${unit}`

    if (!ratesByDesc.has(desc)) ratesByDesc.set(desc, new Set())
    ratesByDesc.get(desc).add(rate)

    const existing = byKey.get(key)
    if (existing) {
      existing.quantity += Number(line.quantity) || 0
      existing.merged_from.push(line.id)
    } else {
      byKey.set(key, {
        description: String(line.description || '').trim(),
        quantity: Number(line.quantity) || 0,
        rate,
        unit,
        merged_from: [line.id],
      })
    }
  }

  const conflicts = [...ratesByDesc.entries()]
    .filter(([, rates]) => rates.size > 1)
    .map(([desc, rates]) => ({ description: desc, rates: [...rates].sort((a, b) => a - b) }))

  return { items: [...byKey.values()], conflicts }
}
