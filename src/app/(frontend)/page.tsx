import BothSidesApp from "./BothSidesApp"
import { listRecentCases } from "@/lib/cases"

// Static page; the Cases and BusinessProfiles hooks revalidate "/" on change.
export default async function HomePage() {
  const serverCases = await listRecentCases()
  return <BothSidesApp serverCases={serverCases} />
}
