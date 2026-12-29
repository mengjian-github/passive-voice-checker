import { DocPage } from "./DocPage";
import cookies from "@/content/cookies.json";

export default function CookiesPage() {
  return <DocPage copy={cookies as never} />;
}
