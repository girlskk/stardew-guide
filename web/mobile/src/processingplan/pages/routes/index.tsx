import { loadProcessingPayload } from "../../data";
import { ProcessingPage } from "../../screen";

export default function CropProcessingPage() {
  return <ProcessingPage group="crop" loadPacked={loadProcessingPayload} />;
}
