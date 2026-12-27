import { getNav } from '@/lib/nav-server'
import { SearchButton, canSearchShop } from '@/components/ui/hub'

/** Search in a report screen's header, on phones, for members who can search. */
export default async function PhoneSearch() {
  const { tabs } = await getNav()
  return canSearchShop(tabs) ? <span className="md:hidden"><SearchButton /></span> : null
}
