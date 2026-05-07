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
async function getProductConfig(supabase, tenantId, productType) {
  const { data } = await supabase
    .from('product_config')
    .select('measurements, thicknesses, grades')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .single()

  if (data) return data

  // Fallback to constants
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

// Generate all plywood inventory combinations for a company
export async function generateInventoryForCompany(companyId, tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const config = await getProductConfig(supabase, tenantId, 'Plywood')
  const combinations = []

  for (const measurement of config.measurements) {
    for (const thickness of config.thicknesses) {
      combinations.push({
        tenant_id: tenantId,
        product_type: 'Plywood',
        company_id: companyId,
        grade: null,
        measurement,
        thickness,
        quantity: 0,
        notes: null
      })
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

  revalidatePath('/dashboard/inventory')
  return { success: true, count: data?.length || 0 }
}

// Generate all board inventory combinations for a company
export async function generateInventoryForBoardCompany(companyId, tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const config = await getProductConfig(supabase, tenantId, 'Board')
  const combinations = []

  for (const measurement of config.measurements) {
    for (const thickness of config.thicknesses) {
      combinations.push({
        tenant_id: tenantId,
        product_type: 'Board',
        company_id: companyId,
        grade: null,
        measurement,
        thickness,
        quantity: 0,
        notes: null
      })
    }
  }

  if (combinations.length === 0) return { success: true, count: 0 }

  const { data, error } = await supabase
    .from('inventory')
    .insert(combinations)
    .select()

  if (error) {
    console.error('Error generating board inventory for company:', error)
    return { error: error.message }
  }

  revalidatePath('/dashboard/inventory')
  return { success: true, count: data?.length || 0 }
}

// Generate all MDF/Flexi combinations (one-time setup)
export async function generateAllNonPlywoodInventory(tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  const combinations = []

  // MDF combinations
  const mdfConfig = await getProductConfig(supabase, tenantId, 'MDF')
  for (const color of mdfConfig.grades) {
    for (const thickness of mdfConfig.thicknesses) {
      combinations.push({
        tenant_id: tenantId,
        product_type: 'MDF',
        company_id: null,
        grade: color,
        measurement: null,
        thickness,
        quantity: 0,
        notes: null
      })
    }
  }

  // Flexi combinations
  const flexiConfig = await getProductConfig(supabase, tenantId, 'Flexi')
  for (const type of flexiConfig.grades) {
    for (const thickness of flexiConfig.thicknesses) {
      combinations.push({
        tenant_id: tenantId,
        product_type: 'Flexi',
        company_id: null,
        grade: type,
        measurement: null,
        thickness,
        quantity: 0,
        notes: null
      })
    }
  }

  if (combinations.length === 0) return { success: true, count: 0 }

  const { data, error } = await supabase
    .from('inventory')
    .insert(combinations)
    .select()

  if (error) {
    console.error('Error generating non-plywood inventory:', error)
    return { error: error.message }
  }

  revalidatePath('/dashboard/inventory')
  return { success: true, count: data?.length || 0 }
}

// Initialize inventory system (call once per tenant)
export async function initializeInventory(tenantId = null) {
  const supabase = await createClient()
  if (!tenantId) tenantId = await getTenantId()

  // Get all companies for this tenant
  const { data: companies, error: companiesError } = await supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', tenantId)

  if (companiesError) {
    console.error('Error fetching companies:', companiesError)
    return { error: 'Failed to fetch companies: ' + companiesError.message }
  }

  let totalCreated = 0

  // Generate inventory for each company
  if (companies && companies.length > 0) {
    for (const company of companies) {
      let result
      if (company.product_type === 'Board') {
        result = await generateInventoryForBoardCompany(company.id, tenantId)
      } else {
        result = await generateInventoryForCompany(company.id, tenantId)
      }
      if (result.error) {
        return { error: `Failed for company ${company.name}: ${result.error}` }
      }
      totalCreated += result.count || 0
    }
  }

  // Generate MDF and Flexi inventory
  const nonPlywoodResult = await generateAllNonPlywoodInventory(tenantId)
  if (nonPlywoodResult.error) {
    return { error: 'Failed to generate MDF/Flexi: ' + nonPlywoodResult.error }
  }
  totalCreated += nonPlywoodResult.count || 0

  return { success: true, totalCreated }
}
