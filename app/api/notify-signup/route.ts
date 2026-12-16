import { NextResponse } from "next/server"

// Emails the app owner when someone creates an account, so she can see who has
// signed up while accounts still live only on each person's device.
//
// Needs two Vercel environment variables (Production):
//   RESEND_API_KEY  - from resend.com (free plan)
//   NOTIFY_EMAIL    - where to send it; on Resend's free test sender this must
//                     be the email address of the Resend account
// If either is missing, this does nothing.

const DEMO_DOMAIN = "@demo.bookshelf.app"

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/[\r\n<>]/g, " ").trim().slice(0, max) : ""
}

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.NOTIFY_EMAIL
  if (!apiKey || !to) return NextResponse.json({ sent: false, reason: "not configured" })

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ sent: false }, { status: 400 })
  }

  const fullName = clean(body.fullName, 100) || "(no name)"
  const email = clean(body.email, 200)
  if (!email) return NextResponse.json({ sent: false }, { status: 400 })

  const isDemo = email.toLowerCase().endsWith(DEMO_DOMAIN)
  const when = new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "MyBookshelf <onboarding@resend.dev>",
      to: [to],
      subject: `New MyBookshelf account: ${fullName}${isDemo ? " (demo Google/Apple button)" : ""}`,
      text: `Someone just created a MyBookshelf account.\n\nName: ${fullName}\nEmail: ${email}\nWhen: ${when} (UTC)\n${
        isDemo ? "\nThis came from the demo Google/Apple button, so the name and email are placeholders.\n" : ""
      }\nTheir books stay on their own device; this email is the only copy of the sign-up.`,
    }),
  })

  return NextResponse.json({ sent: res.ok })
}
