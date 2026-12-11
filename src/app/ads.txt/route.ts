import { adsTxtLine } from "@/lib/ads"

// Built once per deploy; the publisher ID is a build-time env var.
export const dynamic = "force-static"

export function GET() {
  const line = adsTxtLine()
  if (!line) return new Response("Not found\n", { status: 404 })
  return new Response(`${line}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  })
}
