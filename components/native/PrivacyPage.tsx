import { DocPage } from "./DocPage";
import privacy from "@/content/privacy.json";

export default function PrivacyPage() {
  return <DocPage copy={privacy as never} />;
}
