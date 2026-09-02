'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { setTenantCookie } from '@/lib/tenant'
import { redirect } from 'next/navigation'
import {
  PLYWOOD_MEASUREMENTS, PLYWOOD_THICKNESS,
  BOARD_MEASUREMENTS, BOARD_THICKNESS,
  MDF_COLORS, MDF_THICKNESS,
  FLEXI_TYPES, FLEXI_THICKNESS,
  DEFAULT_PANEL_CATEGORIES
} from '@/lib/constants'

export async function createTenantAndOnboard(formData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated' }
  }

  const serviceClient = createServiceClient()

  const name = formData.get('name')
  const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  const suffix = Math.random().toString(36).substring(2, 7)
  const slug = `${baseSlug}-${suffix}`

  // Upload logo if provided
  let logoUrl = null
  const logoFile = formData.get('logo')
  if (logoFile && logoFile.size > 0) {
    const ext = logoFile.name.split('.').pop().toLowerCase()
    const filePath = `${slug}-${Date.now()}.${ext}`

    const { data: uploadData, error: uploadError } = await serviceClient
      .storage
      .from('logos')
      .upload(filePath, logoFile, {
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) {
      console.error('Logo upload error:', uploadError)
    } else {
      const { data: urlData } = serviceClient
        .storage
        .from('logos')
        .getPublicUrl(uploadData.path)

      logoUrl = urlData.publicUrl
    }
  }

  // Create tenant
  const { data: tenant, error: tenantError } = await serviceClient
    .from('tenants')
    .insert([{
      name,
      slug,
      business_name: formData.get('business_name') || name,
      address: formData.get('address') || null,
      phone: formData.get('phone') || null,
      email: formData.get('email') || user.email,
      gstin: formData.get('gstin') || null,
      tagline: formData.get('tagline') || null,
      brand_color: formData.get('brand_color') || '#B01C1E',
      logo_url: logoUrl,
    }])
    .select()
    .single()

  if (tenantError) {
    return { error: tenantError.message }
  }

  // Create tenant member (owner)
  const { error: memberError } = await serviceClient
    .from('tenant_members')
    .insert([{
      tenant_id: tenant.id,
      user_id: user.id,
      email: user.email,
      role: 'owner',
    }])

  if (memberError) {
    return { error: memberError.message }
  }

  // Create default product types
  const defaultTypes = [
    { tenant_id: tenant.id, name: 'Plywood', slug: 'plywood', sort_order: 0 },
    { tenant_id: tenant.id, name: 'Board', slug: 'board', sort_order: 1 },
    { tenant_id: tenant.id, name: 'MDF', slug: 'mdf', sort_order: 2 },
    { tenant_id: tenant.id, name: 'Flexi', slug: 'flexi', sort_order: 3 },
  ]

  const { error: typesError } = await serviceClient
    .from('product_types')
    .insert(defaultTypes)

  if (typesError) {
    console.error('Error creating product types:', typesError)
  }

  // Create default product config
  const productConfigs = [
    {
      tenant_id: tenant.id,
      product_type: 'Plywood',
      measurements: PLYWOOD_MEASUREMENTS,
      thicknesses: PLYWOOD_THICKNESS,
      grades: [],
    },
    {
      tenant_id: tenant.id,
      product_type: 'Board',
      measurements: BOARD_MEASUREMENTS,
      thicknesses: BOARD_THICKNESS,
      grades: [],
    },
    {
      tenant_id: tenant.id,
      product_type: 'MDF',
      measurements: [],
      thicknesses: MDF_THICKNESS,
      grades: MDF_COLORS,
    },
    {
      tenant_id: tenant.id,
      product_type: 'Flexi',
      measurements: [],
      thicknesses: FLEXI_THICKNESS,
      grades: FLEXI_TYPES,
    },
  ]

  const { error: configError } = await serviceClient
    .from('product_config')
    .insert(productConfigs)

  if (configError) {
    console.error('Error creating product config:', configError)
  }

  // Create default Code to Code panel categories. These are ordinary rows —
  // the owner can add or delete any of them from Settings.
  const { error: categoriesError } = await serviceClient
    .from('panel_categories')
    .insert(DEFAULT_PANEL_CATEGORIES.map((name, index) => ({
      tenant_id: tenant.id,
      name,
      sort_order: index,
    })))

  if (categoriesError) {
    console.error('Error creating panel categories:', categoriesError)
  }

  // Every business starts with one warehouse. More can be added in Settings.
  const { error: warehouseError } = await serviceClient
    .from('warehouses')
    .insert([{ tenant_id: tenant.id, name: 'Main', is_default: true }])

  if (warehouseError) {
    console.error('Error creating default warehouse:', warehouseError)
  }

  // Inventory is no longer pre-seeded. All four product types use companies now,
  // so rows get generated per-company by `generateInventoryForCompany` when the
  // user creates their first company for that product type. Pre-creating
  // null-company rows would just leave invisible orphans on the inventory grid.

  await setTenantCookie(tenant.id)
  redirect('/dashboard')
}
