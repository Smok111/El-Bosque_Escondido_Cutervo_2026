import { redirect } from "next/navigation";

export default function RetiredDailyMenu() {
  redirect("/dashboard?tab=menu");
}
