import { headers } from 'next/headers'
import { getNav } from '@/lib/nav-server'
import { SearchButton, canSearchShop } from '@/components/ui/hub'

/** The round search button in a screen's header, on phones, for members who can search. */
export default async function PhoneSearch() {
  const { tabs } = await getNav()
  if (!canSearchShop(tabs)) return null
  return <span className="md:hidden"><SearchButton /></span>
}

/** Phones never show the panel beside a list, so its data isn't loaded for them. */
export async function hasRoomForPanel() {
  return !/Mobi/i.test((await headers()).get('user-agent') || '')
}
