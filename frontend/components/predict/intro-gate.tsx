// 011 plan 4.1: the inline script that decides, before the page paints, whether the intro plays. A server component,
// so the script is only ever in the server HTML and runs during parsing, ahead of the overlay and the page.
import { introGateScript } from "@/lib/predict/intro";

export function IntroGate() {
  return <script dangerouslySetInnerHTML={{ __html: introGateScript() }} />;
}
