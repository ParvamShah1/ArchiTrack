import { redirect } from 'next/navigation'

// Screens only the new design has (a bookmark or the back button after
// switching): open the old design's dashboard instead of an error page.
export default function OnlyInNewDesign() {
  redirect('/dashboard')
}
