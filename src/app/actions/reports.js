'use server'

import { createClient } from '@/lib/supabase/server'
import { getTenantId } from '@/lib/tenant'

// Get all unique product types
export async function getProductTypes() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('product_type')
    .eq('tenant_id', tenantId)
    .order('product_type')

  if (error) {
    return { data: [], error: error.message }
  }

  const uniqueTypes = [...new Set(data.map(item => item.product_type))]
  return { data: uniqueTypes, error: null }
}

// Get companies with their product type (the report filters them by the chosen type)
export async function getCompanies() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('companies')
    .select('id, name, product_type')
    .eq('tenant_id', tenantId)
    .order('name')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get all grades (for MDF, Flexi products)
export async function getBoardGrades() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('grade, product_type')
    .eq('tenant_id', tenantId)
    .in('product_type', ['MDF', 'Flexi'])
    .not('grade', 'is', null)

  if (error) {
    return { data: [], error: error.message }
  }

  const uniqueGrades = [...new Set(data.map(item => item.grade))]
  return { data: uniqueGrades, error: null }
}

// Get Board companies (for reports)
export async function getBoardCompanies() {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('companies')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .eq('product_type', 'Board')
    .order('name')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get grades for a specific product type
export async function getGradesByType(productType) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('grade')
    .eq('tenant_id', tenantId)
    .eq('product_type', productType)
    .not('grade', 'is', null)

  if (error) {
    return { data: [], error: error.message }
  }

  const uniqueGrades = [...new Set(data.map(item => item.grade))]
  return { data: uniqueGrades, error: null }
}

// Get products by company (every product type except the grade-based MDF/Flexi)
export async function getProductsByCompany(companyId) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('id, grade, measurement, thickness')
    .eq('tenant_id', tenantId)
    .eq('company_id', companyId)
    .order('grade')
    .order('measurement')
    .order('thickness')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Get products by grade (for Board, MDF, Flexi)
export async function getProductsByGrade(grade) {
  const supabase = await createClient()
  const tenantId = await getTenantId()

  const { data, error } = await supabase
    .from('inventory')
    .select('id, measurement, thickness, product_type')
    .eq('tenant_id', tenantId)
    .eq('grade', grade)
    .order('measurement')

  if (error) {
    return { data: [], error: error.message }
  }

  return { data, error: null }
}

// Shared shape — server-side RPC `sales_report` returns flat rows; we shape them
// into the { challan: {...} } structure the existing UI expects.
function shapeReportRows(rows) {
  return (rows || []).map(r => ({
    id: r.id,
    description: r.description,
    quantity: r.quantity,
    rate: r.rate,
    amount: r.amount,
    challan: {
      challan_number: r.challan_number,
      date: r.challan_date,
      customer_name: r.customer_name,
    },
  }))
}

async function callSalesReport(params) {
  const supabase = await createClient()
  const tenantId = await getTenantId()
  const { data, error } = await supabase.rpc('sales_report', {
    p_tenant: tenantId,
    p_inventory_id: params.inventoryId || null,
    p_product_type: params.productType || null,
    p_company_id: params.companyId || null,
    p_grade: params.grade || null,
    p_start_date: params.startDate || null,
    p_end_date: params.endDate || null,
  })

  if (error) {
    return { data: [], totalQuantity: 0, totalRevenue: 0, error: error.message }
  }

  const totalQuantity = data.reduce((sum, row) => sum + (row.quantity || 0), 0)
  const totalRevenue = data.reduce((sum, row) => sum + (parseFloat(row.amount) || 0), 0)
  return { data: shapeReportRows(data), totalQuantity, totalRevenue, error: null }
}

// Get sales for a specific product
export async function getProductSales(inventoryId, startDate = null, endDate = null) {
  if (!inventoryId) {
    return { data: null, totalQuantity: 0, totalRevenue: 0, error: null }
  }
  return callSalesReport({ inventoryId, startDate, endDate })
}

// Get aggregated sales by product type
export async function getSalesByType(productType, startDate = null, endDate = null) {
  return callSalesReport({ productType, startDate, endDate })
}

// Get aggregated sales by company
export async function getSalesByCompany(companyId, startDate = null, endDate = null) {
  return callSalesReport({ companyId, startDate, endDate })
}

// Get aggregated sales by grade (for Board, MDF, Flexi)
export async function getSalesByBoardGrade(grade, startDate = null, endDate = null) {
  return callSalesReport({ grade, startDate, endDate })
}
