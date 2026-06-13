'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'
import { revalidatePath } from 'next/cache'
import {
  PLYWOOD_MEASUREMENTS,
  PLYWOOD_THICKNESS,
  BOARD_MEASUREMENTS,
  BOARD_THICKNESS,
  MDF_COLORS,
  MDF_THICKNESS,
  FLEXI_TYPES,
  FLEXI_THICKNESS
} from '@/lib/constants'

// Get product config for a tenant, falling back to hardcoded constants
async function getProductConfigForType(supabase, tenantId, productType) {
  const { data } = await supabase
    .from('product_config')
    .select('measurements, thicknesses, grades')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .single()

  if (data) return data

  // Fallback to constants for default types
  switch (productType) {
    case 'Plywood':
      return { measurements: PLYWOOD_MEASUREMENTS, thicknesses: PLYWOOD_THICKNESS, grades: [] }
    case 'Board':
      return { measurements: BOARD_MEASUREMENTS, thicknesses: BOARD_THICKNESS, grades: [] }
    case 'MDF':
      return { measurements: [], thicknesses: MDF_THICKNESS, grades: MDF_COLORS }
    case 'Flexi':
      return { measurements: [], thicknesses: FLEXI_THICKNESS, grades: FLEXI_TYPES }
    default:
      return { measurements: [], thicknesses: [], grades: [] }
  }
}

// Generic: generate all inventory combinations for a company of any product type
export async function generateInventoryForCompany(companyId, productType, tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const config = await getProductConfigForType(supabase, tenantId, productType)
  const combinations = []

  const hasMeasurements = config.measurements && config.measurements.length > 0
  const hasGrades = config.grades && config.grades.length > 0
  const hasThicknesses = config.thicknesses && config.thicknesses.length > 0

  // Use [null] as placeholder when a dimension is empty so we still get combos
  const measurementList = hasMeasurements ? config.measurements : [null]
  const gradeList = hasGrades ? config.grades : [null]
  const thicknessList = hasThicknesses ? config.thicknesses : [null]

  // Need at least one configured dimension
  if (!hasMeasurements && !hasGrades && !hasThicknesses) {
    return { success: true, count: 0 }
  }

  for (const measurement of measurementList) {
    for (const grade of gradeList) {
      for (const thickness of thicknessList) {
        combinations.push({
          tenant_id: tenantId,
          product_type: productType,
          company_id: companyId,
          grade,
          measurement,
          thickness,
          quantity: 0,
          notes: null
        })
      }
    }
  }

  if (combinations.length === 0) return { success: true, count: 0 }

  const { data, error } = await supabase
    .from('inventory')
    .insert(combinations)
    .select()

  if (error) {
    console.error('Error generating inventory for company:', error)
    return { error: error.message }
  }

  // No revalidatePath here — this is called from both server actions (which
  // revalidate themselves) and from a render-time self-heal in the inventory
  // page (which can't call revalidatePath during render). Callers handle it.
  return { success: true, count: data?.length || 0 }
}

// Initialize inventory system (call once per tenant)
export async function initializeInventory(tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const { data: companies, error: companiesError } = await supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', tenantId)

  if (companiesError) {
    console.error('Error fetching companies:', companiesError)
    return { error: 'Failed to fetch companies: ' + companiesError.message }
  }

  let totalCreated = 0

  if (companies && companies.length > 0) {
    for (const company of companies) {
      const result = await generateInventoryForCompany(company.id, company.product_type, tenantId)
      if (result.error) {
        return { error: `Failed for company ${company.name}: ${result.error}` }
      }
      totalCreated += result.count || 0
    }
  }

  revalidatePath('/dashboard/inventory')
  return { success: true, totalCreated }
}
