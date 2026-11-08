import type { PropsWithChildren } from "react";
import { MobileProvider } from "./platform/state";
import "./ui/base.scss";

export default function App({ children }: PropsWithChildren) {
  return <MobileProvider>{children}</MobileProvider>;
}
