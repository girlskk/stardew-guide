import { loadProcessingPayload } from "../../data";
import { ProcessingPage } from "../../screen";

export default function AnimalProcessingPage() {
  return <ProcessingPage group="animal" loadPacked={loadProcessingPayload} />;
}
