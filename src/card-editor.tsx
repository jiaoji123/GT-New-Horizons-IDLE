import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { handleTextSelectAll } from "./app/text-selection";

window.addEventListener("keydown", handleTextSelectAll, true);
import.meta.hot?.dispose(() => window.removeEventListener("keydown", handleTextSelectAll, true));
import { MachineTemplateEditor } from "./factory/machines/MachineTemplateDialog";

createRoot(document.getElementById("root")!).render(<MachineTemplateEditor />);
