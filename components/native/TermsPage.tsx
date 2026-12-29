import { DocPage } from "./DocPage";
import terms from "@/content/terms.json";

export default function TermsPage() {
  return <DocPage copy={terms as never} />;
}
