import { notFound } from "next/navigation"

// Unknown top-level addresses would otherwise get Next's bare default 404,
// which sits outside this layout (no header, no footer, no lang). Sending
// them through notFound() renders ../not-found.tsx inside the site instead.
export default function MissingPage() {
  notFound()
}
