import { redirect } from "next/navigation"

// My reading is now a view inside the main page.
export default function MyReadingPage() {
  redirect("/?view=my-reading")
}
